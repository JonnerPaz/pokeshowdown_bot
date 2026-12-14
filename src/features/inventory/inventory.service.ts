import { InlineKeyboard } from "grammy";

import type { UserEntity } from "../../domain/entities/users.entity.js";
import { BALL_CONFIGS, getUserBallCount } from "../../domain/items/ballTypes.js";
import { escapeMarkdown } from "../common/stringHelper.js";
import { MAX_SHOP_QUANTITY, resolveShopItem, SHOP_ITEMS, type ShopItem } from "./shop.config.js";

export interface DailyRewards {
  pokeballs: number;
  greatballs: number;
  ultraballs: number;
  masterballs: number;
}

export const DAILY_COOLDOWN_MS = 20 * 60 * 60 * 1000; // 20 hours
export const STREAK_EXPIRY_MS = 48 * 60 * 60 * 1000; // 48 hours

export function calculateDailyRewards(streak: number): DailyRewards {
  let ultraballs = 0;
  let masterballs = 0;

  if (streak % 3 === 0) ultraballs += 1;
  if (streak % 7 === 0) ultraballs += 2;
  if (streak % 14 === 0) masterballs += 1;

  return {
    pokeballs: 5,
    greatballs: 2,
    ultraballs,
    masterballs,
  };
}

export function formatTimeRemaining(ms: number): string {
  const hours = Math.floor(ms / (60 * 60 * 1000));
  const minutes = Math.floor((ms % (60 * 60 * 1000)) / (60 * 1000));
  return `${hours}h ${minutes}m`;
}

export type DailyClaimResult =
  | {
      claimed: false;
      remainingMs: number;
      formattedRemaining: string;
    }
  | {
      claimed: true;
      rewards: DailyRewards;
      newStreak: number;
      updatedFields: Partial<UserEntity>;
    };

export function processDailyClaim(user: UserEntity, now: Date = new Date()): DailyClaimResult {
  if (user.lastDailyAt) {
    const elapsedMs = now.getTime() - new Date(user.lastDailyAt).getTime();
    if (elapsedMs < DAILY_COOLDOWN_MS) {
      const remainingMs = DAILY_COOLDOWN_MS - elapsedMs;
      return {
        claimed: false,
        remainingMs,
        formattedRemaining: formatTimeRemaining(remainingMs),
      };
    }
  }

  let newStreak = 1;
  if (user.lastDailyAt) {
    const elapsedMs = now.getTime() - new Date(user.lastDailyAt).getTime();
    if (elapsedMs <= STREAK_EXPIRY_MS) {
      newStreak = user.dailyStreak + 1;
    }
  }

  const rewards = calculateDailyRewards(newStreak);
  const updatedFields: Partial<UserEntity> = {
    pokeballs: user.pokeballs + rewards.pokeballs,
    greatballs: user.greatballs + rewards.greatballs,
    ultraballs: user.ultraballs + rewards.ultraballs,
    masterballs: user.masterballs + rewards.masterballs,
    lastDailyAt: now,
    dailyStreak: newStreak,
  };

  return {
    claimed: true,
    rewards,
    newStreak,
    updatedFields,
  };
}

export function formatBagMessage(user: UserEntity, now: Date = new Date()): string {
  let dailyStatus = "Ready to claim! (/daily)";
  if (user.lastDailyAt) {
    const elapsedMs = now.getTime() - new Date(user.lastDailyAt).getTime();
    if (elapsedMs < DAILY_COOLDOWN_MS) {
      const remainingMs = DAILY_COOLDOWN_MS - elapsedMs;
      dailyStatus = `Claimed (Next in ${formatTimeRemaining(remainingMs)})`;
    }
  }

  const username = escapeMarkdown(user.username);

  return (
    `🎒 *Trainer's Bag* — @${username}\n\n` +
    `*Pokéballs:*\n` +
    `🔴 Pokéball: ${user.pokeballs}\n` +
    `🔵 Great Ball: ${user.greatballs}\n` +
    `🟡 Ultra Ball: ${user.ultraballs}\n` +
    `🟣 Master Ball: ${user.masterballs}\n\n` +
    `*Daily Reward:*\n` +
    `🎁 Status: ${dailyStatus}\n` +
    `🔥 Streak: ${user.dailyStreak} day(s)`
  );
}

export type ParsedShopArgs =
  | { kind: "menu" }
  | { kind: "purchase"; item: ShopItem; quantity: number }
  | { kind: "error"; message: string };

