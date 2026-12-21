import { describe, expect, it } from "vitest";

import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import { createMockPokemon, createTestBot } from "../../harness/testHarness.js";

function seedTrainer(
  bot: Awaited<ReturnType<typeof createTestBot>>,
  telegramId: number,
  username: string,
) {
  const user = new UserEntity({
    id: telegramId,
    telegramId,
    username,
    createdAt: new Date(),
    updatedAt: new Date(),
    pokemons: [
      createMockPokemon("pikachu", "electric", { id: telegramId * 10 + 1, isInParty: true }),
      createMockPokemon("charizard", "fire", { id: telegramId * 10 + 2, isInParty: true }),
      createMockPokemon("blastoise", "water", { id: telegramId * 10 + 3, isInParty: true }),
    ],
  });
  bot.userDataSource.seedUser(user);
  return user;
}

describe("Group Tournaments Bot Integration (/tournament)", () => {
  it("enforces group-only and Telegram group admin governance", async () => {
    const bot = await createTestBot({ webAppUrl: "https://arena.example.com" });
    const groupId = -100555;

    // DM rejected
    await bot.dispatchCommand("/tournament", { fromId: 101, username: "ash" });
    expect(
      bot.client.getSentMessages().some((m) => m.text?.includes("hosted in Telegram group chats")),
    ).toBe(true);

    bot.client.clear();

    // Non-admin in group rejected
    bot.client.setChatMemberStatus(groupId, 101, "member");
    await bot.dispatchCommand("/tournament 4 3v3", {
      fromId: 101,
      username: "ash",
      chatId: groupId,
      isGroup: true,
    });
    expect(
      bot.client
        .getSentMessages()
        .some((m) => m.text?.includes("Only Telegram group administrators")),
    ).toBe(true);

    bot.client.clear();

    // Admin creates tournament in group
    bot.client.setChatMemberStatus(groupId, 102, "administrator");
    await bot.dispatchCommand("/tournament 4 3v3", {
      fromId: 102,
      username: "oak",
      chatId: groupId,
      isGroup: true,
    });
    expect(
      bot.client.getSentMessages().some((m) => m.text?.includes("Group Tournament Registration")),
    ).toBe(true);

    const active = bot.mainBot.deps.tournamentService?.getActiveForChat(groupId);
    expect(active).not.toBeNull();
    expect(active?.maxPlayers).toBe(4);
    expect(active?.format).toBe("3v3");
  });

  it("supports joining, private DM team locking (party & /team preset), early start, and dual notifications", async () => {
    const bot = await createTestBot({ webAppUrl: "https://arena.example.com" });
    const groupId = -100666;
    bot.client.setChatMemberStatus(groupId, 1, "creator");

    const t1 = seedTrainer(bot, 1, "ash");
    const t2 = seedTrainer(bot, 2, "gary");
    const t3 = seedTrainer(bot, 3, "misty");
    const t4 = seedTrainer(bot, 4, "brock");

    // Save a /team preset for trainer 2
    const preset = await bot.mainBot.deps.teamPresetDataSource.savePreset({
      userId: t2.id!,
      name: "Kanto Core",
      format: "3v3",
      pokemonIds: [t2.pokemons[1]!.id!, t2.pokemons[2]!.id!],
    });

    await bot.dispatchCommand("/tournament 4 3v3", {
      fromId: 1,
      username: "ash",
      chatId: groupId,
      isGroup: true,
    });
    const tournament = bot.mainBot.deps.tournamentService!.getActiveForChat(groupId)!;

    // 4 trainers join in group -> each gets a DM prompt
    for (const u of [t1, t2, t3, t4]) {
      await bot.dispatchCallback(`tny:join:${tournament.id}`, {
        fromId: Number(u.telegramId),
        username: u.username,
        chatId: groupId,
        isGroup: true,
      });
    }
    expect(tournament.players).toHaveLength(4);

    // Trainer 2 locks saved preset in DM; others lock active party in DM
    await bot.dispatchCallback(`tny:dm:preset:${tournament.id}:${preset.id}`, {
      fromId: 2,
      username: "gary",
    });
    for (const id of [1, 3, 4]) {
      await bot.dispatchCallback(`tny:dm:party:${tournament.id}`, {
        fromId: id,
        username: `u${id}`,
      });
    }
    expect(tournament.players.every((p) => p.team !== null)).toBe(true);
    expect(tournament.players.find((p) => p.telegramId === 2)?.teamLabel).toBe(
      "Preset: Kanto Core",
    );

    bot.client.clear();

    // Non-admin cannot start tournament
    bot.client.setChatMemberStatus(groupId, 2, "member");
    await bot.dispatchCallback(`tny:start:${tournament.id}`, {
      fromId: 2,
      username: "gary",
      chatId: groupId,
      isGroup: true,
    });
    expect(tournament.status).toBe("registration");

    // Admin starts tournament -> notifies group + sends DMs to all 4 players
    await bot.dispatchCallback(`tny:start:${tournament.id}`, {
      fromId: 1,
      username: "ash",
      chatId: groupId,
      isGroup: true,
    });
    expect(tournament.status).toBe("in_progress");

    const sent = bot.client.getSentMessages();
    const groupMatchMsgs = sent.filter(
      (m) => m.chatId === groupId && m.text?.includes("Match Ready"),
    );
    const dmMatchMsgs = sent.filter(
      (m) => m.chatId > 0 && m.text?.includes("Your Tournament Match is Ready"),
    );
    expect(groupMatchMsgs).toHaveLength(2);
    expect(dmMatchMsgs).toHaveLength(4);
  });

  it("handles /start tourney_<id> deep link in DM to join and send team declaration prompt", async () => {
    const bot = await createTestBot({ webAppUrl: "https://arena.example.com" });
    const groupId = -100777;
    bot.client.setChatMemberStatus(groupId, 10, "administrator");

    seedTrainer(bot, 10, "admin_red");
    seedTrainer(bot, 11, "challenger_blue");

    await bot.dispatchCommand("/tournament 4 3v3", {
      fromId: 10,
      username: "admin_red",
      chatId: groupId,
      isGroup: true,
    });
    const tournament = bot.mainBot.deps.tournamentService!.getActiveForChat(groupId)!;
    bot.client.clear();

    await bot.dispatchCommand(`/start tourney_${tournament.id}`, {
      fromId: 11,
      username: "challenger_blue",
    });

    expect(tournament.players.some((p) => p.telegramId === 11)).toBe(true);
    expect(
      bot.client
        .getSentMessages()
        .some((m) => m.chatId === 11 && m.text?.includes("Declare & Lock Tournament Team")),
    ).toBe(true);
  });

  it("restricts Start Early to the creating admin and supports DM custom team selection", async () => {
    const bot = await createTestBot({ webAppUrl: "https://arena.example.com" });
    const groupId = -100888;
    bot.client.setChatMemberStatus(groupId, 1, "administrator");
    bot.client.setChatMemberStatus(groupId, 2, "administrator");

    for (const [id, name] of [
      [1, "creator_admin"],
      [2, "other_admin"],
      [3, "p3"],
      [4, "p4"],
    ] as const) {
      seedTrainer(bot, id, name);
    }

    await bot.dispatchCommand("/tournament 4 3v3", {
      fromId: 1,
      username: "creator_admin",
      chatId: groupId,
      isGroup: true,
    });
    const tournament = bot.mainBot.deps.tournamentService!.getActiveForChat(groupId)!;

    // Player 1 joins and uses custom team picker in DM
    await bot.dispatchCallback(`tny:join:${tournament.id}`, {
      fromId: 1,
      username: "creator_admin",
      chatId: groupId,
      isGroup: true,
    });
    await bot.dispatchCallback(`tny:dm:pick:${tournament.id}`, { fromId: 1 });
    await bot.dispatchCallback(`tny:dm:tog:${tournament.id}:11`, { fromId: 1 });
    await bot.dispatchCallback(`tny:dm:confirm:${tournament.id}`, { fromId: 1 });

    const p1 = tournament.players.find((p) => p.telegramId === 1);
    expect(p1?.pokemonIds).toEqual([11]);
    expect(p1?.teamLabel).toBe("Custom Selection");

    // Other players join and lock active party
    for (const [id, name] of [
      [2, "other_admin"],
      [3, "p3"],
      [4, "p4"],
    ] as const) {
      await bot.dispatchCallback(`tny:join:${tournament.id}`, {
        fromId: id,
        username: name,
        chatId: groupId,
        isGroup: true,
      });
      await bot.dispatchCallback(`tny:dm:party:${tournament.id}`, { fromId: id });
    }

    // Another group admin tries to start early -> rejected
    await bot.dispatchCallback(`tny:start:${tournament.id}`, {
      fromId: 2,
      username: "other_admin",
      chatId: groupId,
      isGroup: true,
    });
    expect(tournament.status).toBe("registration");

    // Creator admin starts early -> succeeds
    await bot.dispatchCallback(`tny:start:${tournament.id}`, {
      fromId: 1,
      username: "creator_admin",
      chatId: groupId,
      isGroup: true,
    });
    expect(tournament.status).toBe("in_progress");
  });
});
