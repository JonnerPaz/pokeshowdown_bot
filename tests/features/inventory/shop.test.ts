import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestBot, type TestBotContext } from "../../harness/testHarness.js";
import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import {
  formatShopMessage,
  formatShopPurchaseReceipt,
  parseShopPurchaseArgs,
} from "../../../src/features/inventory/inventory.service.js";
import {
  resolveShopItem,
  SHOP_BALL_RATES,
  SHOP_ITEMS,
  SHOP_MENU_TIMEOUT_MS,
} from "../../../src/features/inventory/shop.config.js";

interface InlineButton {
  text?: string;
  callback_data?: string;
}

function getInlineButtons(replyMarkup: unknown): InlineButton[] {
  const markup = replyMarkup as { inline_keyboard?: InlineButton[][] } | undefined;
  return markup?.inline_keyboard?.flat() ?? [];
}

describe("Shop Config & Service Unit Tests", () => {
  it("uses the configured ball exchange rates", () => {
    expect(SHOP_BALL_RATES.GREAT_BALL_COST_POKEBALLS).toBe(5);
    expect(SHOP_BALL_RATES.ULTRA_BALL_COST_GREATBALLS).toBe(5);
    expect(SHOP_BALL_RATES.MASTER_BALL_COST_ULTRABALLS).toBe(20);
    expect(SHOP_ITEMS.map((item) => item.id)).toEqual([
      "great_ball",
      "ultra_ball",
      "master_ball",
      "rare_candy",
      "incense",
    ]);
  });

  it("resolves shop items by id and aliases", () => {
    expect(resolveShopItem("great")?.id).toBe("great_ball");
    expect(resolveShopItem("super")?.id).toBe("great_ball");
    expect(resolveShopItem("ULTRA")?.id).toBe("ultra_ball");
    expect(resolveShopItem("masterball")?.id).toBe("master_ball");
    expect(resolveShopItem("candy")?.id).toBe("rare_candy");
    expect(resolveShopItem("incienso")?.id).toBe("incense");
    expect(resolveShopItem("potion")).toBeUndefined();
  });

  it("parses shop command arguments cleanly", () => {
    expect(parseShopPurchaseArgs("/shop")).toEqual({ kind: "menu" });
    expect(parseShopPurchaseArgs("/tienda")).toEqual({ kind: "menu" });

    const single = parseShopPurchaseArgs("/shop great");
    expect(single.kind).toBe("purchase");
    if (single.kind === "purchase") {
      expect(single.item.id).toBe("great_ball");
      expect(single.quantity).toBe(1);
    }

    const withBuy = parseShopPurchaseArgs("/shop buy ultra 3");
    expect(withBuy.kind).toBe("purchase");
    if (withBuy.kind === "purchase") {
      expect(withBuy.item.id).toBe("ultra_ball");
      expect(withBuy.quantity).toBe(3);
    }

    expect(parseShopPurchaseArgs("/shop unknown").kind).toBe("error");
    expect(parseShopPurchaseArgs("/shop great 0").kind).toBe("error");
    expect(parseShopPurchaseArgs("/shop great abc").kind).toBe("error");
    expect(parseShopPurchaseArgs("/shop great 101").kind).toBe("error");
  });

  it("formats shop message with balances and rates", () => {
    const user = new UserEntity({
      id: 1,
      telegramId: 100,
      username: "red_trainer",
      createdAt: new Date(),
      updatedAt: new Date(),
      pokemons: [],
      pokeballs: 15,
      greatballs: 5,
      ultraballs: 20,
      masterballs: 1,
    });

    const message = formatShopMessage(user, "✅ Exchanged *5 🔴 → 1 🔵 Great Ball*!");
    expect(message).toContain("Poké Mart");
    expect(message).toContain("@red\\_trainer");
    expect(message).toContain("Pokéball: *15*");
    expect(message).toContain("Great: *5*");
    expect(message).toContain("Ultra: *20*");
    expect(message).toContain("Master: *1*");
    expect(message).toContain("(can buy 3)");
    expect(message).toContain("✅ Exchanged *5 🔴 → 1 🔵 Great Ball*!");
    expect(message).not.toContain("Auto-closes");
  });

  it("formats compact purchase receipt with singular/plural labels and updated balance", () => {
    const user = new UserEntity({
      id: 1,
      telegramId: 100,
      username: "red_trainer",
      createdAt: new Date(),
      updatedAt: new Date(),
      pokemons: [],
      pokeballs: 5,
      greatballs: 7,
      ultraballs: 0,
      masterballs: 1,
    });

    const greatItem = SHOP_ITEMS[0]!;
    const singleReceipt = formatShopPurchaseReceipt(user, greatItem, 1);
    expect(singleReceipt).toContain("Purchase Complete!");
    expect(singleReceipt).toContain("@red\\_trainer");
    expect(singleReceipt).toContain("Exchanged *5 🔴 → 1 🔵 Great Ball*");
    expect(singleReceipt).toContain("🔴 *5*");
    expect(singleReceipt).toContain("🔵 *7*");
    expect(singleReceipt).not.toContain("Poké Mart");

    const pluralReceipt = formatShopPurchaseReceipt(user, greatItem, 2);
    expect(pluralReceipt).toContain("Exchanged *10 🔴 → 2 🔵 Great Balls*");
  });
});

