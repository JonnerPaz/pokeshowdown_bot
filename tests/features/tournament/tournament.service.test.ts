import { afterEach, describe, expect, it, vi } from "vitest";

import type { BattlePokemonStats } from "../../../src/domain/battle/types.js";
import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import { ArenaService } from "../../../src/features/arena/arena.service.js";
import { TournamentService } from "../../../src/features/tournament/tournament.service.js";
import { createMockPokemon } from "../../harness/testHarness.js";

function makeUser(telegramId: number, username: string): UserEntity {
  return new UserEntity({
    id: telegramId,
    telegramId,
    username,
    createdAt: new Date(),
    updatedAt: new Date(),
    pokemons: [
      createMockPokemon("pikachu", "electric", { id: telegramId * 10 + 1, isInParty: true }),
      createMockPokemon("bulbasaur", "grass", { id: telegramId * 10 + 2, isInParty: true }),
      createMockPokemon("charmander", "fire", { id: telegramId * 10 + 3, isInParty: true }),
    ],
  });
}

function makeStats(name: string, id: number, hp = 100): BattlePokemonStats {
  return {
    id,
    name,
    types: ["normal"],
    primaryType: "normal",
    ability: "run-away",
    isShiny: false,
    timesCaught: 1,
    level: 25,
    maxHp: hp,
    currentHp: hp,
    attack: 120,
    defense: 60,
    specialAttack: 120,
    specialDefense: 60,
    speed: 80,
    spriteUrl: `https://example.com/${name}.png`,
    status: null,
    sleepTurns: 0,
    stages: { attack: 0, defense: 0, specialAttack: 0, specialDefense: 0, speed: 0 },
    isProtected: false,
    protectStreak: 0,
    moves: [
      {
        id: "tackle",
        name: "Tackle",
        type: "normal",
        category: "physical",
        power: 80,
        accuracy: 100,
        pp: 35,
        maxPp: 35,
        priority: 0,
      },
    ],
  };
}

