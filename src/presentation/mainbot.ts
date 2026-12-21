import { autoRetry } from "@grammyjs/auto-retry";
import { commands, LanguageCodes } from "@grammyjs/commands";
import { conversations } from "@grammyjs/conversations";
import { Bot, type BotConfig } from "grammy";

import type { BattleMatchDataSource } from "../domain/datasource/battleMatch.datasource.js";
import type { GroupChatDataSource } from "../domain/datasource/groupChat.datasource.js";
import type { PokemonDataSource } from "../domain/datasource/pokemon.datasource.js";
import type { TeamPresetDataSource } from "../domain/datasource/teamPreset.datasource.js";
import type { UserDataSource } from "../domain/datasource/user.datasource.js";
import { createAdminFeature } from "../features/admin/admin.feature.js";
import type { ArenaService } from "../features/arena/arena.service.js";
import { createAuthFeature } from "../features/auth/auth.feature.js";
import { createBattleFeature, formatArenaBattleResult } from "../features/battle/battle.feature.js";
import type { BattleService } from "../features/battle/battle.service.js";
import { t } from "../features/common/i18n.js";
import { logError, logInfo } from "../features/common/logger.js";
import type { DonationConfig } from "../features/donate/donate.config.js";
import { createDonateFeature } from "../features/donate/donate.feature.js";
import { createInlineFeature } from "../features/inline/inline.feature.js";
import { createInventoryFeature } from "../features/inventory/inventory.feature.js";
import { createPokedexFeature } from "../features/pokedex/pokedex.feature.js";
import type { GroupEncounterService } from "../features/pokemon/groupEncounter.service.js";
import { createPokemonFeature } from "../features/pokemon/pokemon.feature.js";
import { createProfileFeature } from "../features/profile/profile.feature.js";
import { createSettingsFeature } from "../features/settings/settings.feature.js";
import { createSystemFeature } from "../features/system/system.feature.js";
import { createTournamentFeature } from "../features/tournament/tournament.feature.js";
import {
  formatChampionAnnouncement,
  formatMatchFinishedGroup,
  formatMatchReadyDm,
  formatMatchReadyGroup,
  formatPlayerUpNextDm,
  formatTournamentBracket,
} from "../features/tournament/tournament.format.js";
import {
  createMatchDmKeyboard,
  createMatchReadyKeyboard,
} from "../features/tournament/tournament.keyboards.js";
import type { TournamentService } from "../features/tournament/tournament.service.js";
import { getCommandRegistrations } from "./controllers/commands.js";
import type { AppContext } from "./data/types.js";
import { createAppDeps, type AppDeps } from "./deps.js";
import type { MetricsService } from "./services/metrics.service.js";
import type { PokeApiService } from "./services/pokeapi.service.js";
import type { RateLimiterService } from "./services/rateLimiter.service.js";

export interface MainBotOptions {
  botConfig?: BotConfig<AppContext> | undefined;
  userDatasource?: UserDataSource | undefined;
  pokemonDatasource?: PokemonDataSource | undefined;
  groupChatDatasource?: GroupChatDataSource | undefined;
  battleMatchDatasource?: BattleMatchDataSource | undefined;
  teamPresetDatasource?: TeamPresetDataSource | undefined;
  pokeApi?: PokeApiService | undefined;
  rateLimiter?: RateLimiterService | undefined;
  battleService?: BattleService | undefined;
  groupEncounterService?: GroupEncounterService | undefined;
  metrics?: MetricsService | undefined;
  arena?: ArenaService | null | undefined;
  tournamentService?: TournamentService | null | undefined;
  webAppUrl?: string | undefined;
  turnTimeoutMs?: number | undefined;
  generateAllowedUsername?: string | null | undefined;
  donationConfig?: DonationConfig | undefined;
}

export class MainBot {
  public readonly bot: Bot<AppContext>;
  public readonly deps: AppDeps;
  public static instance: MainBot;

