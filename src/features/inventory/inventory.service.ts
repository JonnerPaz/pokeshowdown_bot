import { InlineKeyboard } from "grammy";

import type { UserEntity } from "../../domain/entities/users.entity.js";
import { BALL_CONFIGS, getUserBallCount } from "../../domain/items/ballTypes.js";
import { t, type BotLocale } from "../common/i18n.js";
import { escapeMarkdown } from "../common/stringHelper.js";
import {
  getShopRewardField,
  MAX_SHOP_QUANTITY,
  resolveShopItem,
  SHOP_ITEMS,
  type ShopItem,
} from "./shop.config.js";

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

export function formatBagMessage(
  user: UserEntity,
  now: Date = new Date(),
  locale: BotLocale = "en",
): string {
  let dailyStatus = t(locale, "inventory.dailyReady");
  if (user.lastDailyAt) {
    const elapsedMs = now.getTime() - new Date(user.lastDailyAt).getTime();
    if (elapsedMs < DAILY_COOLDOWN_MS) {
      const remainingMs = DAILY_COOLDOWN_MS - elapsedMs;
      dailyStatus = t(locale, "inventory.dailyClaimedCooldown", {
        remaining: formatTimeRemaining(remainingMs),
      });
    }
  }

  const username = escapeMarkdown(user.username);

  return t(locale, "inventory.bagMessage", {
    username,
    pokeballs: user.pokeballs,
    greatballs: user.greatballs,
    ultraballs: user.ultraballs,
    masterballs: user.masterballs,
    rareCandies: user.rareCandies,
    incenses: user.incenses,
    dailyStatus,
    streak: user.dailyStreak,
  });
}

export function buildBagKeyboard(
  user: UserEntity,
  callerId: number,
  locale: BotLocale = "en",
): InlineKeyboard | undefined {
  if (user.rareCandies <= 0 && user.incenses <= 0) {
    return undefined;
  }
  const kb = new InlineKeyboard();
  if (user.rareCandies > 0) {
    kb.text(
      t(locale, "inventory.bagBtnUseCandy", { count: user.rareCandies }),
      `inv:use:candy:${callerId}`,
    );
  }
  if (user.incenses > 0) {
    kb.text(
      t(locale, "inventory.bagBtnUseIncense", { count: user.incenses }),
      `inv:use:incense:${callerId}`,
    );
  }
  return kb;
}

export function formatShortDuration(ms: number): string {
  const totalSec = Math.max(1, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

const CANDY_PAGE_SIZE = 8;

export function buildCandyPokemonKeyboard(
  user: UserEntity,
  callerId: number,
  page: number = 0,
  locale: BotLocale = "en",
): InlineKeyboard {
  const kb = new InlineKeyboard();
  const list = user.pokemons.filter((p) => p.id !== null);
  const totalPages = Math.max(1, Math.ceil(list.length / CANDY_PAGE_SIZE));
  const safePage = ((page % totalPages) + totalPages) % totalPages;
  const slice = list.slice(safePage * CANDY_PAGE_SIZE, (safePage + 1) * CANDY_PAGE_SIZE);

  slice.forEach((p, idx) => {
    const cap = p.name.charAt(0).toUpperCase() + p.name.slice(1);
    const label = p.nickname ? `${p.nickname} (${cap})` : cap;
    const shiny = p.isShiny ? " ✨" : "";
    kb.text(`${label}${shiny} (${p.timesCaught}x)`, `inv:candy:pick:${p.id}:${callerId}`);
    if (idx % 2 === 1) kb.row();
  });

  if (slice.length % 2 !== 0) kb.row();

  if (totalPages > 1) {
    const prev = (safePage - 1 + totalPages) % totalPages;
    const next = (safePage + 1) % totalPages;
    kb.text("◀", `inv:candy:page:${prev}:${callerId}`)
      .text(`${safePage + 1}/${totalPages}`, "pkmn:noop")
      .text("▶", `inv:candy:page:${next}:${callerId}`)
      .row();
  }

  kb.text(t(locale, "inventory.useCandyCancelBtn"), `inv:candy:cancel:${callerId}`);
  return kb;
}

export type ParsedShopArgs =
  | { kind: "menu" }
  | { kind: "purchase"; item: ShopItem; quantity: number }
  | { kind: "error"; message: string };

export function parseShopPurchaseArgs(rawText: string, locale: BotLocale = "en"): ParsedShopArgs {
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
      message: t(locale, "inventory.shopUnknownItemArg"),
    };
  }

  if (tokens.length === 1) {
    return { kind: "purchase", item, quantity: 1 };
  }

  const qtyRaw = tokens[1] ?? "";
  if (!/^\d+$/.test(qtyRaw)) {
    return {
      kind: "error",
      message: t(locale, "inventory.shopQtyNotNumber", { max: MAX_SHOP_QUANTITY }),
    };
  }

  const quantity = Number(qtyRaw);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_SHOP_QUANTITY) {
    return {
      kind: "error",
      message: t(locale, "inventory.shopQtyOutOfRange", { max: MAX_SHOP_QUANTITY }),
    };
  }

  return { kind: "purchase", item, quantity };
}

