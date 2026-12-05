import { vi } from "vitest";

import { createEmptyStages } from "../../src/domain/battle/battleEngine.js";
import { buildMovesetForPokemon } from "../../src/domain/battle/moveCatalog.js";
import type { BattleMatchDataSource } from "../../src/domain/datasource/battleMatch.datasource.js";
import type { BattlePokemonStats } from "../../src/domain/battle/types.js";
import type { PokemonEntity } from "../../src/domain/entities/pokemon.entity.js";
import { ArenaService } from "../../src/features/arena/arena.service.js";

export function makeBattleStats(
  pokemon: PokemonEntity,
  overrides: Partial<BattlePokemonStats> = {},
): BattlePokemonStats {
  const stats = {
    attack: overrides.attack ?? 80,
    defense: overrides.defense ?? 70,
    specialAttack: overrides.specialAttack ?? 80,
    specialDefense: overrides.specialDefense ?? 70,
  };
  return {
    id: pokemon.id,
    name: pokemon.name,
    types: [...pokemon.types],
    primaryType: pokemon.types[0] ?? "normal",
    ability: pokemon.ability,
    level: 50,
    currentHp: 120,
    maxHp: 120,
    attack: stats.attack,
    defense: stats.defense,
    specialAttack: stats.specialAttack,
    specialDefense: stats.specialDefense,
    speed: 75,
    moves: overrides.moves ?? buildMovesetForPokemon(pokemon.types, stats),
    status: null,
    sleepTurns: 0,
    stages: createEmptyStages(),
    isProtected: false,
    protectStreak: 0,
    isShiny: pokemon.isShiny,
    timesCaught: pokemon.timesCaught,
    spriteUrl: pokemon.sprites.frontDefault,
    ...overrides,
  };
}

export function createArenaPort(overrides: Partial<BattlePokemonStats> = {}) {
  return {
    resolveBattlePokemon: vi.fn((pokemon: PokemonEntity) => makeBattleStats(pokemon, overrides)),
    recordBattleOutcome: vi.fn(async () => ({})),
    awardBattleBalls: vi.fn(async () => null),
  };
}

export function createTestArena(
  options: {
    rng?: () => number;
    stats?: Partial<BattlePokemonStats>;
    battleMatchDataSource?: BattleMatchDataSource;
  } = {},
): ArenaService {
  return new ArenaService({
    battleService: createArenaPort(options.stats),
    ...(options.battleMatchDataSource
      ? { battleMatchDataSource: options.battleMatchDataSource }
      : {}),
    rng: options.rng ?? (() => 0.5),
    sweepIntervalMs: 0,
  });
}
