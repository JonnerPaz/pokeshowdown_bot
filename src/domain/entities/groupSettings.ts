import type { BattleFormat } from "../battle/types.js";
import {
  EVOLVE_CAP,
  EVOLVE_CAP_MAX,
  EVOLVE_CAP_MIN,
  EVOLVE_CAP_PRESETS,
  SHINY_CAP,
  SHINY_CAP_MAX,
  SHINY_CAP_MIN,
  SHINY_CAP_PRESETS,
} from "../data/constants.js";

export { EVOLVE_CAP_PRESETS, SHINY_CAP_PRESETS };

export type GroupLanguageSetting = "auto" | "en" | "es";
export type GroupMessageSpawnRate = "normal" | "relaxed" | "quiet";
export type GroupTournamentRewardTier = "off" | "standard" | "generous";

export const MIN_GROUP_SPAWN_INTERVAL_HOURS = 3;
export const DEFAULT_GROUP_SPAWN_INTERVAL_HOURS = 6;
export const MAX_GROUP_SPAWN_INTERVAL_HOURS = 48;

export const ALLOWED_SPAWN_INTERVAL_HOURS = [3, 4, 6, 8, 12, 24] as const;
export const ALLOWED_ENCOUNTER_TIMEOUT_MINUTES = [2, 5, 10, 20] as const;

export const DEFAULT_ENCOUNTER_TIMEOUT_MINUTES = 2;

export const GROUP_MESSAGE_SPAWN_RANGES: Record<
  GroupMessageSpawnRate,
  { min: number; max: number }
> = {
  normal: { min: 20, max: 40 },
  relaxed: { min: 40, max: 70 },
  quiet: { min: 70, max: 120 },
};

export interface GroupSettings {
  scheduledSpawnsEnabled: boolean;
  language: GroupLanguageSetting;
  scheduledSpawnIntervalHours: number;
  messageSpawnsEnabled: boolean;
  messageSpawnRate: GroupMessageSpawnRate;
  encounterTimeoutMinutes: number;
  tournamentRewardTier: GroupTournamentRewardTier;
  battleRewardsEnabled: boolean;
  tournamentsEnabled: boolean;
  defaultTournamentFormat: BattleFormat;
  battlesEnabled: boolean;
  tradesEnabled: boolean;
  announceBattleResults: boolean;
  shinyCap: number;
  evolveCap: number;
}

export type GroupSettingsPatch = Partial<GroupSettings>;

export const DEFAULT_GROUP_SETTINGS: Readonly<GroupSettings> = Object.freeze({
  scheduledSpawnsEnabled: true,
  language: "auto",
  scheduledSpawnIntervalHours: DEFAULT_GROUP_SPAWN_INTERVAL_HOURS,
  messageSpawnsEnabled: true,
  messageSpawnRate: "normal",
  encounterTimeoutMinutes: DEFAULT_ENCOUNTER_TIMEOUT_MINUTES,
  tournamentRewardTier: "standard",
  battleRewardsEnabled: true,
  tournamentsEnabled: true,
  defaultTournamentFormat: "3v3",
  battlesEnabled: true,
  tradesEnabled: true,
  announceBattleResults: true,
  shinyCap: SHINY_CAP,
  evolveCap: EVOLVE_CAP,
});

export function normalizeGroupLanguage(value: unknown): GroupLanguageSetting {
  if (value === "en" || value === "es" || value === "auto") return value;
  return DEFAULT_GROUP_SETTINGS.language;
}

export function clampSpawnIntervalHours(value: unknown): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return DEFAULT_GROUP_SPAWN_INTERVAL_HOURS;
  return Math.max(
    MIN_GROUP_SPAWN_INTERVAL_HOURS,
    Math.min(MAX_GROUP_SPAWN_INTERVAL_HOURS, Math.round(num)),
  );
}

export function normalizeMessageSpawnRate(value: unknown): GroupMessageSpawnRate {
  if (value === "normal" || value === "relaxed" || value === "quiet") return value;
  return DEFAULT_GROUP_SETTINGS.messageSpawnRate;
}

