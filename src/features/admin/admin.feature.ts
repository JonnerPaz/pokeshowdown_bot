import { Composer, InlineKeyboard } from "grammy";
import { CommandGroup } from "@grammyjs/commands";

import { MAX_PKMN_PARTY } from "../../domain/data/constants.js";
import type { GroupChatDataSource } from "../../domain/datasource/groupChat.datasource.js";
import type { PokemonDataSource } from "../../domain/datasource/pokemon.datasource.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import { getAdminCommands } from "../../presentation/controllers/commands.js";
import type { AppContext } from "../../presentation/data/types.js";
import type { MetricsService } from "../../presentation/services/metrics.service.js";
import type { PokeApiService } from "../../presentation/services/pokeapi.service.js";
import type { ArenaService } from "../arena/arena.service.js";
import { registerFeatureCommand } from "../common/commandHelper.js";
import { displayCommandError } from "../common/errorHandler.js";
import { escapeMarkdown, isAllowedDeveloperUsername } from "../common/stringHelper.js";
import type { GroupEncounterService } from "../pokemon/groupEncounter.service.js";
import {
  buildBallDelta,
  formatAdminStatsCard,
  formatBallGiftLabel,
  formatUserInfoCard,
  MAX_ADMIN_BALL_GIFT,
  parseBallTypeArg,
  parsePositiveAmount,
  resolveTargetUser,
} from "./admin.service.js";

export interface AdminFeatureDeps {
  userDataSource: UserDataSource;
  pokemonDataSource: PokemonDataSource;
  groupChatDataSource: GroupChatDataSource;
  pokeApi: PokeApiService;
  groupEncounterService?: GroupEncounterService | undefined;
  metrics?: MetricsService | undefined;
  arena?: ArenaService | null | undefined;
  webAppUrl?: string | undefined;
  generateAllowedUsername?: string | null | undefined;
}

const ADMIN_DENIED_MESSAGE = "🚫 This command is restricted to bot administrators.";

function getCommandArgs(ctx: AppContext): string[] {
  const text = (ctx.message?.text ?? "").trim();
  if (!text) return [];
  return text.split(/\s+/).slice(1);
}

async function requireAdmin(
  ctx: AppContext,
  generateAllowedUsername: string | null | undefined,
): Promise<boolean> {
  if (isAllowedDeveloperUsername(ctx.from?.username, generateAllowedUsername)) {
    return true;
  }
  await ctx.reply(ADMIN_DENIED_MESSAGE);
  return false;
}

