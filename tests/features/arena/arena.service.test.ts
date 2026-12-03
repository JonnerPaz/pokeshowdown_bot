import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import { serializeRoom } from "../../../src/features/arena/arena.serializer.js";
import {
  ARENA_FINISHED_TTL_MS,
  ARENA_LOBBY_TTL_MS,
  ARENA_MAX_TURNS,
  ArenaService,
} from "../../../src/features/arena/arena.service.js";
import { ArenaError } from "../../../src/features/arena/arena.types.js";
import { createArenaPort, makeBattleStats } from "../../harness/arena.js";
import { createMockPokemon } from "../../harness/testHarness.js";

function makeTrainer(
  telegramId: number,
  username: string,
  pokemons = [
    createMockPokemon("pikachu", "electric", { id: telegramId * 10 + 1, isInParty: true }),
    createMockPokemon("charizard", "fire", { id: telegramId * 10 + 2, isInParty: true }),
    createMockPokemon("blastoise", "water", { id: telegramId * 10 + 3, isInParty: true }),
  ],
): UserEntity {
  return new UserEntity({
    id: telegramId,
    telegramId,
    username,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    pokemons,
  });
}

describe("ArenaService (3v3 / 6v6 simultaneous singles)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("creates 3v3 and 6v6 rooms, enforces team bounds, and starts battle once both pick", async () => {
    const port = createArenaPort();
    const service = new ArenaService({ battleService: port, rng: () => 0.5, sweepIntervalMs: 0 });
    const ash = makeTrainer(1, "ash");
    const gary = makeTrainer(2, "gary");

    const room = service.createRoom(ash, null, "3v3");
    expect(room.format).toBe("3v3");
    expect(room.status).toBe("open");

    service.joinRoom(room.code, gary);

    // Rejects picking more than 3 in 3v3
    const bigAsh = makeTrainer(3, "red", [
      createMockPokemon("p1", "normal", { id: 1, isInParty: true }),
      createMockPokemon("p2", "normal", { id: 2, isInParty: true }),
      createMockPokemon("p3", "normal", { id: 3, isInParty: true }),
      createMockPokemon("p4", "normal", { id: 4, isInParty: true }),
    ]);
    const room2 = service.createRoom(bigAsh, null, "3v3");
    await expect(service.pickTeam(room2.code, bigAsh, [1, 2, 3, 4])).rejects.toMatchObject({
      code: "invalid_team",
    });

    // Picks for room 1
    await service.pickTeam(room.code, ash, [11, 12]);
    expect(room.status).toBe("open");

    await service.pickTeam(room.code, gary, [21, 22]);
    expect(room.status).toBe("battle");
    expect(room.state?.trainerA.team).toHaveLength(2);
    expect(room.state?.trainerB.team).toHaveLength(2);
    expect(room.turnDeadline).not.toBeNull();
  });

  it("rejects empty party, non-party pokemon, duplicate joins, and non-participants", async () => {
    const service = new ArenaService({
      battleService: createArenaPort(),
      rng: () => 0.5,
      sweepIntervalMs: 0,
    });

    const emptyTrainer = makeTrainer(99, "empty", []);
    expect(() => service.createRoom(emptyTrainer)).toThrow(ArenaError);

    const boxedOnly = createMockPokemon("snorlax", "normal", { id: 19, isInParty: false });
    const ash = makeTrainer(1, "ash", [
      createMockPokemon("pikachu", "electric", { id: 11, isInParty: true }),
      boxedOnly,
    ]);
    const gary = makeTrainer(2, "gary");
    const brock = makeTrainer(3, "brock");

    const room = service.createRoom(ash);
    service.joinRoom(room.code, gary);

    expect(() => service.joinRoom(room.code, brock)).toThrowError(/already has two trainers/);
    expect(() => service.getRoomFor(room.code, 3)).toThrowError(/not part of this room/);
    await expect(service.pickTeam(room.code, ash, [19])).rejects.toMatchObject({
      code: "pokemon_not_in_party",
    });
  });

  it("keeps submitted actions hidden until both trainers lock in, then resolves simultaneously", async () => {
    const service = new ArenaService({
      battleService: createArenaPort(),
      rng: () => 0.5,
      sweepIntervalMs: 0,
    });
    const ash = makeTrainer(1, "ash");
    const gary = makeTrainer(2, "gary");
    const room = service.createRoom(ash);
    service.joinRoom(room.code, gary);
    await service.pickTeam(room.code, ash, [11, 12]);
    await service.pickTeam(room.code, gary, [21, 22]);

    const firstSubmit = await service.submitAction(room.code, ash, { type: "move", moveIndex: 0 });
    expect(firstSubmit.resolved).toBe(false);
    expect(firstSubmit.events).toHaveLength(0);

    // DTO shows Ash is ready without leaking Ash's move
    const dto = serializeRoom(room);
    expect(dto.turn?.pendingReadyTelegramIds).toEqual(["1"]);
    expect(dto.battle?.turnCount).toBe(1);

    // Duplicate submission in same round rejected
    await expect(
      service.submitAction(room.code, ash, { type: "move", moveIndex: 1 }),
    ).rejects.toMatchObject({ code: "already_submitted" });

    // Gary submits -> round resolves!
    const secondSubmit = await service.submitAction(room.code, gary, {
      type: "switch",
      targetIndex: 1,
    });
    expect(secondSubmit.resolved).toBe(true);
    expect(secondSubmit.events.some((e) => e.kind === "switched")).toBe(true);
    expect(room.state?.turnCount).toBe(2);
    expect(room.state?.trainerB.activeIndex).toBe(1);
    expect(room.pendingActions.size).toBe(0);
  });

  it("enters forced switch phase on KO and finishes when all rival Pokemon faint", async () => {
    const port = {
      resolveBattlePokemon: vi.fn((pokemon) =>
        makeBattleStats(pokemon, {
          attack: pokemon.id === 11 ? 250 : 20,
          specialAttack: pokemon.id === 11 ? 250 : 20,
          defense: 15,
          specialDefense: 15,
          maxHp: pokemon.id === 11 ? 300 : 25,
          currentHp: pokemon.id === 11 ? 300 : 25,
          speed: pokemon.id === 11 ? 120 : 30,
        }),
      ),
      recordBattleOutcome: vi.fn(async () => ({})),
    };

    const service = new ArenaService({ battleService: port, rng: () => 0.5, sweepIntervalMs: 0 });
    const ash = makeTrainer(1, "ash");
    const gary = makeTrainer(2, "gary");
    const room = service.createRoom(ash);
    service.joinRoom(room.code, gary);
    await service.pickTeam(room.code, ash, [11]);
    await service.pickTeam(room.code, gary, [21, 22]);

    // Round 1: Ash KOs Gary's lead (21) -> Gary must switch to 22
    await service.submitAction(room.code, ash, { type: "move", moveIndex: 0 });
    await service.submitAction(room.code, gary, { type: "move", moveIndex: 0 });
    expect(room.status).toBe("battle");
    expect(room.state?.pendingSwitches).toEqual([2]);

    // Ash cannot act during Gary's forced switch
    await expect(
      service.submitAction(room.code, ash, { type: "move", moveIndex: 0 }),
    ).rejects.toMatchObject({ code: "not_your_turn" });

    // Gary switches to index 1 (pokemon 22)
    const sw = await service.submitAction(room.code, gary, { type: "switch", targetIndex: 1 });
    expect(sw.resolved).toBe(true);
    expect(room.state?.pendingSwitches).toEqual([]);
    expect(room.state?.trainerB.activeIndex).toBe(1);

    // Round 2: Ash KOs Gary's last Pokemon -> battle finished & ranked
    await service.submitAction(room.code, ash, { type: "move", moveIndex: 0 });
    await service.submitAction(room.code, gary, { type: "move", moveIndex: 0 });
    expect(room.status).toBe("finished");
    expect(room.finishReason).toBe("knockout");
    expect(room.winnerTelegramId).toBe(1);
    expect(port.recordBattleOutcome).toHaveBeenCalledWith(1, 2, 11);
  });

  it("auto-acts on first timeout and awards abandonment win after two consecutive missed turns", async () => {
    const port = createArenaPort({ maxHp: 500, currentHp: 500 });
    const service = new ArenaService({
      battleService: port,
      rng: () => 0.5,
      turnTimeoutMs: 5_000,
      sweepIntervalMs: 0,
    });
    const ash = makeTrainer(1, "ash");
    const gary = makeTrainer(2, "gary");
    const room = service.createRoom(ash);
    service.joinRoom(room.code, gary);
    await service.pickTeam(room.code, ash, [11]);
    await service.pickTeam(room.code, gary, [21]);

    // Round 1: Ash submits, Gary times out (1st miss -> auto-action resolves round)
    await service.submitAction(room.code, ash, { type: "move", moveIndex: 0 });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(room.status).toBe("battle");
    expect(room.state?.turnCount).toBe(2);

    // Round 2: Ash submits, Gary times out again (2nd miss -> abandonment win for Ash)
    await service.submitAction(room.code, ash, { type: "move", moveIndex: 0 });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(room.status).toBe("finished");
    expect(room.finishReason).toBe("abandoned");
    expect(room.winnerTelegramId).toBe(1);
    expect(port.recordBattleOutcome).toHaveBeenCalledWith(1, 2, 11);
  });

  it("forfeits when a trainer leaves during battle and closes lobby when creator leaves", async () => {
    const port = createArenaPort();
    const service = new ArenaService({ battleService: port, rng: () => 0.5, sweepIntervalMs: 0 });
    const ash = makeTrainer(1, "ash");
    const gary = makeTrainer(2, "gary");

    const lobby = service.createRoom(ash);
    service.joinRoom(lobby.code, gary);
    expect(await service.leaveRoom(lobby.code, ash)).toBeNull();
    expect(service.getCurrentRoom(1)).toBeNull();
    expect(service.getCurrentRoom(2)).toBeNull();

    const duel = service.createRoom(ash);
    service.joinRoom(duel.code, gary);
    await service.pickTeam(duel.code, ash, [11]);
    await service.pickTeam(duel.code, gary, [21]);

    const forfeited = await service.leaveRoom(duel.code, gary);
    expect(forfeited?.status).toBe("finished");
    expect(forfeited?.finishReason).toBe("forfeit");
    expect(forfeited?.winnerTelegramId).toBe(1);
    expect(port.recordBattleOutcome).toHaveBeenCalledWith(1, 2, 11);
  });

  it("sweeps expired lobbies and finished rooms, and ends as unranked draw at ARENA_MAX_TURNS", async () => {
    let now = 1_000;
    const service = new ArenaService({
      battleService: createArenaPort({
        maxHp: 99_999,
        currentHp: 99_999,
        attack: 1,
        specialAttack: 1,
      }),
      rng: () => 0.5,
      now: () => now,
      sweepIntervalMs: 1_000,
    });
    const ash = makeTrainer(1, "ash");
    const gary = makeTrainer(2, "gary");

    const room = service.createRoom(ash);
    now += ARENA_LOBBY_TTL_MS + 1;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(() => service.getRoomFor(room.code, 1)).toThrow(ArenaError);

    const longRoom = service.createRoom(ash);
    service.joinRoom(longRoom.code, gary);
    await service.pickTeam(longRoom.code, ash, [11]);
    await service.pickTeam(longRoom.code, gary, [21]);

    for (let i = 0; i < ARENA_MAX_TURNS; i += 1) {
      if (longRoom.status === "finished") break;
      await service.submitAction(longRoom.code, ash, { type: "move", moveIndex: 0 });
      await service.submitAction(longRoom.code, gary, { type: "move", moveIndex: 0 });
    }
    expect(longRoom.status).toBe("finished");
    expect(longRoom.finishReason).toBe("turn_limit");
    expect(longRoom.winnerTelegramId).toBeNull();

    now += ARENA_FINISHED_TTL_MS + 1;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(() => service.getRoomFor(longRoom.code, 1)).toThrow(ArenaError);
    service.destroy();
  });

  it("links both trainers into the same open room on rematch and emits structured log metadata", async () => {
    const service = new ArenaService({
      battleService: createArenaPort(),
      rng: () => 0.5,
      sweepIntervalMs: 0,
    });
    const ash = makeTrainer(1, "ash");
    const gary = makeTrainer(2, "gary");

    const room = service.createRoom(ash, -1001, "6v6");
    service.joinRoom(room.code, gary);
    await service.pickTeam(room.code, ash, [11]);
    await service.pickTeam(room.code, gary, [21]);
    await service.submitAction(room.code, ash, { type: "move", moveIndex: 0 });
    await service.submitAction(room.code, gary, { type: "move", moveIndex: 0 });

    const roundLog = room.log.find((entry) => entry.action === "round");
    expect(roundLog?.event).toBeDefined();
    expect(room.log[0]?.eventKey).toBe("battle_started");

    await service.leaveRoom(room.code, gary);
    expect(room.status).toBe("finished");

    const rematchA = service.requestRematch(room.code, ash);
    expect(rematchA.code).not.toBe(room.code);
    expect(rematchA.format).toBe("6v6");
    expect(rematchA.chatId).toBe(-1001);
    expect(room.rematchCode).toBe(rematchA.code);

    const rematchB = service.requestRematch(room.code, gary);
    expect(rematchB.code).toBe(rematchA.code);
    expect(rematchB.participants).toHaveLength(2);
    service.destroy();
  });

  it("runs a solo Practice vs CPU battle immediately and keeps it unranked", async () => {
    const port = createArenaPort();
    const service = new ArenaService({ battleService: port, rng: () => 0.5, sweepIntervalMs: 0 });
    const ash = makeTrainer(1, "ash");

    const room = service.createCpuRoom(ash, "3v3");
    expect(room.mode).toBe("cpu");
    expect(room.participants).toHaveLength(2);

    await service.pickTeam(room.code, ash, [11, 12]);
    expect(room.status).toBe("battle");
    expect(room.state?.trainerB.team).toHaveLength(2);

    const turn = await service.submitAction(room.code, ash, { type: "move", moveIndex: 0 });
    expect(turn.resolved).toBe(true);
    expect(turn.events.length).toBeGreaterThan(0);

    await service.leaveRoom(room.code, ash);
    expect(room.status).toBe("finished");
    expect(port.recordBattleOutcome).not.toHaveBeenCalled();
    service.destroy();
  });

  it("matches two trainers via Quick Match queue and supports read-only spectators", async () => {
    const service = new ArenaService({
      battleService: createArenaPort(),
      rng: () => 0.5,
      sweepIntervalMs: 0,
    });
    const ash = makeTrainer(1, "ash");
    const gary = makeTrainer(2, "gary");
    const brock = makeTrainer(3, "brock");

    const q1 = service.joinQuickMatch(ash, "3v3");
    expect(q1).toEqual({ status: "queued", format: "3v3" });
    expect(service.getQuickMatchStatus(1)).toEqual({ status: "queued", format: "3v3" });

    const q2 = service.joinQuickMatch(gary, "3v3");
    expect(q2.status).toBe("matched");
    if (q2.status !== "matched") return;

    const code = q2.room.code;
    expect(q2.room.mode).toBe("quick");
    expect(q2.room.participants).toHaveLength(2);
    expect(service.getQuickMatchStatus(1).status).toBe("matched");

    // Brock spectates the full room
    const watched = service.spectateRoom(code, brock);
    expect(watched.spectatorIds.has(3)).toBe(true);
    expect(service.getRoomFor(code, 3).code).toBe(code);

    // Spectator cannot submit battle actions
    await expect(
      service.submitAction(code, brock, { type: "move", moveIndex: 0 }),
    ).rejects.toMatchObject({ code: "not_participant" });

    // Spectator leaving does not affect the room
    expect(await service.leaveRoom(code, brock)).toBeNull();
    expect(watched.spectatorIds.has(3)).toBe(false);
    expect(watched.status).toBe("open");
    service.destroy();
  });

  it("awards Pokeballs, tracks milestones, and enforces early-forfeit and pair-cooldown guards", async () => {
    let now = Date.parse("2026-06-01T12:00:00.000Z");
    const port = createArenaPort();
    port.resolveBattlePokemon = vi.fn((pokemon) =>
      makeBattleStats(
        pokemon,
        pokemon.id === 11
          ? { currentHp: 500, maxHp: 500, attack: 300, specialAttack: 300, speed: 200 }
          : { currentHp: 10, maxHp: 10, defense: 10, specialDefense: 10, speed: 10 },
      ),
    );
    port.recordBattleOutcome = vi.fn(async () => ({
      winner: { wins: 5 },
      upgradedPokemon: { name: "Pikachu" },
    }));

    const service = new ArenaService({
      battleService: port,
      rng: () => 0.5,
      now: () => now,
      sweepIntervalMs: 0,
    });
    const ash = makeTrainer(1, "ash");
    const gary = makeTrainer(2, "gary");

    // 1) Early forfeit on turn 1 skips item rewards
    const earlyRoom = service.createRoom(ash, null, "3v3");
    service.joinRoom(earlyRoom.code, gary);
    await service.pickTeam(earlyRoom.code, ash, [11]);
    await service.pickTeam(earlyRoom.code, gary, [21]);
    await service.leaveRoom(earlyRoom.code, gary);

    expect(earlyRoom.reward?.granted).toBe(false);
    expect(earlyRoom.reward?.skipReason).toBe("early_forfeit");
    expect(port.awardBattleBalls).not.toHaveBeenCalled();

    // 2) Knockout win grants 3v3 PvP balls + 5-win Ultra Ball milestone
    const koRoom = service.createRoom(ash, null, "3v3");
    service.joinRoom(koRoom.code, gary);
    await service.pickTeam(koRoom.code, ash, [11]);
    await service.pickTeam(koRoom.code, gary, [21]);
    await service.submitAction(koRoom.code, ash, { type: "move", moveIndex: 0 });
    await service.submitAction(koRoom.code, gary, { type: "move", moveIndex: 0 });

    expect(koRoom.status).toBe("finished");
    expect(koRoom.reward?.granted).toBe(true);
    expect(koRoom.reward?.milestoneWins).toBe(5);
    expect(koRoom.reward?.balls).toEqual({
      pokeballs: 2,
      greatballs: 1,
      ultraballs: 1,
      masterballs: 0,
    });
    expect(serializeRoom(koRoom).result?.reward?.milestoneWins).toBe(5);
    expect(port.awardBattleBalls).toHaveBeenCalledTimes(1);

    // 3) Immediate rematch against the same rival triggers pair cooldown (no duplicate balls)
    now += 60_000;
    const rematchRoom = service.createRoom(ash, null, "3v3");
    service.joinRoom(rematchRoom.code, gary);
    await service.pickTeam(rematchRoom.code, ash, [11]);
    await service.pickTeam(rematchRoom.code, gary, [21]);
    await service.submitAction(rematchRoom.code, ash, { type: "move", moveIndex: 0 });
    await service.submitAction(rematchRoom.code, gary, { type: "move", moveIndex: 0 });

    expect(rematchRoom.reward?.granted).toBe(false);
    expect(rematchRoom.reward?.skipReason).toBe("pair_cooldown");
    expect(port.awardBattleBalls).toHaveBeenCalledTimes(1);
    service.destroy();
  });

  it("awards unranked CPU victory Pokeballs up to the 3/day cap", async () => {
    const port = createArenaPort({
      currentHp: 500,
      maxHp: 500,
      attack: 400,
      specialAttack: 400,
      speed: 400,
    });
    const service = new ArenaService({
      battleService: port,
      rng: () => 0.5,
      now: () => Date.parse("2026-06-01T12:00:00.000Z"),
      sweepIntervalMs: 0,
    });
    const ash = makeTrainer(1, "ash");

    const playAndWinCpu = async () => {
      const room = service.createCpuRoom(ash, "3v3");
      await service.pickTeam(room.code, ash, [11]);
      for (let i = 0; i < 6 && room.status === "battle"; i++) {
        await service.submitAction(room.code, ash, { type: "move", moveIndex: 0 });
      }
      return room;
    };

    const r1 = await playAndWinCpu();
    const r2 = await playAndWinCpu();
    const r3 = await playAndWinCpu();
    const r4 = await playAndWinCpu();

    expect(r1.reward?.granted).toBe(true);
    expect(r1.reward?.balls.pokeballs).toBe(1);
    expect(r1.reward?.dailyCount).toBe(1);
    expect(r2.reward?.dailyCount).toBe(2);
    expect(r3.reward?.dailyCount).toBe(3);
    expect(r4.reward?.granted).toBe(false);
    expect(r4.reward?.skipReason).toBe("daily_cap");
    expect(port.awardBattleBalls).toHaveBeenCalledTimes(3);
    expect(port.recordBattleOutcome).not.toHaveBeenCalled();
    service.destroy();
  });
});
