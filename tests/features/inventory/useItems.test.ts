import { describe, expect, it } from "vitest";

import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import { GroupEncounterService } from "../../../src/features/pokemon/groupEncounter.service.js";
import { createMockPokemon, createTestBot } from "../../harness/testHarness.js";

describe("Shop Items & /use Integration (Rare Candy & Incense)", () => {
  it("buys Rare Candy and Incense via /shop and shows them in /bag", async () => {
    const { dispatchCommand, client, userDataSource } = await createTestBot();
    const userId = 6101;

    userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: userId,
        username: "red",
        pokeballs: 30,
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [createMockPokemon("pikachu", "electric", { id: 101, timesCaught: 2 })],
      }),
    );

    // Buy 1 Rare Candy (10 Pokéballs)
    await dispatchCommand("/shop candy 1", { fromId: userId, username: "red" });
    expect(client.getSentMessages().at(-1)?.text).toContain("Purchase Complete!");
    expect(client.getSentMessages().at(-1)?.text).toContain("Rare Candy");

    // Buy 1 Incense (15 Pokéballs)
    client.clear();
    await dispatchCommand("/shop incense", { fromId: userId, username: "red" });
    expect(client.getSentMessages().at(-1)?.text).toContain("Incense");

    const updated = await userDataSource.findUserByTelegramId(userId);
    expect(updated?.pokeballs).toBe(5);
    expect(updated?.rareCandies).toBe(1);
    expect(updated?.incenses).toBe(1);

    // /bag shows both items and quick-use buttons
    client.clear();
    await dispatchCommand("/bag", { fromId: userId, username: "red" });
    const bagMsg = client.getSentMessages().at(-1);
    expect(bagMsg?.text).toContain("Rare Candy: 1");
    expect(bagMsg?.text).toContain("Incense: 1");
  });

  it("consumes Rare Candy with /use candy <name> and picker callback", async () => {
    const { dispatchCommand, dispatchCallback, client, userDataSource } = await createTestBot();
    const userId = 6102;

    userDataSource.seedUser(
      new UserEntity({
        id: 2,
        telegramId: userId,
        username: "blue",
        rareCandies: 2,
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [createMockPokemon("charmander", "fire", { id: 201, timesCaught: 2 })],
      }),
    );

    // 1. Direct command /use candy charmander
    await dispatchCommand("/use candy charmander", { fromId: userId, username: "blue" });
    expect(client.getSentMessages().at(-1)?.text).toContain("ate a Rare Candy");
    expect(client.getSentMessages().at(-1)?.text).toContain("Catches: *3x*");
    expect(client.getSentMessages().at(-1)?.text).toContain("Ready to evolve");

    let user = await userDataSource.findUserByTelegramId(userId);
    expect(user?.rareCandies).toBe(1);
    expect(user?.pokemons[0]?.timesCaught).toBe(3);

    // 2. Callback picker inv:candy:pick
    client.clear();
    await dispatchCallback("inv:candy:pick:201:6102", { fromId: userId, username: "blue" });
    user = await userDataSource.findUserByTelegramId(userId);
    expect(user?.rareCandies).toBe(0);
    expect(user?.pokemons[0]?.timesCaught).toBe(4);

    // 3. Rejects when out of candies
    client.clear();
    await dispatchCommand("/use candy charmander", { fromId: userId, username: "blue" });
    expect(client.getSentMessages().at(-1)?.text).toContain("don't have any 🍬 Rare Candies");
  });

  it("consumes Incense in groups, spawns a wild Pokémon, and enforces 15m cooldown", async () => {
    const groupEncounterService = new GroupEncounterService();
    const { dispatchCommand, client, userDataSource } = await createTestBot({
      groupEncounterService,
    });
    const userId = 6103;
    const chatId = -1006103;

    userDataSource.seedUser(
      new UserEntity({
        id: 3,
        telegramId: userId,
        username: "leaf",
        incenses: 2,
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [createMockPokemon("bulbasaur", "grass", { id: 301 })],
      }),
    );

    // 1. Rejected in DM (doesn't consume incense)
    await dispatchCommand("/use incense", { fromId: userId, username: "leaf" });
    expect(client.getSentMessages().at(-1)?.text).toContain("only be used inside a Telegram group");
    expect((await userDataSource.findUserByTelegramId(userId))?.incenses).toBe(2);

    // 2. Succeeds in group & spawns wild Pokemon
    client.clear();
    await dispatchCommand("/use incense", {
      fromId: userId,
      username: "leaf",
      chatId,
      isGroup: true,
    });
    const photos = client.getCalls("sendPhoto");
    expect(photos).toHaveLength(1);
    expect(String(photos[0]?.payload.caption ?? "")).toContain("lit an Incense");
    expect((await userDataSource.findUserByTelegramId(userId))?.incenses).toBe(1);

    // 3. Blocked while encounter is active
    client.clear();
    await dispatchCommand("/use incense", {
      fromId: userId,
      username: "leaf",
      chatId,
      isGroup: true,
    });
    expect(client.getSentMessages().at(-1)?.text).toContain("already a wild Pokémon active");

    // 4. Clear encounter, still blocked by 15m cooldown
    groupEncounterService.clearActiveEncounters();
    // Simulate only cooldown remaining (clearActiveEncounters clears cooldowns too, so re-record)
    groupEncounterService.recordIncenseUse(chatId);
    client.clear();
    await dispatchCommand("/use incense", {
      fromId: userId,
      username: "leaf",
      chatId,
      isGroup: true,
    });
    expect(client.getSentMessages().at(-1)?.text).toContain("Incense is on cooldown");
    expect((await userDataSource.findUserByTelegramId(userId))?.incenses).toBe(1);
  });
});