describe("Shop Bot Commands & Callbacks Integration", () => {
  let botCtx: TestBotContext;

  beforeEach(async () => {
    botCtx = await createTestBot();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("/shop rejects unregistered users", async () => {
    await botCtx.dispatchCommand("/shop", { fromId: 999 });
    const msgs = botCtx.client.getSentMessages();
    expect(msgs[0]?.text).toContain("You are not registered");
  });

  it("/shop opens the interactive shop menu with inline buttons", async () => {
    botCtx.userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: 101,
        username: "misty",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [],
        pokeballs: 12,
        greatballs: 5,
        ultraballs: 20,
        masterballs: 0,
      }),
    );

    await botCtx.dispatchCommand("/shop", { fromId: 101, username: "misty" });
    const msgs = botCtx.client.getSentMessages();
    expect(msgs.length).toBe(1);
    expect(msgs[0]?.text).toContain("Poké Mart");
    expect(msgs[0]?.text).toContain("5 🔴 → 1 🔵");
    expect(msgs[0]?.text).toContain("5 🔵 → 1 🟡");
    expect(msgs[0]?.text).toContain("20 🟡 → 1 🟣");
    expect(msgs[0]?.text).toContain("(can buy 2)");

    const buttons = getInlineButtons(msgs[0]?.reply_markup);
    expect(buttons.some((b) => b.callback_data === "shop:buy:great_ball:1:101")).toBe(true);
    expect(buttons.some((b) => b.callback_data === "shop:buy:great_ball:2:101")).toBe(true);
    expect(buttons.some((b) => b.callback_data === "shop:close:101")).toBe(true);
  });

  it("/shop supports direct text purchases with a compact receipt (no menu buttons or auto-delete)", async () => {
    vi.useFakeTimers();
    botCtx.userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: 101,
        username: "ash",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [],
        pokeballs: 10,
        greatballs: 5,
        ultraballs: 20,
        masterballs: 0,
      }),
    );

    await botCtx.dispatchCommand("/shop great 2", { fromId: 101, username: "ash" });
    await botCtx.dispatchCommand("/shop ultra", { fromId: 101, username: "ash" });
    await botCtx.dispatchCommand("/shop master", { fromId: 101, username: "ash" });

    const msgs = botCtx.client.getSentMessages();
    expect(msgs).toHaveLength(3);
    expect(msgs[0]?.text).toContain("Purchase Complete!");
    expect(msgs[0]?.text).toContain("Exchanged *10 🔴 → 2 🔵 Great Balls*");
    expect(msgs[0]?.text).not.toContain("Poké Mart");
    expect(msgs[0]?.reply_markup).toBeUndefined();

    expect(msgs[1]?.text).toContain("Exchanged *5 🔵 → 1 🟡 Ultra Ball*");
    expect(msgs[1]?.reply_markup).toBeUndefined();

    expect(msgs[2]?.text).toContain("Exchanged *20 🟡 → 1 🟣 Master Ball*");
    expect(msgs[2]?.reply_markup).toBeUndefined();

    await vi.advanceTimersByTimeAsync(SHOP_MENU_TIMEOUT_MS + 10_000);
    expect(botCtx.client.getCalls("deleteMessage")).toHaveLength(0);

    const updated = await botCtx.userDataSource.findUserByTelegramId(101);
    expect(updated?.pokeballs).toBe(0);
    expect(updated?.greatballs).toBe(2); // 5 + 2 - 5
    expect(updated?.ultraballs).toBe(1); // 20 + 1 - 20
    expect(updated?.masterballs).toBe(1);
  });

  it("/shop rejects purchases with insufficient balls without going negative", async () => {
    botCtx.userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: 101,
        username: "brock",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [],
        pokeballs: 4,
        greatballs: 0,
        ultraballs: 0,
        masterballs: 0,
      }),
    );

    await botCtx.dispatchCommand("/shop great", { fromId: 101, username: "brock" });
    const msgs = botCtx.client.getSentMessages();
    expect(msgs[0]?.text).toContain("Not enough");
    expect(msgs[0]?.text).toContain("need 5, but you have 4");

    const unchanged = await botCtx.userDataSource.findUserByTelegramId(101);
    expect(unchanged?.pokeballs).toBe(4);
    expect(unchanged?.greatballs).toBe(0);
  });

  it("handles inline shop purchase callbacks and blocks other users from hijacking", async () => {
    botCtx.userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: 101,
        username: "gary",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [],
        pokeballs: 7,
        greatballs: 1,
        ultraballs: 0,
        masterballs: 0,
      }),
    );

    await botCtx.dispatchCommand("/shop", { fromId: 101, username: "gary" });
    const messageId = 1;

    // Another user tries to click Gary's shop button
    await botCtx.dispatchCallback("shop:buy:great_ball:101", {
      fromId: 202,
      username: "stranger",
      messageId,
    });
    const afterHijack = await botCtx.userDataSource.findUserByTelegramId(101);
    expect(afterHijack?.pokeballs).toBe(7);
    expect(afterHijack?.greatballs).toBe(1);
    expect(botCtx.client.getEditedMessages().length).toBe(0);

    // Owner clicks the button
    await botCtx.dispatchCallback("shop:buy:great_ball:101", {
      fromId: 101,
      username: "gary",
      messageId,
    });
    const afterBuy = await botCtx.userDataSource.findUserByTelegramId(101);
    expect(afterBuy?.pokeballs).toBe(2);
    expect(afterBuy?.greatballs).toBe(2);
    expect(botCtx.client.getEditedMessages()[0]?.text).toContain(
      "Exchanged *5 🔴 → 1 🔵 Great Ball*!",
    );
  });

  it("supports quick bulk inline purchases and closes the shop via cancel button (owner only)", async () => {
    botCtx.userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: 105,
        username: "may",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [],
        pokeballs: 15,
        greatballs: 0,
        ultraballs: 0,
        masterballs: 0,
      }),
    );

    await botCtx.dispatchCommand("/shop", { fromId: 105, username: "may" });
    const sentId = 1000;

    // Quick bulk purchase x3
    await botCtx.dispatchCallback("shop:buy:great_ball:3:105", {
      fromId: 105,
      username: "may",
      messageId: sentId,
    });
    const afterBulk = await botCtx.userDataSource.findUserByTelegramId(105);
    expect(afterBulk?.pokeballs).toBe(0);
    expect(afterBulk?.greatballs).toBe(3);

    // Another user cannot close May's shop
    await botCtx.dispatchCallback("shop:close:105", {
      fromId: 202,
      username: "stranger",
      messageId: sentId,
    });
    expect(botCtx.client.getCalls("deleteMessage")).toHaveLength(0);

    // Owner closes the shop -> deletes message
    await botCtx.dispatchCallback("shop:close:105", {
      fromId: 105,
      username: "may",
      messageId: sentId,
    });
    const deleteCalls = botCtx.client.getCalls("deleteMessage");
    expect(deleteCalls).toHaveLength(1);
    expect(deleteCalls[0]?.payload.message_id).toBe(sentId);
  });

  it("auto-deletes inactive shop messages after timeout and resets the timer on purchase", async () => {
    vi.useFakeTimers();
    botCtx.userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: 106,
        username: "dawn",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [],
        pokeballs: 10,
        greatballs: 0,
        ultraballs: 0,
        masterballs: 0,
      }),
    );

    await botCtx.dispatchCommand("/shop", { fromId: 106, username: "dawn" });
    const sentMsgId = 1000;

    // Advance partway through the timeout -> not deleted yet
    await vi.advanceTimersByTimeAsync(SHOP_MENU_TIMEOUT_MS - 10_000);
    expect(botCtx.client.getCalls("deleteMessage")).toHaveLength(0);

    // Buying resets the inactivity timer
    await botCtx.dispatchCallback("shop:buy:great_ball:1:106", {
      fromId: 106,
      username: "dawn",
      messageId: sentMsgId,
    });
    await vi.advanceTimersByTimeAsync(SHOP_MENU_TIMEOUT_MS - 10_000);
    expect(botCtx.client.getCalls("deleteMessage")).toHaveLength(0);

    // After full timeout without further interaction -> deleted automatically
    await vi.advanceTimersByTimeAsync(10_000);
    const deleteCalls = botCtx.client.getCalls("deleteMessage");
    expect(deleteCalls).toHaveLength(1);
    expect(deleteCalls[0]?.payload.chat_id).toBe(106);
    expect(deleteCalls[0]?.payload.message_id).toBe(sentMsgId);
  });
});
