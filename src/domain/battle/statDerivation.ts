import type { PokemonType } from "./types.js";

export interface DerivedBaseStats {
  hp: number;
  attack: number;
  defense: number;
  specialAttack: number;
  specialDefense: number;
  speed: number;
}

export interface ComputedCombatStats {
  level: number;
  maxHp: number;
  attack: number;
  defense: number;
  specialAttack: number;
  specialDefense: number;
  speed: number;
}

const TYPE_STAT_PROFILES: Record<PokemonType, DerivedBaseStats> = {
  normal: { hp: 82, attack: 78, defense: 70, specialAttack: 64, specialDefense: 72, speed: 78 },
  fire: { hp: 72, attack: 84, defense: 66, specialAttack: 94, specialDefense: 72, speed: 84 },
  water: { hp: 80, attack: 74, defense: 78, specialAttack: 86, specialDefense: 82, speed: 74 },
  grass: { hp: 78, attack: 74, defense: 78, specialAttack: 86, specialDefense: 82, speed: 70 },
  electric: { hp: 66, attack: 72, defense: 64, specialAttack: 94, specialDefense: 76, speed: 98 },
  ice: { hp: 78, attack: 76, defense: 74, specialAttack: 92, specialDefense: 84, speed: 72 },
  fighting: { hp: 78, attack: 102, defense: 76, specialAttack: 58, specialDefense: 70, speed: 82 },
  poison: { hp: 76, attack: 78, defense: 74, specialAttack: 82, specialDefense: 80, speed: 74 },
  ground: { hp: 86, attack: 96, defense: 90, specialAttack: 60, specialDefense: 68, speed: 66 },
  flying: { hp: 74, attack: 82, defense: 68, specialAttack: 80, specialDefense: 72, speed: 96 },
  psychic: { hp: 74, attack: 60, defense: 66, specialAttack: 102, specialDefense: 92, speed: 84 },
  bug: { hp: 68, attack: 86, defense: 74, specialAttack: 70, specialDefense: 72, speed: 84 },
  rock: { hp: 80, attack: 94, defense: 104, specialAttack: 58, specialDefense: 70, speed: 56 },
  ghost: { hp: 68, attack: 74, defense: 72, specialAttack: 96, specialDefense: 84, speed: 84 },
  dragon: { hp: 86, attack: 98, defense: 84, specialAttack: 94, specialDefense: 84, speed: 86 },
  steel: { hp: 78, attack: 86, defense: 106, specialAttack: 72, specialDefense: 86, speed: 62 },
  dark: { hp: 76, attack: 94, defense: 72, specialAttack: 82, specialDefense: 74, speed: 86 },
  fairy: { hp: 84, attack: 64, defense: 74, specialAttack: 94, specialDefense: 96, speed: 72 },
};

const DEFAULT_PROFILE: DerivedBaseStats = {
  hp: 75,
  attack: 75,
  defense: 75,
  specialAttack: 75,
  specialDefense: 75,
  speed: 75,
};

/** FNV-1a 32-bit hash for deterministic per-species stat variation without network calls. */
function hashSpeciesName(name: string): number {
  let hash = 2166136261;
  const normalized = name.trim().toLowerCase();
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function statOffset(seed: number, shift: number): number {
  // Deterministic offset in [-8, +8] so species sharing the same types feel distinct.
  const bucket = (seed >>> shift) & 0x1f;
  return (bucket % 17) - 8;
}

function clampBase(value: number): number {
  return Math.max(45, Math.min(130, Math.round(value)));
}

/**
 * Derives deterministic base stats solely from database fields (`name` and `types`)
 * so battles require zero PokeAPI requests.
 */
export function deriveBaseStats(name: string, types: readonly string[]): DerivedBaseStats {
  const validProfiles = types
    .map((t) => TYPE_STAT_PROFILES[t.toLowerCase() as PokemonType])
    .filter((profile): profile is DerivedBaseStats => profile !== undefined);

  const primary = validProfiles[0] ?? DEFAULT_PROFILE;
  const secondary = validProfiles[1];

  // Blend 65% primary type + 35% secondary type for dual-type Pokemon.
  const blend = (a: number, b: number | undefined): number =>
    b === undefined ? a : a * 0.65 + b * 0.35;

  const seed = hashSpeciesName(name);

  return {
    hp: clampBase(blend(primary.hp, secondary?.hp) + statOffset(seed, 0)),
    attack: clampBase(blend(primary.attack, secondary?.attack) + statOffset(seed, 5)),
    defense: clampBase(blend(primary.defense, secondary?.defense) + statOffset(seed, 10)),
    specialAttack: clampBase(
      blend(primary.specialAttack, secondary?.specialAttack) + statOffset(seed, 15),
    ),
    specialDefense: clampBase(
      blend(primary.specialDefense, secondary?.specialDefense) + statOffset(seed, 20),
    ),
    speed: clampBase(blend(primary.speed, secondary?.speed) + statOffset(seed, 25)),
  };
}

/**
 * Computes battle-ready stats at level `min(100, 20 + timesCaught * 5)` using the
 * standard Pokemon stat formula (IV = 31, EV = 0) so matches last multiple tactical turns.
 */
export function computeCombatStats(
  name: string,
  types: readonly string[],
  timesCaught: number,
): ComputedCombatStats {
  const base = deriveBaseStats(name, types);
  const level = Math.min(100, Math.max(1, 20 + timesCaught * 5));

  const maxHp = Math.floor(((2 * base.hp + 31) * level) / 100) + level + 10;
  const scale = (value: number): number => Math.floor(((2 * value + 31) * level) / 100) + 5;

  return {
    level,
    maxHp,
    attack: scale(base.attack),
    defense: scale(base.defense),
    specialAttack: scale(base.specialAttack),
    specialDefense: scale(base.specialDefense),
    speed: scale(base.speed),
  };
}
