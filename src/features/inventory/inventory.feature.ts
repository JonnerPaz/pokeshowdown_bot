import { Composer } from "grammy";
import { CommandGroup } from "@grammyjs/commands";
import type { AppContext } from "../../presentation/data/types.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import { registerFeatureCommand } from "../common/commandHelper.js";
import { DAILY_COOLDOWN_MS, formatBagMessage, processDailyClaim } from "./inventory.service.js";

export interface InventoryFeatureDeps {
  userDataSource: UserDataSource;
}

export function createInventoryFeature(deps: InventoryFeatureDeps): Composer<AppContext> {
  const feature = new Composer<AppContext>();
  const commandGroup = new CommandGroup<AppContext>();
  const dailyInFlight = new Set<number>();

  registerFeatureCommand(commandGroup, "BAG", async (ctx) => {
    if (!ctx.from) return;
    const user = await deps.userDataSource.findUserByTelegramId(ctx.from.id);
    if (!user) {
      await ctx.reply("You are not registered! Use /register to get started.");
      return;
    }

    const message = formatBagMessage(user);
    await ctx.reply(message, { parse_mode: "Markdown" });
  });

  registerFeatureCommand(commandGroup, "DAILY", async (ctx) => {
    const userId = ctx.from?.id;
    if (!userId) return;

    if (dailyInFlight.has(userId)) {
      await ctx.reply("⏳ Your daily reward claim is already being processed.");
      return;
    }

    dailyInFlight.add(userId);
    try {
      const user = await deps.userDataSource.findUserByTelegramId(userId);
      if (!user) {
        await ctx.reply("You are not registered! Use /register to get started.");
        return;
      }

      const now = new Date();
      const result = processDailyClaim(user, now);
      if (!result.claimed) {
        await ctx.reply(
          `⏳ You've already claimed your daily bonus today! Next claim available in ${result.formattedRemaining}.`,
        );
        return;
      }

      const claimed = await deps.userDataSource.claimDaily(userId, {
        now,
        cooldownMs: DAILY_COOLDOWN_MS,
        newStreak: result.newStreak,
        rewards: result.rewards,
      });
      if (!claimed) {
        const latest = await deps.userDataSource.findUserByTelegramId(userId);
        const latestResult = latest ? processDailyClaim(latest, now) : null;
        const remaining =
          latestResult && !latestResult.claimed ? latestResult.formattedRemaining : "later";
        await ctx.reply(
          `⏳ You've already claimed your daily bonus today! Next claim available in ${remaining}.`,
        );
        return;
      }

      const { rewards, newStreak } = result;
      const bonusLines: string[] = [];
      if (rewards.ultraballs > 0) {
        bonusLines.push(`+${rewards.ultraballs} 🟡 Ultra Ball(s) (Streak Bonus!)`);
      }
      if (rewards.masterballs > 0) {
        bonusLines.push(`+${rewards.masterballs} 🟣 Master Ball! (Milestone Reward!)`);
      }

      const bonusText = bonusLines.length > 0 ? `\n${bonusLines.join("\n")}` : "";

      await ctx.reply(
        `🎁 *Daily Reward Claimed!*\n` +
          `🔥 *Current Streak: ${newStreak} day(s)*\n\n` +
          `*Received:*\n` +
          `+${rewards.pokeballs} 🔴 Pokéballs\n` +
          `+${rewards.greatballs} 🔵 Great Balls${bonusText}\n\n` +
          `Come back tomorrow to keep your streak going!`,
        { parse_mode: "Markdown" },
      );
    } finally {
      dailyInFlight.delete(userId);
    }
  });

  feature.use(commandGroup.middleware());
  return feature;
}