  constructor(apiKey: string = process.env.API_KEY as string, options: MainBotOptions = {}) {
    this.bot = new Bot<AppContext>(apiKey, options.botConfig);
    this.bot.api.config.use(
      autoRetry({
        maxRetryAttempts: 3,
        maxDelaySeconds: 15,
      }),
    );
    this.setupErrorHandler();

    const deps = createAppDeps({
      userDataSource: options.userDatasource,
      pokemonDataSource: options.pokemonDatasource,
      groupChatDataSource: options.groupChatDatasource,
      battleMatchDataSource: options.battleMatchDatasource,
      teamPresetDataSource: options.teamPresetDatasource,
      pokeApi: options.pokeApi,
      rateLimiter: options.rateLimiter,
      battleService: options.battleService,
      groupEncounterService: options.groupEncounterService,
      metrics: options.metrics,
      arena: options.arena,
      tournamentService: options.tournamentService,
      webAppUrl: options.webAppUrl,
      turnTimeoutMs: options.turnTimeoutMs,
      generateAllowedUsername: options.generateAllowedUsername,
      donationConfig: options.donationConfig,
      onBattleStarted: (room) => {
        if (room.tournamentId) {
          deps.tournamentService?.handleArenaBattleStarted(room);
        }
      },
      onBattleFinished: async (room) => {
        deps.metrics.recordEvent("battle.finished");
        if (room.tournamentId) {
          await deps.tournamentService?.handleArenaRoomFinished(room);
          return;
        }
        if (room.chatId === null) return;
        const groupSettings = await deps.groupSettingsService
          .getSettings(BigInt(room.chatId))
          .catch(() => null);
        if (groupSettings && !groupSettings.announceBattleResults) {
          return;
        }
        const resultLocale =
          groupSettings?.language === "es" || groupSettings?.language === "en"
            ? groupSettings.language
            : (room.locale ?? "en");
        const text = formatArenaBattleResult(room, resultLocale);
        if (!text) return;
        await this.bot.api.sendMessage(room.chatId, text, { parse_mode: "Markdown" });
      },
    });
    this.deps = deps;

    // Hydrate cached per-group settings & group locale override for both normal
    // updates and grammY conversation replays, and record active group members.
    const memberSeenAt = new Map<string, number>();
    const MEMBER_TOUCH_THROTTLE_MS = 5 * 60 * 1000;
    const hydrateGroupSettings = async (ctx: AppContext, next: () => Promise<void>) => {
      if (ctx.chat && (ctx.chat.type === "group" || ctx.chat.type === "supergroup")) {
        try {
          const settings = await deps.groupSettingsService.getSettings(BigInt(ctx.chat.id));
          ctx.groupSettings = settings;
          if (settings.language === "en" || settings.language === "es") {
            ctx.groupLocale = settings.language;
          }
        } catch (err) {
          logError("bot.group_settings.hydrate_failed", { chatId: ctx.chat.id, error: err });
        }

        if (ctx.from?.id) {
          const key = `${ctx.chat.id}:${ctx.from.id}`;
          const now = Date.now();
          const last = memberSeenAt.get(key) ?? 0;
          if (now - last >= MEMBER_TOUCH_THROTTLE_MS) {
            memberSeenAt.set(key, now);
            if (memberSeenAt.size > 5000) {
              memberSeenAt.clear();
            }
            void deps.userDataSource
              .touchGroupMember(BigInt(ctx.chat.id), BigInt(ctx.from.id), new Date(now))
              .catch(() => {});
          }
        }
      }
      await next();
    };

    this.bot.use(hydrateGroupSettings);

    // Setup core services
    this.bot.use(commands());
    this.bot.use(conversations({ plugins: [hydrateGroupSettings] }));

    if (deps.tournamentService) {
      deps.tournamentService.setCallbacks({
        onTournamentStarted: async (tournament) => {
          await this.bot.api
            .sendMessage(tournament.chatId, formatTournamentBracket(tournament), {
              parse_mode: "Markdown",
            })
            .catch(() => {});
        },
        onRegistrationExpired: async (tournament) => {
          await this.bot.api
            .sendMessage(
              tournament.chatId,
              t(tournament.locale, "tournament.registrationExpired", { id: tournament.id }),
              { parse_mode: "Markdown" },
            )
            .catch(() => {});
        },
        onMatchReady: async (tournament, match) => {
          if (!match.arenaRoomCode || match.playerAId === null || match.playerBId === null) return;
          const botUsername = this.bot.botInfo.username;
          const playerA = tournament.players.find((p) => p.telegramId === match.playerAId);
          const playerB = tournament.players.find((p) => p.telegramId === match.playerBId);
          const localeA = playerA?.locale ?? tournament.locale;
          const localeB = playerB?.locale ?? tournament.locale;
          await this.bot.api
            .sendMessage(tournament.chatId, formatMatchReadyGroup(tournament, match), {
              parse_mode: "Markdown",
              reply_markup: createMatchReadyKeyboard(
                botUsername,
                match.arenaRoomCode,
                tournament,
                match,
              ),
            })
            .catch(() => {});
          await this.bot.api
            .sendMessage(
              match.playerAId,
              formatMatchReadyDm(tournament, match, match.playerBId, localeA),
              {
                parse_mode: "Markdown",
                reply_markup: createMatchDmKeyboard(botUsername, match.arenaRoomCode, localeA),
              },
            )
            .catch(() => {});
          await this.bot.api
            .sendMessage(
              match.playerBId,
              formatMatchReadyDm(tournament, match, match.playerAId, localeB),
              {
                parse_mode: "Markdown",
                reply_markup: createMatchDmKeyboard(botUsername, match.arenaRoomCode, localeB),
              },
            )
            .catch(() => {});
        },
        onMatchTimeoutNeedsAdmin: async (tournament, match) => {
          await this.bot.api
            .sendMessage(
              tournament.chatId,
              t(tournament.locale, "tournament.checkInTimeoutAdmin", {
                code: match.arenaRoomCode ?? match.id,
              }),
              { parse_mode: "Markdown" },
            )
            .catch(() => {});
        },
        onMatchFinished: async (tournament, match) => {
          await this.bot.api
            .sendMessage(tournament.chatId, formatMatchFinishedGroup(tournament, match), {
              parse_mode: "Markdown",
            })
            .catch(() => {});
        },
        onPlayerUpNext: async (tournament, winnerId, nextRoundIndex) => {
          const winner = tournament.players.find((p) => p.telegramId === winnerId);
          const winnerLocale = winner?.locale ?? tournament.locale;
          await this.bot.api
            .sendMessage(winnerId, formatPlayerUpNextDm(tournament, nextRoundIndex, winnerLocale), {
              parse_mode: "Markdown",
            })
            .catch(() => {});
        },
        onChampion: async (tournament) => {
          await this.bot.api
            .sendMessage(tournament.chatId, formatChampionAnnouncement(tournament), {
              parse_mode: "Markdown",
            })
            .catch(() => {});
        },
      });
    }

    this.setupObservabilityMiddleware();

    // Setup features
    this.bot.use(createSystemFeature({ generateAllowedUsername: deps.generateAllowedUsername }));
    this.bot.use(createSettingsFeature({ groupSettingsService: deps.groupSettingsService }));
    this.bot.use(
      createTournamentFeature({
        userDataSource: deps.userDataSource,
        teamPresetDataSource: deps.teamPresetDataSource,
        tournamentService: deps.tournamentService,
        webAppUrl: deps.webAppUrl,
      }),
    );
    this.bot.use(
      createAuthFeature({
        userDataSource: deps.userDataSource,
        pokeApi: deps.pokeApi,
        webAppUrl: deps.webAppUrl,
        donationConfig: deps.donationConfig,
      }),
    );
    this.bot.use(
      createDonateFeature({
        donationConfig: deps.donationConfig,
        userDataSource: deps.userDataSource,
        metrics: deps.metrics,
        generateAllowedUsername: deps.generateAllowedUsername,
      }),
    );
    this.bot.use(
      createBattleFeature({
        userDataSource: deps.userDataSource,
        arena: deps.arena,
        webAppUrl: deps.webAppUrl,
      }),
    );
    this.bot.use(
      createPokemonFeature({
        userDataSource: deps.userDataSource,
        pokemonDataSource: deps.pokemonDataSource,
        groupChatDataSource: deps.groupChatDataSource,
        teamPresetDataSource: deps.teamPresetDataSource,
        pokeApi: deps.pokeApi,
        rateLimiter: deps.rateLimiter,
        metrics: deps.metrics,
        groupEncounterService: deps.groupEncounterService,
        groupSettingsService: deps.groupSettingsService,
        generateAllowedUsername: deps.generateAllowedUsername,
      }),
    );
    this.bot.use(
      createPokedexFeature({ pokeApi: deps.pokeApi, userDataSource: deps.userDataSource }),
    );
    this.bot.use(
      createInventoryFeature({
        userDataSource: deps.userDataSource,
        pokemonDataSource: deps.pokemonDataSource,
        pokeApi: deps.pokeApi,
        groupEncounterService: deps.groupEncounterService,
      }),
    );
    this.bot.use(createProfileFeature({ userDataSource: deps.userDataSource }));
    this.bot.use(
      createInlineFeature({ pokeApi: deps.pokeApi, userDataSource: deps.userDataSource }),
    );
    this.bot.use(
      createAdminFeature({
        userDataSource: deps.userDataSource,
        pokemonDataSource: deps.pokemonDataSource,
        groupChatDataSource: deps.groupChatDataSource,
        pokeApi: deps.pokeApi,
        groupEncounterService: deps.groupEncounterService,
        metrics: deps.metrics,
        arena: deps.arena,
        webAppUrl: deps.webAppUrl,
        generateAllowedUsername: deps.generateAllowedUsername,
      }),
    );
  }

