import { Composer } from "grammy";
import { CommandGroup } from "@grammyjs/commands";
import type { AppContext } from "../../presentation/data/types.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import { BALL_CONFIGS, getBallUserField, getUserBallCount } from "../../domain/items/ballTypes.js";
import { registerFeatureCommand } from "../common/commandHelper.js";
import {
  buildShopKeyboard,
  DAILY_COOLDOWN_MS,
  formatBagMessage,
  formatShopMessage,
  parseShopPurchaseArgs,
  processDailyClaim,
} from "./inventory.service.js";
import { findShopItemById, MAX_SHOP_QUANTITY, SHOP_MENU_TIMEOUT_MS } from "./shop.config.js";

export interface InventoryFeatureDeps {
  userDataSource: UserDataSource;
  shopMenuTimeoutMs?: number | undefined;
}

export function createInventoryFeature(deps: InventoryFeatureDeps): Composer<AppContext> {
  const feature = new Composer<AppContext>();
  const commandGroup = new CommandGroup<AppContext>();
  const dailyInFlight = new Set<number>();
  const shopMenuTimeoutMs = deps.shopMenuTimeoutMs ?? SHOP_MENU_TIMEOUT_MS;
  const shopTimers = new Map<string, ReturnType<typeof setTimeout>>();

  const clearShopAutoDelete = (chatId: number, messageId: number): void => {
    const key = `${chatId}:${messageId}`;
    const existing = shopTimers.get(key);
    if (existing) {
      clearTimeout(existing);
      shopTimers.delete(key);
    }
  };

  const scheduleShopAutoDelete = (
    api: AppContext["api"],
    chatId: number,
    messageId: number,
  ): void => {
    clearShopAutoDelete(chatId, messageId);
    if (shopMenuTimeoutMs <= 0) return;
    const key = `${chatId}:${messageId}`;
    const timer = setTimeout(() => {
      shopTimers.delete(key);
      void api.deleteMessage(chatId, messageId).catch(() => {});
    }, shopMenuTimeoutMs);
    timer.unref?.();
    shopTimers.set(key, timer);
  };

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

  registerFeatureCommand(commandGroup, "SHOP", async (ctx) => {
    if (!ctx.from) return;
    const user = await deps.userDataSource.findUserByTelegramId(ctx.from.id);
    if (!user) {
      await ctx.reply("You are not registered! Use /register to get started.");
      return;
    }

    const parsed = parseShopPurchaseArgs(ctx.message?.text ?? "");
    if (parsed.kind === "menu") {
      const sent = await ctx.reply(formatShopMessage(user, undefined, shopMenuTimeoutMs), {
        parse_mode: "Markdown",
        reply_markup: buildShopKeyboard(ctx.from.id, user),
      });
      scheduleShopAutoDelete(ctx.api, sent.chat.id, sent.message_id);
      return;
    }

    if (parsed.kind === "error") {
      await ctx.reply(parsed.message);
      return;
    }

    const { item, quantity } = parsed;
    const costAmount = item.cost.amount * quantity;
    const rewardAmount = item.reward.amount * quantity;
    const costConfig = BALL_CONFIGS[item.cost.ballType];

    const updated = await deps.userDataSource.exchangeBalls(ctx.from.id, {
      costField: getBallUserField(item.cost.ballType),
      costAmount,
      rewardField: getBallUserField(item.reward.ballType),
      rewardAmount,
    });

    if (!updated) {
      const current = getUserBallCount(user, item.cost.ballType);
      await ctx.reply(
        `❌ Not enough ${costConfig.emoji} ${costConfig.name}s! You need ${costAmount}, but you have ${current}.`,
      );
      return;
    }

    const sent = await ctx.reply(
      formatShopMessage(
        updated,
        `✅ Exchanged *${costAmount} ${costConfig.emoji} → ${rewardAmount} ${item.emoji} ${item.name}(s)*!`,
        shopMenuTimeoutMs,
      ),
      {
        parse_mode: "Markdown",
        reply_markup: buildShopKeyboard(ctx.from.id, updated),
      },
    );
    scheduleShopAutoDelete(ctx.api, sent.chat.id, sent.message_id);
  });

  feature.callbackQuery(/^shop:buy:([^:]+):(?:(\d+):)?(\d+)$/, async (ctx) => {
    const itemId = ctx.match[1];
    const quantityRaw = ctx.match[2] ? Number(ctx.match[2]) : 1;
    const callerId = Number(ctx.match[3]);
    if (!ctx.from || !itemId) return;

    if (ctx.from.id !== callerId) {
      await ctx.answerCallbackQuery({
        text: "This shop menu belongs to another trainer! Use /shop to open your own.",
        show_alert: true,
      });
      return;
    }

    const item = findShopItemById(itemId);
    if (!item) {
      await ctx.answerCallbackQuery({ text: "Unknown shop item.", show_alert: true });
      return;
    }

    if (!Number.isInteger(quantityRaw) || quantityRaw < 1 || quantityRaw > MAX_SHOP_QUANTITY) {
      await ctx.answerCallbackQuery({ text: "Invalid quantity.", show_alert: true });
      return;
    }

    const costAmount = item.cost.amount * quantityRaw;
    const rewardAmount = item.reward.amount * quantityRaw;
    const costConfig = BALL_CONFIGS[item.cost.ballType];
    const updated = await deps.userDataSource.exchangeBalls(ctx.from.id, {
      costField: getBallUserField(item.cost.ballType),
      costAmount,
      rewardField: getBallUserField(item.reward.ballType),
      rewardAmount,
    });

    if (!updated) {
      await ctx.answerCallbackQuery({
        text: `Not enough ${costConfig.name}s! You need ${costAmount} ${costConfig.emoji}.`,
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery({
      text: `Purchased ${rewardAmount} ${item.name}!`,
    });

    const msgChatId = ctx.callbackQuery.message?.chat.id;
    const msgId = ctx.callbackQuery.message?.message_id;
    if (msgChatId !== undefined && msgId !== undefined) {
      scheduleShopAutoDelete(ctx.api, msgChatId, msgId);
    }

    await ctx
      .editMessageText(
        formatShopMessage(
          updated,
          `✅ Exchanged *${costAmount} ${costConfig.emoji} → ${rewardAmount} ${item.emoji} ${item.name}${rewardAmount > 1 ? "s" : ""}*!`,
          shopMenuTimeoutMs,
        ),
        {
          parse_mode: "Markdown",
          reply_markup: buildShopKeyboard(ctx.from.id, updated),
        },
      )
      .catch(() => {});
  });

  feature.callbackQuery(/^shop:close:(\d+)$/, async (ctx) => {
    const callerId = Number(ctx.match[1]);
    if (!ctx.from) return;

    if (ctx.from.id !== callerId) {
      await ctx.answerCallbackQuery({
        text: "This shop menu belongs to another trainer! Use /shop to open your own.",
        show_alert: true,
      });
      return;
    }

    const msgChatId = ctx.callbackQuery.message?.chat.id;
    const msgId = ctx.callbackQuery.message?.message_id;
    if (msgChatId !== undefined && msgId !== undefined) {
      clearShopAutoDelete(msgChatId, msgId);
    }

    await ctx.answerCallbackQuery({ text: "Shop closed." });

    if (msgChatId !== undefined && msgId !== undefined) {
      await ctx.api.deleteMessage(msgChatId, msgId).catch(async () => {
        await ctx
          .editMessageText("🏪 *Poké Mart closed.*", { parse_mode: "Markdown" })
          .catch(() => {});
      });
    }
  });

  feature.use(commandGroup.middleware());
  return feature;
}
