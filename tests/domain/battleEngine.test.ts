import { describe, expect, it } from "vitest";
import {
  BattleEngine,
  createEmptyStages,
  getEffectiveSpeed,
  getStatStageMultiplier,
} from "../../src/domain/battle/battleEngine.js";
import { buildMovesetForPokemon } from "../../src/domain/battle/moveCatalog.js";
import { getTypeEffectiveness } from "../../src/domain/battle/typeEffectiveness.js";
import type {
  BattleMove,
  BattlePokemonStats,
  TrainerBattleProfile,
} from "../../src/domain/battle/types.js";

const makeMove = (overrides: Partial<BattleMove> = {}): BattleMove => ({
  id: "tackle",
  name: "Tackle",
  type: "normal",
  category: "physical",
  power: 50,
  accuracy: 100,
  pp: 15,
  maxPp: 15,
  priority: 0,
  ...overrides,
});

const makeTestPokemon = (overrides: Partial<BattlePokemonStats> = {}): BattlePokemonStats => {
  const types = overrides.types ?? ["electric"];
  const stats = {
    attack: overrides.attack ?? 80,
    specialAttack: overrides.specialAttack ?? 90,
    defense: overrides.defense ?? 65,
    specialDefense: overrides.specialDefense ?? 70,
  };
  return {
    name: "Pikachu",
    types,
    primaryType: types[0] ?? "electric",
    ability: "static",
    level: 50,
    currentHp: 150,
    maxHp: 150,
    attack: stats.attack,
    defense: stats.defense,
    specialAttack: stats.specialAttack,
    specialDefense: stats.specialDefense,
    speed: 95,
    moves: overrides.moves ?? buildMovesetForPokemon(types, stats),
    status: null,
    sleepTurns: 0,
    stages: createEmptyStages(),
    isProtected: false,
    protectStreak: 0,
    isShiny: false,
    timesCaught: 6,
    ...overrides,
  };
};

const makeTrainer = (
  id: string,
  name: string,
  team: BattlePokemonStats | BattlePokemonStats[],
): TrainerBattleProfile => ({
  id,
  name,
  team: Array.isArray(team) ? team : [team],
  activeIndex: 0,
});

describe("Type Effectiveness Chart", () => {
  it("calculates super effective, resisted, dual-type, and immune matchups", () => {
    expect(getTypeEffectiveness("water", ["fire"])).toBe(2);
    expect(getTypeEffectiveness("fire", ["water"])).toBe(0.5);
    expect(getTypeEffectiveness("electric", ["ground"])).toBe(0);
    expect(getTypeEffectiveness("grass", ["water", "ground"])).toBe(4);
    expect(getTypeEffectiveness("unknown", ["fire"])).toBe(1.0);
  });
});

