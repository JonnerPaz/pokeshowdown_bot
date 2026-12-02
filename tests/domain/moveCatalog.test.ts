import { describe, expect, it } from "vitest";
import { buildMovesetForPokemon, createStruggleMove } from "../../src/domain/battle/moveCatalog.js";
import type { PokemonType } from "../../src/domain/battle/types.js";

const ALL_TYPES: PokemonType[] = [
  "normal",
  "fire",
  "water",
  "grass",
  "electric",
  "ice",
  "fighting",
  "poison",
  "ground",
  "flying",
  "psychic",
  "bug",
  "rock",
  "ghost",
  "dragon",
  "steel",
  "dark",
  "fairy",
];

describe("moveCatalog", () => {
  it("builds a valid 4-move kit with unique ids and positive PP for every Pokemon type", () => {
    for (const type of ALL_TYPES) {
      const moves = buildMovesetForPokemon([type], {
        attack: 90,
        specialAttack: 70,
        defense: 75,
        specialDefense: 75,
      });

      expect(moves).toHaveLength(4);
      const ids = new Set(moves.map((m) => m.id));
      expect(ids.size).toBe(4);
      for (const move of moves) {
        expect(move.pp).toBe(move.maxPp);
        expect(move.maxPp).toBeGreaterThan(0);
      }
    }
  });

  it("matches physical vs special STAB to the Pokemon's stronger offensive stat", () => {
    const physicalFire = buildMovesetForPokemon(["fire"], {
      attack: 120,
      specialAttack: 60,
      defense: 70,
      specialDefense: 70,
    });
    const specialFire = buildMovesetForPokemon(["fire"], {
      attack: 60,
      specialAttack: 120,
      defense: 70,
      specialDefense: 70,
    });

    expect(physicalFire[0]?.category).toBe("physical");
    expect(physicalFire[0]?.type).toBe("fire");
    expect(specialFire[0]?.category).toBe("special");
    expect(specialFire[0]?.type).toBe("fire");
  });

  it("uses both types for dual-type Pokemon", () => {
    const charizardMoves = buildMovesetForPokemon(["fire", "flying"], {
      attack: 80,
      specialAttack: 110,
      defense: 78,
      specialDefense: 85,
    });

    expect(charizardMoves[0]?.type).toBe("fire");
    expect(charizardMoves[1]?.type).toBe("flying");
  });

  it("provides Struggle as a recoil fallback move", () => {
    const struggle = createStruggleMove();
    expect(struggle.id).toBe("struggle");
    expect(struggle.power).toBeGreaterThan(0);
    expect(struggle.effect?.recoilRatio).toBeGreaterThan(0);
  });
});