export function normalizeEncounterTimeoutMinutes(value: unknown): number {
  const num = typeof value === "number" ? value : Number(value);
  if (
    Number.isInteger(num) &&
    (ALLOWED_ENCOUNTER_TIMEOUT_MINUTES as readonly number[]).includes(num)
  ) {
    return num;
  }
  return DEFAULT_ENCOUNTER_TIMEOUT_MINUTES;
}

export function normalizeTournamentRewardTier(value: unknown): GroupTournamentRewardTier {
  if (value === "off" || value === "standard" || value === "generous") return value;
  return DEFAULT_GROUP_SETTINGS.tournamentRewardTier;
}

export function normalizeDefaultTournamentFormat(value: unknown): BattleFormat {
  if (value === "3v3" || value === "6v6") return value;
  return DEFAULT_GROUP_SETTINGS.defaultTournamentFormat;
}

export function clampShinyCap(value: unknown): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return SHINY_CAP;
  return Math.max(SHINY_CAP_MIN, Math.min(SHINY_CAP_MAX, Math.round(num)));
}

export function clampEvolveCap(value: unknown): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return EVOLVE_CAP;
  return Math.max(EVOLVE_CAP_MIN, Math.min(EVOLVE_CAP_MAX, Math.round(num)));
}

export function sanitizeGroupSettingsPatch(patch: GroupSettingsPatch): GroupSettingsPatch {
  const sanitized: GroupSettingsPatch = {};

  if (patch.scheduledSpawnsEnabled !== undefined) {
    sanitized.scheduledSpawnsEnabled = Boolean(patch.scheduledSpawnsEnabled);
  }
  if (patch.language !== undefined) {
    sanitized.language = normalizeGroupLanguage(patch.language);
  }
  if (patch.scheduledSpawnIntervalHours !== undefined) {
    sanitized.scheduledSpawnIntervalHours = clampSpawnIntervalHours(
      patch.scheduledSpawnIntervalHours,
    );
  }
  if (patch.messageSpawnsEnabled !== undefined) {
    sanitized.messageSpawnsEnabled = Boolean(patch.messageSpawnsEnabled);
  }
  if (patch.messageSpawnRate !== undefined) {
    sanitized.messageSpawnRate = normalizeMessageSpawnRate(patch.messageSpawnRate);
  }
  if (patch.encounterTimeoutMinutes !== undefined) {
    sanitized.encounterTimeoutMinutes = normalizeEncounterTimeoutMinutes(
      patch.encounterTimeoutMinutes,
    );
  }
  if (patch.tournamentRewardTier !== undefined) {
    sanitized.tournamentRewardTier = normalizeTournamentRewardTier(patch.tournamentRewardTier);
  }
  if (patch.battleRewardsEnabled !== undefined) {
    sanitized.battleRewardsEnabled = Boolean(patch.battleRewardsEnabled);
  }
  if (patch.tournamentsEnabled !== undefined) {
    sanitized.tournamentsEnabled = Boolean(patch.tournamentsEnabled);
  }
  if (patch.defaultTournamentFormat !== undefined) {
    sanitized.defaultTournamentFormat = normalizeDefaultTournamentFormat(
      patch.defaultTournamentFormat,
    );
  }
  if (patch.battlesEnabled !== undefined) {
    sanitized.battlesEnabled = Boolean(patch.battlesEnabled);
  }
  if (patch.tradesEnabled !== undefined) {
    sanitized.tradesEnabled = Boolean(patch.tradesEnabled);
  }
  if (patch.announceBattleResults !== undefined) {
    sanitized.announceBattleResults = Boolean(patch.announceBattleResults);
  }
  if (patch.shinyCap !== undefined) {
    sanitized.shinyCap = clampShinyCap(patch.shinyCap);
  }
  if (patch.evolveCap !== undefined) {
    sanitized.evolveCap = clampEvolveCap(patch.evolveCap);
  }

  return sanitized;
}