export function parseShopPurchaseArgs(rawText: string): ParsedShopArgs {
  const parts = rawText.trim().split(/\s+/).slice(1);
  if (parts.length === 0) {
    return { kind: "menu" };
  }

  const firstLower = parts[0]?.toLowerCase() ?? "";
  const tokens = firstLower === "buy" || firstLower === "comprar" ? parts.slice(1) : parts;

  if (tokens.length === 0) {
    return { kind: "menu" };
  }

  const itemToken = tokens[0] ?? "";
  const item = resolveShopItem(itemToken);
  if (!item) {
    return {
      kind: "error",
      message:
        "Unknown shop item. Available items: great, ultra, master. Use /shop to view prices.",
    };
  }

  if (tokens.length === 1) {
    return { kind: "purchase", item, quantity: 1 };
  }

  const qtyRaw = tokens[1] ?? "";
  if (!/^\d+$/.test(qtyRaw)) {
    return {
      kind: "error",
      message: `Quantity must be a positive whole number (1–${MAX_SHOP_QUANTITY}).`,
    };
  }

  const quantity = Number(qtyRaw);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_SHOP_QUANTITY) {
    return {
      kind: "error",
      message: `Quantity must be between 1 and ${MAX_SHOP_QUANTITY}.`,
    };
  }

  return { kind: "purchase", item, quantity };
}

export function formatShopMessage(user: UserEntity, statusLine?: string): string {
  const username = escapeMarkdown(user.username);
  const catalogLines = SHOP_ITEMS.map((item) => {
    const costConfig = BALL_CONFIGS[item.cost.ballType];
    const rewardConfig = BALL_CONFIGS[item.reward.ballType];
    const available = getUserBallCount(user, item.cost.ballType);
    const maxAffordable = Math.floor(available / item.cost.amount);
    const statusBadge =
      maxAffordable > 0
        ? `_(can buy ${maxAffordable})_`
        : `_(need ${item.cost.amount} ${costConfig.emoji})_`;
    const prefix = maxAffordable > 0 ? item.emoji : `🔒 ${item.emoji}`;
    return `${prefix} *${item.name}* · \`${item.cost.amount} ${costConfig.emoji} → ${item.reward.amount} ${rewardConfig.emoji}\` ${statusBadge}`;
  });

  const statusBlock = statusLine ? `\n${statusLine}\n` : "";

  return (
    `🏪 *Poké Mart* — @${username}\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `🎒 *Your Balance*\n` +
    `🔴 Pokéball: *${user.pokeballs}*  |  🔵 Great: *${user.greatballs}*\n` +
    `🟡 Ultra: *${user.ultraballs}*  |  🟣 Master: *${user.masterballs}*\n\n` +
    `💱 *Ball Exchange*\n` +
    `${catalogLines.join("\n")}\n` +
    `━━━━━━━━━━━━━━━━━━` +
    `${statusBlock}\n` +
    `💡 Quick buy: \`/shop <great|ultra|master> [qty]\``
  );
}

export function formatShopPurchaseReceipt(
  user: UserEntity,
  item: ShopItem,
  quantity: number,
): string {
  const username = escapeMarkdown(user.username);
  const costAmount = item.cost.amount * quantity;
  const rewardAmount = item.reward.amount * quantity;
  const costConfig = BALL_CONFIGS[item.cost.ballType];
  const itemLabel = rewardAmount === 1 ? item.name : `${item.name}s`;

  return (
    `✅ *Purchase Complete!* — @${username}\n` +
    `Exchanged *${costAmount} ${costConfig.emoji} → ${rewardAmount} ${item.emoji} ${itemLabel}*\n\n` +
    `🎒 *Balance:* 🔴 *${user.pokeballs}*  |  🔵 *${user.greatballs}*  |  🟡 *${user.ultraballs}*  |  🟣 *${user.masterballs}*`
  );
}

export function buildShopKeyboard(callerId: number, user?: UserEntity): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  for (const item of SHOP_ITEMS) {
    const costConfig = BALL_CONFIGS[item.cost.ballType];
    const shortName = item.name.replace(" Ball", "");
    const singleLabel = `${item.emoji} +1 ${shortName} (${item.cost.amount} ${costConfig.emoji})`;
    keyboard.text(singleLabel, `shop:buy:${item.id}:1:${callerId}`);

    if (user) {
      const available = getUserBallCount(user, item.cost.ballType);
      const maxAffordable = Math.floor(available / item.cost.amount);
      if (maxAffordable >= 2) {
        const bulkQty = Math.min(maxAffordable, 5);
        const bulkCost = bulkQty * item.cost.amount;
        keyboard.text(
          `⚡ ×${bulkQty} (${bulkCost} ${costConfig.emoji})`,
          `shop:buy:${item.id}:${bulkQty}:${callerId}`,
        );
      }
    }

    keyboard.row();
  }

  keyboard.text("❌ Cancel / Close", `shop:close:${callerId}`);
  return keyboard;
}
