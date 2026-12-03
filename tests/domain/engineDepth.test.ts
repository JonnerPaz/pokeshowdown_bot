import { describe, expect, it } from "vitest";

import { BattleEngine, createEmptyStages } from "../../src/domain/battle/battleEngine.js";
import { recommendHeldItem } from "../../src/domain/battle/heldItems.js";
import { buildMovesetForPokemon, createExtraMove } from "../../src/domain/battle/moveCatalog.js";
import { computeCombatStats, deriveBaseStats } from "../../src/domain/battle/statDerivation.js";
import type { BattlePokemonStats, TrainerBattleProfile } from "../../src/domain/battle/types.js";

function makeMon(overrides: Partial<BattlePokemonStats> = {}): BattlePokemonStats {
  return {
    id: 1,
    name: "TestMon",
    types: ["normal"],
    primaryType: "normal",
    ability: "none",
    level: 50,
    currentHp: 160,
    maxHp: 160,
    attack: 100,
    defense: 90,
    specialAttack: 100,
    specialDefense: 90,
    speed: 100,
    moves: [
      {
        id: "tackle",
        name: "Tackle",
        type: "normal",
        category: "physical",
        power: 60,
        accuracy: 100,
        pp: 20,
        maxPp: 20,
        priority: 0,
      },
    ],
    status: null,
    sleepTurns: 0,
    stages: createEmptyStages(),
    isProtected: false,
    protectStreak: 0,
    isShiny: false,
    timesCaught: 6,
    ...overrides,
  };
}

function makeTrainer(id: string, name: string, team: BattlePokemonStats[]): TrainerBattleProfile {
  return { id, name, team, activeIndex: 0 };
}

