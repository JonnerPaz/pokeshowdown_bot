import { describe, expect, it } from "vitest";
import { computeCombatStats, deriveBaseStats } from "../../src/domain/battle/statDerivation.js";

describe("statDerivation (zero-PokeAPI)", () => {
  it("derives identical stats deterministically for the same species and types", () => {
    const first = deriveBaseStats("charizard", ["fire", "flying"]);
    const second = deriveBaseStats("charizard", ["fire", "flying"]);

    expect(first).toEqual(second);
    expect(first.hp).toBeGreaterThanOrEqual(45);
    expect(first.speed).toBeLessThanOrEqual(130);
  });

  it("differentiates archetypes by type (e.g. fighting attack vs rock defense vs electric speed)", () => {
    const machamp = deriveBaseStats("machamp", ["fighting"]);
    const onix = deriveBaseStats("onix", ["rock", "ground"]);
    const jolteon = deriveBaseStats("jolteon", ["electric"]);

    expect(machamp.attack).toBeGreaterThan(machamp.specialAttack);
    expect(onix.defense).toBeGreaterThan(onix.speed);
    expect(jolteon.speed).toBeGreaterThan(onix.speed);
  });

  it("scales combat stats with timesCaught and caps level at 100", () => {
    const low = computeCombatStats("pikachu", ["electric"], 1);
    const mid = computeCombatStats("pikachu", ["electric"], 6);
    const max = computeCombatStats("pikachu", ["electric"], 30);

    expect(low.level).toBe(25);
    expect(mid.level).toBe(50);
    expect(max.level).toBe(100);
    expect(mid.maxHp).toBeGreaterThan(low.maxHp);
    expect(max.attack).toBeGreaterThan(mid.attack);
  });
});