  private setupObservabilityMiddleware(): void {
    this.bot.use(async (ctx, next) => {
      const commandEntity = ctx.message?.entities?.find((e) => e.type === "bot_command");
      const rawText = ctx.message?.text;
      const commandName =
        commandEntity && rawText
          ? rawText.slice(commandEntity.offset, commandEntity.offset + commandEntity.length)
          : undefined;
      const isInline = Boolean(ctx.inlineQuery);

      if (!commandName && !isInline) {
        await next();
        return;
      }

      const start = Date.now();
      let ok = true;
      try {
        await next();
      } catch (err) {
        ok = false;
        throw err;
      } finally {
        const durationMs = Date.now() - start;
        if (commandName) {
          this.deps.metrics.recordCommand(commandName, ok, durationMs);
          logInfo("bot.command", {
            command: commandName.split("@")[0],
            chatType: ctx.chat?.type ?? "unknown",
            durationMs,
            ok,
          });
        } else if (isInline) {
          this.deps.metrics.recordEvent("inline.query");
          logInfo("bot.inline", { durationMs, ok });
        }
      }
    });
  }

  private setupErrorHandler() {
    this.bot.use(async (ctx, next) => {
      try {
        await next();
      } catch (err) {
        this.deps.metrics.recordError();
        const username = ctx.from?.username ?? ctx.chat?.id?.toString() ?? "unknown";
        logError("bot.middleware.error", { username, chatType: ctx.chat?.type, error: err });
        if (ctx.chat) {
          await ctx.reply(t(ctx, "common.genericError")).catch((replyError) => {
            console.error("failed to notify user of error", { username, error: replyError });
          });
        }
      }
    });

    this.bot.catch(({ error, ctx }) => {
      this.deps.metrics.recordError();
      const username = ctx.from?.username ?? ctx.chat?.id?.toString() ?? "unknown";
      logError("bot.catch.error", { username, chatType: ctx.chat?.type, error });

      if (ctx.chat) {
        ctx.reply(t(ctx, "common.genericError")).catch((replyError) => {
          console.error("bot.catch: failed to notify user", { username, error: replyError });
        });
      }
    });
  }

