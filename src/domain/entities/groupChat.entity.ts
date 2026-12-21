import type { BattleFormat } from "../battle/types.js";
import {
  clampEvolveCap,
  clampShinyCap,
  clampSpawnIntervalHours,
  DEFAULT_GROUP_SETTINGS,
  normalizeDefaultTournamentFormat,
  normalizeEncounterTimeoutMinutes,
  normalizeGroupLanguage,
  normalizeMessageSpawnRate,
  normalizeTournamentRewardTier,
  type GroupLanguageSetting,
  type GroupMessageSpawnRate,
  type GroupTournamentRewardTier,
} from "./groupSettings.js";

export interface GroupChatProps {
  id: number | null;
  chatId: bigint;
  title?: string | null | undefined;
  scheduledSpawnsEnabled?: boolean | undefined;
  lastSpawnAt?: Date | null | undefined;
  lastMessageAt?: Date | null | undefined;
  consecutiveMissed?: number | undefined;
  language?: GroupLanguageSetting | string | undefined;
  scheduledSpawnIntervalHours?: number | undefined;
  messageSpawnsEnabled?: boolean | undefined;
  messageSpawnRate?: GroupMessageSpawnRate | string | undefined;
  encounterTimeoutMinutes?: number | undefined;
  tournamentRewardTier?: GroupTournamentRewardTier | string | undefined;
  battleRewardsEnabled?: boolean | undefined;
  tournamentsEnabled?: boolean | undefined;
  defaultTournamentFormat?: BattleFormat | string | undefined;
  battlesEnabled?: boolean | undefined;
  tradesEnabled?: boolean | undefined;
  announceBattleResults?: boolean | undefined;
  shinyCap?: number | undefined;
  evolveCap?: number | undefined;
  createdAt?: Date | undefined;
  updatedAt?: Date | undefined;
}

export class GroupChatEntity {
  public id: number | null;
  public chatId: bigint;
  public title: string | null;
  public scheduledSpawnsEnabled: boolean;
  public lastSpawnAt: Date | null;
  public lastMessageAt: Date | null;
  public consecutiveMissed: number;
  public language: GroupLanguageSetting;
  public scheduledSpawnIntervalHours: number;
  public messageSpawnsEnabled: boolean;
  public messageSpawnRate: GroupMessageSpawnRate;
  public encounterTimeoutMinutes: number;
  public tournamentRewardTier: GroupTournamentRewardTier;
  public battleRewardsEnabled: boolean;
  public tournamentsEnabled: boolean;
  public defaultTournamentFormat: BattleFormat;
  public battlesEnabled: boolean;
  public tradesEnabled: boolean;
  public announceBattleResults: boolean;
  public shinyCap: number;
  public evolveCap: number;
  public createdAt: Date;
  public updatedAt: Date;

  constructor(props: GroupChatProps) {
    this.id = props.id;
    this.chatId = props.chatId;
    this.title = props.title ?? null;
    this.scheduledSpawnsEnabled =
      props.scheduledSpawnsEnabled ?? DEFAULT_GROUP_SETTINGS.scheduledSpawnsEnabled;
    this.lastSpawnAt = props.lastSpawnAt ?? null;
    this.lastMessageAt = props.lastMessageAt ?? null;
    this.consecutiveMissed = props.consecutiveMissed ?? 0;
    this.language = normalizeGroupLanguage(props.language);
    this.scheduledSpawnIntervalHours =
      props.scheduledSpawnIntervalHours !== undefined
        ? clampSpawnIntervalHours(props.scheduledSpawnIntervalHours)
        : DEFAULT_GROUP_SETTINGS.scheduledSpawnIntervalHours;
    this.messageSpawnsEnabled =
      props.messageSpawnsEnabled ?? DEFAULT_GROUP_SETTINGS.messageSpawnsEnabled;
    this.messageSpawnRate = normalizeMessageSpawnRate(props.messageSpawnRate);
    this.encounterTimeoutMinutes =
      props.encounterTimeoutMinutes !== undefined
        ? normalizeEncounterTimeoutMinutes(props.encounterTimeoutMinutes)
        : DEFAULT_GROUP_SETTINGS.encounterTimeoutMinutes;
    this.tournamentRewardTier = normalizeTournamentRewardTier(props.tournamentRewardTier);
    this.battleRewardsEnabled =
      props.battleRewardsEnabled ?? DEFAULT_GROUP_SETTINGS.battleRewardsEnabled;
    this.tournamentsEnabled = props.tournamentsEnabled ?? DEFAULT_GROUP_SETTINGS.tournamentsEnabled;
    this.defaultTournamentFormat = normalizeDefaultTournamentFormat(props.defaultTournamentFormat);
    this.battlesEnabled = props.battlesEnabled ?? DEFAULT_GROUP_SETTINGS.battlesEnabled;
    this.tradesEnabled = props.tradesEnabled ?? DEFAULT_GROUP_SETTINGS.tradesEnabled;
    this.announceBattleResults =
      props.announceBattleResults ?? DEFAULT_GROUP_SETTINGS.announceBattleResults;
    this.shinyCap =
      props.shinyCap !== undefined
        ? clampShinyCap(props.shinyCap)
        : DEFAULT_GROUP_SETTINGS.shinyCap;
    this.evolveCap =
      props.evolveCap !== undefined
        ? clampEvolveCap(props.evolveCap)
        : DEFAULT_GROUP_SETTINGS.evolveCap;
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
      scheduledSpawnsEnabled: props.scheduledSpawnsEnabled ?? true,
      lastSpawnAt: props.lastSpawnAt ?? null,
      lastMessageAt: props.lastMessageAt ?? null,
      consecutiveMissed: props.consecutiveMissed ?? 0,
      language: props.language,
      scheduledSpawnIntervalHours: props.scheduledSpawnIntervalHours,
      messageSpawnsEnabled: props.messageSpawnsEnabled,
      messageSpawnRate: props.messageSpawnRate,
      encounterTimeoutMinutes: props.encounterTimeoutMinutes,
      tournamentRewardTier: props.tournamentRewardTier,
      battleRewardsEnabled: props.battleRewardsEnabled,
      tournamentsEnabled: props.tournamentsEnabled,
      defaultTournamentFormat: props.defaultTournamentFormat,
      battlesEnabled: props.battlesEnabled,
      tradesEnabled: props.tradesEnabled,
      announceBattleResults: props.announceBattleResults,
      shinyCap: props.shinyCap,
      evolveCap: props.evolveCap,
      createdAt: props.createdAt,
      updatedAt: props.updatedAt,
    });
  }
}
