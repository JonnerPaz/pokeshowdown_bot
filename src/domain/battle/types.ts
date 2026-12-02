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
  lastRoundEvents: BattleEvent[];
  lastTurnLog?: string | undefined;
}
