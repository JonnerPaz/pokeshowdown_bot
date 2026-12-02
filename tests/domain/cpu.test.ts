import { describe, expect, it } from "vitest";

import { BattleEngine, createEmptyStages } from "../../src/domain/battle/battleEngine.js";
import {
  buildCpuTeam,
  chooseCpuAction,
  chooseCpuSwitchIndex,
  CPU_TRAINER_TELEGRAM_ID,
} from "../../src/domain/battle/cpu.js";
import type { BattleMove, BattlePokemonStats } from "../../src/domain/battle/types.js";

const makeMove = (overrides: Partial<BattleMove>): BattleMove => ({
  id: "tackle",
  name: "Tackle",
  type: "normal",
  category: "physical",
  power: 40,
  accuracy: 100,
  pp: 15,
  maxPp: 15,
  priority: 0,
  ...overrides,
});

const makeMon = (overrides: Partial<BattlePokemonStats>): BattlePokemonStats => ({
  name: "Pikachu",
  types: ["electric"],
  primaryType: "electric",
  ability: "static",
  level: 50,
  currentHp: 140,
  maxHp: 140,
  attack: 80,
  defense: 70,
  specialAttack: 90,
  specialDefense: 70,
  speed: 95,
  moves: [
    makeMove({ id: "tackle", name: "Tackle", type: "normal", power: 40 }),
    makeMove({
      id: "surf",
      name: "Surf",
      type: "water",
      category: "special",
      power: 90,
    }),
  ],
  status: null,
  sleepTurns: 0,
  stages: createEmptyStages(),
  isProtected: false,
  protectStreak: 0,
  isShiny: false,
  timesCaught: 6,
  ...overrides,
});

describe("cpu", () => {
  it("builds a zero-PokeAPI team sized to the format and player level", () => {
    const team3 = buildCpuTeam("3v3", 3, 4, () => 0.2);
    const team6 = buildCpuTeam("6v6", 6, 8, () => 0.4);

    expect(team3).toHaveLength(3);
    expect(team6).toHaveLength(6);
    expect(team3.every((m) => m.moves.length === 4 && m.level === 40)).toBe(true);
    expect(team6.every((m) => m.moves.length === 4 && m.level === 60)).toBe(true);
  });

  it("prefers super-effective moves over weak neutral attacks", () => {
    const cpuMon = makeMon({ name: "Blastoise", types: ["water"] });
    const rivalMon = makeMon({ name: "Charizard", types: ["fire", "flying"] });

    const state = BattleEngine.initBattle(
      "cpu-test",
      { id: 1, name: "Ash", team: [rivalMon], activeIndex: 0 },
      { id: CPU_TRAINER_TELEGRAM_ID, name: "ArenaBot", team: [cpuMon], activeIndex: 0 },
      "3v3",
    );

    const action = chooseCpuAction(state, CPU_TRAINER_TELEGRAM_ID, () => 0.5);
    expect(action).toEqual({ type: "move", moveIndex: 1 }); // Surf vs Fire
  });

  it("chooses the strongest type counter on forced switch", () => {
    const fainted = makeMon({ name: "Pikachu", currentHp: 0 });
    const grassMon = makeMon({ name: "Venusaur", types: ["grass"] });
    const waterMon = makeMon({ name: "Blastoise", types: ["water"] });
    const fireRival = makeMon({ name: "Charizard", types: ["fire"] });

    const idx = chooseCpuSwitchIndex(
      {
        id: CPU_TRAINER_TELEGRAM_ID,
        name: "ArenaBot",
        team: [fainted, grassMon, waterMon],
        activeIndex: 0,
      },
      fireRival,
    );

    expect(idx).toBe(2); // Blastoise counters Charizard
  });
});