export { getShopRewardField };

export function formatShopMessage(
  user: UserEntity,
  statusLine?: string,
  locale: BotLocale = "en",
): string {
  const username = escapeMarkdown(user.username);
  const catalogLines = SHOP_ITEMS.map((item) => {
    const costConfig = BALL_CONFIGS[item.cost.ballType];
    const rewardEmoji =
      item.reward.kind === "ball" ? BALL_CONFIGS[item.reward.ballType].emoji : item.reward.emoji;
    const available = getUserBallCount(user, item.cost.ballType);
    const maxAffordable = Math.floor(available / item.cost.amount);
    const statusBadge =
      maxAffordable > 0
        ? t(locale, "inventory.shopCanBuy", { count: maxAffordable })
        : t(locale, "inventory.shopNeedBalls", {
            amount: item.cost.amount,
            emoji: costConfig.emoji,
          });
    const prefix = maxAffordable > 0 ? item.emoji : `🔒 ${item.emoji}`;
    return `${prefix} *${item.name}* · \`${item.cost.amount} ${costConfig.emoji} → ${item.reward.amount} ${rewardEmoji}\` ${statusBadge}`;
  });

  const statusBlock = statusLine ? `\n${statusLine}\n` : "";

  return t(locale, "inventory.shopMessage", {
    username,
    pokeballs: user.pokeballs,
    greatballs: user.greatballs,
    ultraballs: user.ultraballs,
    masterballs: user.masterballs,
    rareCandies: user.rareCandies,
    incenses: user.incenses,
    catalogLines: catalogLines.join("\n"),
    statusBlock,
  });
}

export function formatShopPurchaseReceipt(
  user: UserEntity,
  item: ShopItem,
  quantity: number,
  locale: BotLocale = "en",
): string {
  const username = escapeMarkdown(user.username);
  const costAmount = item.cost.amount * quantity;
  const rewardAmount = item.reward.amount * quantity;
  const costConfig = BALL_CONFIGS[item.cost.ballType];
  const itemLabel =
    rewardAmount === 1 ? item.name : item.id === "rare_candy" ? "Rare Candies" : `${item.name}s`;

  return t(locale, "inventory.shopReceipt", {
    username,
    costAmount,
    costEmoji: costConfig.emoji,
    rewardAmount,
    rewardEmoji: item.emoji,
    itemLabel,
    pokeballs: user.pokeballs,
    greatballs: user.greatballs,
    ultraballs: user.ultraballs,
    masterballs: user.masterballs,
    rareCandies: user.rareCandies,
    incenses: user.incenses,
  });
}

export function buildShopKeyboard(
  callerId: number,
  user?: UserEntity,
  locale: BotLocale = "en",
): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  for (const item of SHOP_ITEMS) {
    const costConfig = BALL_CONFIGS[item.cost.ballType];
    const singleLabel = `${item.emoji} +1 ${item.shortName} (${item.cost.amount} ${costConfig.emoji})`;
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

  keyboard.text(t(locale, "inventory.shopCloseBtn"), `shop:close:${callerId}`);
  return keyboard;
}
