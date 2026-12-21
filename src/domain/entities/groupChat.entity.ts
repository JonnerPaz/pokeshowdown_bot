import {
  EVOLVE_CAP,
  EVOLVE_CAP_MAX,
  EVOLVE_CAP_MIN,
  SHINY_CAP,
  SHINY_CAP_MAX,
  SHINY_CAP_MIN,
} from "../data/constants.js";

export type GroupSpawnFrequency = "fast" | "normal" | "slow";
export type GroupLanguage = "auto" | "en" | "es";

export const DEFAULT_GROUP_SETTINGS = {
  scheduledSpawnsEnabled: true,
  messageSpawnsEnabled: true,
  spawnFrequency: "normal" as GroupSpawnFrequency,
  encounterTimeoutSec: 120,
  shinyCap: SHINY_CAP,
  evolveCap: EVOLVE_CAP,
  tradesEnabled: true,
  battlesEnabled: true,
  tournamentsEnabled: true,
  language: "auto" as GroupLanguage,
} as const;

export function normalizeSpawnFrequency(raw: string | undefined | null): GroupSpawnFrequency {
  if (raw === "fast" || raw === "slow" || raw === "normal") return raw;
  return DEFAULT_GROUP_SETTINGS.spawnFrequency;
}

export function normalizeGroupLanguage(raw: string | undefined | null): GroupLanguage {
  if (raw === "en" || raw === "es" || raw === "auto") return raw;
  return DEFAULT_GROUP_SETTINGS.language;
}

export function clampShinyCap(raw: number | undefined | null): number {
  if (typeof raw !== "number" || !Number.isInteger(raw)) return DEFAULT_GROUP_SETTINGS.shinyCap;
  return Math.max(SHINY_CAP_MIN, Math.min(SHINY_CAP_MAX, raw));
}

export function clampEvolveCap(raw: number | undefined | null): number {
  if (typeof raw !== "number" || !Number.isInteger(raw)) return DEFAULT_GROUP_SETTINGS.evolveCap;
  return Math.max(EVOLVE_CAP_MIN, Math.min(EVOLVE_CAP_MAX, raw));
}

export function normalizeEncounterTimeoutSec(raw: number | undefined | null): number {
  if (raw === 120 || raw === 300 || raw === 600) return raw;
  return DEFAULT_GROUP_SETTINGS.encounterTimeoutSec;
}

export interface GroupChatProps {
  id: number | null;
  chatId: bigint;
  title?: string | null | undefined;
  scheduledSpawnsEnabled?: boolean | undefined;
  messageSpawnsEnabled?: boolean | undefined;
  spawnFrequency?: GroupSpawnFrequency | string | undefined;
  encounterTimeoutSec?: number | undefined;
  shinyCap?: number | undefined;
  evolveCap?: number | undefined;
  tradesEnabled?: boolean | undefined;
  battlesEnabled?: boolean | undefined;
  tournamentsEnabled?: boolean | undefined;
  language?: GroupLanguage | string | undefined;
  lastSpawnAt?: Date | null | undefined;
  lastMessageAt?: Date | null | undefined;
  consecutiveMissed?: number | undefined;
  createdAt?: Date | undefined;
  updatedAt?: Date | undefined;
}

export class GroupChatEntity {
  public id: number | null;
  public chatId: bigint;
  public title: string | null;
  public scheduledSpawnsEnabled: boolean;
  public messageSpawnsEnabled: boolean;
  public spawnFrequency: GroupSpawnFrequency;
  public encounterTimeoutSec: number;
  public shinyCap: number;
  public evolveCap: number;
  public tradesEnabled: boolean;
  public battlesEnabled: boolean;
  public tournamentsEnabled: boolean;
  public language: GroupLanguage;
  public lastSpawnAt: Date | null;
  public lastMessageAt: Date | null;
  public consecutiveMissed: number;
  public createdAt: Date;
  public updatedAt: Date;

  constructor(props: GroupChatProps) {
    this.id = props.id;
    this.chatId = props.chatId;
    this.title = props.title ?? null;
    this.scheduledSpawnsEnabled =
      props.scheduledSpawnsEnabled ?? DEFAULT_GROUP_SETTINGS.scheduledSpawnsEnabled;
    this.messageSpawnsEnabled =
      props.messageSpawnsEnabled ?? DEFAULT_GROUP_SETTINGS.messageSpawnsEnabled;
    this.spawnFrequency = normalizeSpawnFrequency(props.spawnFrequency);
    this.encounterTimeoutSec = normalizeEncounterTimeoutSec(props.encounterTimeoutSec);
    this.shinyCap = clampShinyCap(props.shinyCap);
    this.evolveCap = clampEvolveCap(props.evolveCap);
    this.tradesEnabled = props.tradesEnabled ?? DEFAULT_GROUP_SETTINGS.tradesEnabled;
    this.battlesEnabled = props.battlesEnabled ?? DEFAULT_GROUP_SETTINGS.battlesEnabled;
    this.tournamentsEnabled = props.tournamentsEnabled ?? DEFAULT_GROUP_SETTINGS.tournamentsEnabled;
    this.language = normalizeGroupLanguage(props.language);
    this.lastSpawnAt = props.lastSpawnAt ?? null;
    this.lastMessageAt = props.lastMessageAt ?? null;
    this.consecutiveMissed = props.consecutiveMissed ?? 0;
    this.createdAt = props.createdAt ?? new Date();
    this.updatedAt = props.updatedAt ?? new Date();
  }

  public static fromObject(props: Partial<GroupChatProps>): GroupChatEntity {
    if (props.chatId === undefined || props.chatId === null) {
      throw new Error("GroupChat chatId is required");
    }
    return new GroupChatEntity({
      id: props.id ?? null,
      chatId: typeof props.chatId === "bigint" ? props.chatId : BigInt(props.chatId),
      title: props.title ?? null,
      scheduledSpawnsEnabled: props.scheduledSpawnsEnabled,
      messageSpawnsEnabled: props.messageSpawnsEnabled,
      spawnFrequency: props.spawnFrequency,
      encounterTimeoutSec: props.encounterTimeoutSec,
      shinyCap: props.shinyCap,
      evolveCap: props.evolveCap,
      tradesEnabled: props.tradesEnabled,
      battlesEnabled: props.battlesEnabled,
      tournamentsEnabled: props.tournamentsEnabled,
      language: props.language,
      lastSpawnAt: props.lastSpawnAt ?? null,
      lastMessageAt: props.lastMessageAt ?? null,
      consecutiveMissed: props.consecutiveMissed ?? 0,
      createdAt: props.createdAt,
      updatedAt: props.updatedAt,
    });
  }
}
