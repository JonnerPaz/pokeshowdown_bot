import { CommandGroup } from "@grammyjs/commands";
import { Composer, InlineKeyboard } from "grammy";

import { BattleEngine } from "../../domain/battle/battleEngine.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import type { AppContext } from "../../presentation/data/types.js";
import type { ArenaService } from "../arena/arena.service.js";
import { ArenaError, type ArenaRoom } from "../arena/arena.types.js";
import { isGroupChat } from "../common/chatHelper.js";
import { registerFeatureCommand } from "../common/commandHelper.js";
import { resolveLocale, t, type BotLocale } from "../common/i18n.js";
import { escapeMarkdown } from "../common/stringHelper.js";

export interface BattleFeatureDeps {
  userDataSource: UserDataSource;
  arena?: ArenaService | null | undefined;
  webAppUrl?: string | undefined;
}

function formatRewardSummary(room: ArenaRoom, locale: BotLocale = "en"): string {
  const reward = room.reward;
  if (!reward || !reward.granted) return "";

  const items: string[] = [];
  if (reward.balls.pokeballs > 0) items.push(`+${reward.balls.pokeballs} 🔴 Pokéball`);
  if (reward.balls.greatballs > 0) items.push(`+${reward.balls.greatballs} 🔵 Great Ball`);
  if (reward.balls.ultraballs > 0) items.push(`+${reward.balls.ultraballs} 🟡 Ultra Ball`);
  if (reward.balls.masterballs > 0) items.push(`+${reward.balls.masterballs} 🟣 Master Ball`);
  if (reward.mvpCatchBoost > 0 && reward.mvpPokemonName) {
    items.push(`⬆️ ${escapeMarkdown(reward.mvpPokemonName)} (+${reward.mvpCatchBoost})`);
  }

  if (items.length === 0) return "";
  const milestoneNote = reward.milestoneWins
    ? t(locale, "battle.milestoneNote", { wins: reward.milestoneWins })
    : "";
  return t(locale, "battle.rewardSummary", {
    items: items.join(", "),
    milestoneNote,
  });
}

export function formatArenaBattleResult(room: ArenaRoom, locale: BotLocale = "en"): string | null {
  if (!room.state) return null;

  const { trainerA, trainerB } = room.state;
  const activeA = BattleEngine.getActivePokemon(trainerA);
  const activeB = BattleEngine.getActivePokemon(trainerB);

  if (room.winnerTelegramId !== null) {
    const winner =
      Number(trainerA.telegramId ?? trainerA.id) === room.winnerTelegramId ? trainerA : trainerB;
    const loser = winner === trainerA ? trainerB : trainerA;
    const winnerName = escapeMarkdown(winner.name);
    const winnerPokemon = escapeMarkdown(BattleEngine.getActivePokemon(winner).name);
    const loserName = escapeMarkdown(loser.name);
    const loserPokemon = escapeMarkdown(BattleEngine.getActivePokemon(loser).name);
    const rewardLine = formatRewardSummary(room, locale);
    const vars = {
      winnerName,
      winnerPokemon,
      loserName,
      loserPokemon,
      code: room.code,
      rewardLine,
    };

    if (room.finishReason === "forfeit") {
      return t(locale, "battle.resultForfeit", vars);
    }
    if (room.finishReason === "abandoned") {
      return t(locale, "battle.resultAbandoned", vars);
    }
    return t(locale, "battle.resultDefault", vars);
  }

  const nameA = escapeMarkdown(trainerA.name);
  const pokemonA = escapeMarkdown(activeA.name);
  const nameB = escapeMarkdown(trainerB.name);
  const pokemonB = escapeMarkdown(activeB.name);
  return t(locale, "battle.resultDraw", {
    code: room.code,
    nameA,
    pokemonA,
    nameB,
    pokemonB,
  });
}

function buildArenaKeyboard(
  ctx: AppContext,
  webAppUrl: string,
  code: string,
  locale: BotLocale,
): InlineKeyboard {
  if (isGroupChat(ctx)) {
    const deepLink = `https://t.me/${ctx.me.username}?startapp=${code}`;
    return new InlineKeyboard().url(t(locale, "battle.btnJoin"), deepLink);
  }
  return new InlineKeyboard().webApp(t(locale, "battle.btnOpenArena"), `${webAppUrl}?room=${code}`);
}

export function createBattleFeature(deps: BattleFeatureDeps): Composer<AppContext> {
  const feature = new Composer<AppContext>();
  const commandGroup = new CommandGroup<AppContext>();

  registerFeatureCommand(commandGroup, "BATTLE", async (ctx) => {
    const locale = resolveLocale(ctx);

    if (!deps.arena || !deps.webAppUrl) {
      await ctx.reply(t(locale, "battle.unavailable"));
      return;
    }

    const fromId = ctx.from?.id;
    if (!fromId) return;

    if (isGroupChat(ctx) && ctx.groupSettings?.battlesEnabled === false) {
      await ctx.reply(t(locale, "settings.disabled.battles"), { parse_mode: "Markdown" });
      return;
    }

    const user = await deps.userDataSource.findUserByTelegramId(fromId);
    if (!user) {
      await ctx.reply(t(locale, "battle.notRegistered"));
      return;
    }

    try {
      const chatId = isGroupChat(ctx) ? ctx.chat!.id : null;
      const room = deps.arena.createRoom(user, chatId, "3v3", "pvp", {
        rewardsEnabled: isGroupChat(ctx) ? (ctx.groupSettings?.battleRewardsEnabled ?? true) : true,
        locale,
      });
      const trainerName = escapeMarkdown(user.username);
      const keyboard = buildArenaKeyboard(ctx, deps.webAppUrl, room.code, locale);

      await ctx.reply(t(locale, "battle.roomOpened", { trainerName, code: room.code }), {
        parse_mode: "Markdown",
        reply_markup: keyboard,
      });
    } catch (error) {
      if (error instanceof ArenaError) {
        if (error.code === "empty_party") {
          await ctx.reply(t(locale, "battle.emptyParty"));
          return;
        }
        if (error.code === "already_in_room") {
          const active = deps.arena.getCurrentRoom(fromId);
          if (active) {
            const keyboard = buildArenaKeyboard(ctx, deps.webAppUrl, active.code, locale);
            await ctx.reply(t(locale, "battle.alreadyInRoom", { code: active.code }), {
              parse_mode: "Markdown",
              reply_markup: keyboard,
            });
            return;
          }
        }
        await ctx.reply(error.message);
        return;
      }
      throw error;
    }
  });

  feature.use(commandGroup.middleware());
  return feature;
}
