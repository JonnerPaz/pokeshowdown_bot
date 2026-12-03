import type {
  BattleMove,
  BattlePokemonStats,
  PokemonType,
  StatusCondition,
  WeatherType,
} from "./types.js";

export interface SwitchInAbilityResult {
  triggered: boolean;
  ability: string;
  opponentStatChange?: { stat: "attack"; stages: number };
  setWeather?: WeatherType;
  detail?: string;
}

export interface DefenseAbilityCheck {
  immune: boolean;
  healRatio?: number;
  selfAttackBoost?: number;
  damageMultiplier?: number;
  detail?: string;
}

export interface ContactAbilityResult {
  inflictStatus?: StatusCondition;
  chance: number;
  ability: string;
}

const PINCH_TYPE_BY_ABILITY: Record<string, PokemonType> = {
  blaze: "fire",
  overgrow: "grass",
  torrent: "water",
  swarm: "bug",
};

export function normalizeAbility(ability: string | undefined): string {
  return (ability ?? "").trim().toLowerCase().replace(/\s+/g, "-");
}

export function checkSwitchInAbility(incoming: BattlePokemonStats): SwitchInAbilityResult | null {
  const ability = normalizeAbility(incoming.ability);
  if (ability === "intimidate") {
    return {
      triggered: true,
      ability,
      opponentStatChange: { stat: "attack", stages: -1 },
      detail: "lowered the opponent's Attack",
    };
  }
  if (ability === "drought") {
    return {
      triggered: true,
      ability,
      setWeather: "sun",
      detail: "intensified the sunlight",
    };
  }
  if (ability === "drizzle") {
    return {
      triggered: true,
      ability,
      setWeather: "rain",
      detail: "made it rain",
    };
  }
  if (ability === "sand-stream") {
    return {
      triggered: true,
      ability,
      setWeather: "sand",
      detail: "whipped up a sandstorm",
    };
  }
  if (ability === "snow-warning") {
    return {
      triggered: true,
      ability,
      setWeather: "snow",
      detail: "made it snow",
    };
  }
  return null;
}

export function checkDefenseAbility(
  defender: BattlePokemonStats,
  move: BattleMove,
): DefenseAbilityCheck | null {
  const ability = normalizeAbility(defender.ability);

  if (ability === "levitate" && move.type === "ground") {
    return { immune: true, detail: "Levitate avoided the Ground move" };
  }
  if (ability === "flash-fire" && move.type === "fire") {
    return { immune: true, detail: "Flash Fire absorbed the Fire move" };
  }
  if (ability === "water-absorb" && move.type === "water") {
    return { immune: true, healRatio: 0.25, detail: "Water Absorb restored HP" };
  }
  if (ability === "volt-absorb" && move.type === "electric") {
    return { immune: true, healRatio: 0.25, detail: "Volt Absorb restored HP" };
  }
  if (ability === "sap-sipper" && move.type === "grass") {
    return { immune: true, selfAttackBoost: 1, detail: "Sap Sipper boosted Attack" };
  }
  if (ability === "thick-fat" && (move.type === "fire" || move.type === "ice")) {
    return { immune: false, damageMultiplier: 0.5, detail: "Thick Fat reduced the damage" };
  }
  return null;
}

export function getAttackAbilityMultiplier(
  attacker: BattlePokemonStats,
  move: BattleMove,
): { multiplier: number; stabOverride?: number; ignoresBurnPenalty?: boolean } {
  const ability = normalizeAbility(attacker.ability);
  let multiplier = 1.0;
  let stabOverride: number | undefined;
  let ignoresBurnPenalty = false;

  const pinchType = PINCH_TYPE_BY_ABILITY[ability];
  if (
    pinchType &&
    move.type === pinchType &&
    attacker.currentHp <= Math.floor(attacker.maxHp / 3)
  ) {
    multiplier *= 1.5;
  }

  if (ability === "technician" && move.power > 0 && move.power <= 60) {
    multiplier *= 1.5;
  }

  if (ability === "guts" && move.category === "physical" && attacker.status !== null) {
    multiplier *= 1.5;
    ignoresBurnPenalty = true;
  }

  if (ability === "adaptability") {
    stabOverride = 2.0;
  }

  return {
    multiplier,
    ...(stabOverride !== undefined ? { stabOverride } : {}),
    ...(ignoresBurnPenalty ? { ignoresBurnPenalty } : {}),
  };
}

export function hasSturdySurvival(defender: BattlePokemonStats, incomingDamage: number): boolean {
  return (
    normalizeAbility(defender.ability) === "sturdy" &&
    defender.currentHp === defender.maxHp &&
    incomingDamage >= defender.currentHp &&
    defender.maxHp > 1
  );
}

export function checkContactAbility(
  defender: BattlePokemonStats,
  move: BattleMove,
): ContactAbilityResult | null {
  if (move.category !== "physical") return null;
  const ability = normalizeAbility(defender.ability);

  if (ability === "static") {
    return { inflictStatus: "paralysis", chance: 0.3, ability };
  }
  if (ability === "flame-body") {
    return { inflictStatus: "burn", chance: 0.3, ability };
  }
  if (ability === "poison-point") {
    return { inflictStatus: "poison", chance: 0.3, ability };
  }
  return null;
}
