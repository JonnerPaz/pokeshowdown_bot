import { afterEach, describe, expect, it, vi } from "vitest";
import type { Api } from "grammy";
import type { Update } from "grammy/types";

import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import { GroupEncounterService } from "../../../src/features/pokemon/groupEncounter.service.js";
import { ScheduledGroupSpawnService } from "../../../src/features/pokemon/scheduledSpawn.service.js";
import { InMemoryGroupChatDataSource } from "../../harness/inMemoryDatasources.js";
import { createMockPokemon, createTestBot } from "../../harness/testHarness.js";

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

describe("Scheduled group wild spawns", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("spawns in groups past the 6h interval and skips recent or disabled groups", async () => {
    let nowMs = new Date("2026-12-03T12:00:00Z").getTime();
    const groupChatDataSource = new InMemoryGroupChatDataSource();
    const encounterService = new GroupEncounterService({ encounterTimeoutMs: 2_000 });

    const eligibleNeverSpawned = BigInt(-1001001);
    const eligibleOldSpawn = BigInt(-1001002);
    const recentSpawn = BigInt(-1001003);
    const disabledGroup = BigInt(-1001004);

    await groupChatDataSource.upsertGroup(eligibleNeverSpawned, {
      title: "Pallet Town",
      now: new Date(nowMs - SIX_HOURS_MS - 1_000),
    });
    await groupChatDataSource.upsertGroup(eligibleOldSpawn, {
      title: "Cerulean City",
      now: new Date(nowMs - SIX_HOURS_MS * 2),
    });
    await groupChatDataSource.recordSpawn(eligibleOldSpawn, new Date(nowMs - SIX_HOURS_MS - 1_000));
    await groupChatDataSource.upsertGroup(recentSpawn, {
      title: "Pewter City",
      now: new Date(nowMs - SIX_HOURS_MS * 2),
    });
    await groupChatDataSource.recordSpawn(recentSpawn, new Date(nowMs - SIX_HOURS_MS + 60_000));
    await groupChatDataSource.upsertGroup(disabledGroup, {
      title: "Muted Group",
      now: new Date(nowMs - SIX_HOURS_MS * 2),
    });
    await groupChatDataSource.setScheduledSpawnsEnabled(disabledGroup, false);

    const sentChats: number[] = [];
    const fakeApi = {
      sendPhoto: vi.fn(async (chatId: number) => {
        sentChats.push(chatId);
        return { message_id: 500 + sentChats.length };
      }),
      sendMessage: vi.fn(),
      editMessageCaption: vi.fn(async () => true),
      editMessageText: vi.fn(async () => true),
    } as unknown as Api;

    const fakePokeApi = {
      createPokemon: vi.fn(async () => createMockPokemon("eevee", "normal", { id: null })),
      getPokemonCaptureRate: vi.fn(async () => 255),
    };

    const scheduler = new ScheduledGroupSpawnService({
      api: fakeApi,
      groupChatDataSource,
      groupEncounterService: encounterService,
      pokeApi: fakePokeApi as never,
      intervalMs: SIX_HOURS_MS,
      encounterTimeoutMs: 20 * 60 * 1000,
      maxConsecutiveMissed: 3,
      staggerMs: 0,
      now: () => nowMs,
    });

    const spawned = await scheduler.runTick();
    expect(spawned).toBe(2);
    expect(sentChats).toEqual([Number(eligibleNeverSpawned), Number(eligibleOldSpawn)]);

    // Running immediately again should skip both (now within 6h AND active encounter)
    const secondPass = await scheduler.runTick();
    expect(secondPass).toBe(0);

    // Even if we advance time by 7h while encounter is still active, active encounter prevents overlap
    nowMs += 7 * 60 * 60 * 1000;
    const overlapPass = await scheduler.runTick();
    expect(overlapPass).toBe(1); // Only recentSpawn is now eligible (the other two have active encounters)
    expect(sentChats).toContain(Number(recentSpawn));

    encounterService.clearActiveEncounters();
  });

  it("pauses after 3 consecutive unattended scheduled spawns and resets on interaction", async () => {
    vi.useFakeTimers();
    const baseTime = new Date("2026-12-03T12:00:00Z").getTime();
    vi.setSystemTime(baseTime);

    const groupChatDataSource = new InMemoryGroupChatDataSource();
    const encounterService = new GroupEncounterService({ encounterTimeoutMs: 2_000 });
    const chatId = BigInt(-1002001);
    await groupChatDataSource.upsertGroup(chatId, {
      title: "Quiet Group",
      now: new Date(baseTime - SIX_HOURS_MS - 1_000),
    });

    const fakeApi = {
      sendPhoto: vi.fn(async () => ({ message_id: 701 })),
      sendMessage: vi.fn(),
      editMessageCaption: vi.fn(async () => true),
      editMessageText: vi.fn(async () => true),
    } as unknown as Api;

    const fakePokeApi = {
      createPokemon: vi.fn(async () => createMockPokemon("snorlax", "normal", { id: null })),
      getPokemonCaptureRate: vi.fn(async () => 255),
    };

    const scheduler = new ScheduledGroupSpawnService({
      api: fakeApi,
      groupChatDataSource,
      groupEncounterService: encounterService,
      pokeApi: fakePokeApi as never,
      intervalMs: SIX_HOURS_MS,
      encounterTimeoutMs: 20 * 60 * 1000,
      maxConsecutiveMissed: 3,
      staggerMs: 0,
      now: () => Date.now(),
    });

    // 3 unattended spawns -> each times out after 20 minutes and increments consecutiveMissed
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      expect(await scheduler.runTick()).toBe(1);
      await vi.advanceTimersByTimeAsync(20 * 60 * 1000 + 50);
      const stored = await groupChatDataSource.findGroupByChatId(chatId);
      expect(stored?.consecutiveMissed).toBe(attempt);
      vi.advanceTimersByTime(SIX_HOURS_MS);
    }

    // 4th attempt is paused because consecutiveMissed === 3
    expect(await scheduler.runTick()).toBe(0);

    // Simulating a group message resets consecutiveMissed -> resumes spawning
    await groupChatDataSource.upsertGroup(chatId, { touchMessage: true, resetMissed: true });
    expect(await scheduler.runTick()).toBe(1);

    encounterService.clearActiveEncounters();
  });

  it("handles 403 kicked, 400 chat not found, and supergroup migration", async () => {
    const groupChatDataSource = new InMemoryGroupChatDataSource();
    const encounterService = new GroupEncounterService();

    const kickedId = BigInt(-1003001);
    const goneId = BigInt(-1003002);
    const oldGroupId = BigInt(-3003);
    const migratedSupergroupId = BigInt(-1009993003);

    const pastDate = new Date(Date.now() - SIX_HOURS_MS - 1_000);
    await groupChatDataSource.upsertGroup(kickedId, { title: "Kicked", now: pastDate });
    await groupChatDataSource.upsertGroup(goneId, { title: "Deleted", now: pastDate });
    await groupChatDataSource.upsertGroup(oldGroupId, { title: "Upgrading", now: pastDate });

    const makeError = (code: number, desc: string, migrateTo?: number) =>
      Object.assign(new Error(desc), {
        error_code: code,
        description: desc,
        ...(migrateTo ? { parameters: { migrate_to_chat_id: migrateTo } } : {}),
      });

    const fakeApi = {
      sendPhoto: vi.fn(async (chatId: number) => {
        if (chatId === Number(kickedId)) {
          throw makeError(403, "Forbidden: bot was kicked from the group chat");
        }
        if (chatId === Number(goneId)) {
          throw makeError(400, "Bad Request: chat not found");
        }
        if (chatId === Number(oldGroupId)) {
          throw makeError(
            400,
            "Bad Request: group chat was upgraded to a supergroup chat",
            Number(migratedSupergroupId),
          );
        }
        return { message_id: 900 };
      }),
      sendMessage: vi.fn(async (chatId: number) => {
        if (chatId === Number(kickedId)) {
          throw makeError(403, "Forbidden: bot was kicked from the group chat");
        }
        if (chatId === Number(goneId)) {
          throw makeError(400, "Bad Request: chat not found");
        }
        if (chatId === Number(oldGroupId)) {
          throw makeError(
            400,
            "Bad Request: group chat was upgraded to a supergroup chat",
            Number(migratedSupergroupId),
          );
        }
        return { message_id: 901 };
      }),
    } as unknown as Api;

    const fakePokeApi = {
      createPokemon: vi.fn(async () => createMockPokemon("pikachu", "electric", { id: null })),
      getPokemonCaptureRate: vi.fn(async () => 255),
    };

    const scheduler = new ScheduledGroupSpawnService({
      api: fakeApi,
      groupChatDataSource,
      groupEncounterService: encounterService,
      pokeApi: fakePokeApi as never,
      intervalMs: SIX_HOURS_MS,
      staggerMs: 0,
    });

    const spawned = await scheduler.runTick();
    expect(spawned).toBe(0);
    expect(await groupChatDataSource.findGroupByChatId(kickedId)).toBeNull();
    expect(await groupChatDataSource.findGroupByChatId(goneId)).toBeNull();
    expect(await groupChatDataSource.findGroupByChatId(oldGroupId)).toBeNull();
    expect(await groupChatDataSource.findGroupByChatId(migratedSupergroupId)).not.toBeNull();
  });

  it("resets consecutiveMissed when a trainer throws a ball on a scheduled spawn", async () => {
    const encounterService = new GroupEncounterService({
      encounterTimeoutMs: 60_000,
      fleeChance: 0,
    });
    const harness = await createTestBot({ groupEncounterService: encounterService });

    const chatId = -1004001;
    const trainer = new UserEntity({
      id: 1,
      telegramId: BigInt(44001),
      username: "misty",
      pokeballs: 5,
      pokemons: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    harness.userDataSource.seedUser(trainer);
    await harness.groupChatDataSource.upsertGroup(BigInt(chatId), { title: "Cerulean Gym" });
    await harness.groupChatDataSource.incrementMissedSpawns(BigInt(chatId));
    await harness.groupChatDataSource.incrementMissedSpawns(BigInt(chatId));

    const encounter = await encounterService.spawnGroupPokemon(
      harness.mainBot.bot.api,
      chatId,
      { pokeApi: harness.pokeApi },
      {
        source: "scheduled",
        timeoutMs: 60_000,
        onInteraction: async () => {
          await harness.groupChatDataSource.resetMissedSpawns(BigInt(chatId));
        },
      },
    );

    await harness.dispatchCallback(`gcatch:${encounter.id}:pokeball`, {
      fromId: 44001,
      username: "misty",
      chatId,
      isGroup: true,
    });

    const stored = await harness.groupChatDataSource.findGroupByChatId(BigInt(chatId));
    expect(stored?.consecutiveMissed).toBe(0);
    encounterService.clearActiveEncounters();
  });

  it("supports /spawns status, admin toggle, non-admin guard, and my_chat_member sync", async () => {
    const harness = await createTestBot();
    const chatId = -1005001;
    const adminId = 55001;
    const memberId = 55002;

    harness.client.setChatMemberStatus(chatId, adminId, "administrator");
    harness.client.setChatMemberStatus(chatId, memberId, "member");

    // Bot joins group via my_chat_member
    await harness.dispatchUpdate({
      update_id: 9001,
      my_chat_member: {
        chat: { id: chatId, type: "supergroup", title: "Indigo Plateau" },
        from: { id: adminId, is_bot: false, first_name: "Admin" },
        date: Math.floor(Date.now() / 1000),
        old_chat_member: {
          status: "left",
          user: { id: 123456789, is_bot: true, first_name: "PokeShowdownBot" },
        },
        new_chat_member: {
          status: "member",
          user: { id: 123456789, is_bot: true, first_name: "PokeShowdownBot" },
        },
      },
    } as unknown as Update);

    const joined = await harness.groupChatDataSource.findGroupByChatId(BigInt(chatId));
    expect(joined?.title).toBe("Indigo Plateau");
    expect(joined?.scheduledSpawnsEnabled).toBe(true);

    // Non-admin cannot disable
    await harness.dispatchCommand("/spawns off", { fromId: memberId, chatId, isGroup: true });
    expect(harness.client.getSentMessages().at(-1)?.text).toContain("Only group administrators");
    expect(
      (await harness.groupChatDataSource.findGroupByChatId(BigInt(chatId)))?.scheduledSpawnsEnabled,
    ).toBe(true);

    // Admin disables
    await harness.dispatchCommand("/spawns off", { fromId: adminId, chatId, isGroup: true });
    expect(harness.client.getSentMessages().at(-1)?.text).toContain("disabled");
    expect(
      (await harness.groupChatDataSource.findGroupByChatId(BigInt(chatId)))?.scheduledSpawnsEnabled,
    ).toBe(false);

    // Status reflects disabled
    await harness.dispatchCommand("/spawns", { fromId: memberId, chatId, isGroup: true });
    expect(harness.client.getSentMessages().at(-1)?.text).toContain("Disabled");

    // Admin re-enables via Spanish alias
    await harness.dispatchCommand("/apariciones on", { fromId: adminId, chatId, isGroup: true });
    expect(
      (await harness.groupChatDataSource.findGroupByChatId(BigInt(chatId)))?.scheduledSpawnsEnabled,
    ).toBe(true);

    // Private chat explains it's group-only
    await harness.dispatchCommand("/spawns", { fromId: adminId, chatId: adminId, isGroup: false });
    expect(harness.client.getSentMessages().at(-1)?.text).toContain("group chats");

    // Bot removed via my_chat_member deletes record
    await harness.dispatchUpdate({
      update_id: 9002,
      my_chat_member: {
        chat: { id: chatId, type: "supergroup", title: "Indigo Plateau" },
        from: { id: adminId, is_bot: false, first_name: "Admin" },
        date: Math.floor(Date.now() / 1000),
        old_chat_member: {
          status: "member",
          user: { id: 123456789, is_bot: true, first_name: "PokeShowdownBot" },
        },
        new_chat_member: {
          status: "kicked",
          user: { id: 123456789, is_bot: true, first_name: "PokeShowdownBot" },
        },
      },
    } as unknown as Update);

    expect(await harness.groupChatDataSource.findGroupByChatId(BigInt(chatId))).toBeNull();
  });
});
