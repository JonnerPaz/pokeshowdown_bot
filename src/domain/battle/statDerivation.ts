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

/**
 * Curated canonical base stats for iconic and stat-outlier species so battles
 * preserve authentic roles (walls like Blissey/Shuckle, glass cannons like
 * Alakazam/Gengar, pseudo-legendaries, starters) with zero PokeAPI calls.
 */
const SPECIES_BASE_STATS: Record<string, DerivedBaseStats> = {
  bulbasaur: { hp: 45, attack: 49, defense: 49, specialAttack: 65, specialDefense: 65, speed: 45 },
  venusaur: { hp: 80, attack: 82, defense: 83, specialAttack: 100, specialDefense: 100, speed: 80 },
  charmander: { hp: 39, attack: 52, defense: 43, specialAttack: 60, specialDefense: 50, speed: 65 },
  charizard: {
    hp: 78,
    attack: 84,
    defense: 78,
    specialAttack: 109,
    specialDefense: 85,
    speed: 100,
  },
  squirtle: { hp: 44, attack: 48, defense: 65, specialAttack: 50, specialDefense: 64, speed: 43 },
  blastoise: {
    hp: 79,
    attack: 83,
    defense: 100,
    specialAttack: 85,
    specialDefense: 105,
    speed: 78,
  },
  pikachu: { hp: 55, attack: 70, defense: 50, specialAttack: 75, specialDefense: 55, speed: 95 },
  raichu: { hp: 60, attack: 90, defense: 55, specialAttack: 90, specialDefense: 80, speed: 110 },
  arcanine: { hp: 90, attack: 110, defense: 80, specialAttack: 100, specialDefense: 80, speed: 95 },
  alakazam: { hp: 55, attack: 50, defense: 45, specialAttack: 135, specialDefense: 95, speed: 120 },
  machamp: { hp: 90, attack: 130, defense: 80, specialAttack: 65, specialDefense: 85, speed: 55 },
  gengar: { hp: 60, attack: 65, defense: 60, specialAttack: 130, specialDefense: 75, speed: 110 },
  chansey: { hp: 250, attack: 5, defense: 5, specialAttack: 35, specialDefense: 105, speed: 50 },
  blissey: { hp: 255, attack: 10, defense: 10, specialAttack: 75, specialDefense: 135, speed: 55 },
  gyarados: { hp: 95, attack: 125, defense: 79, specialAttack: 60, specialDefense: 100, speed: 81 },
  lapras: { hp: 130, attack: 85, defense: 80, specialAttack: 85, specialDefense: 95, speed: 60 },
  vaporeon: { hp: 130, attack: 65, defense: 60, specialAttack: 110, specialDefense: 95, speed: 65 },
  jolteon: { hp: 65, attack: 65, defense: 60, specialAttack: 110, specialDefense: 95, speed: 130 },
  flareon: { hp: 65, attack: 130, defense: 60, specialAttack: 95, specialDefense: 110, speed: 65 },
  snorlax: { hp: 160, attack: 110, defense: 65, specialAttack: 65, specialDefense: 110, speed: 30 },
  dragonite: {
    hp: 91,
    attack: 134,
    defense: 95,
    specialAttack: 100,
    specialDefense: 100,
    speed: 80,
  },
  mewtwo: { hp: 106, attack: 110, defense: 90, specialAttack: 154, specialDefense: 90, speed: 130 },
  mew: { hp: 100, attack: 100, defense: 100, specialAttack: 100, specialDefense: 100, speed: 100 },
  scizor: { hp: 70, attack: 130, defense: 100, specialAttack: 55, specialDefense: 80, speed: 65 },
  shuckle: { hp: 20, attack: 10, defense: 230, specialAttack: 10, specialDefense: 230, speed: 5 },
  skarmory: { hp: 65, attack: 80, defense: 140, specialAttack: 40, specialDefense: 70, speed: 70 },
  tyranitar: {
    hp: 100,
    attack: 134,
    defense: 110,
    specialAttack: 95,
    specialDefense: 100,
    speed: 61,
  },
  umbreon: { hp: 95, attack: 65, defense: 110, specialAttack: 60, specialDefense: 130, speed: 65 },
  espeon: { hp: 65, attack: 65, defense: 60, specialAttack: 130, specialDefense: 95, speed: 110 },
  gardevoir: {
    hp: 68,
    attack: 65,
    defense: 65,
    specialAttack: 125,
    specialDefense: 115,
    speed: 80,
  },
  slaking: {
    hp: 150,
    attack: 160,
    defense: 100,
    specialAttack: 95,
    specialDefense: 65,
    speed: 100,
  },
  salamence: {
    hp: 95,
    attack: 135,
    defense: 80,
    specialAttack: 110,
    specialDefense: 80,
    speed: 100,
  },
  metagross: {
    hp: 80,
    attack: 135,
    defense: 130,
    specialAttack: 95,
    specialDefense: 90,
    speed: 70,
  },
  rayquaza: {
    hp: 105,
    attack: 150,
    defense: 90,
    specialAttack: 150,
    specialDefense: 90,
    speed: 95,
  },
  garchomp: {
    hp: 108,
    attack: 130,
    defense: 95,
    specialAttack: 80,
    specialDefense: 85,
    speed: 102,
  },
  lucario: { hp: 70, attack: 110, defense: 70, specialAttack: 115, specialDefense: 70, speed: 90 },
  abomasnow: { hp: 90, attack: 92, defense: 75, specialAttack: 92, specialDefense: 85, speed: 60 },
  pelipper: { hp: 60, attack: 50, defense: 100, specialAttack: 95, specialDefense: 70, speed: 65 },
  torkoal: { hp: 70, attack: 85, defense: 140, specialAttack: 85, specialDefense: 70, speed: 20 },
  ferrothorn: {
    hp: 74,
    attack: 94,
    defense: 131,
    specialAttack: 54,
    specialDefense: 116,
    speed: 20,
  },
  volcarona: {
    hp: 85,
    attack: 60,
    defense: 65,
    specialAttack: 135,
    specialDefense: 105,
    speed: 100,
  },
  greninja: { hp: 72, attack: 95, defense: 67, specialAttack: 103, specialDefense: 71, speed: 122 },
  aegislash: {
    hp: 60,
    attack: 110,
    defense: 110,
    specialAttack: 110,
    specialDefense: 110,
    speed: 60,
  },
  toxapex: { hp: 50, attack: 63, defense: 152, specialAttack: 53, specialDefense: 142, speed: 35 },
  mimikyu: { hp: 55, attack: 90, defense: 80, specialAttack: 50, specialDefense: 105, speed: 96 },
  dragapult: {
    hp: 88,
    attack: 120,
    defense: 75,
    specialAttack: 100,
    specialDefense: 75,
    speed: 142,
  },
};

export function lookupSpeciesBaseStats(name: string): DerivedBaseStats | null {
  const normalized = name.trim().toLowerCase();
  const entry = SPECIES_BASE_STATS[normalized];
  return entry ? { ...entry } : null;
}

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
 * so battles require zero PokeAPI requests. Uses canonical base stats for known
 * outlier/iconic species and falls back to type-blended deterministic profiles.
 */
export function deriveBaseStats(name: string, types: readonly string[]): DerivedBaseStats {
  const canonical = lookupSpeciesBaseStats(name);
  if (canonical) return canonical;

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
  persistedBaseStats?: DerivedBaseStats | null,
): ComputedCombatStats {
  const base = persistedBaseStats ?? deriveBaseStats(name, types);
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
