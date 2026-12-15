import type { ShopRewardField, UserItemField } from "../../domain/datasource/user.datasource.js";
import { getBallUserField, type BallType } from "../../domain/items/ballTypes.js";

/**
 * Editable conversion rates for the Pokeball & Item Shop.
 * Adjust these constants to tune progression without touching shop logic.
 */
export const SHOP_BALL_RATES = {
  GREAT_BALL_COST_POKEBALLS: 5,
  ULTRA_BALL_COST_GREATBALLS: 5,
  MASTER_BALL_COST_ULTRABALLS: 20,
} as const;

export const SHOP_ITEM_RATES = {
  RARE_CANDY_COST_POKEBALLS: 10,
  INCENSE_COST_POKEBALLS: 15,
} as const;

export const MAX_SHOP_QUANTITY = 100;
export const SHOP_MENU_TIMEOUT_MS = 2 * 60 * 1000; // 2 minutes of inactivity

export type ShopItemCategory = "ball" | "item";

export interface BallCurrencyAmount {
  kind: "ball";
  ballType: BallType;
  amount: number;
}

export interface ItemRewardAmount {
  kind: "item";
  itemField: UserItemField;
  emoji: string;
  amount: number;
}

export type ShopRewardSpec = BallCurrencyAmount | ItemRewardAmount;

export interface ShopItem {
  id: string;
  category: ShopItemCategory;
  name: string;
  shortName: string;
  emoji: string;
  aliases: readonly string[];
  cost: BallCurrencyAmount;
  reward: ShopRewardSpec;
}

export function getShopRewardField(item: ShopItem): ShopRewardField {
  return item.reward.kind === "ball"
    ? getBallUserField(item.reward.ballType)
    : item.reward.itemField;
}

export const SHOP_ITEMS: readonly ShopItem[] = [
  {
    id: "great_ball",
    category: "ball",
    name: "Great Ball",
    shortName: "Great",
    emoji: "🔵",
    aliases: ["great", "greatball", "great_ball", "super", "superball"],
    cost: {
      kind: "ball",
      ballType: "pokeball",
      amount: SHOP_BALL_RATES.GREAT_BALL_COST_POKEBALLS,
    },
    reward: {
      kind: "ball",
      ballType: "greatball",
      amount: 1,
    },
  },
  {
    id: "ultra_ball",
    category: "ball",
    name: "Ultra Ball",
    shortName: "Ultra",
    emoji: "🟡",
    aliases: ["ultra", "ultraball", "ultra_ball"],
    cost: {
      kind: "ball",
      ballType: "greatball",
      amount: SHOP_BALL_RATES.ULTRA_BALL_COST_GREATBALLS,
    },
    reward: {
      kind: "ball",
      ballType: "ultraball",
      amount: 1,
    },
  },
  {
    id: "master_ball",
    category: "ball",
    name: "Master Ball",
    shortName: "Master",
    emoji: "🟣",
    aliases: ["master", "masterball", "master_ball"],
    cost: {
      kind: "ball",
      ballType: "ultraball",
      amount: SHOP_BALL_RATES.MASTER_BALL_COST_ULTRABALLS,
    },
    reward: {
      kind: "ball",
      ballType: "masterball",
      amount: 1,
    },
  },
  {
    id: "rare_candy",
    category: "item",
    name: "Rare Candy",
    shortName: "Candy",
    emoji: "🍬",
    aliases: ["candy", "rarecandy", "rare_candy", "caramelo", "carameloraro"],
    cost: {
      kind: "ball",
      ballType: "pokeball",
      amount: SHOP_ITEM_RATES.RARE_CANDY_COST_POKEBALLS,
    },
    reward: {
      kind: "item",
      itemField: "rareCandies",
      emoji: "🍬",
      amount: 1,
    },
  },
  {
    id: "incense",
    category: "item",
    name: "Incense",
    shortName: "Incense",
    emoji: "🌿",
    aliases: ["incense", "lure", "incienso"],
    cost: {
      kind: "ball",
      ballType: "pokeball",
      amount: SHOP_ITEM_RATES.INCENSE_COST_POKEBALLS,
    },
    reward: {
      kind: "item",
      itemField: "incenses",
      emoji: "🌿",
      amount: 1,
    },
  },
];

export function findShopItemById(id: string): ShopItem | undefined {
  return SHOP_ITEMS.find((item) => item.id === id);
}

export function resolveShopItem(query: string): ShopItem | undefined {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return undefined;
  return SHOP_ITEMS.find((item) => item.id === normalized || item.aliases.includes(normalized));
}