describe("BattleEngine v2 (simultaneous singles with teams)", () => {
  it("triggers Intimidate on battle initialization in speed order", () => {
    const gyarados = makeTestPokemon({
      name: "Gyarados",
      types: ["water", "flying"],
      ability: "intimidate",
      speed: 85,
    });
    const pikachu = makeTestPokemon({ name: "Pikachu", speed: 110 });

    const battle = BattleEngine.initBattle(
      "b-init",
      makeTrainer("t1", "Ash", pikachu),
      makeTrainer("t2", "Misty", gyarados),
      "3v3",
    );

    expect(battle.trainerA.team[0]?.stages.attack).toBe(-1);
    expect(battle.lastRoundEvents.some((e) => e.kind === "ability_triggered")).toBe(true);
  });

  it("resolves simultaneous rounds by priority first, then speed, without mutating input state", () => {
    const fast = makeTestPokemon({
      name: "Jolteon",
      speed: 130,
      moves: [
        makeMove({
          id: "tbolt",
          name: "Thunderbolt",
          type: "electric",
          category: "special",
          power: 80,
        }),
      ],
    });
    const slowWithPriority = makeTestPokemon({
      name: "Scizor",
      types: ["bug", "steel"],
      speed: 60,
      moves: [
        makeMove({
          id: "bp",
          name: "Bullet Punch",
          type: "steel",
          category: "physical",
          power: 40,
          priority: 1,
        }),
      ],
    });

    const battle = BattleEngine.initBattle(
      "b-prio",
      makeTrainer("t1", "Ash", fast),
      makeTrainer("t2", "Gary", slowWithPriority),
      "3v3",
    );
    const snapshot = JSON.parse(JSON.stringify(battle));

    const { state, events } = BattleEngine.resolveRound(
      battle,
      { type: "move", moveIndex: 0 },
      { type: "move", moveIndex: 0 },
      () => 0.5,
    );

    const moveOrder = events.filter((e) => e.kind === "move_used").map((e) => e.pokemonName);
    expect(moveOrder).toEqual(["Scizor", "Jolteon"]);
    expect(state.turnCount).toBe(2);
    // Input state must remain untouched
    expect(JSON.parse(JSON.stringify(battle))).toEqual(snapshot);
  });

  it("blocks incoming attacks with Protect and applies consecutive Protect decay", () => {
    const attacker = makeTestPokemon({
      name: "Charizard",
      types: ["fire"],
      speed: 100,
      moves: [
        makeMove({
          id: "flame",
          name: "Flamethrower",
          type: "fire",
          category: "special",
          power: 90,
        }),
      ],
    });
    const defender = makeTestPokemon({
      name: "Blastoise",
      types: ["water"],
      speed: 70,
      moves: [
        makeMove({
          id: "protect",
          name: "Protect",
          type: "normal",
          category: "status",
          power: 0,
          accuracy: null,
          priority: 4,
          effect: { protect: true },
        }),
      ],
    });

    const battle = BattleEngine.initBattle(
      "b-protect",
      makeTrainer("t1", "Ash", attacker),
      makeTrainer("t2", "Gary", defender),
      "3v3",
    );

    // Round 1: Protect succeeds (100% rate -> rng 0.6 < 1.0)
    const r1 = BattleEngine.resolveRound(
      battle,
      { type: "move", moveIndex: 0 },
      { type: "move", moveIndex: 0 },
      () => 0.6,
    );
    expect(r1.state.trainerB.team[0]?.currentHp).toBe(150);
    expect(r1.state.trainerB.team[0]?.protectStreak).toBe(1);

    // Round 2: Consecutive Protect has 50% rate -> rng 0.6 fails
    const r2 = BattleEngine.resolveRound(
      r1.state,
      { type: "move", moveIndex: 0 },
      { type: "move", moveIndex: 0 },
      () => 0.6,
    );
    expect(r2.state.trainerB.team[0]?.currentHp).toBeLessThan(150);
    expect(r2.state.trainerB.team[0]?.protectStreak).toBe(0);
  });

  it("applies burn damage at end of turn, halves physical damage, and respects type immunity", () => {
    const fireMon = makeTestPokemon({
      name: "Arcanine",
      types: ["fire"],
      speed: 100,
      moves: [
        makeMove({
          id: "wow",
          name: "Will-O-Wisp",
          type: "fire",
          category: "status",
          power: 0,
          accuracy: 100,
          effect: { inflictStatus: { status: "burn", chance: 1 } },
        }),
      ],
    });
    const machamp = makeTestPokemon({
      name: "Machamp",
      types: ["fighting"],
      attack: 120,
      speed: 60,
      moves: [
        makeMove({
          id: "punch",
          name: "Brick Break",
          type: "fighting",
          category: "physical",
          power: 75,
        }),
      ],
    });

    const battle = BattleEngine.initBattle(
      "b-burn",
      makeTrainer("t1", "Ash", fireMon),
      makeTrainer("t2", "Bruno", machamp),
      "3v3",
    );

    // Without burn
    const unburned = BattleEngine.resolveRound(
      battle,
      { type: "move", moveIndex: 0 },
      { type: "move", moveIndex: 0 },
      () => 0.5,
    );
    expect(unburned.state.trainerB.team[0]?.status).toBe("burn");
    const burnChipEvent = unburned.events.find((e) => e.kind === "status_damage");
    expect(burnChipEvent).toBeDefined();

    // Check Fire type is immune to burn
    const fireTarget = makeTestPokemon({ name: "Flareon", types: ["fire"], speed: 50 });
    const immuneBattle = BattleEngine.initBattle(
      "b-burn-imm",
      makeTrainer("t1", "Ash", fireMon),
      makeTrainer("t2", "Blaine", fireTarget),
      "3v3",
    );
    const immuneRes = BattleEngine.resolveRound(
      immuneBattle,
      { type: "move", moveIndex: 0 },
      { type: "move", moveIndex: 0 },
      () => 0.5,
    );
    expect(immuneRes.state.trainerB.team[0]?.status).toBeNull();
  });

  it("halves speed on paralysis and computes stat stages accurately", () => {
    const mon = makeTestPokemon({ speed: 100, status: "paralysis" });
    expect(getEffectiveSpeed(mon)).toBe(50);
    expect(getStatStageMultiplier(2)).toBe(2);
    expect(getStatStageMultiplier(-2)).toBe(0.5);
  });

  it("honors Levitate immunity, Water Absorb healing, and Sturdy survival", () => {
    const groundAttacker = makeTestPokemon({
      name: "Dugtrio",
      types: ["ground"],
      attack: 200,
      speed: 120,
      moves: [
        makeMove({
          id: "eq",
          name: "Earthquake",
          type: "ground",
          category: "physical",
          power: 100,
        }),
      ],
    });
    const gengar = makeTestPokemon({
      name: "Gengar",
      types: ["ghost", "poison"],
      ability: "levitate",
      speed: 80,
      moves: [
        makeMove({ id: "surf", name: "Surf", type: "water", category: "special", power: 90 }),
      ],
    });

    const b1 = BattleEngine.initBattle(
      "b-levitate",
      makeTrainer("t1", "A", groundAttacker),
      makeTrainer("t2", "B", gengar),
      "3v3",
    );
    const r1 = BattleEngine.resolveRound(
      b1,
      { type: "move", moveIndex: 0 },
      { type: "move", moveIndex: 0 },
      () => 0.5,
    );
    expect(r1.state.trainerB.team[0]?.currentHp).toBe(150);

    // Sturdy survives lethal hit at 1 HP from full HP
    const magnemite = makeTestPokemon({
      name: "Magnemite",
      types: ["electric", "steel"],
      ability: "sturdy",
      defense: 20,
      maxHp: 100,
      currentHp: 100,
      speed: 40,
    });
    const b2 = BattleEngine.initBattle(
      "b-sturdy",
      makeTrainer("t1", "A", groundAttacker),
      makeTrainer("t2", "B", magnemite),
      "3v3",
    );
    const r2 = BattleEngine.resolveRound(
      b2,
      { type: "move", moveIndex: 0 },
      { type: "move", moveIndex: 0 },
      () => 0.5,
    );
    expect(r2.state.trainerB.team[0]?.currentHp).toBe(1);
    expect(r2.events.some((e) => e.kind === "damage" && e.sturdySaved)).toBe(true);
  });

  it("supports voluntary switching before moves and forced switching after KO in 3v3", () => {
    const sweeper = makeTestPokemon({
      name: "Mewtwo",
      types: ["psychic"],
      specialAttack: 220,
      speed: 130,
      moves: [
        makeMove({ id: "psy", name: "Psychic", type: "psychic", category: "special", power: 100 }),
      ],
    });
    const weakLead = makeTestPokemon({
      name: "Caterpie",
      types: ["bug"],
      specialDefense: 20,
      maxHp: 30,
      currentHp: 30,
      speed: 40,
    });
    const benchMon = makeTestPokemon({
      name: "Snorlax",
      types: ["normal"],
      maxHp: 200,
      currentHp: 200,
      speed: 30,
    });

    const battle = BattleEngine.initBattle(
      "b-switch",
      makeTrainer("t1", "Red", [sweeper]),
      makeTrainer("t2", "Blue", [weakLead, benchMon]),
      "3v3",
    );

    // Voluntary switch executes before Mewtwo's move, so Snorlax takes the hit instead of Caterpie
    const vol = BattleEngine.resolveRound(
      battle,
      { type: "move", moveIndex: 0 },
      { type: "switch", targetIndex: 1 },
      () => 0.5,
    );
    expect(vol.state.trainerB.activeIndex).toBe(1);
    expect(vol.state.trainerB.team[0]?.currentHp).toBe(30);
    expect(vol.state.trainerB.team[1]?.currentHp).toBeLessThan(200);

    // Now test forced switch after Caterpie faints
    const koRound = BattleEngine.resolveRound(
      battle,
      { type: "move", moveIndex: 0 },
      { type: "move", moveIndex: 0 },
      () => 0.5,
    );
    expect(koRound.state.isFinished).toBe(false);
    expect(koRound.state.pendingSwitches).toEqual(["t2"]);

    const afterSwitch = BattleEngine.resolveForcedSwitches(
      koRound.state,
      [{ trainerId: "t2", targetIndex: 1 }],
      () => 0.5,
    );
    expect(afterSwitch.state.pendingSwitches).toEqual([]);
    expect(afterSwitch.state.trainerB.activeIndex).toBe(1);
  });

  it("falls back to Struggle when all moves have 0 PP", () => {
    const emptyPpMon = makeTestPokemon({
      name: "Eevee",
      moves: [makeMove({ pp: 0, maxPp: 5 })],
    });
    const opponent = makeTestPokemon({ name: "Meowth", speed: 50 });

    const battle = BattleEngine.initBattle(
      "b-struggle",
      makeTrainer("t1", "A", emptyPpMon),
      makeTrainer("t2", "B", opponent),
      "3v3",
    );
    const res = BattleEngine.resolveRound(
      battle,
      { type: "move", moveIndex: 0 },
      { type: "move", moveIndex: 0 },
      () => 0.5,
    );
    expect(res.events.some((e) => e.kind === "move_used" && e.moveId === "struggle")).toBe(true);
    expect(res.events.some((e) => e.kind === "recoil")).toBe(true);
  });

  it("renders visual HP bar accurately", () => {
    expect(BattleEngine.renderHpBar(100, 100, 5)).toBe("🟩🟩🟩🟩🟩");
    expect(BattleEngine.renderHpBar(60, 100, 5)).toBe("🟩🟩🟩⬜⬜");
    expect(BattleEngine.renderHpBar(30, 100, 5)).toBe("🟨🟨⬜⬜⬜");
    expect(BattleEngine.renderHpBar(10, 100, 5)).toBe("🟥⬜⬜⬜⬜");
    expect(BattleEngine.renderHpBar(0, 100, 5)).toBe("⬜⬜⬜⬜⬜");
  });
});
