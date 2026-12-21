import { CommandGroup } from "@grammyjs/commands";
import { Composer, InlineKeyboard } from "grammy";

import { BattleEngine } from "../../domain/battle/battleEngine.js";
import type { GroupChatDataSource } from "../../domain/datasource/groupChat.datasource.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import type { AppContext } from "../../presentation/data/types.js";
import type { ArenaService } from "../arena/arena.service.js";
import { ArenaError, type ArenaRoom } from "../arena/arena.types.js";
import { isGroupChat } from "../common/chatHelper.js";
import { registerFeatureCommand } from "../common/commandHelper.js";
import { escapeMarkdown } from "../common/stringHelper.js";

export interface BattleFeatureDeps {
  userDataSource: UserDataSource;
  groupChatDataSource?: GroupChatDataSource | undefined;
  arena?: ArenaService | null | undefined;
  webAppUrl?: string | undefined;
}

function formatRewardSummary(room: ArenaRoom): string {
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
    ? ` · 🏅 *${reward.milestoneWins}-Win Milestone!*`
    : "";
  return `\n🎁 *Rewards:* ${items.join(", ")}${milestoneNote}`;
}

export function formatArenaBattleResult(room: ArenaRoom): string | null {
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
    const rewardLine = formatRewardSummary(room);

    if (room.finishReason === "forfeit") {
      return `🏆 *${winnerName}* (${winnerPokemon}) defeated *${loserName}* (${loserPokemon}) by forfeit in Arena \`#${room.code}\`!${rewardLine}`;
    }
    if (room.finishReason === "abandoned") {
      return `🏆 *${winnerName}* (${winnerPokemon}) won against *${loserName}* (${loserPokemon}) by abandonment in Arena \`#${room.code}\`!${rewardLine}`;
    }
    return `🏆 *${winnerName}* (${winnerPokemon}) defeated *${loserName}* (${loserPokemon}) in Arena \`#${room.code}\`!${rewardLine}`;
  }

  const nameA = escapeMarkdown(trainerA.name);
  const pokemonA = escapeMarkdown(activeA.name);
  const nameB = escapeMarkdown(trainerB.name);
  const pokemonB = escapeMarkdown(activeB.name);
  return `🤝 The Arena battle (\`#${room.code}\`) between *${nameA}* (${pokemonA}) and *${nameB}* (${pokemonB}) ended in a draw!`;
}

function buildArenaKeyboard(ctx: AppContext, webAppUrl: string, code: string): InlineKeyboard {
  if (isGroupChat(ctx)) {
    const deepLink = `https://t.me/${ctx.me.username}?startapp=${code}`;
    return new InlineKeyboard().url("⚔️ Join the battle", deepLink);
  }
  return new InlineKeyboard().webApp("⚔️ Open Arena", `${webAppUrl}?room=${code}`);
}

export function createBattleFeature(deps: BattleFeatureDeps): Composer<AppContext> {
  const feature = new Composer<AppContext>();
  const commandGroup = new CommandGroup<AppContext>();

  registerFeatureCommand(commandGroup, "BATTLE", async (ctx) => {
    if (!deps.arena || !deps.webAppUrl) {
      await ctx.reply("⚔️ The Battle Arena is not available right now.");
      return;
    }

    const fromId = ctx.from?.id;
    if (!fromId) return;

    if (isGroupChat(ctx) && ctx.chat && deps.groupChatDataSource) {
      const group = await deps.groupChatDataSource.findGroupByChatId(BigInt(ctx.chat.id));
      if (group && !group.battlesEnabled) {
        await ctx.reply("🚫 Arena battles are disabled in this group by admins (/settings).");
        return;
      }
    }

    const user = await deps.userDataSource.findUserByTelegramId(fromId);
    if (!user) {
      await ctx.reply("You are not registered! Use /register first.");
      return;
    }

    try {
      const chatId = isGroupChat(ctx) ? ctx.chat!.id : null;
      const room = deps.arena.createRoom(user, chatId);
      const trainerName = escapeMarkdown(user.username);
      const keyboard = buildArenaKeyboard(ctx, deps.webAppUrl, room.code);

      await ctx.reply(
        `⚔️ *${trainerName}* opened a Battle Arena room (\`#${room.code}\`)!\n\nTap below to join and pick your Pokémon:`,
        {
          parse_mode: "Markdown",
          reply_markup: keyboard,
        },
      );
    } catch (error) {
      if (error instanceof ArenaError) {
        if (error.code === "empty_party") {
          await ctx.reply(
            "Move at least one Pokémon to your active party with /box before battling!",
          );
          return;
        }
        if (error.code === "already_in_room") {
          const active = deps.arena.getCurrentRoom(fromId);
          if (active) {
            const keyboard = buildArenaKeyboard(ctx, deps.webAppUrl, active.code);
            await ctx.reply(
              `⚔️ You are already in an active Battle Arena room (\`#${active.code}\`). Finish or leave it first:`,
              {
                parse_mode: "Markdown",
                reply_markup: keyboard,
              },
            );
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
