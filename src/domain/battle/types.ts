export type PokemonType =
  | "normal"
  | "fire"
  | "water"
  | "grass"
  | "electric"
  | "ice"
  | "fighting"
  | "poison"
  | "ground"
  | "flying"
  | "psychic"
  | "bug"
  | "rock"
  | "ghost"
  | "dragon"
  | "steel"
  | "dark"
  | "fairy";

export type BattleFormat = "3v3" | "6v6";

export type MoveCategory = "physical" | "special" | "status";

export type StatusCondition = "burn" | "paralysis" | "poison" | "sleep" | "freeze";

export type StatStageKey = "attack" | "defense" | "specialAttack" | "specialDefense" | "speed";

export type StatStages = Record<StatStageKey, number>;

export type HeldItemId =
  | "leftovers"
  | "focus-sash"
  | "life-orb"
  | "choice-band"
  | "choice-specs"
  | "choice-scarf"
  | "rocky-helmet";

export type WeatherType = "sun" | "rain" | "sand" | "snow";

export interface BattleWeather {
  type: WeatherType;
  turnsLeft: number;
}

export type EntryHazardType = "stealth-rock" | "spikes";

export interface SideHazards {
  stealthRock: boolean;
  spikes: number;
}

export interface StatChangeEffect {
  target: "self" | "opponent";
  stat: StatStageKey;
  stages: number;
  chance?: number | undefined;
}

export interface StatusInflictEffect {
  status: StatusCondition;
  chance: number;
}

export interface MoveEffect {
  inflictStatus?: StatusInflictEffect | undefined;
  statChanges?: StatChangeEffect[] | undefined;
  protect?: boolean | undefined;
  healRatio?: number | undefined;
  drainRatio?: number | undefined;
  recoilRatio?: number | undefined;
  highCrit?: boolean | undefined;
  flinchChance?: number | undefined;
  confuseChance?: number | undefined;
  multiHit?: { min: number; max: number } | undefined;
  setWeather?: WeatherType | undefined;
  setHazard?: EntryHazardType | undefined;
  clearOwnHazards?: boolean | undefined;
}

export interface BattleMove {
  id: string;
  name: string;
  type: PokemonType;
  category: MoveCategory;
  power: number;
  /** Accuracy percentage (1-100), or null when the move cannot miss. */
  accuracy: number | null;
  pp: number;
  maxPp: number;
  priority: number;
  effect?: MoveEffect | undefined;
}

export type BattleAction =
  { type: "move"; moveIndex: number } | { type: "switch"; targetIndex: number };

export interface BattlePokemonStats {
  id?: number | null | undefined;
  name: string;
  nickname?: string | undefined;
  types: string[];
  primaryType: string;
  ability: string;
  level: number;
  currentHp: number;
  maxHp: number;
  attack: number;
  defense: number;
  specialAttack: number;
  specialDefense: number;
  speed: number;
  moves: BattleMove[];
  status: StatusCondition | null;
  sleepTurns: number;
  stages: StatStages;
  isProtected: boolean;
  protectStreak: number;
  isShiny: boolean;
  timesCaught: number;
  spriteUrl?: string | undefined;
  heldItem?: HeldItemId | null | undefined;
  heldItemConsumed?: boolean | undefined;
  lockedMoveId?: string | null | undefined;
  confusionTurns?: number | undefined;
  flinched?: boolean | undefined;
}

export interface TrainerBattleProfile {
  id: string | number;
  telegramId?: number | bigint | undefined;
  name: string;
  team: BattlePokemonStats[];
  activeIndex: number;
}

