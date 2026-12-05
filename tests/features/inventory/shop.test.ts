import { beforeEach, describe, expect, it } from "vitest";
import { createTestBot, type TestBotContext } from "../../harness/testHarness.js";
import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import {
  formatShopMessage,
  parseShopPurchaseArgs,
} from "../../../src/features/inventory/inventory.service.js";
import {
  resolveShopItem,
  SHOP_BALL_RATES,
  SHOP_ITEMS,
} from "../../../src/features/inventory/shop.config.js";

describe("Shop Config & Service Unit Tests", () => {
  it("uses the configured ball exchange rates", () => {
    expect(SHOP_BALL_RATES.GREAT_BALL_COST_POKEBALLS).toBe(5);
    expect(SHOP_BALL_RATES.ULTRA_BALL_COST_GREATBALLS).toBe(5);
    expect(SHOP_BALL_RATES.MASTER_BALL_COST_ULTRABALLS).toBe(20);
    expect(SHOP_ITEMS.map((item) => item.id)).toEqual(["great_ball", "ultra_ball", "master_ball"]);
  });

  it("resolves shop items by id and aliases", () => {
    expect(resolveShopItem("great")?.id).toBe("great_ball");
    expect(resolveShopItem("super")?.id).toBe("great_ball");
    expect(resolveShopItem("ULTRA")?.id).toBe("ultra_ball");
    expect(resolveShopItem("masterball")?.id).toBe("master_ball");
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

    const message = formatShopMessage(user, "✅ Purchased 1 🔵 Great Ball!");
    expect(message).toContain("Trainer Shop");
    expect(message).toContain("@red\\_trainer");
    expect(message).toContain("Pokéball: 15");
    expect(message).toContain("Great: 5");
    expect(message).toContain("Ultra: 20");
    expect(message).toContain("Master: 1");
    expect(message).toContain("✅ Purchased 1 🔵 Great Ball!");
  });
});

describe("Shop Bot Commands & Callbacks Integration", () => {
  let botCtx: TestBotContext;

  beforeEach(async () => {
    botCtx = await createTestBot();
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
    expect(msgs[0]?.text).toContain("Trainer Shop");
    expect(msgs[0]?.text).toContain("5 🔴 Pokéballs → 1 🔵");
    expect(msgs[0]?.text).toContain("5 🔵 Great Balls → 1 🟡");
    expect(msgs[0]?.text).toContain("20 🟡 Ultra Balls → 1 🟣");
  });

  it("/shop supports direct text purchases across all ball tiers", async () => {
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
    expect(botCtx.client.getEditedMessages()[0]?.text).toContain("Purchased 1 🔵 Great Ball!");
  });
});
