import { afterEach, describe, expect, it, vi } from "vitest";

import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import { POKEMON_MENU_TIMEOUT_MS } from "../../../src/features/pokemon/pokemon.service.js";
import { createMockPokemon, createTestBot } from "../../harness/testHarness.js";

interface InlineButton {
  text?: string;
  callback_data?: string;
}

function getInlineButtons(replyMarkup: unknown): InlineButton[] {
  const markup = replyMarkup as { inline_keyboard?: InlineButton[][] } | undefined;
  return markup?.inline_keyboard?.flat() ?? [];
}

describe("Minimalist Concurrent /evolve, /shiny, and /release", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows two trainers to run /evolve simultaneously in the same group with zero photos", async () => {
    const { dispatchCommand, dispatchCallback, client, userDataSource } = await createTestBot();
    const groupId = -100777;

    userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: BigInt(1001),
        username: "ash",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [
          createMockPokemon("charmander", "fire", { id: 11, timesCaught: 3 }),
          createMockPokemon("pidgey", "normal", { id: 12, timesCaught: 1 }),
        ],
      }),
    );
    userDataSource.seedUser(
      new UserEntity({
        id: 2,
        telegramId: BigInt(1002),
        username: "gary",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [
          createMockPokemon("charmander", "fire", { id: 21, timesCaught: 4 }),
          createMockPokemon("rattata", "normal", { id: 22, timesCaught: 1 }),
        ],
      }),
    );

    // Both trainers invoke /evolve concurrently in the same group
    await Promise.all([
      dispatchCommand("/evolve", { fromId: 1001, username: "ash", chatId: groupId, isGroup: true }),
      dispatchCommand("/evolve", {
        fromId: 1002,
        username: "gary",
        chatId: groupId,
        isGroup: true,
      }),
    ]);

    expect(client.getCalls("sendMediaGroup")).toHaveLength(0);
    expect(client.getCalls("sendPhoto")).toHaveLength(0);

    const menus = client.getSentMessages();
    expect(menus).toHaveLength(2);
    // Only eligible pokemon appear, never ineligible ones like pidgey/rattata
    expect(menus.every((m) => m.text?.includes("Charmander"))).toBe(true);
    expect(menus.some((m) => m.text?.includes("Pidgey") || m.text?.includes("Rattata"))).toBe(
      false,
    );

    // Anti-hijack: Gary cannot click Ash's button
    await dispatchCallback("pkmn:evolve:go:11:0:1001", {
      fromId: 1002,
      username: "gary",
      chatId: groupId,
      isGroup: true,
      messageId: 1000,
    });
    expect((await userDataSource.findUserByTelegramId(1001))?.pokemons[0]?.name).toBe("charmander");

    // Both complete their evolutions concurrently without interfering
    await Promise.all([
      dispatchCallback("pkmn:evolve:go:11:0:1001", {
        fromId: 1001,
        username: "ash",
        chatId: groupId,
        isGroup: true,
        messageId: 1000,
      }),
      dispatchCallback("pkmn:evolve:go:21:0:1002", {
        fromId: 1002,
        username: "gary",
        chatId: groupId,
        isGroup: true,
        messageId: 1001,
      }),
    ]);

    expect((await userDataSource.findUserByTelegramId(1001))?.pokemons[0]?.name).toBe("charmeleon");
    expect((await userDataSource.findUserByTelegramId(1002))?.pokemons[0]?.name).toBe("charmeleon");
  });

  it("prevents duplicate evolutions on rapid double-tap via per-user lock", async () => {
    let evolveCalls = 0;
    const { dispatchCallback, userDataSource } = await createTestBot({
      pokeApiService: {
        evolvePokemon: async (pokemon) => {
          evolveCalls += 1;
          await new Promise((resolve) => setTimeout(resolve, 40));
          return createMockPokemon("charmeleon", "fire", {
            id: pokemon.id,
            timesCaught: pokemon.timesCaught,
          });
        },
      },
    });

    userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: BigInt(1010),
        username: "fast_tapper",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [createMockPokemon("charmander", "fire", { id: 31, timesCaught: 6 })],
      }),
    );

    await Promise.all([
      dispatchCallback("pkmn:evolve:go:31:0:1010", {
        fromId: 1010,
        chatId: -100778,
        isGroup: true,
        messageId: 1000,
      }),
      dispatchCallback("pkmn:evolve:go:31:0:1010", {
        fromId: 1010,
        chatId: -100778,
        isGroup: true,
        messageId: 1000,
      }),
    ]);

    expect(evolveCalls).toBe(1);
  });

  it("allows two trainers to run /shiny concurrently with zero photos and supports direct /shiny <name>", async () => {
    const { dispatchCommand, dispatchCallback, client, userDataSource } = await createTestBot();
    const groupId = -100888;

    userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: BigInt(2001),
        username: "misty",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [
          createMockPokemon("staryu", "water", { id: 41, timesCaught: 12, isShiny: false }),
          createMockPokemon("goldeen", "water", { id: 42, timesCaught: 1, isShiny: false }),
        ],
      }),
    );
    userDataSource.seedUser(
      new UserEntity({
        id: 2,
        telegramId: BigInt(2002),
        username: "brock",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [createMockPokemon("onix", "rock", { id: 51, timesCaught: 10, isShiny: false })],
      }),
    );

    await Promise.all([
      dispatchCommand("/shiny", {
        fromId: 2001,
        username: "misty",
        chatId: groupId,
        isGroup: true,
      }),
      dispatchCommand("/shiny onix", {
        fromId: 2002,
        username: "brock",
        chatId: groupId,
        isGroup: true,
      }),
    ]);

    expect(client.getCalls("sendMediaGroup")).toHaveLength(0);
    expect(client.getCalls("sendPhoto")).toHaveLength(0);

    expect((await userDataSource.findUserByTelegramId(2002))?.pokemons[0]?.isShiny).toBe(true);

    // Misty unlocks Staryu via inline button
    await dispatchCallback("pkmn:shiny:go:41:0:2001", {
      fromId: 2001,
      username: "misty",
      chatId: groupId,
      isGroup: true,
      messageId: 1000,
    });

    const refreshedMisty = await userDataSource.findUserByTelegramId(2001);
    expect(refreshedMisty?.pokemons.find((p) => p.id === 41)?.isShiny).toBe(true);
    expect(refreshedMisty?.pokemons.find((p) => p.id === 41)?.timesCaught).toBe(2);
  });

  it("supports direct /release <name> without re-opening the full list and paginates /release", async () => {
    const { dispatchCommand, dispatchCallback, client, userDataSource } = await createTestBot();
    const userId = 3001;

    const manyPokemons = Array.from({ length: 10 }, (_, idx) =>
      createMockPokemon(`mon${idx + 1}`, "normal", {
        id: 200 + idx,
        isInParty: idx < 6,
      }),
    );
    userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: BigInt(userId),
        username: "collector",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: manyPokemons,
        pokeballs: 0,
      }),
    );

    // 1. /release without args paginates (8 per page -> page 1/2 with Next button)
    await dispatchCommand("/release", { fromId: userId, username: "collector" });
    const page1Buttons = getInlineButtons(client.getSentMessages()[0]?.reply_markup);
    expect(page1Buttons.some((b) => b.callback_data === `pkmn:rel:page:1:${userId}`)).toBe(true);
    expect(page1Buttons.some((b) => b.callback_data === `pkmn:rel:cancel:${userId}`)).toBe(true);

    await dispatchCallback(`pkmn:rel:page:1:${userId}`, { fromId: userId, messageId: 1000 });
    const page2Edit = client.getEditedMessages().at(-1);
    expect(page2Edit?.text).toContain("(2/2)");
    expect(
      getInlineButtons(page2Edit?.reply_markup).some(
        (b) => b.callback_data === `pkmn:rel:page:0:${userId}`,
      ),
    ).toBe(true);

    // 2. /release <name> opens direct 1-click confirmation and finishes with compact receipt
    client.clear();
    await dispatchCommand("/release mon9", { fromId: userId, username: "collector" });
    const confirmMsg = client.getSentMessages()[0];
    expect(confirmMsg?.text).toContain("Release Pokémon Confirmation");
    expect(confirmMsg?.text).toContain("Mon9");
    const confirmButtons = getInlineButtons(confirmMsg?.reply_markup);
    expect(
      confirmButtons.some((b) => b.callback_data === `pkmn:rel:do:208:0:direct:${userId}`),
    ).toBe(true);

    await dispatchCallback(`pkmn:rel:do:208:0:direct:${userId}`, {
      fromId: userId,
      messageId: 1001,
    });
    const receipt = client.getEditedMessages().at(-1);
    expect(receipt?.text).toContain("Released *Mon9*");
    expect(getInlineButtons(receipt?.reply_markup)).toHaveLength(0);
    expect((await userDataSource.findUserByTelegramId(userId))?.pokemons).toHaveLength(9);
  });

  it("rejects /evolve and /shiny in private chats", async () => {
    const { dispatchCommand, client, userDataSource } = await createTestBot();
    const userId = 4000;

    userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: BigInt(userId),
        username: "solo_user",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [createMockPokemon("charmander", "fire", { id: 499, timesCaught: 15 })],
      }),
    );

    await dispatchCommand("/evolve charmander", { fromId: userId, username: "solo_user" });
    expect(client.getSentMessages()[0]?.text).toContain("only available in group chats");
    expect((await userDataSource.findUserByTelegramId(userId))?.pokemons[0]?.name).toBe(
      "charmander",
    );

    client.clear();
    await dispatchCommand("/shiny charmander", { fromId: userId, username: "solo_user" });
    expect(client.getSentMessages()[0]?.text).toContain("only available in group chats");
    expect((await userDataSource.findUserByTelegramId(userId))?.pokemons[0]?.isShiny).toBe(false);
  });

  it("closes menus on button tap and silently auto-deletes inactive /evolve menus after timeout", async () => {
    vi.useFakeTimers();
    const { dispatchCommand, dispatchCallback, client, userDataSource } = await createTestBot();
    const userId = 4001;
    const groupId = -100999;

    userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: BigInt(userId),
        username: "idle_user",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [
          createMockPokemon("charmander", "fire", { id: 501, timesCaught: 12 }),
          createMockPokemon("bulbasaur", "grass", { id: 502, timesCaught: 12 }),
        ],
      }),
    );

    // Open /evolve and close explicitly -> immediate delete
    await dispatchCommand("/evolve", {
      fromId: userId,
      username: "idle_user",
      chatId: groupId,
      isGroup: true,
    });
    expect(client.getSentMessages()[0]?.text).not.toContain("Auto-closes");
    await dispatchCallback(`pkmn:evolve:close:${userId}`, {
      fromId: userId,
      chatId: groupId,
      isGroup: true,
      messageId: 1000,
    });
    expect(client.getCalls("deleteMessage")).toHaveLength(1);

    // Open /shiny and leave idle -> auto-deletes after POKEMON_MENU_TIMEOUT_MS
    client.clear();
    await dispatchCommand("/shiny", {
      fromId: userId,
      username: "idle_user",
      chatId: groupId,
      isGroup: true,
    });
    await vi.advanceTimersByTimeAsync(POKEMON_MENU_TIMEOUT_MS - 5_000);
    expect(client.getCalls("deleteMessage")).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(client.getCalls("deleteMessage")).toHaveLength(1);
    expect(client.getCalls("deleteMessage")[0]?.payload.message_id).toBe(1001);
  });
});