export type BattleEvent =
  | {
      kind: "switched";
      trainerId: string | number;
      trainerName: string;
      pokemonName: string;
      activeIndex: number;
    }
  | {
      kind: "ability_triggered";
      trainerId: string | number;
      pokemonName: string;
      ability: string;
      detail: string;
    }
  | {
      kind: "status_blocked";
      trainerId: string | number;
      pokemonName: string;
      status: StatusCondition;
    }
  | {
      kind: "status_cured";
      trainerId: string | number;
      pokemonName: string;
      status: StatusCondition;
    }
  | {
      kind: "move_used";
      trainerId: string | number;
      pokemonName: string;
      moveId: string;
      moveName: string;
      moveType: PokemonType;
      category: MoveCategory;
    }
  | {
      kind: "missed";
      trainerId: string | number;
      pokemonName: string;
      moveName: string;
    }
  | {
      kind: "protected";
      trainerId: string | number;
      pokemonName: string;
    }
  | {
      kind: "immune";
      trainerId: string | number;
      targetName: string;
      moveType: PokemonType;
    }
  | {
      kind: "damage";
      attackerTrainerId: string | number;
      targetTrainerId: string | number;
      targetName: string;
      damage: number;
      remainingHp: number;
      maxHp: number;
      typeMultiplier: number;
      isCritical: boolean;
      sturdySaved?: boolean | undefined;
      focusSashSaved?: boolean | undefined;
      hitCount?: number | undefined;
    }
  | {
      kind: "status_inflicted";
      targetTrainerId: string | number;
      targetName: string;
      status: StatusCondition;
    }
  | {
      kind: "stat_change";
      targetTrainerId: string | number;
      targetName: string;
      stat: StatStageKey;
      stages: number;
    }
  | {
      kind: "heal";
      trainerId: string | number;
      pokemonName: string;
      amount: number;
      remainingHp: number;
      maxHp: number;
    }
  | {
      kind: "recoil";
      trainerId: string | number;
      pokemonName: string;
      damage: number;
      remainingHp: number;
      maxHp: number;
    }
  | {
      kind: "status_damage";
      trainerId: string | number;
      pokemonName: string;
      status: StatusCondition;
      damage: number;
      remainingHp: number;
      maxHp: number;
    }
  | {
      kind: "fainted";
      trainerId: string | number;
      pokemonName: string;
    }
  | {
      kind: "weather_changed";
      weather: WeatherType;
      turns: number;
      sourceName?: string | undefined;
    }
  | {
      kind: "weather_ended";
      weather: WeatherType;
    }
  | {
      kind: "weather_damage";
      trainerId: string | number;
      pokemonName: string;
      weather: WeatherType;
      damage: number;
      remainingHp: number;
      maxHp: number;
    }
  | {
      kind: "hazard_set";
      targetTrainerId: string | number;
      hazard: EntryHazardType;
      layers?: number | undefined;
    }
  | {
      kind: "hazard_damage";
      trainerId: string | number;
      pokemonName: string;
      hazard: EntryHazardType;
      damage: number;
      remainingHp: number;
      maxHp: number;
    }
  | {
      kind: "hazard_cleared";
      trainerId: string | number;
      pokemonName: string;
    }
  | {
      kind: "item_triggered";
      trainerId: string | number;
      pokemonName: string;
      item: HeldItemId;
      detail: string;
    }
  | {
      kind: "flinched";
      trainerId: string | number;
      pokemonName: string;
    }
  | {
      kind: "confusion_inflicted";
      targetTrainerId: string | number;
      targetName: string;
    }
  | {
      kind: "confusion_hit";
      trainerId: string | number;
      pokemonName: string;
      damage: number;
      remainingHp: number;
      maxHp: number;
    }
  | {
      kind: "confusion_cured";
      trainerId: string | number;
      pokemonName: string;
    };

export interface RoundResolution {
  state: BattleState;
  events: BattleEvent[];
  logMessages: string[];
}

export interface BattleState {
  battleId: string;
  format: BattleFormat;
  trainerA: TrainerBattleProfile;
  trainerB: TrainerBattleProfile;
  turnCount: number;
  /** Trainers whose active Pokemon fainted and must switch before the next round. */
  pendingSwitches: Array<string | number>;
  isFinished: boolean;
  winnerTrainerId?: string | number | undefined;
  weather?: BattleWeather | null | undefined;
  hazards?: { trainerA: SideHazards; trainerB: SideHazards } | undefined;
  lastRoundEvents: BattleEvent[];
  lastTurnLog?: string | undefined;
}
