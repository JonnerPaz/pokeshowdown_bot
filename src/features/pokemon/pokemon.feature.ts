import { Composer, InlineKeyboard, InputMediaBuilder } from "grammy";
import { CommandGroup } from "@grammyjs/commands";
import { createConversation } from "@grammyjs/conversations";
import type { AppContext } from "../../presentation/data/types.js";
import type { PokemonConversationDeps } from "./pokemon.conversations.js";
import type { BallType } from "../../domain/items/ballTypes.js";
import { GroupEncounterService } from "./groupEncounter.service.js";
import {
  pokemonSummaryConversation,
  generatePokemonConversation,
  tradeConversation,
  nicknameConversation,
} from "./pokemon.conversations.js";
import {
  buildBatchReleasePlan,
  decodeBoxFilter,
  EVOLVE_PAGE_SIZE,
  evolvePokemonOperation,
  filterBoxPokemons,
  findEvolveCandidate,
  findReleaseCandidate,
  findShinyCandidate,
  formatBatchReleasePreview,
  formatBoxFilterSummary,
  formatEvolveMenuMessage,
  formatEvolveSuccessMessage,
  formatNoEvolvableMessage,
  formatNoShinyEligibleMessage,
  formatPokemonCarouselCard,
  formatPartyRosterText,
  formatShinyMenuMessage,
  formatShinySuccessMessage,
  formatSwapPrompt,
  formatReleaseConfirmationPrompt,
  formatReleasePickPrompt,
  getEvolvablePokemons,
  getReleaseReward,
  getPokemonFrontSprite,
  getShinyEligiblePokemons,
  hasActiveBoxFilter,
  parseBoxFilterArgs,
  parseBoxFilterTokens,
  POKEMON_MENU_TIMEOUT_MS,
  RELEASE_PAGE_SIZE,
  SHINY_PAGE_SIZE,
  type BoxFilter,
} from "./pokemon.service.js";
import {
  createBatchReleaseKeyboard,
  createBoxTypePickerKeyboard,
  createEvolvePickKeyboard,
  createPokemonCarouselKeyboard,
  createPartyRosterKeyboard,
  createShinyPickKeyboard,
  createSwapPartyKeyboard,
  createReleasePickKeyboard,
  createReleaseConfirmKeyboard,
  type ReleaseOrigin,
} from "./pokemon.keyboards.js";
import { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import type { UserEntity } from "../../domain/entities/users.entity.js";
import { GROUP_MESSAGE_SPAWN_RANGES } from "../../domain/entities/groupSettings.js";
import { MAX_TEAM_PRESETS } from "../../domain/entities/teamPreset.entity.js";
import {
  createTeamPresetsKeyboard,
  formatTeamPresetsMessage,
  parseTeamCommand,
  resolvePresetTarget,
} from "./teamPreset.service.js";
import {
  EVOLVE_CAP,
  GROUP_SCHEDULED_MAX_MISSED,
  MAX_PKMN_PARTY,
  SHINY_CAP,
} from "../../domain/data/constants.js";
import { isGroupChat } from "../common/chatHelper.js";
import {
  exitActiveConversations,
  registerFeatureCommand,
  registerFeatureConversationCommand,
} from "../common/commandHelper.js";
import { displayCommandError } from "../common/errorHandler.js";
import { resolveLocale, t, type BotLocale } from "../common/i18n.js";
import { escapeMarkdown, isAllowedDeveloperUsername } from "../common/stringHelper.js";

export function createPokemonFeature(deps: PokemonConversationDeps): Composer<AppContext> {
  const feature = new Composer<AppContext>();
  const commandGroup = new CommandGroup<AppContext>();

  const groupEncounterService = deps.groupEncounterService ?? new GroupEncounterService();
  const effectiveDeps: PokemonConversationDeps = {
    ...deps,
    groupEncounterService,
  };
  const GROUP_SYNC_THROTTLE_MS = 5 * 60 * 1000;
  const lastGroupSyncAt = new Map<number, number>();
  const evolveInFlight = new Set<number>();
  const shinyInFlight = new Set<number>();
  const menuTimers = new Map<string, ReturnType<typeof setTimeout>>();

  const clearMenuAutoDelete = (chatId: number, messageId: number): void => {
    const key = `${chatId}:${messageId}`;
    const existing = menuTimers.get(key);
    if (existing) {
      clearTimeout(existing);
      menuTimers.delete(key);
    }
  };

  const scheduleMenuAutoDelete = (
    api: AppContext["api"],
    chatId: number,
    messageId: number,
  ): void => {
    clearMenuAutoDelete(chatId, messageId);
    const key = `${chatId}:${messageId}`;
    const timer = setTimeout(() => {
      menuTimers.delete(key);
      void api.deleteMessage(chatId, messageId).catch(() => {});
    }, POKEMON_MENU_TIMEOUT_MS);
    timer.unref?.();
    menuTimers.set(key, timer);
  };

  async function resolveGroup(ctx: AppContext) {
    if (!isGroupChat(ctx) || !ctx.chat) return null;
    if (ctx.groupSettings) return ctx.groupSettings;
    if (effectiveDeps.groupSettingsService) {
      return effectiveDeps.groupSettingsService.getSettings(BigInt(ctx.chat.id)).catch(() => null);
    }
    if (!effectiveDeps.groupChatDataSource) return null;
    return effectiveDeps.groupChatDataSource
      .findGroupByChatId(BigInt(ctx.chat.id))
      .catch(() => null);
  }

  async function executeEvolution(
    user: UserEntity,
    pokemon: PokemonEntity,
    evolveCap: number = EVOLVE_CAP,
  ): Promise<{ evolved: true; result: PokemonEntity } | { evolved: false }> {
    const wasBuddy = user.buddyPokemonId === pokemon.id;
    const evolvedPokemon = await evolvePokemonOperation(
      pokemon,
      effectiveDeps.pokeApi,
      effectiveDeps.pokemonDataSource,
      user.id ?? undefined,
      evolveCap,
    );

    if (evolvedPokemon.name === pokemon.name) {
      return { evolved: false };
    }

    if (wasBuddy && evolvedPokemon.id !== pokemon.id) {
      await effectiveDeps.userDataSource.updateUser(user, { buddyPokemonId: evolvedPokemon.id });
    }

    return { evolved: true, result: evolvedPokemon };
  }

  async function executeShinyUnlock(
    pokemon: PokemonEntity,
    shinyCap: number = SHINY_CAP,
  ): Promise<PokemonEntity> {
    const shinyPokemon = PokemonEntity.fromObject(pokemon).spendForShiny(shinyCap);
    await effectiveDeps.pokemonDataSource.updatePokemon(pokemon, {
      isShiny: shinyPokemon.isShiny,
      timesCaught: shinyPokemon.timesCaught,
    });
    return shinyPokemon;
  }

  // Group chat lifecycle sync (bot added / removed)
  feature.on("my_chat_member", async (ctx, next) => {
    const isGroup = ctx.chat.type === "group" || ctx.chat.type === "supergroup";
    if (isGroup && effectiveDeps.groupChatDataSource) {
      const chatId = BigInt(ctx.chat.id);
      const status = ctx.myChatMember.new_chat_member.status;
      if (status === "member" || status === "administrator") {
        const title = "title" in ctx.chat ? ctx.chat.title : undefined;
        await effectiveDeps.groupChatDataSource
          .upsertGroup(chatId, { title })
          .catch((err) => console.error("groupChat.upsertGroup on join failed", { err }));
        lastGroupSyncAt.set(ctx.chat.id, Date.now());
      } else if (status === "left" || status === "kicked") {
        await effectiveDeps.groupChatDataSource
          .deleteGroup(chatId)
          .catch((err) => console.error("groupChat.deleteGroup on leave failed", { err }));
        lastGroupSyncAt.delete(ctx.chat.id);
      }
    }
    await next();
  });

  // Group chat spontaneous spawn tracking
  feature.on("message", async (ctx, next) => {
    const isGroup = ctx.chat?.type === "group" || ctx.chat?.type === "supergroup";
    if (isGroup && ctx.chat) {
      const chatIdNum = ctx.chat.id;
      const chatId = BigInt(chatIdNum);
      if (effectiveDeps.groupChatDataSource) {
        const now = Date.now();
        const lastSync = lastGroupSyncAt.get(chatIdNum) ?? 0;
        if (now - lastSync >= GROUP_SYNC_THROTTLE_MS) {
          lastGroupSyncAt.set(chatIdNum, now);
          const title = "title" in ctx.chat ? ctx.chat.title : undefined;
          await effectiveDeps.groupChatDataSource
            .upsertGroup(chatId, { title, touchMessage: true, resetMissed: true })
            .catch((err) => console.error("groupChat.upsertGroup on message failed", { err }));
        }
      }

      const groupSettings = ctx.groupSettings;
      if (groupSettings?.messageSpawnsEnabled === false) {
        await next();
        return;
      }

      const range =
        groupSettings && groupSettings.messageSpawnRate !== "normal"
          ? GROUP_MESSAGE_SPAWN_RANGES[groupSettings.messageSpawnRate]
          : undefined;
      const shouldSpawn = groupEncounterService.trackMessage(chatIdNum, ctx.from?.id, range);
      if (shouldSpawn) {
        const spawnLocale = groupSettings?.language === "es" ? "es" : "en";
        const timeoutMs = groupSettings
          ? groupSettings.encounterTimeoutMinutes * 60 * 1000
          : undefined;
        await groupEncounterService
          .spawnGroupPokemon(
            ctx.api,
            chatIdNum,
            { pokeApi: deps.pokeApi },
            { locale: spawnLocale, timeoutMs },
          )
          .then(async () => {
            effectiveDeps.metrics?.recordEvent("group_spawn");
            if (effectiveDeps.groupChatDataSource) {
              await effectiveDeps.groupChatDataSource
                .recordSpawn(chatId, new Date())
                .catch((err) => console.error("groupChat.recordSpawn failed", { err }));
            }
          })
          .catch((err) => {
            console.error("Spontaneous group spawn failed:", err);
          });
      }
    }
    await next();
  });

  // Group catch callback query listener
  feature.callbackQuery(
    /^gcatch:([a-zA-Z0-9_-]+):(pokeball|greatball|ultraball|masterball)$/,
    async (ctx) => {
      const encounterId = ctx.match[1]!;
      const ballType = ctx.match[2]! as BallType;
      await groupEncounterService.handleGroupCatchAttempt(
        ctx,
        encounterId,
        ballType,
        effectiveDeps,
      );
    },
  );

  function buildBoxView(
    user: UserEntity,
    filter: BoxFilter,
    targetIndex: number,
    locale: BotLocale = "en",
  ) {
    const filtered = filterBoxPokemons(user.box, filter);
    if (filtered.length === 0) return null;

    const safeIndex = ((targetIndex % filtered.length) + filtered.length) % filtered.length;
    const currentPokemon = filtered[safeIndex]!;
    const spriteUrl = getPokemonFrontSprite(currentPokemon);
    const filterSummary = formatBoxFilterSummary(filter, locale);
    const baseCaption = formatPokemonCarouselCard(
      currentPokemon,
      user,
      safeIndex,
      filtered.length,
      "box",
      locale,
    );
    const caption = filterSummary
      ? t(locale, "pokemon.filterPrefix", { summary: filterSummary, base: baseCaption })
      : baseCaption;
    const reply_markup = createPokemonCarouselKeyboard(
      user,
      safeIndex,
      "box",
      filter,
      filtered,
      locale,
    );
    return { spriteUrl, caption, reply_markup };
  }

  // Filtered Box Carousel Navigation
  feature.callbackQuery(/^pkmn:b:nav:(\d+):([^:]*):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const targetIndex = Number(ctx.match[1]);
    const filter = decodeBoxFilter(ctx.match[2] ?? "");
    const targetUserId = ctx.match[3]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourStorageBox"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    const view = buildBoxView(user, filter, targetIndex, locale);
    if (!view) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.noMatchFilterAlert"),
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageMedia(
        InputMediaBuilder.photo(view.spriteUrl, { caption: view.caption, parse_mode: "Markdown" }),
        { reply_markup: view.reply_markup },
      )
      .catch(() => {});
  });

  // Toggle Shiny Filter in Box
  feature.callbackQuery(/^pkmn:b:sh:([^:]*):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const filter = decodeBoxFilter(ctx.match[1] ?? "");
    const targetUserId = ctx.match[2]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourStorage"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    const nextFilter: BoxFilter = {
      ...filter,
      shiny: filter.shiny === true ? undefined : true,
    };
    const view = buildBoxView(user, nextFilter, 0, locale);
    if (!view) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.noShinyMatchAlert"),
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageMedia(
        InputMediaBuilder.photo(view.spriteUrl, { caption: view.caption, parse_mode: "Markdown" }),
        { reply_markup: view.reply_markup },
      )
      .catch(() => {});
  });

  // Open Type Filter Picker in Box
  feature.callbackQuery(/^pkmn:b:types:([^:]*):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const filter = decodeBoxFilter(ctx.match[1] ?? "");
    const targetUserId = ctx.match[2]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourStorage"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageCaption({
        caption: t(locale, "pokemon.selectTypeCaption"),
        parse_mode: "Markdown",
        reply_markup: createBoxTypePickerKeyboard(user, filter, locale),
      })
      .catch(() => {});
  });

  // Apply Type Filter in Box
  feature.callbackQuery(/^pkmn:b:type:([^:]*):([^:]*):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const selectedType = ctx.match[1] ?? "";
    const filter = decodeBoxFilter(ctx.match[2] ?? "");
    const targetUserId = ctx.match[3]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourStorage"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    const nextFilter: BoxFilter = {
      ...filter,
      type: selectedType || undefined,
    };
    const view = buildBoxView(user, nextFilter, 0, locale);
    if (!view) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.noTypeMatchAlert"),
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageMedia(
        InputMediaBuilder.photo(view.spriteUrl, { caption: view.caption, parse_mode: "Markdown" }),
        { reply_markup: view.reply_markup },
      )
      .catch(() => {});
  });

  // Reset Box Filters
  feature.callbackQuery(/^pkmn:b:clr:(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const targetUserId = ctx.match[1]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourStorage"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    const view = buildBoxView(user, {}, 0, locale);
    if (!view) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.boxEmptyAlert"),
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery({ text: t(locale, "pokemon.filtersClearedAlert") });
    if (ctx.callbackQuery.message?.photo) {
      await ctx
        .editMessageMedia(
          InputMediaBuilder.photo(view.spriteUrl, {
            caption: view.caption,
            parse_mode: "Markdown",
          }),
          { reply_markup: view.reply_markup },
        )
        .catch(() => {});
    } else {
      await ctx.replyWithPhoto(view.spriteUrl, {
        caption: view.caption,
        parse_mode: "Markdown",
        reply_markup: view.reply_markup,
      });
    }
  });

  // Batch Release Preview (Safe mode, excluding shinies) & Shiny-Included Prompt
  feature.callbackQuery(/^pkmn:b:(rel|relall):([^:]*):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const includeShinies = ctx.match[1] === "relall";
    const filter = decodeBoxFilter(ctx.match[2] ?? "");
    const targetUserId = ctx.match[3]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourStorage"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    const plan = buildBatchReleasePlan(user, filter, includeShinies);
    if (plan.releasable.length === 0 && plan.skippedShinies.length === 0) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.batchNoneEligibleAlert"),
        show_alert: true,
      });
      return;
    }

    const previewText = formatBatchReleasePreview(plan, filter, includeShinies, locale);
    const reply_markup = createBatchReleaseKeyboard(
      plan,
      filter,
      includeShinies,
      targetUserId,
      locale,
    );

    await ctx.answerCallbackQuery();
    if (ctx.callbackQuery.message?.photo) {
      await ctx
        .editMessageCaption({ caption: previewText, parse_mode: "Markdown", reply_markup })
        .catch(() => {});
    } else {
      await ctx
        .editMessageText(previewText, { parse_mode: "Markdown", reply_markup })
        .catch(() => {});
    }
  });

  // Execute Batch Release
  feature.callbackQuery(/^pkmn:b:reldo:(safe|all):([^:]*):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const includeShinies = ctx.match[1] === "all";
    const filter = decodeBoxFilter(ctx.match[2] ?? "");
    const targetUserId = ctx.match[3]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourStorage"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.id === null) return;

    const plan = buildBatchReleasePlan(user, filter, includeShinies);
    if (plan.releasable.length === 0) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.batchNoneLeftAlert"),
        show_alert: true,
      });
      return;
    }

    const ids = plan.releasable.map((p) => p.id!);
    const deletedCount = await effectiveDeps.pokemonDataSource.deletePokemonsBatch(ids, user.id);
    if (deletedCount === 0) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.alreadyReleasedAlert"),
        show_alert: true,
      });
      return;
    }

    const rewardedPokemon = plan.releasable.slice(0, deletedCount);
    let pokeballs = 0;
    let greatballs = 0;
    for (const p of rewardedPokemon) {
      const reward = getReleaseReward(p, locale);
      pokeballs += reward.pokeballs;
      greatballs += reward.greatballs;
    }

    await effectiveDeps.userDataSource.addBalls(ctx.from!.id, { pokeballs, greatballs });

    const rewardParts = [`+${pokeballs} 🔴 Pokéballs`];
    if (greatballs > 0) {
      rewardParts.push(`+${greatballs} 🔵 Great Balls`);
    }

    const resultText = t(locale, "pokemon.batchCompleteText", {
      count: deletedCount,
      rewards: rewardParts.join(locale === "es" ? " y " : " & "),
    });

    await ctx.answerCallbackQuery({
      text: t(locale, "pokemon.batchCompleteAlert", { count: deletedCount }),
    });
    if (ctx.callbackQuery.message?.photo) {
      await ctx
        .editMessageCaption({
          caption: resultText,
          parse_mode: "Markdown",
          reply_markup: new InlineKeyboard(),
        })
        .catch(() => {});
    } else {
      await ctx
        .editMessageText(resultText, {
          parse_mode: "Markdown",
          reply_markup: new InlineKeyboard(),
        })
        .catch(() => {});
    }
  });

  // Carousel Navigation callback listener (supports party and box modes)
  feature.callbackQuery(/^pkmn:nav:(?:(party|box):)?(\d+):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const viewMode = (ctx.match[1] as "party" | "box") ?? "party";
    const targetIndex = Number(ctx.match[2]);
    const targetUserId = ctx.match[3]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourPartyBoth"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.userNotRegisteredAlert"),
        show_alert: true,
      });
      return;
    }

    const list =
      viewMode === "party" ? (user.party.length > 0 ? user.party : user.pokemons) : user.box;
    if (list.length === 0) {
      await ctx.answerCallbackQuery({
        text:
          viewMode === "box"
            ? t(locale, "pokemon.boxEmptyShortAlert")
            : t(locale, "pokemon.partyEmptyAlert"),
        show_alert: true,
      });
      return;
    }

    const safeIndex = ((targetIndex % list.length) + list.length) % list.length;
    const currentPokemon = list[safeIndex]!;
    const spriteUrl = getPokemonFrontSprite(currentPokemon);
    const caption = formatPokemonCarouselCard(
      currentPokemon,
      user,
      safeIndex,
      list.length,
      viewMode,
      locale,
    );
    const reply_markup = createPokemonCarouselKeyboard(
      user,
      safeIndex,
      viewMode,
      undefined,
      undefined,
      locale,
    );

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageMedia(InputMediaBuilder.photo(spriteUrl, { caption, parse_mode: "Markdown" }), {
        reply_markup,
      })
      .catch(() => {});
  });

  // Carousel View Mode Switch callback listener (Party <-> Box)
  feature.callbackQuery(/^pkmn:switch:(party|box):(\d+):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const viewMode = ctx.match[1] as "party" | "box";
    const targetIndex = Number(ctx.match[2]);
    const targetUserId = ctx.match[3]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourStorageBoth"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    const list =
      viewMode === "party" ? (user.party.length > 0 ? user.party : user.pokemons) : user.box;
    if (list.length === 0) {
      await ctx.answerCallbackQuery({
        text:
          viewMode === "box"
            ? t(locale, "pokemon.boxEmptyCurrentlyAlert")
            : t(locale, "pokemon.partyEmptyAlert"),
        show_alert: true,
      });
      return;
    }

    const safeIndex = ((targetIndex % list.length) + list.length) % list.length;
    const currentPokemon = list[safeIndex]!;
    const spriteUrl = getPokemonFrontSprite(currentPokemon);
    const caption = formatPokemonCarouselCard(
      currentPokemon,
      user,
      safeIndex,
      list.length,
      viewMode,
      locale,
    );
    const reply_markup = createPokemonCarouselKeyboard(
      user,
      safeIndex,
      viewMode,
      undefined,
      undefined,
      locale,
    );

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageMedia(InputMediaBuilder.photo(spriteUrl, { caption, parse_mode: "Markdown" }), {
        reply_markup,
      })
      .catch(() => {});
  });

  // Carousel Buddy Set callback listener
  feature.callbackQuery(/^pkmn:buddy:(\d+):(\d+)(?::(party|box))?:(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const pokemonId = Number(ctx.match[1]);
    const currentIndex = Number(ctx.match[2]);
    const viewMode = (ctx.match[3] as "party" | "box") ?? "party";
    const targetUserId = ctx.match[4]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourPartyPokemons"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.pokemons.length === 0) return;

    const targetPokemon = user.pokemons.find((p) => p.id === pokemonId);
    if (!targetPokemon) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notInCollectionAlert"),
        show_alert: true,
      });
      return;
    }

    user.buddyPokemonId = pokemonId;
    await effectiveDeps.userDataSource.updateUser(user, { buddyPokemonId: pokemonId });

    const list =
      viewMode === "party" ? (user.party.length > 0 ? user.party : user.pokemons) : user.box;
    const safeIndex = ((currentIndex % list.length) + list.length) % list.length;
    const currentPokemon = list[safeIndex]!;
    const caption = formatPokemonCarouselCard(
      currentPokemon,
      user,
      safeIndex,
      list.length,
      viewMode,
      locale,
    );
    const reply_markup = createPokemonCarouselKeyboard(
      user,
      safeIndex,
      viewMode,
      undefined,
      undefined,
      locale,
    );

    const pName =
      targetPokemon.nickname ??
      targetPokemon.name.charAt(0).toUpperCase() + targetPokemon.name.slice(1);

    await ctx.answerCallbackQuery({
      text: t(locale, "pokemon.buddyNowAlert", { name: pName }),
      show_alert: false,
    });

    await ctx.editMessageCaption({ caption, parse_mode: "Markdown", reply_markup }).catch(() => {});
  });

  // Deposit party Pokémon into PC Storage Box
  feature.callbackQuery(/^pkmn:deposit:(\d+):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const pokemonId = Number(ctx.match[1]);
    const targetUserId = ctx.match[2]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourParty"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.id === null) return;

    if (!user.party.some((p) => p.id === pokemonId)) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notInPartyAlert"),
        show_alert: true,
      });
      return;
    }

    const targetPokemon = user.party.find((p) => p.id === pokemonId);
    if (!targetPokemon) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notInPartyAlert"),
        show_alert: true,
      });
      return;
    }

    if (user.party.length <= 1) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.cannotDepositLastAlert"),
        show_alert: true,
      });
      return;
    }

    await effectiveDeps.pokemonDataSource.setPokemonPartyStatus(pokemonId, false, user.id);
    const refreshed = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!refreshed || refreshed.party.length === 0) return;

    const currentPokemon = refreshed.party[0]!;
    const spriteUrl = getPokemonFrontSprite(currentPokemon);
    const caption = formatPokemonCarouselCard(
      currentPokemon,
      refreshed,
      0,
      refreshed.party.length,
      "party",
      locale,
    );
    const reply_markup = createPokemonCarouselKeyboard(
      refreshed,
      0,
      "party",
      undefined,
      undefined,
      locale,
    );

    await ctx.answerCallbackQuery({
      text: t(locale, "pokemon.depositedAlert"),
      show_alert: false,
    });

    await ctx
      .editMessageMedia(InputMediaBuilder.photo(spriteUrl, { caption, parse_mode: "Markdown" }), {
        reply_markup,
      })
      .catch(() => {});
  });

  // Withdraw boxed Pokémon into active Battle Party
  feature.callbackQuery(/^pkmn:withdraw:(\d+):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const pokemonId = Number(ctx.match[1]);
    const targetUserId = ctx.match[2]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourBox"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.id === null) return;

    if (!user.box.some((p) => p.id === pokemonId)) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.boxedNotFoundAlert"),
        show_alert: true,
      });
      return;
    }

    const targetPokemon = user.box.find((p) => p.id === pokemonId);
    if (!targetPokemon) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notInBoxAlert"),
        show_alert: true,
      });
      return;
    }

    if (user.party.length >= MAX_PKMN_PARTY) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.partyFullSwapAlert"),
        show_alert: true,
      });
      return;
    }

    await effectiveDeps.pokemonDataSource.setPokemonPartyStatus(pokemonId, true, user.id);
    const refreshed = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!refreshed) return;

    await ctx.answerCallbackQuery({
      text: t(locale, "pokemon.withdrawnAlert"),
      show_alert: false,
    });

    if (refreshed.box.length > 0) {
      const currentPokemon = refreshed.box[0]!;
      const spriteUrl = getPokemonFrontSprite(currentPokemon);
      const caption = formatPokemonCarouselCard(
        currentPokemon,
        refreshed,
        0,
        refreshed.box.length,
        "box",
        locale,
      );
      const reply_markup = createPokemonCarouselKeyboard(
        refreshed,
        0,
        "box",
        undefined,
        undefined,
        locale,
      );
      await ctx
        .editMessageMedia(InputMediaBuilder.photo(spriteUrl, { caption, parse_mode: "Markdown" }), {
          reply_markup,
        })
        .catch(() => {});
    } else {
      const currentPokemon = refreshed.party[0]!;
      const spriteUrl = getPokemonFrontSprite(currentPokemon);
      const caption = formatPokemonCarouselCard(
        currentPokemon,
        refreshed,
        0,
        refreshed.party.length,
        "party",
        locale,
      );
      const reply_markup = createPokemonCarouselKeyboard(
        refreshed,
        0,
        "party",
        undefined,
        undefined,
        locale,
      );
      await ctx
        .editMessageMedia(InputMediaBuilder.photo(spriteUrl, { caption, parse_mode: "Markdown" }), {
          reply_markup,
        })
        .catch(() => {});
    }
  });

  // Pick party member to swap with boxed Pokémon
  feature.callbackQuery(/^pkmn:swap:pick:(\d+):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const boxPokemonId = Number(ctx.match[1]);
    const targetUserId = ctx.match[2]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourBox"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    const boxPokemon = user.box.find((p) => p.id === boxPokemonId);
    if (!boxPokemon) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.boxedNotFoundAlert"),
        show_alert: true,
      });
      return;
    }

    const caption = formatSwapPrompt(boxPokemon, locale);
    const reply_markup = createSwapPartyKeyboard(boxPokemonId, user.party, targetUserId, locale);

    await ctx.answerCallbackQuery();
    await ctx.editMessageCaption({ caption, parse_mode: "Markdown", reply_markup }).catch(() => {});
  });

  // Execute atomic swap between boxed Pokémon and party Pokémon
  feature.callbackQuery(/^pkmn:swap:do:(\d+):(\d+):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const boxPokemonId = Number(ctx.match[1]);
    const partyPokemonId = Number(ctx.match[2]);
    const targetUserId = ctx.match[3]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourBox"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.id === null) return;

    if (
      !user.box.some((p) => p.id === boxPokemonId) ||
      !user.party.some((p) => p.id === partyPokemonId)
    ) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.swapSlotsChangedAlert"),
        show_alert: true,
      });
      return;
    }

    await effectiveDeps.pokemonDataSource.swapPokemonPartyStatus(
      boxPokemonId,
      partyPokemonId,
      user.id,
    );
    const refreshed = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!refreshed || refreshed.party.length === 0) return;

    await ctx.answerCallbackQuery({
      text: t(locale, "pokemon.swappedAlert"),
      show_alert: false,
    });

    const targetIdx = refreshed.party.findIndex((p) => p.id === boxPokemonId);
    const safeIdx = targetIdx !== -1 ? targetIdx : 0;
    const currentPokemon = refreshed.party[safeIdx]!;
    const spriteUrl = getPokemonFrontSprite(currentPokemon);
    const caption = formatPokemonCarouselCard(
      currentPokemon,
      refreshed,
      safeIdx,
      refreshed.party.length,
      "party",
      locale,
    );
    const reply_markup = createPokemonCarouselKeyboard(
      refreshed,
      safeIdx,
      "party",
      undefined,
      undefined,
      locale,
    );

    await ctx
      .editMessageMedia(InputMediaBuilder.photo(spriteUrl, { caption, parse_mode: "Markdown" }), {
        reply_markup,
      })
      .catch(() => {});
  });

  // Cancel Release from /release text picker or direct /release <name>
  feature.callbackQuery(/^pkmn:rel:cancel:(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const targetUserId = ctx.match[1]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourParty"),
        show_alert: true,
      });
      return;
    }

    const msgChatId = ctx.callbackQuery.message?.chat.id;
    const msgId = ctx.callbackQuery.message?.message_id;
    if (msgChatId !== undefined && msgId !== undefined) {
      clearMenuAutoDelete(msgChatId, msgId);
    }

    await ctx.answerCallbackQuery({ text: t(locale, "pokemon.releaseCancelledAlert") });
    if (msgChatId !== undefined && msgId !== undefined) {
      await ctx.api.deleteMessage(msgChatId, msgId).catch(async () => {
        await ctx
          .editMessageText(t(locale, "pokemon.releaseCancelledMsg"), {
            reply_markup: new InlineKeyboard(),
          })
          .catch(() => {});
      });
    }
  });

  // Paginate /release picker
  feature.callbackQuery(/^pkmn:rel:page:(\d+):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const page = Number(ctx.match[1]);
    const targetUserId = ctx.match[2]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourParty"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.pokemons.length <= 1) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.cannotReleaseOnlyShortAlert"),
        show_alert: true,
      });
      return;
    }

    const totalPages = Math.max(1, Math.ceil(user.pokemons.length / RELEASE_PAGE_SIZE));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const msgChatId = ctx.callbackQuery.message?.chat.id;
    const msgId = ctx.callbackQuery.message?.message_id;
    if (msgChatId !== undefined && msgId !== undefined) {
      scheduleMenuAutoDelete(ctx.api, msgChatId, msgId);
    }

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageText(formatReleasePickPrompt(locale, safePage, totalPages), {
        parse_mode: "Markdown",
        reply_markup: createReleasePickKeyboard(user, locale, safePage),
      })
      .catch(() => {});
  });

  // Release Confirmation Prompt callback listener
  feature.callbackQuery(/^pkmn:rel:ask:(\d+):(\d+):(party|box|list|direct):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const pokemonId = Number(ctx.match[1]);
    const currentIndex = Number(ctx.match[2]);
    const viewMode = ctx.match[3] as ReleaseOrigin;
    const targetUserId = ctx.match[4]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourPartyBoth"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user) return;

    if (user.pokemons.length <= 1) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.cannotReleaseOnlyAlert"),
        show_alert: true,
      });
      return;
    }

    const targetPokemon = user.pokemons.find((p) => p.id === pokemonId);
    if (!targetPokemon) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notInCollectionAlert"),
        show_alert: true,
      });
      return;
    }

    const caption = formatReleaseConfirmationPrompt(targetPokemon, locale);
    const reply_markup = createReleaseConfirmKeyboard(
      pokemonId,
      currentIndex,
      viewMode,
      targetUserId,
      locale,
    );

    const msgChatId = ctx.callbackQuery.message?.chat.id;
    const msgId = ctx.callbackQuery.message?.message_id;
    if (
      (viewMode === "list" || viewMode === "direct") &&
      msgChatId !== undefined &&
      msgId !== undefined
    ) {
      scheduleMenuAutoDelete(ctx.api, msgChatId, msgId);
    }

    await ctx.answerCallbackQuery();
    if (viewMode === "list" || viewMode === "direct") {
      await ctx.editMessageText(caption, { parse_mode: "Markdown", reply_markup }).catch(() => {});
    } else {
      await ctx
        .editMessageCaption({ caption, parse_mode: "Markdown", reply_markup })
        .catch(() => {});
    }
  });

  // Execute Release and Grant Pokéball Rewards callback listener
  feature.callbackQuery(/^pkmn:rel:do:(\d+):(\d+):(party|box|list|direct):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const pokemonId = Number(ctx.match[1]);
    const currentIndex = Number(ctx.match[2]);
    const viewMode = ctx.match[3] as ReleaseOrigin;
    const targetUserId = ctx.match[4]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourParty"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.id === null) return;

    if (user.pokemons.length <= 1) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.cannotReleaseOnlyShortAlert"),
        show_alert: true,
      });
      return;
    }

    const targetPokemon = user.pokemons.find((p) => p.id === pokemonId);
    if (!targetPokemon) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.alreadyReleasedAlert"),
        show_alert: true,
      });
      return;
    }

    const deleted = await effectiveDeps.pokemonDataSource.deletePokemon(pokemonId, user.id);
    if (!deleted) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.alreadyReleasedAlert"),
        show_alert: true,
      });
      return;
    }

    const reward = getReleaseReward(targetPokemon, locale);
    await effectiveDeps.userDataSource.addBalls(ctx.from!.id, {
      pokeballs: reward.pokeballs,
      greatballs: reward.greatballs,
    });

    const pName =
      targetPokemon.nickname ??
      targetPokemon.name.charAt(0).toUpperCase() + targetPokemon.name.slice(1);

    await ctx.answerCallbackQuery({
      text: t(locale, "pokemon.releasedAlert", { name: pName, rewardText: reward.text }),
      show_alert: true,
    });

    const refreshed = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!refreshed || refreshed.pokemons.length === 0) return;

    if (viewMode === "list" || viewMode === "direct") {
      const msgChatId = ctx.callbackQuery.message?.chat.id;
      const msgId = ctx.callbackQuery.message?.message_id;
      if (viewMode === "direct" || refreshed.pokemons.length <= 1) {
        if (msgChatId !== undefined && msgId !== undefined) {
          clearMenuAutoDelete(msgChatId, msgId);
        }
        await ctx
          .editMessageText(
            t(locale, "pokemon.releasedEditMsg", {
              name: escapeMarkdown(pName),
              rewardText: reward.text,
            }),
            { parse_mode: "Markdown", reply_markup: new InlineKeyboard() },
          )
          .catch(() => {});
      } else {
        const totalPages = Math.max(1, Math.ceil(refreshed.pokemons.length / RELEASE_PAGE_SIZE));
        const safePage = Math.max(0, Math.min(currentIndex, totalPages - 1));
        if (msgChatId !== undefined && msgId !== undefined) {
          scheduleMenuAutoDelete(ctx.api, msgChatId, msgId);
        }
        await ctx
          .editMessageText(formatReleasePickPrompt(locale, safePage, totalPages), {
            parse_mode: "Markdown",
            reply_markup: createReleasePickKeyboard(refreshed, locale, safePage),
          })
          .catch(() => {});
      }
      return;
    }

    const list =
      viewMode === "party"
        ? refreshed.party.length > 0
          ? refreshed.party
          : refreshed.box
        : refreshed.box.length > 0
          ? refreshed.box
          : refreshed.party;
    const targetMode =
      viewMode === "party"
        ? refreshed.party.length > 0
          ? "party"
          : "box"
        : refreshed.box.length > 0
          ? "box"
          : "party";

    const safeIndex = ((currentIndex % list.length) + list.length) % list.length;
    const currentPokemon = list[safeIndex]!;
    const spriteUrl = getPokemonFrontSprite(currentPokemon);
    const caption = formatPokemonCarouselCard(
      currentPokemon,
      refreshed,
      safeIndex,
      list.length,
      targetMode,
      locale,
    );
    const reply_markup = createPokemonCarouselKeyboard(
      refreshed,
      safeIndex,
      targetMode,
      undefined,
      undefined,
      locale,
    );

    await ctx
      .editMessageMedia(InputMediaBuilder.photo(spriteUrl, { caption, parse_mode: "Markdown" }), {
        reply_markup,
      })
      .catch(() => {});
  });

  // Carousel Roster Overview callback listener
  feature.callbackQuery(/^pkmn:roster:(\d+):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const currentIndex = Number(ctx.match[1]);
    const targetUserId = ctx.match[2]!;
    const callerId = String(ctx.from?.id);

    if (callerId !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "pokemon.notYourPartyPokemons"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.pokemons.length === 0) return;

    const rosterCaption = formatPartyRosterText(user, locale);
    const reply_markup = createPartyRosterKeyboard(user, currentIndex, locale);

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageCaption({
        caption: rosterCaption,
        parse_mode: "Markdown",
        reply_markup,
      })
      .catch(() => {});
  });

  // No-op callback listener (e.g. for page indicator buttons)
  feature.callbackQuery("pkmn:noop", async (ctx) => {
    await ctx.answerCallbackQuery();
  });

  // Mount conversations
  feature.use(
    createConversation<AppContext, AppContext>(
      (conv, ctx) => pokemonSummaryConversation(conv, ctx, effectiveDeps),
      { id: "pokemonSummary", parallel: true },
    ),
  );
  feature.use(
    createConversation<AppContext, AppContext>(
      (conv, ctx) => generatePokemonConversation(conv, ctx, effectiveDeps),
      { id: "generatePokemon", parallel: true },
    ),
  );
  feature.use(
    createConversation<AppContext, AppContext>(
      (conv, ctx) => tradeConversation(conv, ctx, effectiveDeps),
      { id: "trade", parallel: true },
    ),
  );
  feature.use(
    createConversation<AppContext, AppContext>(
      (conv, ctx) => nicknameConversation(conv, ctx, effectiveDeps),
      { id: "nickname", parallel: true },
    ),
  );

  // Fallback catch listener for expired or orphaned encounters
  feature.callbackQuery(/^catch(:.+)?$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    await ctx.answerCallbackQuery({
      text: t(locale, "pokemon.catchExpiredAlert"),
      show_alert: true,
    });
    await ctx.editMessageReplyMarkup({ reply_markup: new InlineKeyboard() }).catch(() => {});
  });

  // Fallback trade listener for expired or orphaned trade invites/confirmations,
  // and for buttons pressed by a trainer who is not the one being asked
  feature.callbackQuery(/^trade-(accept|confirm|reject):.+$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const tradeIsRunning = "trade" in ctx.conversation.active();
    await ctx.answerCallbackQuery({
      text: t(locale, "pokemon.tradeExpiredAlert"),
      show_alert: true,
    });
    // Keep the live trade buttons usable when the click came from the wrong trainer
    if (!tradeIsRunning) {
      await ctx.editMessageReplyMarkup({ reply_markup: new InlineKeyboard() }).catch(() => {});
    }
  });

  // Mount /pokemons interactive carousel command
  registerFeatureCommand(commandGroup, "MY_POKEMONS", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;
    const locale = resolveLocale(ctx);

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(userId);
    if (!user) {
      await ctx.reply(t(locale, "pokemon.notRegisteredJourney"));
      return;
    }

    if (user.pokemons.length === 0) {
      await ctx.reply(t(locale, "pokemon.noPokemonsYetGenerate"));
      return;
    }

    const party = user.party.length > 0 ? user.party : user.pokemons;
    // Start carousel at active buddy or first pokemon in party
    const buddyIndex =
      user.buddyPokemonId !== null && user.buddyPokemonId !== undefined
        ? party.findIndex((p) => p.id === user.buddyPokemonId)
        : -1;
    const initialIndex = buddyIndex !== -1 ? buddyIndex : 0;
    const currentPokemon = party[initialIndex]!;

    const spriteUrl = getPokemonFrontSprite(currentPokemon);
    const caption = formatPokemonCarouselCard(
      currentPokemon,
      user,
      initialIndex,
      party.length,
      "party",
      locale,
    );
    const reply_markup = createPokemonCarouselKeyboard(
      user,
      initialIndex,
      "party",
      undefined,
      undefined,
      locale,
    );

    await ctx.replyWithPhoto(spriteUrl, {
      caption,
      parse_mode: "Markdown",
      reply_markup,
    });
  });

  // Mount /box PC Storage Box command (supports optional type/shiny/name filters)
  registerFeatureCommand(commandGroup, "BOX", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;
    const locale = resolveLocale(ctx);

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(userId);
    if (!user) {
      await ctx.reply(t(locale, "pokemon.notRegisteredJourney"));
      return;
    }

    if (user.box.length === 0) {
      await ctx.reply(t(locale, "pokemon.boxEmptyMsg"), { parse_mode: "Markdown" });
      return;
    }

    const filter = parseBoxFilterArgs(ctx.message?.text ?? "");
    const view = buildBoxView(user, filter, 0, locale);
    if (!view) {
      const filterLabel = formatBoxFilterSummary(filter, locale);
      await ctx.reply(
        t(locale, "pokemon.boxNoFilterMatchMsg", {
          filterLabel: filterLabel || t(locale, "common.none"),
        }),
        {
          parse_mode: "Markdown",
          reply_markup: hasActiveBoxFilter(filter)
            ? new InlineKeyboard().text(
                t(locale, "pokemon.btnResetFilters"),
                `pkmn:b:clr:${userId}`,
              )
            : new InlineKeyboard(),
        },
      );
      return;
    }

    await ctx.replyWithPhoto(view.spriteUrl, {
      caption: view.caption,
      parse_mode: "Markdown",
      reply_markup: view.reply_markup,
    });
  });

  // Mount /release command (supports `/release` picker and `/release batch [filters]`)
  registerFeatureCommand(commandGroup, "RELEASE", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;
    const locale = resolveLocale(ctx);

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(userId);
    if (!user) {
      await ctx.reply(t(locale, "pokemon.notRegisteredJourney"));
      return;
    }

    if (user.pokemons.length <= 1) {
      await ctx.reply(t(locale, "pokemon.cannotReleaseOnlyMsg"), { parse_mode: "Markdown" });
      return;
    }

    const tokens = (ctx.message?.text ?? "").trim().split(/\s+/).slice(1);
    const firstToken = tokens[0]?.toLowerCase();
    if (firstToken === "batch" || firstToken === "lote") {
      if (user.box.length === 0) {
        await ctx.reply(t(locale, "pokemon.batchBoxEmptyMsg"), {
          parse_mode: "Markdown",
        });
        return;
      }

      const filter = parseBoxFilterTokens(tokens.slice(1));
      const plan = buildBatchReleasePlan(user, filter, false);
      if (plan.releasable.length === 0 && plan.skippedShinies.length === 0) {
        await ctx.reply(t(locale, "pokemon.batchNoMatchMsg"), { parse_mode: "Markdown" });
        return;
      }

      const previewText = formatBatchReleasePreview(plan, filter, false, locale);
      const reply_markup = createBatchReleaseKeyboard(plan, filter, false, String(userId), locale);
      await ctx.reply(previewText, { parse_mode: "Markdown", reply_markup });
      return;
    }

    const query = tokens.join(" ").trim();
    if (query) {
      const targetPokemon = findReleaseCandidate(user.pokemons, query, user.buddyPokemonId);
      if (!targetPokemon || targetPokemon.id === null) {
        await ctx.reply(
          `❌ Could not find *${escapeMarkdown(query)}* in your collection. Use /release to browse your Pokémon.`,
          { parse_mode: "Markdown" },
        );
        return;
      }

      const caption = formatReleaseConfirmationPrompt(targetPokemon, locale);
      const reply_markup = createReleaseConfirmKeyboard(
        targetPokemon.id,
        0,
        "direct",
        String(userId),
        locale,
      );
      const sent = await ctx.reply(caption, { parse_mode: "Markdown", reply_markup });
      scheduleMenuAutoDelete(ctx.api, sent.chat.id, sent.message_id);
      return;
    }

    const totalPages = Math.max(1, Math.ceil(user.pokemons.length / RELEASE_PAGE_SIZE));
    const caption = formatReleasePickPrompt(locale, 0, totalPages);
    const reply_markup = createReleasePickKeyboard(user, locale, 0);

    const sent = await ctx.reply(caption, {
      parse_mode: "Markdown",
      reply_markup,
    });
    scheduleMenuAutoDelete(ctx.api, sent.chat.id, sent.message_id);
  });

  // Mount stateless /evolve (/evolucionar) command (group chats only)
  registerFeatureCommand(commandGroup, "EVOLVE", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;

    if (!isGroupChat(ctx)) {
      await ctx.reply(
        "🧬 *Evolution is only available in group chats!*\nUse /evolve inside a group to evolve your Pokémon.",
        { parse_mode: "Markdown" },
      );
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(userId);
    if (!user) {
      await ctx.reply("You are not registered! Use /start or /register to begin your journey.");
      return;
    }

    const group = await resolveGroup(ctx);
    const evolveCap = group?.evolveCap ?? EVOLVE_CAP;

    const query = (ctx.message?.text ?? "").trim().split(/\s+/).slice(1).join(" ").trim();
    if (query) {
      if (evolveInFlight.has(userId)) {
        await ctx.reply("⏳ An evolution is already in progress for you. Please wait a moment.");
        return;
      }

      const pokemon = findEvolveCandidate(user.pokemons, query, evolveCap);
      if (!pokemon) {
        await ctx.reply(
          `❌ You don't have *${escapeMarkdown(query)}* in your collection. Use /evolve to see eligible Pokémon.`,
          { parse_mode: "Markdown" },
        );
        return;
      }
      if (pokemon.timesCaught < evolveCap) {
        await ctx.reply(
          `❌ *${escapeMarkdown(pokemon.name)}* has ${pokemon.timesCaught}/${evolveCap} catches — you need ${evolveCap - pokemon.timesCaught} more to evolve it.`,
          { parse_mode: "Markdown" },
        );
        return;
      }

      evolveInFlight.add(userId);
      try {
        const outcome = await executeEvolution(user, pokemon, evolveCap);
        if (!outcome.evolved) {
          await ctx.reply(`ℹ️ *${escapeMarkdown(pokemon.name)}* can't evolve any further.`, {
            parse_mode: "Markdown",
          });
          return;
        }
        await ctx.reply(formatEvolveSuccessMessage(user, pokemon, outcome.result), {
          parse_mode: "Markdown",
        });
      } finally {
        evolveInFlight.delete(userId);
      }
      return;
    }

    const eligible = getEvolvablePokemons(user, evolveCap);
    if (eligible.length === 0) {
      await ctx.reply(formatNoEvolvableMessage(user, evolveCap), { parse_mode: "Markdown" });
      return;
    }

    const sent = await ctx.reply(formatEvolveMenuMessage(user, eligible, 0, undefined, evolveCap), {
      parse_mode: "Markdown",
      reply_markup: createEvolvePickKeyboard(eligible, 0, userId),
    });
    scheduleMenuAutoDelete(ctx.api, sent.chat.id, sent.message_id);
  });

  // Stateless /evolve callbacks
  feature.callbackQuery(/^pkmn:evolve:page:(\d+):(\d+)$/, async (ctx) => {
    const page = Number(ctx.match[1]);
    const callerId = Number(ctx.match[2]);
    if (!ctx.from) return;

    if (!isGroupChat(ctx)) {
      await ctx.answerCallbackQuery({
        text: "🧬 Evolution is only available in group chats!",
        show_alert: true,
      });
      return;
    }

    if (ctx.from.id !== callerId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This evolution menu belongs to another trainer! Use /evolve to open your own.",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(callerId);
    if (!user) return;
    const evolveCap = (await resolveGroup(ctx))?.evolveCap ?? EVOLVE_CAP;
    const eligible = getEvolvablePokemons(user, evolveCap);
    const msgChatId = ctx.callbackQuery.message?.chat.id;
    const msgId = ctx.callbackQuery.message?.message_id;

    if (eligible.length === 0) {
      if (msgChatId !== undefined && msgId !== undefined) {
        clearMenuAutoDelete(msgChatId, msgId);
      }
      await ctx.answerCallbackQuery();
      await ctx
        .editMessageText(formatNoEvolvableMessage(user, evolveCap), {
          parse_mode: "Markdown",
          reply_markup: new InlineKeyboard(),
        })
        .catch(() => {});
      return;
    }

    const totalPages = Math.max(1, Math.ceil(eligible.length / EVOLVE_PAGE_SIZE));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    if (msgChatId !== undefined && msgId !== undefined) {
      scheduleMenuAutoDelete(ctx.api, msgChatId, msgId);
    }

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageText(formatEvolveMenuMessage(user, eligible, safePage, undefined, evolveCap), {
        parse_mode: "Markdown",
        reply_markup: createEvolvePickKeyboard(eligible, safePage, callerId),
      })
      .catch(() => {});
  });

  feature.callbackQuery(/^pkmn:evolve:go:(\d+):(\d+):(\d+)$/, async (ctx) => {
    const pokemonId = Number(ctx.match[1]);
    const page = Number(ctx.match[2]);
    const callerId = Number(ctx.match[3]);
    if (!ctx.from) return;

    if (!isGroupChat(ctx)) {
      await ctx.answerCallbackQuery({
        text: "🧬 Evolution is only available in group chats!",
        show_alert: true,
      });
      return;
    }

    if (ctx.from.id !== callerId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This evolution menu belongs to another trainer! Use /evolve to open your own.",
        show_alert: true,
      });
      return;
    }

    if (evolveInFlight.has(callerId)) {
      await ctx.answerCallbackQuery({
        text: "⏳ Evolution already in progress...",
        show_alert: false,
      });
      return;
    }

    evolveInFlight.add(callerId);
    try {
      const user = await effectiveDeps.userDataSource.findUserByTelegramId(callerId);
      if (!user) return;
      const evolveCap = (await resolveGroup(ctx))?.evolveCap ?? EVOLVE_CAP;

      const pokemon = user.pokemons.find((p) => p.id === pokemonId);
      if (!pokemon || pokemon.timesCaught < evolveCap) {
        await ctx.answerCallbackQuery({
          text: "This Pokémon is no longer eligible to evolve.",
          show_alert: true,
        });
        return;
      }

      const outcome = await executeEvolution(user, pokemon, evolveCap);
      if (!outcome.evolved) {
        await ctx.answerCallbackQuery({
          text: `${pokemon.name} can't evolve anymore!`,
          show_alert: true,
        });
        return;
      }

      const evolvedCap = outcome.result.name.charAt(0).toUpperCase() + outcome.result.name.slice(1);
      await ctx.answerCallbackQuery({ text: `🧬 Evolved into ${evolvedCap}!` });

      const refreshed = (await effectiveDeps.userDataSource.findUserByTelegramId(callerId)) ?? user;
      const remaining = getEvolvablePokemons(refreshed, evolveCap);
      const msgChatId = ctx.callbackQuery.message?.chat.id;
      const msgId = ctx.callbackQuery.message?.message_id;

      if (remaining.length === 0) {
        if (msgChatId !== undefined && msgId !== undefined) {
          clearMenuAutoDelete(msgChatId, msgId);
        }
        await ctx
          .editMessageText(formatEvolveSuccessMessage(refreshed, pokemon, outcome.result), {
            parse_mode: "Markdown",
            reply_markup: new InlineKeyboard(),
          })
          .catch(() => {});
        return;
      }

      const totalPages = Math.max(1, Math.ceil(remaining.length / EVOLVE_PAGE_SIZE));
      const safePage = Math.max(0, Math.min(page, totalPages - 1));
      if (msgChatId !== undefined && msgId !== undefined) {
        scheduleMenuAutoDelete(ctx.api, msgChatId, msgId);
      }

      const fromCap = pokemon.name.charAt(0).toUpperCase() + pokemon.name.slice(1);
      await ctx
        .editMessageText(
          formatEvolveMenuMessage(
            refreshed,
            remaining,
            safePage,
            `✅ *${escapeMarkdown(fromCap)}* evolved into *${escapeMarkdown(evolvedCap)}*!`,
            evolveCap,
          ),
          {
            parse_mode: "Markdown",
            reply_markup: createEvolvePickKeyboard(remaining, safePage, callerId),
          },
        )
        .catch(() => {});
    } finally {
      evolveInFlight.delete(callerId);
    }
  });

  feature.callbackQuery(/^pkmn:evolve:close:(\d+)$/, async (ctx) => {
    const callerId = Number(ctx.match[1]);
    if (!ctx.from) return;

    if (ctx.from.id !== callerId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This evolution menu belongs to another trainer!",
        show_alert: true,
      });
      return;
    }

    const msgChatId = ctx.callbackQuery.message?.chat.id;
    const msgId = ctx.callbackQuery.message?.message_id;
    if (msgChatId !== undefined && msgId !== undefined) {
      clearMenuAutoDelete(msgChatId, msgId);
    }

    await ctx.answerCallbackQuery({ text: "Closed." });
    if (msgChatId !== undefined && msgId !== undefined) {
      await ctx.api.deleteMessage(msgChatId, msgId).catch(async () => {
        await ctx
          .editMessageText("🧬 Evolution menu closed.", { reply_markup: new InlineKeyboard() })
          .catch(() => {});
      });
    }
  });

  // Mount stateless /shiny (/brillante) command (group chats only)
  registerFeatureCommand(commandGroup, "SHINY", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;

    if (!isGroupChat(ctx)) {
      await ctx.reply(
        "✨ *Shiny unlocking is only available in group chats!*\nUse /shiny inside a group to make a Pokémon Shiny.",
        { parse_mode: "Markdown" },
      );
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(userId);
    if (!user) {
      await ctx.reply("You are not registered! Use /start or /register to begin your journey.");
      return;
    }

    const shinyCap = (await resolveGroup(ctx))?.shinyCap ?? SHINY_CAP;

    const query = (ctx.message?.text ?? "").trim().split(/\s+/).slice(1).join(" ").trim();
    if (query) {
      if (shinyInFlight.has(userId)) {
        await ctx.reply("⏳ A shiny transformation is already in progress for you. Please wait.");
        return;
      }

      const pokemon = findShinyCandidate(user.pokemons, query, shinyCap);
      if (!pokemon) {
        await ctx.reply(
          `❌ You don't have *${escapeMarkdown(query)}* in your collection. Use /shiny to see eligible Pokémon.`,
          { parse_mode: "Markdown" },
        );
        return;
      }
      if (pokemon.isShiny) {
        await ctx.reply(`✨ *${escapeMarkdown(pokemon.name)}* is already Shiny!`, {
          parse_mode: "Markdown",
        });
        return;
      }
      if (pokemon.timesCaught < shinyCap) {
        await ctx.reply(
          `❌ *${escapeMarkdown(pokemon.name)}* has ${pokemon.timesCaught}/${shinyCap} catches — you need ${shinyCap - pokemon.timesCaught} more to unlock Shiny.`,
          { parse_mode: "Markdown" },
        );
        return;
      }

      shinyInFlight.add(userId);
      try {
        await executeShinyUnlock(pokemon, shinyCap);
        await ctx.reply(formatShinySuccessMessage(user, pokemon), { parse_mode: "Markdown" });
      } finally {
        shinyInFlight.delete(userId);
      }
      return;
    }

    const eligible = getShinyEligiblePokemons(user, shinyCap);
    if (eligible.length === 0) {
      await ctx.reply(formatNoShinyEligibleMessage(user, shinyCap), { parse_mode: "Markdown" });
      return;
    }

    const sent = await ctx.reply(formatShinyMenuMessage(user, eligible, 0, undefined, shinyCap), {
      parse_mode: "Markdown",
      reply_markup: createShinyPickKeyboard(eligible, 0, userId),
    });
    scheduleMenuAutoDelete(ctx.api, sent.chat.id, sent.message_id);
  });

  // Stateless /shiny callbacks
  feature.callbackQuery(/^pkmn:shiny:page:(\d+):(\d+)$/, async (ctx) => {
    const page = Number(ctx.match[1]);
    const callerId = Number(ctx.match[2]);
    if (!ctx.from) return;

    if (!isGroupChat(ctx)) {
      await ctx.answerCallbackQuery({
        text: "✨ Shiny unlocking is only available in group chats!",
        show_alert: true,
      });
      return;
    }

    if (ctx.from.id !== callerId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This shiny menu belongs to another trainer! Use /shiny to open your own.",
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(callerId);
    if (!user) return;
    const shinyCap = (await resolveGroup(ctx))?.shinyCap ?? SHINY_CAP;
    const eligible = getShinyEligiblePokemons(user, shinyCap);
    const msgChatId = ctx.callbackQuery.message?.chat.id;
    const msgId = ctx.callbackQuery.message?.message_id;

    if (eligible.length === 0) {
      if (msgChatId !== undefined && msgId !== undefined) {
        clearMenuAutoDelete(msgChatId, msgId);
      }
      await ctx.answerCallbackQuery();
      await ctx
        .editMessageText(formatNoShinyEligibleMessage(user, shinyCap), {
          parse_mode: "Markdown",
          reply_markup: new InlineKeyboard(),
        })
        .catch(() => {});
      return;
    }

    const totalPages = Math.max(1, Math.ceil(eligible.length / SHINY_PAGE_SIZE));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    if (msgChatId !== undefined && msgId !== undefined) {
      scheduleMenuAutoDelete(ctx.api, msgChatId, msgId);
    }

    await ctx.answerCallbackQuery();
    await ctx
      .editMessageText(formatShinyMenuMessage(user, eligible, safePage, undefined, shinyCap), {
        parse_mode: "Markdown",
        reply_markup: createShinyPickKeyboard(eligible, safePage, callerId),
      })
      .catch(() => {});
  });

  feature.callbackQuery(/^pkmn:shiny:go:(\d+):(\d+):(\d+)$/, async (ctx) => {
    const pokemonId = Number(ctx.match[1]);
    const page = Number(ctx.match[2]);
    const callerId = Number(ctx.match[3]);
    if (!ctx.from) return;

    if (!isGroupChat(ctx)) {
      await ctx.answerCallbackQuery({
        text: "✨ Shiny unlocking is only available in group chats!",
        show_alert: true,
      });
      return;
    }

    if (ctx.from.id !== callerId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This shiny menu belongs to another trainer! Use /shiny to open your own.",
        show_alert: true,
      });
      return;
    }

    if (shinyInFlight.has(callerId)) {
      await ctx.answerCallbackQuery({
        text: "⏳ Shiny unlock already in progress...",
        show_alert: false,
      });
      return;
    }

    shinyInFlight.add(callerId);
    try {
      const user = await effectiveDeps.userDataSource.findUserByTelegramId(callerId);
      if (!user) return;
      const shinyCap = (await resolveGroup(ctx))?.shinyCap ?? SHINY_CAP;

      const pokemon = user.pokemons.find((p) => p.id === pokemonId);
      if (!pokemon || pokemon.isShiny || pokemon.timesCaught < shinyCap) {
        await ctx.answerCallbackQuery({
          text: "This Pokémon is no longer eligible to turn Shiny.",
          show_alert: true,
        });
        return;
      }

      await executeShinyUnlock(pokemon, shinyCap);
      const capName = pokemon.name.charAt(0).toUpperCase() + pokemon.name.slice(1);
      await ctx.answerCallbackQuery({ text: `✨ ${capName} is now Shiny!` });

      const refreshed = (await effectiveDeps.userDataSource.findUserByTelegramId(callerId)) ?? user;
      const remaining = getShinyEligiblePokemons(refreshed, shinyCap);
      const msgChatId = ctx.callbackQuery.message?.chat.id;
      const msgId = ctx.callbackQuery.message?.message_id;

      if (remaining.length === 0) {
        if (msgChatId !== undefined && msgId !== undefined) {
          clearMenuAutoDelete(msgChatId, msgId);
        }
        await ctx
          .editMessageText(formatShinySuccessMessage(refreshed, pokemon), {
            parse_mode: "Markdown",
            reply_markup: new InlineKeyboard(),
          })
          .catch(() => {});
        return;
      }

      const totalPages = Math.max(1, Math.ceil(remaining.length / SHINY_PAGE_SIZE));
      const safePage = Math.max(0, Math.min(page, totalPages - 1));
      if (msgChatId !== undefined && msgId !== undefined) {
        scheduleMenuAutoDelete(ctx.api, msgChatId, msgId);
      }

      await ctx
        .editMessageText(
          formatShinyMenuMessage(
            refreshed,
            remaining,
            safePage,
            `✨ *${escapeMarkdown(capName)}* is now Shiny!`,
            shinyCap,
          ),
          {
            parse_mode: "Markdown",
            reply_markup: createShinyPickKeyboard(remaining, safePage, callerId),
          },
        )
        .catch(() => {});
    } finally {
      shinyInFlight.delete(callerId);
    }
  });

  feature.callbackQuery(/^pkmn:shiny:close:(\d+)$/, async (ctx) => {
    const callerId = Number(ctx.match[1]);
    if (!ctx.from) return;

    if (ctx.from.id !== callerId) {
      await ctx.answerCallbackQuery({
        text: "🚫 This shiny menu belongs to another trainer!",
        show_alert: true,
      });
      return;
    }

    const msgChatId = ctx.callbackQuery.message?.chat.id;
    const msgId = ctx.callbackQuery.message?.message_id;
    if (msgChatId !== undefined && msgId !== undefined) {
      clearMenuAutoDelete(msgChatId, msgId);
    }

    await ctx.answerCallbackQuery({ text: "Closed." });
    if (msgChatId !== undefined && msgId !== undefined) {
      await ctx.api.deleteMessage(msgChatId, msgId).catch(async () => {
        await ctx
          .editMessageText("✨ Shiny menu closed.", { reply_markup: new InlineKeyboard() })
          .catch(() => {});
      });
    }
  });

  // Mount conversation commands
  registerFeatureConversationCommand(commandGroup, "POKEMON_SUMMARY", "pokemonSummary");
  registerFeatureCommand(commandGroup, "POKEMON_GENERATE", async (ctx) => {
    const locale = resolveLocale(ctx);
    if (!isAllowedDeveloperUsername(ctx.from?.username, effectiveDeps.generateAllowedUsername)) {
      await ctx.reply(t(locale, "pokemon.generateRestricted"));
      return;
    }
    try {
      await exitActiveConversations(ctx, "generatePokemon");
      await ctx.conversation.enter("generatePokemon");
    } catch (error) {
      await displayCommandError(error as Error, ctx);
    }
  });
  registerFeatureCommand(commandGroup, "TRADE", async (ctx) => {
    const locale = resolveLocale(ctx);
    const group = await resolveGroup(ctx);
    if (group && !group.tradesEnabled) {
      await ctx.reply(t(locale, "settings.disabled.trades"), { parse_mode: "Markdown" });
      return;
    }
    try {
      await exitActiveConversations(ctx, "trade");
      await ctx.conversation.enter("trade");
    } catch (error) {
      await displayCommandError(error as Error, ctx);
    }
  });
  registerFeatureConversationCommand(commandGroup, "NICKNAME", "nickname");

  // Mount /spawns (/apariciones) group admin command
  registerFeatureCommand(commandGroup, "GROUP_SPAWNS", async (ctx) => {
    const locale = resolveLocale(ctx);

    if (!isGroupChat(ctx) || !ctx.chat) {
      await ctx.reply(t(locale, "pokemon.spawnsGroupOnly"));
      return;
    }

    if (!effectiveDeps.groupChatDataSource) {
      await ctx.reply(t(locale, "pokemon.spawnsNotConfigured"));
      return;
    }

    const chatId = BigInt(ctx.chat.id);
    const title = "title" in ctx.chat ? ctx.chat.title : undefined;
    const rawArg = (ctx.message?.text ?? "").trim().split(/\s+/)[1]?.toLowerCase() ?? "";

    if (!rawArg || rawArg === "status" || rawArg === "estado") {
      const group = await effectiveDeps.groupChatDataSource.upsertGroup(chatId, { title });
      const intervalHours = group.scheduledSpawnIntervalHours;
      const isPaused =
        group.scheduledSpawnsEnabled && group.consecutiveMissed >= GROUP_SCHEDULED_MAX_MISSED;
      const statusLabel = !group.scheduledSpawnsEnabled
        ? t(locale, "pokemon.spawnsDisabled")
        : isPaused
          ? t(locale, "pokemon.spawnsPaused")
          : t(locale, "pokemon.spawnsActive");

      await ctx.reply(
        t(locale, "pokemon.spawnsStatus", {
          statusLabel,
          hours: intervalHours,
          missed: group.consecutiveMissed,
          maxMissed: GROUP_SCHEDULED_MAX_MISSED,
        }),
        { parse_mode: "Markdown" },
      );
      return;
    }

    const enable = rawArg === "on" || rawArg === "activar";
    const disable = rawArg === "off" || rawArg === "desactivar";
    if (!enable && !disable) {
      await ctx.reply(t(locale, "pokemon.spawnsUsage"), {
        parse_mode: "Markdown",
      });
      return;
    }

    const userId = ctx.from?.id;
    if (!userId) return;

    const member = await ctx.api.getChatMember(ctx.chat.id, userId).catch(() => null);
    const isAdmin = member?.status === "administrator" || member?.status === "creator";
    if (!isAdmin) {
      await ctx.reply(t(locale, "pokemon.spawnsAdminOnly"));
      return;
    }

    await effectiveDeps.groupChatDataSource.upsertGroup(chatId, { title });
    await effectiveDeps.groupChatDataSource.setScheduledSpawnsEnabled(chatId, enable);
    effectiveDeps.groupSettingsService?.invalidate(chatId);
    lastGroupSyncAt.set(ctx.chat.id, Date.now());

    if (enable) {
      await ctx.reply(t(locale, "pokemon.spawnsEnabledMsg"), {
        parse_mode: "Markdown",
      });
    } else {
      await ctx.reply(t(locale, "pokemon.spawnsDisabledMsg"), {
        parse_mode: "Markdown",
      });
    }
  });

  // Mount /team (/equipo) Battle Team Presets command
  registerFeatureCommand(commandGroup, "TEAM", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;
    const locale = resolveLocale(ctx);

    if (!effectiveDeps.teamPresetDataSource) {
      await ctx.reply(t(locale, "team.notConfigured"));
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(userId);
    if (!user || user.id === null) {
      await ctx.reply(t(locale, "pokemon.notRegisteredJourney"));
      return;
    }

    const parsed = parseTeamCommand(ctx.message?.text ?? "", locale);
    const presets = await effectiveDeps.teamPresetDataSource.findByUserId(user.id);

    if (parsed.action === "error") {
      await ctx.reply(parsed.message, { parse_mode: "Markdown" });
      return;
    }

    if (parsed.action === "list") {
      await ctx.reply(formatTeamPresetsMessage(user, presets, undefined, locale), {
        parse_mode: "Markdown",
        reply_markup: createTeamPresetsKeyboard(presets, String(userId), locale),
      });
      return;
    }

    if (parsed.action === "save") {
      const party = user.party.length > 0 ? user.party : user.pokemons.slice(0, MAX_PKMN_PARTY);
      const pokemonIds = party.map((p) => p.id).filter((id): id is number => id !== null);
      if (pokemonIds.length === 0) {
        await ctx.reply(t(locale, "team.needOneInParty"));
        return;
      }

      const existing = presets.find((p) => p.name.toLowerCase() === parsed.name.toLowerCase());
      if (!existing && presets.length >= MAX_TEAM_PRESETS) {
        await ctx.reply(t(locale, "team.maxReached", { max: MAX_TEAM_PRESETS }));
        return;
      }

      const format = parsed.format ?? (pokemonIds.length <= 3 ? "3v3" : "6v6");
      const saved = await effectiveDeps.teamPresetDataSource.savePreset({
        userId: user.id,
        name: existing ? existing.name : parsed.name,
        format,
        pokemonIds,
      });
      const updatedPresets = await effectiveDeps.teamPresetDataSource.findByUserId(user.id);
      await ctx.reply(
        formatTeamPresetsMessage(
          user,
          updatedPresets,
          t(locale, "team.savedStatus", {
            name: escapeMarkdown(saved.name),
            format: saved.format,
          }),
          locale,
        ),
        {
          parse_mode: "Markdown",
          reply_markup: createTeamPresetsKeyboard(updatedPresets, String(userId), locale),
        },
      );
      return;
    }

    if (parsed.action === "load") {
      const target = resolvePresetTarget(presets, parsed.target);
      if (!target) {
        await ctx.reply(t(locale, "team.notFound"), {
          parse_mode: "Markdown",
        });
        return;
      }

      const activatedIds = await effectiveDeps.pokemonDataSource.applyPartyPreset(
        user.id,
        target.pokemonIds,
      );
      if (activatedIds.length === 0) {
        await ctx.reply(t(locale, "team.noneInCollection"));
        return;
      }

      const refreshedUser =
        (await effectiveDeps.userDataSource.findUserByTelegramId(userId)) ?? user;
      await ctx.reply(
        formatTeamPresetsMessage(
          refreshedUser,
          presets,
          t(locale, "team.loadedStatus", {
            name: escapeMarkdown(target.name),
            count: activatedIds.length,
          }),
          locale,
        ),
        {
          parse_mode: "Markdown",
          reply_markup: createTeamPresetsKeyboard(presets, String(userId), locale),
        },
      );
      return;
    }

    if (parsed.action === "rename") {
      const target = resolvePresetTarget(presets, parsed.target);
      if (!target || target.id === null) {
        await ctx.reply(t(locale, "team.notFound"), {
          parse_mode: "Markdown",
        });
        return;
      }

      const conflict = presets.find(
        (p) => p.id !== target.id && p.name.toLowerCase() === parsed.newName.toLowerCase(),
      );
      if (conflict) {
        await ctx.reply(t(locale, "team.nameConflict"));
        return;
      }

      const renamed = await effectiveDeps.teamPresetDataSource.renamePreset(
        target.id,
        user.id,
        parsed.newName,
      );
      const updatedPresets = await effectiveDeps.teamPresetDataSource.findByUserId(user.id);
      await ctx.reply(
        formatTeamPresetsMessage(
          user,
          updatedPresets,
          renamed
            ? t(locale, "team.renamedStatus", { name: escapeMarkdown(renamed.name) })
            : t(locale, "team.renameFailed"),
          locale,
        ),
        {
          parse_mode: "Markdown",
          reply_markup: createTeamPresetsKeyboard(updatedPresets, String(userId), locale),
        },
      );
      return;
    }

    if (parsed.action === "delete") {
      const target = resolvePresetTarget(presets, parsed.target);
      if (!target || target.id === null) {
        await ctx.reply(t(locale, "team.notFound"), {
          parse_mode: "Markdown",
        });
        return;
      }

      await effectiveDeps.teamPresetDataSource.deletePreset(target.id, user.id);
      const updatedPresets = await effectiveDeps.teamPresetDataSource.findByUserId(user.id);
      await ctx.reply(
        formatTeamPresetsMessage(
          user,
          updatedPresets,
          t(locale, "team.deletedStatus", { name: escapeMarkdown(target.name) }),
          locale,
        ),
        {
          parse_mode: "Markdown",
          reply_markup: createTeamPresetsKeyboard(updatedPresets, String(userId), locale),
        },
      );
    }
  });

  // Inline callbacks for /team preset Load & Delete
  feature.callbackQuery(/^pkmn:team:(load|del):(\d+):(\d+)$/, async (ctx) => {
    const locale = resolveLocale(ctx);
    const action = ctx.match[1] as "load" | "del";
    const presetId = Number(ctx.match[2]);
    const targetUserId = ctx.match[3]!;
    if (String(ctx.from?.id) !== targetUserId) {
      await ctx.answerCallbackQuery({
        text: t(locale, "team.notYoursAlert"),
        show_alert: true,
      });
      return;
    }

    if (!effectiveDeps.teamPresetDataSource) {
      await ctx.answerCallbackQuery({
        text: t(locale, "team.unavailableAlert"),
        show_alert: true,
      });
      return;
    }

    const user = await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id);
    if (!user || user.id === null) return;

    const preset = await effectiveDeps.teamPresetDataSource.findById(presetId, user.id);
    if (!preset) {
      await ctx.answerCallbackQuery({ text: t(locale, "team.notFoundAlert"), show_alert: true });
      return;
    }

    if (action === "load") {
      const activatedIds = await effectiveDeps.pokemonDataSource.applyPartyPreset(
        user.id,
        preset.pokemonIds,
      );
      if (activatedIds.length === 0) {
        await ctx.answerCallbackQuery({
          text: t(locale, "team.noValidLeftAlert"),
          show_alert: true,
        });
        return;
      }
      const refreshedUser =
        (await effectiveDeps.userDataSource.findUserByTelegramId(ctx.from!.id)) ?? user;
      const presets = await effectiveDeps.teamPresetDataSource.findByUserId(user.id);
      await ctx.answerCallbackQuery({ text: t(locale, "team.loadedAlert", { name: preset.name }) });
      await ctx
        .editMessageText(
          formatTeamPresetsMessage(
            refreshedUser,
            presets,
            t(locale, "team.loadedStatus", {
              name: escapeMarkdown(preset.name),
              count: activatedIds.length,
            }),
            locale,
          ),
          {
            parse_mode: "Markdown",
            reply_markup: createTeamPresetsKeyboard(presets, targetUserId, locale),
          },
        )
        .catch(() => {});
      return;
    }

    await effectiveDeps.teamPresetDataSource.deletePreset(presetId, user.id);
    const updatedPresets = await effectiveDeps.teamPresetDataSource.findByUserId(user.id);
    await ctx.answerCallbackQuery({ text: t(locale, "team.deletedAlert", { name: preset.name }) });
    await ctx
      .editMessageText(
        formatTeamPresetsMessage(
          user,
          updatedPresets,
          t(locale, "team.deletedStatus", { name: escapeMarkdown(preset.name) }),
          locale,
        ),
        {
          parse_mode: "Markdown",
          reply_markup: createTeamPresetsKeyboard(updatedPresets, targetUserId, locale),
        },
      )
      .catch(() => {});
  });

  feature.use(commandGroup.middleware());
  return feature;
}
