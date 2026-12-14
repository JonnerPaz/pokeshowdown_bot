import type { GroupChatEntity } from "../entities/groupChat.entity.js";
import type { GroupSettingsPatch } from "../entities/groupSettings.js";

export interface UpsertGroupChatData {
  title?: string | null | undefined;
  touchMessage?: boolean | undefined;
  resetMissed?: boolean | undefined;
  now?: Date | undefined;
}

export interface GroupChatStats {
  total: number;
  enabled: number;
  paused: number;
}

export abstract class GroupChatDataSource {
  abstract upsertGroup(chatId: bigint, data?: UpsertGroupChatData): Promise<GroupChatEntity>;
  abstract findGroupByChatId(chatId: bigint): Promise<GroupChatEntity | null>;
  abstract listEligibleForScheduledSpawn(
    cutoff: Date,
    maxConsecutiveMissed: number,
  ): Promise<GroupChatEntity[]>;
  abstract recordSpawn(chatId: bigint, spawnedAt: Date): Promise<void>;
  abstract incrementMissedSpawns(chatId: bigint): Promise<number>;
  abstract resetMissedSpawns(chatId: bigint): Promise<void>;
  abstract setScheduledSpawnsEnabled(chatId: bigint, enabled: boolean): Promise<GroupChatEntity>;
  abstract updateGroupSettings(
    chatId: bigint,
    patch: GroupSettingsPatch,
    title?: string | null,
  ): Promise<GroupChatEntity>;
  abstract resetGroupSettings(chatId: bigint, title?: string | null): Promise<GroupChatEntity>;
  abstract migrateChatId(oldChatId: bigint, newChatId: bigint): Promise<void>;
  abstract deleteGroup(chatId: bigint): Promise<void>;
  abstract getGroupStats(maxConsecutiveMissed?: number): Promise<GroupChatStats>;
}