export function createAdminFeature(deps: AdminFeatureDeps): Composer<AppContext> {
  const feature = new Composer<AppContext>();
  const commandGroup = new CommandGroup<AppContext>();

  // /giveballs (@user|id) <ballType> <amount>  OR reply: /giveballs <ballType> <amount>
  registerFeatureCommand(commandGroup, "ADMIN_GIVE_BALLS", async (ctx) => {
    try {
      if (!(await requireAdmin(ctx, deps.generateAllowedUsername))) return;

      const args = getCommandArgs(ctx);
      const isReply = Boolean(
        ctx.message?.reply_to_message?.from && !ctx.message.reply_to_message.from.is_bot,
      );

      let targetArg: string | undefined;
      let ballArg: string | undefined;
      let amountArg: string | undefined;

      if (args.length >= 3) {
        [targetArg, ballArg, amountArg] = args;
      } else if (isReply && args.length === 2) {
        [ballArg, amountArg] = args;
      } else {
        await ctx.reply(
          "Usage: `/giveballs <@username|telegramId> <pokeball|greatball|ultraball|masterball|all> <amount>`\n" +
            "Or reply to a trainer's message with: `/giveballs <ballType> <amount>`",
          { parse_mode: "Markdown" },
        );
        return;
      }

      const ballTarget = parseBallTypeArg(ballArg);
      if (!ballTarget) {
        await ctx.reply(
          "❌ Invalid ball type. Use `pokeball`, `greatball`, `ultraball`, `masterball`, or `all`.",
          { parse_mode: "Markdown" },
        );
        return;
      }

      const amount = parsePositiveAmount(amountArg, MAX_ADMIN_BALL_GIFT);
      if (amount === null) {
        await ctx.reply(`❌ Amount must be a whole number between 1 and ${MAX_ADMIN_BALL_GIFT}.`);
        return;
      }

      const target = await resolveTargetUser(ctx, targetArg, deps.userDataSource);
      if (!target || target.telegramId === null) {
        await ctx.reply("❌ Target trainer not found or not registered.");
        return;
      }

      const delta = buildBallDelta(ballTarget, amount);
      const updated = await deps.userDataSource.addBalls(target.telegramId, delta);
      const giftLabel = formatBallGiftLabel(ballTarget, amount);

      await ctx.reply(
        `🎁 Gifted *${giftLabel}* to @${escapeMarkdown(updated.username)}!\n` +
          `New bag: 🔴 ${updated.pokeballs} | 🔵 ${updated.greatballs} | 🟡 ${updated.ultraballs} | 🟣 ${updated.masterballs}`,
        { parse_mode: "Markdown" },
      );

      if (ctx.from?.id && BigInt(target.telegramId) !== BigInt(ctx.from.id)) {
        await ctx.api
          .sendMessage(
            Number(target.telegramId),
            `🎁 An administrator gifted you *${giftLabel}*! Check /bag.`,
            { parse_mode: "Markdown" },
          )
          .catch(() => {});
      }
    } catch (error) {
      await displayCommandError(error as Error, ctx);
    }
  });

  // /givepokemon (@user|id) <species|dexId> [shiny]  OR reply: /givepokemon <species|dexId> [shiny]
  registerFeatureCommand(commandGroup, "ADMIN_GIVE_POKEMON", async (ctx) => {
    try {
      if (!(await requireAdmin(ctx, deps.generateAllowedUsername))) return;

      const args = getCommandArgs(ctx);
      const isReply = Boolean(
        ctx.message?.reply_to_message?.from && !ctx.message.reply_to_message.from.is_bot,
      );

      let targetArg: string | undefined;
      let speciesArg: string | undefined;
      let shinyArg: string | undefined;

      if (args.length >= 2 && !isReply) {
        [targetArg, speciesArg, shinyArg] = args;
      } else if (isReply && args.length >= 1 && args.length <= 2) {
        const firstIsShiny = args[1]?.toLowerCase() === "shiny";
        if (args.length === 1 || firstIsShiny) {
          [speciesArg, shinyArg] = args;
        } else {
          [targetArg, speciesArg, shinyArg] = args;
        }
      } else if (args.length >= 3) {
        [targetArg, speciesArg, shinyArg] = args;
      } else {
        await ctx.reply(
          "Usage: `/givepokemon <@username|telegramId> <pokemonName|dexId> [shiny]`\n" +
            "Or reply to a trainer's message with: `/givepokemon <pokemonName|dexId> [shiny]`",
          { parse_mode: "Markdown" },
        );
        return;
      }

      if (!speciesArg) {
        await ctx.reply("❌ Please provide a Pokémon name or Pokédex ID.");
        return;
      }

      const target = await resolveTargetUser(ctx, targetArg, deps.userDataSource);
      if (!target || target.id === null) {
        await ctx.reply("❌ Target trainer not found or not registered.");
        return;
      }

      const isShiny = shinyArg?.toLowerCase() === "shiny";
      const speciesQuery: string | number = /^\d+$/.test(speciesArg)
        ? Number(speciesArg)
        : speciesArg.toLowerCase();

      let pokemon;
      try {
        pokemon = await deps.pokeApi.createPokemon(speciesQuery);
      } catch {
        await ctx.reply(`❌ Could not find Pokémon "${speciesArg}" in PokéAPI.`);
        return;
      }

      pokemon.isShiny = isShiny;

      const existing = await deps.pokemonDataSource.findUserPokemonByNameAndVariant(
        target.id,
        pokemon.name,
        isShiny,
      );

      const shinyLabel = isShiny ? " ✨ (Shiny)" : "";
      const escapedName = escapeMarkdown(pokemon.name);
      const escapedUser = escapeMarkdown(target.username);

      if (existing) {
        await deps.pokemonDataSource.updatePokemon(existing, {
          timesCaught: existing.timesCaught + 1,
        });
        await ctx.reply(
          `🎁 Gifted *${escapedName}*${shinyLabel} to @${escapedUser}! (Stacked catches: ${existing.timesCaught + 1})`,
          { parse_mode: "Markdown" },
        );
      } else {
        const goesToParty = target.party.length < MAX_PKMN_PARTY;
        pokemon.isInParty = goesToParty;
        await deps.pokemonDataSource.createPokemon(pokemon, target);
        const dest = goesToParty ? "active party" : "PC Storage Box 📦";
        await ctx.reply(
          `🎁 Gifted *${escapedName}*${shinyLabel} to @${escapedUser}! (Added to ${dest})`,
          { parse_mode: "Markdown" },
        );
      }

      if (
        ctx.from?.id &&
        target.telegramId !== null &&
        BigInt(target.telegramId) !== BigInt(ctx.from.id)
      ) {
        await ctx.api
          .sendMessage(
            Number(target.telegramId),
            `🎁 An administrator gifted you *${escapedName}*${shinyLabel}! Check /pokemons or /box.`,
            { parse_mode: "Markdown" },
          )
          .catch(() => {});
      }
    } catch (error) {
      await displayCommandError(error as Error, ctx);
    }
  });

  // /userinfo (@user|id) or reply
  registerFeatureCommand(commandGroup, "ADMIN_USER_INFO", async (ctx) => {
    try {
      if (!(await requireAdmin(ctx, deps.generateAllowedUsername))) return;

      const [targetArg] = getCommandArgs(ctx);
      const target = await resolveTargetUser(ctx, targetArg, deps.userDataSource);
      if (!target) {
        await ctx.reply(
          "❌ Target trainer not found. Usage: `/userinfo <@username|telegramId>` (or reply to a message).",
          { parse_mode: "Markdown" },
        );
        return;
      }

      await ctx.reply(formatUserInfoCard(target), { parse_mode: "Markdown" });
    } catch (error) {
      await displayCommandError(error as Error, ctx);
    }
  });

  // /resetdaily (@user|id) or reply
  registerFeatureCommand(commandGroup, "ADMIN_RESET_DAILY", async (ctx) => {
    try {
      if (!(await requireAdmin(ctx, deps.generateAllowedUsername))) return;

      const [targetArg] = getCommandArgs(ctx);
      const target = await resolveTargetUser(ctx, targetArg, deps.userDataSource);
      if (!target) {
        await ctx.reply(
          "❌ Target trainer not found. Usage: `/resetdaily <@username|telegramId>` (or reply to a message).",
          { parse_mode: "Markdown" },
        );
        return;
      }

      await deps.userDataSource.updateUser(target, { lastDailyAt: null });
      await ctx.reply(
        `✅ Reset daily claim cooldown for @${escapeMarkdown(target.username)}. They can claim /daily right away.`,
        { parse_mode: "Markdown" },
      );
    } catch (error) {
      await displayCommandError(error as Error, ctx);
    }
  });

  // /adminstats
  registerFeatureCommand(commandGroup, "ADMIN_STATS", async (ctx) => {
    try {
      if (!(await requireAdmin(ctx, deps.generateAllowedUsername))) return;

      const [usersCount, pokemonsCount, groupStats] = await Promise.all([
        deps.userDataSource.countUsers(),
        deps.pokemonDataSource.countPokemons(),
        deps.groupChatDataSource.getGroupStats(),
      ]);

      const card = formatAdminStatsCard({
        usersCount,
        pokemonsCount,
        groupStats,
        activeGroupEncounters: deps.groupEncounterService?.activeEncounterCount ?? 0,
        activeArenaRooms: deps.arena ? deps.arena.getRoomCount() : null,
        metrics: deps.metrics?.getSnapshot(),
      });

      const replyMarkup =
        deps.webAppUrl && ctx.chat?.type === "private"
          ? new InlineKeyboard().webApp(
              "🛠️ Open Admin Panel",
              `${deps.webAppUrl.replace(/\/+$/, "")}/admin`,
            )
          : undefined;

      await ctx.reply(card, {
        parse_mode: "Markdown",
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      });
    } catch (error) {
      await displayCommandError(error as Error, ctx);
    }
  });

  // /adminhelp (private chat only so admin commands aren't exposed in groups)
  registerFeatureCommand(commandGroup, "ADMIN_HELP", async (ctx) => {
    try {
      if (!(await requireAdmin(ctx, deps.generateAllowedUsername))) return;

      if (ctx.chat?.type !== "private") {
        await ctx.reply(
          "🔒 Please use /adminhelp in a private chat with the bot so admin commands are not exposed in groups.",
        );
        return;
      }

      const enList = getAdminCommands("en")
        .map((c) => `/${c.command} — ${c.description}`)
        .join("\n");
      const esList = getAdminCommands("es")
        .map((c) => `/${c.command} — ${c.description}`)
        .join("\n");

      const msg =
        `🛡️ *Admin Commands (Private)*\n\n` +
        `*English:*\n${enList}\n\n` +
        `*Español:*\n${esList}\n\n` +
        `*Examples:*\n` +
        `• \`/giveballs @ash ultraball 10\`\n` +
        `• \`/giveballs @ash all 5\`\n` +
        `• \`/givepokemon @ash pikachu shiny\`\n` +
        `• \`/userinfo @ash\`\n` +
        `• \`/resetdaily @ash\`\n` +
        `• \`/adminstats\``;

      await ctx.reply(msg, { parse_mode: "Markdown" });
    } catch (error) {
      await displayCommandError(error as Error, ctx);
    }
  });

  feature.use(commandGroup.middleware());
  return feature;
}