describe("Phase 3: Stat fidelity, held items, weather, hazards, flinch, confusion, multi-hit", () => {
  it("preserves canonical base stats for outlier species like Blissey and Shuckle", () => {
    const blissey = deriveBaseStats("blissey", ["normal"]);
    expect(blissey.hp).toBe(255);
    expect(blissey.defense).toBe(10);

    const shuckle = deriveBaseStats("shuckle", ["bug", "rock"]);
    expect(shuckle.defense).toBe(230);
    expect(shuckle.specialDefense).toBe(230);
    expect(shuckle.speed).toBe(5);

    const custom = computeCombatStats("unknown-mon", ["normal"], 6, {
      hp: 150,
      attack: 120,
      defense: 100,
      specialAttack: 80,
      specialDefense: 80,
      speed: 70,
    });
    expect(custom.maxHp).toBeGreaterThan(200);
  });

  it("assigns signature moves per species and recommends role-matched held items", () => {
    const ttarMoves = buildMovesetForPokemon(
      ["rock", "dark"],
      { attack: 140, specialAttack: 90, defense: 110, specialDefense: 100 },
      "tyranitar",
    );
    expect(ttarMoves.some((m) => m.id === "stealth-rock")).toBe(true);

    const blastoiseMoves = buildMovesetForPokemon(
      ["water"],
      { attack: 90, specialAttack: 95, defense: 105, specialDefense: 110 },
      "blastoise",
    );
    expect(blastoiseMoves.some((m) => m.id === "rapid-spin")).toBe(true);

    expect(
      recommendHeldItem({
        maxHp: 220,
        attack: 70,
        defense: 90,
        specialAttack: 70,
        specialDefense: 130,
        speed: 55,
      }),
    ).toBe("leftovers");
    expect(
      recommendHeldItem({
        maxHp: 120,
        attack: 140,
        defense: 80,
        specialAttack: 70,
        specialDefense: 80,
        speed: 105,
      }),
    ).toBe("choice-band");
  });

  it("applies Focus Sash survival, Life Orb recoil, Leftovers healing, and Rocky Helmet contact damage", () => {
    const glass = makeMon({
      id: 1,
      name: "Alakazam",
      currentHp: 100,
      maxHp: 100,
      defense: 20,
      speed: 50,
      heldItem: "focus-sash",
      moves: [
        {
          id: "tackle",
          name: "Tackle",
          type: "normal",
          category: "physical",
          power: 40,
          accuracy: 100,
          pp: 20,
          maxPp: 20,
          priority: 0,
        },
      ],
    });
    const tank = makeMon({
      id: 2,
      name: "Machamp",
      currentHp: 200,
      maxHp: 200,
      attack: 250,
      speed: 120,
      heldItem: "life-orb",
      moves: [
        {
          id: "mega-punch",
          name: "Mega Punch",
          type: "normal",
          category: "physical",
          power: 120,
          accuracy: 100,
          pp: 10,
          maxPp: 10,
          priority: 0,
        },
      ],
    });

    const state = BattleEngine.initBattle(
      "item-test",
      makeTrainer("1", "ash", [glass]),
      makeTrainer("2", "gary", [tank]),
      "3v3",
      () => 0.5,
    );

    const res = BattleEngine.resolveRound(
      state,
      { type: "move", moveIndex: 0 },
      { type: "move", moveIndex: 0 },
      () => 0.5,
    );

    const aAfter = BattleEngine.getActivePokemon(res.state.trainerA);
    const bAfter = BattleEngine.getActivePokemon(res.state.trainerB);
    expect(aAfter.currentHp).toBe(1);
    expect(aAfter.heldItemConsumed).toBe(true);
    expect(res.events.some((e) => e.kind === "item_triggered" && e.item === "focus-sash")).toBe(
      true,
    );
    expect(res.events.some((e) => e.kind === "item_triggered" && e.item === "life-orb")).toBe(true);
    expect(bAfter.currentHp).toBeLessThan(200);

    // Leftovers & Rocky Helmet test
    const lefty = makeMon({
      id: 3,
      name: "Snorlax",
      currentHp: 160,
      maxHp: 160,
      heldItem: "leftovers",
    });
    const helmet = makeMon({
      id: 4,
      name: "Ferrothorn",
      currentHp: 160,
      maxHp: 160,
      heldItem: "rocky-helmet",
    });
    const s2 = BattleEngine.initBattle(
      "item-test-2",
      makeTrainer("1", "ash", [lefty]),
      makeTrainer("2", "gary", [helmet]),
      "3v3",
      () => 0.5,
    );
    const r2 = BattleEngine.resolveRound(
      s2,
      { type: "move", moveIndex: 0 },
      { type: "move", moveIndex: 0 },
      () => 0.5,
    );
    expect(r2.events.some((e) => e.kind === "item_triggered" && e.item === "rocky-helmet")).toBe(
      true,
    );
    expect(r2.events.some((e) => e.kind === "item_triggered" && e.item === "leftovers")).toBe(true);
  });

  it("triggers weather abilities, sandstorm chip, Stealth Rock / Spikes on switch-in, and Rapid Spin clear", () => {
    const ttar = makeMon({
      id: 1,
      name: "Tyranitar",
      types: ["rock", "dark"],
      primaryType: "rock",
      ability: "sand-stream",
      speed: 120,
      moves: [createExtraMove("stealth-rock"), createExtraMove("spikes")],
    });
    const blastoise = makeMon({
      id: 2,
      name: "Blastoise",
      types: ["water"],
      primaryType: "water",
      speed: 80,
      moves: [createExtraMove("rapid-spin")],
    });
    const charizard = makeMon({
      id: 3,
      name: "Charizard",
      types: ["fire", "flying"],
      primaryType: "fire",
      currentHp: 160,
      maxHp: 160,
      speed: 100,
    });

    const state = BattleEngine.initBattle(
      "weather-hazard",
      makeTrainer("1", "ash", [ttar]),
      makeTrainer("2", "gary", [blastoise, charizard]),
      "3v3",
      () => 0.5,
    );
    expect(state.weather?.type).toBe("sand");
    expect(state.lastRoundEvents.some((e) => e.kind === "weather_changed")).toBe(true);

    // Turn 1: Tyranitar sets Stealth Rock; Gary switches to Charizard (4x weak to Rock => 50% HP!)
    const r1 = BattleEngine.resolveRound(
      state,
      { type: "move", moveIndex: 0 },
      { type: "move", moveIndex: 0 },
      () => 0.5,
    );
    // Blastoise moved after Stealth Rock was set, so Rapid Spin immediately cleared it!
    expect(r1.events.some((e) => e.kind === "hazard_set" && e.hazard === "stealth-rock")).toBe(
      true,
    );
    expect(r1.events.some((e) => e.kind === "hazard_cleared")).toBe(true);
    expect(r1.state.hazards?.trainerB.stealthRock).toBe(false);
    // Blastoise took sandstorm chip damage (not rock/ground/steel)
    expect(r1.events.some((e) => e.kind === "weather_damage" && e.weather === "sand")).toBe(true);

    // Turn 2: Tyranitar sets Stealth Rock again while Gary switches to Charizard (Wait: switch goes first, so set SR then switch on Turn 3)
    const r2 = BattleEngine.resolveRound(
      r1.state,
      { type: "move", moveIndex: 0 },
      { type: "move", moveIndex: 0 },
      () => 0.5,
    );
    // Clear rapid spin didn't exist if we switch directly: let's test Stealth Rock damage by setting SR with Gary using Protect/Wait or switching after SR is already up
    const stateWithSR = {
      ...r2.state,
      hazards: {
        trainerA: { stealthRock: false, spikes: 0 },
        trainerB: { stealthRock: true, spikes: 1 },
      },
    };
    const r3 = BattleEngine.resolveRound(
      stateWithSR,
      { type: "move", moveIndex: 1 },
      { type: "switch", targetIndex: 1 },
      () => 0.5,
    );
    const srEvent = r3.events.find(
      (e) => e.kind === "hazard_damage" && e.hazard === "stealth-rock",
    );
    expect(srEvent).toBeDefined();
    if (srEvent && srEvent.kind === "hazard_damage") {
      // Charizard is Fire/Flying (4x weak to Rock) -> 160 / 8 * 4 = 80 damage
      expect(srEvent.damage).toBe(80);
    }
    // Charizard is Flying, so it must NOT take Spikes damage
    expect(r3.events.some((e) => e.kind === "hazard_damage" && e.hazard === "spikes")).toBe(false);
  });

  it("handles flinch, confusion self-hit, and multi-hit moves cleanly", () => {
    const faster = makeMon({
      id: 1,
      name: "Togekiss",
      types: ["flying"],
      speed: 130,
      moves: [createExtraMove("air-slash"), createExtraMove("bullet-seed")],
    });
    const slower = makeMon({
      id: 2,
      name: "Snorlax",
      types: ["normal"],
      speed: 40,
      moves: [createExtraMove("confuse-ray")],
    });

    const state = BattleEngine.initBattle(
      "flinch-multi",
      makeTrainer("1", "ash", [faster]),
      makeTrainer("2", "gary", [slower]),
      "3v3",
      () => 0.5,
    );

    // rng() = 0.1 triggers 30% flinch on Air Slash -> Snorlax flinches and cannot move
    const r1 = BattleEngine.resolveRound(
      state,
      { type: "move", moveIndex: 0 },
      { type: "move", moveIndex: 0 },
      () => 0.1,
    );
    expect(r1.events.some((e) => e.kind === "flinched")).toBe(true);
    expect(r1.events.some((e) => e.kind === "confusion_inflicted")).toBe(false);

    // Bullet Seed hits multiple times (rng() = 0.5 -> 3 hits) and Snorlax inflicts Confusion
    const r2 = BattleEngine.resolveRound(
      r1.state,
      { type: "move", moveIndex: 1 },
      { type: "move", moveIndex: 0 },
      () => 0.5,
    );
    const multiDmg = r2.events.find((e) => e.kind === "damage");
    expect(multiDmg && multiDmg.kind === "damage" ? multiDmg.hitCount : 0).toBe(3);
    expect(r2.events.some((e) => e.kind === "confusion_inflicted")).toBe(true);

    // Next turn with rng() = 0.1 (< 1/3) -> Togekiss hits itself in confusion!
    const r3 = BattleEngine.resolveRound(
      r2.state,
      { type: "move", moveIndex: 0 },
      { type: "move", moveIndex: 0 },
      () => 0.1,
    );
    expect(r3.events.some((e) => e.kind === "confusion_hit")).toBe(true);
  });
});