describe("TournamentService", () => {
  const services: Array<{ destroy: () => void }> = [];

  afterEach(() => {
    vi.useRealTimers();
    while (services.length > 0) {
      services.pop()?.destroy();
    }
  });

  function setup(opts?: { registrationMs?: number; checkInMs?: number; attackPower?: number }) {
    const battleService = {
      resolveBattlePokemon: vi.fn(async (pokemon) =>
        makeStats(pokemon.name, pokemon.id ?? 1, opts?.attackPower ?? 100),
      ),
      recordBattleOutcome: vi.fn(async () => ({})),
    };

    const onChampion = vi.fn();
    const onMatchReady = vi.fn();
    const onTournamentStarted = vi.fn();
    const onPlayerUpNext = vi.fn();
    const onRegistrationExpired = vi.fn();
    const onMatchTimeoutNeedsAdmin = vi.fn();
    const addBalls = vi.fn(async () => ({}) as UserEntity);

    const arena = new ArenaService({
      battleService,
      sweepIntervalMs: 0,
      rng: () => 0.1,
      onBattleStarted: (room) => {
        service.handleArenaBattleStarted(room);
      },
      onFinished: async (room) => {
        await service.handleArenaRoomFinished(room);
      },
    });

    const service = new TournamentService({
      arena,
      battleService,
      userDataSource: { addBalls },
      rng: () => 0.25,
      registrationMs: opts?.registrationMs ?? 5 * 60_000,
      checkInMs: opts?.checkInMs ?? 3 * 60_000,
      callbacks: {
        onChampion,
        onMatchReady,
        onTournamentStarted,
        onPlayerUpNext,
        onRegistrationExpired,
        onMatchTimeoutNeedsAdmin,
      },
    });

    services.push(service, arena);
    return {
      arena,
      service,
      battleService,
      addBalls,
      onChampion,
      onMatchReady,
      onTournamentStarted,
      onPlayerUpNext,
      onRegistrationExpired,
      onMatchTimeoutNeedsAdmin,
    };
  }

  it("enforces strictly 1 active tournament per group chat", () => {
    const { service } = setup();
    const t = service.createTournament({ chatId: -1001, creatorTelegramId: 1, maxPlayers: 4 });
    expect(t.status).toBe("registration");

    expect(() =>
      service.createTournament({ chatId: -1001, creatorTelegramId: 2, maxPlayers: 4 }),
    ).toThrow(/already has an active tournament/);

    // Different group chat is allowed
    const other = service.createTournament({ chatId: -1002, creatorTelegramId: 2, maxPlayers: 8 });
    expect(other.id).not.toBe(t.id);
  });

  it("auto-cancels when the 5-minute registration timer expires without enough locked players", async () => {
    vi.useFakeTimers();
    const { service, onRegistrationExpired } = setup({ registrationMs: 5 * 60_000 });
    const t = service.createTournament({ chatId: -1001, creatorTelegramId: 1, maxPlayers: 4 });

    const u1 = makeUser(1, "ash");
    service.joinTournament(t.id, u1);
    await service.lockPlayerTeam(t.id, u1, [u1.pokemons[0]!.id!], "Active Party");

    await vi.advanceTimersByTimeAsync(5 * 60_000);

    expect(t.status).toBe("cancelled");
    expect(service.getActiveForChat(-1001)).toBeNull();
    expect(onRegistrationExpired).toHaveBeenCalledTimes(1);
  });

  it("allows early start of an 8-player lobby at 4+ locked players (adjusting to 4-player bracket) and runs to champion", async () => {
    const { arena, service, onChampion, onMatchReady } = setup();
    const t = service.createTournament({
      chatId: -1001,
      creatorTelegramId: 1,
      maxPlayers: 8,
      format: "3v3",
    });

    const users = [
      makeUser(1, "ash"),
      makeUser(2, "gary"),
      makeUser(3, "misty"),
      makeUser(4, "brock"),
    ];
    for (const u of users) {
      service.joinTournament(t.id, u);
      await service.lockPlayerTeam(t.id, u, [u.pokemons[0]!.id!], "Active Party");
    }

    await service.startTournament(t.id);
    expect(t.maxPlayers).toBe(4);
    expect(t.rounds).toHaveLength(2);
    expect(t.rounds[0]).toHaveLength(2);
    expect(onMatchReady).toHaveBeenCalledTimes(2);

    // Play both Semifinals via linked Arena rooms (verify locked team & outsider protection)
    for (const semi of t.rounds[0]!) {
      const code = semi.arenaRoomCode!;
      const room = arena.getRoom(code)!;
      expect(() => arena.joinRoom(code, makeUser(99, "intruder"))).toThrow(/reserved/);

      const pA = users.find((u) => u.telegramId === semi.playerAId)!;
      const pB = users.find((u) => u.telegramId === semi.playerBId)!;
      arena.joinRoom(code, pA);
      arena.joinRoom(code, pB);
      expect(room.status).toBe("battle");
      await expect(arena.pickTeam(code, pA, [pA.pokemons[0]!.id!])).rejects.toThrow(/locked/);

      // Forfeit pB to resolve semifinal cleanly
      await arena.leaveRoom(code, pB);
      expect(semi.status).toBe("finished");
      expect(semi.winnerId).toBe(pA.telegramId);
    }

    // Final should now be launched automatically
    const finalMatch = t.rounds[1]![0]!;
    expect(finalMatch.status).toBe("ready");
    expect(finalMatch.arenaRoomCode).not.toBeNull();

    const fA = users.find((u) => u.telegramId === finalMatch.playerAId)!;
    const fB = users.find((u) => u.telegramId === finalMatch.playerBId)!;
    arena.joinRoom(finalMatch.arenaRoomCode!, fA);
    arena.joinRoom(finalMatch.arenaRoomCode!, fB);
    await arena.leaveRoom(finalMatch.arenaRoomCode!, fB);

    expect(t.status).toBe("finished");
    expect(t.championId).toBe(fA.telegramId);
    expect(service.getActiveForChat(-1001)).toBeNull();
    expect(onChampion).toHaveBeenCalledTimes(1);
  });

  it("awards a walkover after 3-minute check-in timeout when only one player checked in, and supports adminWalkover", async () => {
    vi.useFakeTimers();
    const { arena, service, onMatchTimeoutNeedsAdmin } = setup({ checkInMs: 3 * 60_000 });
    const t = service.createTournament({ chatId: -1005, creatorTelegramId: 1, maxPlayers: 4 });
    const users = [makeUser(1, "p1"), makeUser(2, "p2"), makeUser(3, "p3"), makeUser(4, "p4")];
    for (const u of users) {
      service.joinTournament(t.id, u);
      await service.lockPlayerTeam(t.id, u, [u.pokemons[0]!.id!], "Active Party");
    }

    await service.startTournament(t.id);
    const semi1 = t.rounds[0]![0]!;
    const semi2 = t.rounds[0]![1]!;

    // Only playerA checks into semi1; nobody checks into semi2
    const p1A = users.find((u) => u.telegramId === semi1.playerAId)!;
    arena.joinRoom(semi1.arenaRoomCode!, p1A);

    await vi.advanceTimersByTimeAsync(3 * 60_000);

    expect(semi1.status).toBe("finished");
    expect(semi1.winnerId).toBe(p1A.telegramId);
    expect(semi1.finishReason).toBe("walkover");
    expect(onMatchTimeoutNeedsAdmin).toHaveBeenCalledWith(t, semi2);

    // Admin manually awards walkover on semi2
    await service.adminWalkover(t.id, semi2.id, semi2.playerBId!);
    expect(semi2.status).toBe("finished");
    expect(semi2.winnerId).toBe(semi2.playerBId);
    const finalMatch = t.rounds[1]![0]!;
    expect(finalMatch.status).toBe("ready");

    // Regression: walkover winner p1A must have been released by forceCloseRoom and be able to join the Final!
    const p2B = users.find((u) => u.telegramId === semi2.playerBId)!;
    arena.joinRoom(finalMatch.arenaRoomCode!, p1A);
    arena.joinRoom(finalMatch.arenaRoomCode!, p2B);
    expect(finalMatch.status).toBe("in_battle");
    expect(finalMatch.checkInTimer).toBeNull();
  });

  it("auto-starts an 8-player tournament as a 4-player bracket on timeout when 4+ teams are locked, notifies up-next, and grants champion rewards", async () => {
    vi.useFakeTimers();
    const { arena, service, addBalls, onTournamentStarted, onPlayerUpNext, onChampion } = setup({
      registrationMs: 5 * 60_000,
    });
    const t = service.createTournament({ chatId: -1009, creatorTelegramId: 1, maxPlayers: 8 });
    const users = [makeUser(1, "p1"), makeUser(2, "p2"), makeUser(3, "p3"), makeUser(4, "p4")];
    for (const u of users) {
      service.joinTournament(t.id, u);
      await service.lockPlayerTeam(t.id, u, [u.pokemons[0]!.id!], "Active Party");
    }

    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(t.status).toBe("in_progress");
    expect(t.maxPlayers).toBe(4);
    expect(onTournamentStarted).toHaveBeenCalledTimes(1);

    // Finish semi1 first -> winner gets up-next notification
    const semi1 = t.rounds[0]![0]!;
    const semi2 = t.rounds[0]![1]!;
    await service.adminWalkover(t.id, semi1.id, semi1.playerAId!);
    expect(onPlayerUpNext).toHaveBeenCalledWith(t, semi1.playerAId!, 1);

    // Finish semi2 and Final -> champion receives configurable reward
    await service.adminWalkover(t.id, semi2.id, semi2.playerBId!);
    const finalMatch = t.rounds[1]![0]!;
    const fA = users.find((u) => u.telegramId === finalMatch.playerAId)!;
    const fB = users.find((u) => u.telegramId === finalMatch.playerBId)!;
    arena.joinRoom(finalMatch.arenaRoomCode!, fA);
    arena.joinRoom(finalMatch.arenaRoomCode!, fB);
    await arena.leaveRoom(finalMatch.arenaRoomCode!, fB);

    expect(t.status).toBe("finished");
    expect(t.championReward).toEqual({
      pokeballs: 5,
      greatballs: 2,
      ultraballs: 1,
      masterballs: 0,
    });
    expect(addBalls).toHaveBeenCalledWith(fA.telegramId, {
      pokeballs: 5,
      greatballs: 2,
      ultraballs: 1,
      masterballs: 0,
    });
    expect(onChampion).toHaveBeenCalledTimes(1);
  });
});