  public async registerControllers() {
    await this.bot.init();
    await this.registerBotMenuCommands();
  }

  public async registerBotMenuCommands(): Promise<void> {
    const scopesToClean = [
      { type: "all_private_chats" as const },
      { type: "all_group_chats" as const },
      { type: "all_chat_administrators" as const },
    ];

    for (const scope of scopesToClean) {
      await this.bot.api.deleteMyCommands({ scope }).catch(() => {});
      await this.bot.api
        .deleteMyCommands({ scope, language_code: LanguageCodes.Spanish })
        .catch(() => {});
    }

    let developerChatId: number | null = null;
    if (this.deps.generateAllowedUsername) {
      const devUser = await this.deps.userDataSource
        .findUserByUsername(this.deps.generateAllowedUsername)
        .catch(() => null);
      if (devUser?.telegramId !== null && devUser?.telegramId !== undefined) {
        const numericId = Number(devUser.telegramId);
        if (Number.isInteger(numericId) && numericId > 0) {
          developerChatId = numericId;
        }
      }
    }

    for (const registration of getCommandRegistrations({ developerChatId })) {
      const call = this.bot.api.setMyCommands(registration.commands, {
        scope: registration.scope,
        ...(registration.language_code ? { language_code: registration.language_code } : {}),
      });
      if (registration.scope.type === "chat") {
        // The developer may not have opened a private chat with the bot yet;
        // never fail bot startup over a chat-scoped menu registration.
        await call.catch((error) => {
          console.warn("failed to register developer private command menu", {
            chatId: registration.scope.type === "chat" ? registration.scope.chat_id : undefined,
            error,
          });
        });
      } else {
        await call;
      }
    }
  }
}
