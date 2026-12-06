import { describe, expect, it } from "vitest";
import type { Update } from "grammy/types";

import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import { createMockPokemon, createTestBot } from "../../harness/testHarness.js";

function seedTrainer(
  id: number,
  telegramId: number,
  username: string,
  overrides: Partial<UserEntity> = {},
): UserEntity {
  return new UserEntity({
    id,
    telegramId: BigInt(telegramId),
    username,
    pokeballs: 5,
    greatballs: 2,
    ultraballs: 0,
    masterballs: 0,
    dailyStreak: 1,
    lastDailyAt: new Date("2026-12-03T08:00:00Z"),
    wins: 3,
    losses: 1,
    pokemons: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });
}

describe("Admin feature commands", () => {
  it("denies access fail-closed when GENERATE_ALLOWED_USERNAME is unset or caller is not admin", async () => {
    const unsetBot = await createTestBot({ generateAllowedUsername: null });
    await unsetBot.dispatchCommand("/giveballs @ash ultraball 5", {
      fromId: 1001,
      username: "admin_user",
    });
    expect(unsetBot.client.getSentMessages().at(-1)?.text).toContain("restricted");

    const bot = await createTestBot({ generateAllowedUsername: "@Admin_User" });
    await bot.dispatchCommand("/giveballs @ash ultraball 5", {
      fromId: 2002,
      username: "regular_player",
    });
    expect(bot.client.getSentMessages().at(-1)?.text).toContain("restricted");

    await bot.dispatchCommand("/adminstats", { fromId: 2002, username: "regular_player" });
    expect(bot.client.getSentMessages().at(-1)?.text).toContain("restricted");
  });

  it("supports /giveballs by username, telegramId, reply in group, and 'all' pack", async () => {
    const bot = await createTestBot({ generateAllowedUsername: "admin_user" });
    const ash = seedTrainer(1, 30001, "ash");
    bot.userDataSource.seedUser(ash);

    // By @username
    await bot.dispatchCommand("/giveballs @ash ultraball 10", {
      fromId: 1001,
      username: "admin_user",
    });
    expect(bot.client.getSentMessages().at(-1)?.text).toContain("An administrator gifted you");
    const updatedAfterUltra = await bot.userDataSource.findUserByTelegramId(30001);
    expect(updatedAfterUltra?.ultraballs).toBe(10);

    // By telegramId + 'all' pack
    await bot.dispatchCommand("/regalar_bolas 30001 all 2", {
      fromId: 1001,
      username: "admin_user",
    });
    const updatedAfterAll = await bot.userDataSource.findUserByTelegramId(30001);
    expect(updatedAfterAll?.pokeballs).toBe(7);
    expect(updatedAfterAll?.greatballs).toBe(4);
    expect(updatedAfterAll?.ultraballs).toBe(12);
    expect(updatedAfterAll?.masterballs).toBe(2);

    // By replying to a user's message in a group
    await bot.dispatchUpdate({
      update_id: 777,
      message: {
        message_id: 500,
        date: Math.floor(Date.now() / 1000),
        chat: { id: -100999, type: "group", title: "Pallet Group" },
        from: { id: 1001, is_bot: false, first_name: "Admin", username: "admin_user" },
        text: "/giveballs masterball 1",
        entities: [{ type: "bot_command", offset: 0, length: 10 }],
        reply_to_message: {
          message_id: 499,
          date: Math.floor(Date.now() / 1000),
          chat: { id: -100999, type: "group", title: "Pallet Group" },
          from: { id: 30001, is_bot: false, first_name: "Ash", username: "ash" },
          text: "hello!",
        },
      },
    } as unknown as Update);

    const updatedAfterReply = await bot.userDataSource.findUserByTelegramId(30001);
    expect(updatedAfterReply?.masterballs).toBe(3);

    // Invalid amount (> 999)
    await bot.dispatchCommand("/giveballs @ash pokeball 1000", {
      fromId: 1001,
      username: "admin_user",
    });
    expect(bot.client.getSentMessages().at(-1)?.text).toContain("between 1 and 999");
  });

  it("supports /givepokemon normal, shiny, stacking duplicates, and PC box overflow", async () => {
    const bot = await createTestBot({ generateAllowedUsername: "admin_user" });
    const misty = seedTrainer(2, 30002, "misty");
    bot.userDataSource.seedUser(misty);

    // Gift shiny pikachu
    await bot.dispatchCommand("/givepokemon @misty pikachu shiny", {
      fromId: 1001,
      username: "admin_user",
    });

    const afterFirst = await bot.userDataSource.findUserByTelegramId(30002);
    expect(afterFirst?.pokemons).toHaveLength(1);
    expect(afterFirst?.pokemons[0]?.name).toBe("pikachu");
    expect(afterFirst?.pokemons[0]?.isShiny).toBe(true);
    expect(afterFirst?.pokemons[0]?.isInParty).toBe(true);

    // Gift shiny pikachu again -> stacks timesCaught
    await bot.dispatchCommand("/givepokemon @misty pikachu shiny", {
      fromId: 1001,
      username: "admin_user",
    });
    const afterSecond = await bot.userDataSource.findUserByTelegramId(30002);
    expect(afterSecond?.pokemons).toHaveLength(1);
    expect(afterSecond?.pokemons[0]?.timesCaught).toBe(2);

    // Fill party to 6 and gift another -> goes to PC box
    for (let i = 1; i <= 5; i += 1) {
      await bot.pokemonDataSource.createPokemon(
        createMockPokemon(`mon${i}`, "water", { id: null, isInParty: true }),
        afterSecond!,
      );
    }
    await bot.dispatchCommand("/givepokemon @misty pikachu", {
      fromId: 1001,
      username: "admin_user",
    });
    const afterBox = await bot.userDataSource.findUserByTelegramId(30002);
    expect(afterBox?.party).toHaveLength(6);
    expect(afterBox?.box).toHaveLength(1);
    expect(afterBox?.box[0]?.name).toBe("pikachu");
    expect(afterBox?.box[0]?.isShiny).toBe(false);
  });

  it("supports /userinfo, /resetdaily, and /adminstats", async () => {
    const bot = await createTestBot({ generateAllowedUsername: "admin_user" });
    const brock = seedTrainer(3, 30003, "brock", { pokeballs: 9, wins: 7, losses: 3 });
    bot.userDataSource.seedUser(brock);
    await bot.groupChatDataSource.upsertGroup(BigInt(-1008001), { title: "Pewter Gym" });

    await bot.dispatchCommand("/userinfo @brock", {
      fromId: 1001,
      username: "admin_user",
    });
    const infoMsg = bot.client.getSentMessages().at(-1)?.text ?? "";
    expect(infoMsg).toContain("@brock");
    expect(infoMsg).toContain("7W / 3L");
    expect(infoMsg).toContain("70%");

    await bot.dispatchCommand("/resetdaily @brock", {
      fromId: 1001,
      username: "admin_user",
    });
    const resetBrock = await bot.userDataSource.findUserByTelegramId(30003);
    expect(resetBrock?.lastDailyAt).toBeNull();

    await bot.dispatchCommand("/adminstats", {
      fromId: 1001,
      username: "admin_user",
    });
    const statsMsg = bot.client.getSentMessages().at(-1)?.text ?? "";
    expect(statsMsg).toContain("Registered Trainers: *1*");
    expect(statsMsg).toContain("Tracked Groups: *1*");
  });

  it("separates user /help from admin /adminhelp and hides admin commands in groups", async () => {
    const bot = await createTestBot({ generateAllowedUsername: "admin_user" });

    // Regular user /help -> never sees admin commands
    await bot.dispatchCommand("/help", { fromId: 40001, username: "normal_user" });
    const normalHelp = bot.client.getSentMessages().at(-1)?.text ?? "";
    expect(normalHelp).not.toContain("giveballs");
    expect(normalHelp).not.toContain("adminhelp");
    expect(normalHelp).not.toContain("generate_pokemon");

    // Admin /help in a group -> never exposes admin commands in the group
    await bot.dispatchCommand("/help", {
      fromId: 1001,
      username: "admin_user",
      chatId: -100777,
      isGroup: true,
    });
    const groupAdminHelp = bot.client.getSentMessages().at(-1)?.text ?? "";
    expect(groupAdminHelp).not.toContain("adminhelp");
    expect(groupAdminHelp).not.toContain("giveballs");

    // Admin /adminhelp in a group -> refuses to print list in public group
    await bot.dispatchCommand("/adminhelp", {
      fromId: 1001,
      username: "admin_user",
      chatId: -100777,
      isGroup: true,
    });
    expect(bot.client.getSentMessages().at(-1)?.text).toContain("private chat");

    // Admin /help in private -> hints at /adminhelp; /adminhelp in private -> prints admin list
    await bot.dispatchCommand("/help", { fromId: 1001, username: "admin_user" });
    expect(bot.client.getSentMessages().at(-1)?.text).toContain("/adminhelp");

    await bot.dispatchCommand("/adminhelp", { fromId: 1001, username: "admin_user" });
    const privateAdminHelp = bot.client.getSentMessages().at(-1)?.text ?? "";
    expect(privateAdminHelp).toContain("/giveballs");
    expect(privateAdminHelp).toContain("/givepokemon");
    expect(privateAdminHelp).toContain("/userinfo");
    expect(privateAdminHelp).toContain("/resetdaily");
    expect(privateAdminHelp).toContain("/adminstats");
  });

  it("/adminstats attaches a Mini App Admin Panel button in private chat when webAppUrl is set", async () => {
    const bot = await createTestBot({
      generateAllowedUsername: "admin_user",
      webAppUrl: "https://arena.example.com/",
    });

    await bot.dispatchCommand("/adminstats", { fromId: 1001, username: "admin_user" });
    const sent = bot.client.getSentMessages().at(-1);
    const markup = sent?.reply_markup as {
      inline_keyboard?: Array<Array<{ text?: string; web_app?: { url?: string } }>>;
    };
    expect(markup?.inline_keyboard?.[0]?.[0]?.web_app?.url).toBe("https://arena.example.com/admin");
  });
});
