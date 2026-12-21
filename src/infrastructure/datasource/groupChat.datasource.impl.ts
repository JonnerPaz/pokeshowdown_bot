import { prisma } from "../../data/postgres/index.js";
import { GROUP_SCHEDULED_MAX_MISSED } from "../../domain/data/constants.js";
import {
  GroupChatDataSource,
  type GroupChatStats,
  type GroupSettingsPatch,
  type UpsertGroupChatData,
} from "../../domain/datasource/groupChat.datasource.js";
import { DEFAULT_GROUP_SETTINGS, GroupChatEntity } from "../../domain/entities/groupChat.entity.js";

export class GroupChatDataSourceImpl implements GroupChatDataSource {
  public async upsertGroup(
    chatId: bigint,
    data: UpsertGroupChatData = {},
  ): Promise<GroupChatEntity> {
    const now = data.now ?? new Date();
    const record = await prisma.groupChat.upsert({
      where: { chatId },
      create: {
        chatId,
        title: data.title ?? null,
        scheduledSpawnsEnabled: true,
        lastMessageAt: data.touchMessage ? now : null,
        consecutiveMissed: 0,
        createdAt: now,
        updatedAt: now,
      },
      update: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.touchMessage ? { lastMessageAt: now } : {}),
        ...(data.resetMissed ? { consecutiveMissed: 0 } : {}),
        updatedAt: now,
      },
    });
    return GroupChatEntity.fromObject(record);
  }

  public async findGroupByChatId(chatId: bigint): Promise<GroupChatEntity | null> {
    const record = await prisma.groupChat.findUnique({ where: { chatId } });
    return record ? GroupChatEntity.fromObject(record) : null;
  }

  public async listEligibleForScheduledSpawn(
    cutoff: Date,
    maxConsecutiveMissed: number,
  ): Promise<GroupChatEntity[]> {
    const records = await prisma.groupChat.findMany({
      where: {
        scheduledSpawnsEnabled: true,
        consecutiveMissed: { lt: maxConsecutiveMissed },
        OR: [{ lastSpawnAt: { lte: cutoff } }, { lastSpawnAt: null, createdAt: { lte: cutoff } }],
      },
      orderBy: [{ lastSpawnAt: "asc" }, { createdAt: "asc" }],
    });
    return records.map((record) => GroupChatEntity.fromObject(record));
  }

  public async recordSpawn(chatId: bigint, spawnedAt: Date): Promise<void> {
    await prisma.groupChat.upsert({
      where: { chatId },
      create: {
        chatId,
        scheduledSpawnsEnabled: true,
        lastSpawnAt: spawnedAt,
        consecutiveMissed: 0,
      },
      update: {
        lastSpawnAt: spawnedAt,
      },
    });
  }

  public async incrementMissedSpawns(chatId: bigint): Promise<number> {
    const updated = await prisma.groupChat.updateManyAndReturn({
      where: { chatId },
      data: { consecutiveMissed: { increment: 1 } },
      select: { consecutiveMissed: true },
    });
    return updated[0]?.consecutiveMissed ?? 0;
  }

  public async resetMissedSpawns(chatId: bigint): Promise<void> {
    await prisma.groupChat.updateMany({
      where: { chatId, consecutiveMissed: { gt: 0 } },
      data: { consecutiveMissed: 0 },
    });
  }

  public async setScheduledSpawnsEnabled(
    chatId: bigint,
    enabled: boolean,
  ): Promise<GroupChatEntity> {
    const record = await prisma.groupChat.upsert({
      where: { chatId },
      create: {
        chatId,
        scheduledSpawnsEnabled: enabled,
        consecutiveMissed: 0,
      },
      update: {
        scheduledSpawnsEnabled: enabled,
        ...(enabled ? { consecutiveMissed: 0 } : {}),
      },
    });
    return GroupChatEntity.fromObject(record);
  }

  public async updateGroupSettings(
    chatId: bigint,
    patch: GroupSettingsPatch,
  ): Promise<GroupChatEntity> {
    const updateData = {
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.scheduledSpawnsEnabled !== undefined
        ? {
            scheduledSpawnsEnabled: patch.scheduledSpawnsEnabled,
            ...(patch.scheduledSpawnsEnabled ? { consecutiveMissed: 0 } : {}),
          }
        : {}),
      ...(patch.messageSpawnsEnabled !== undefined
        ? { messageSpawnsEnabled: patch.messageSpawnsEnabled }
        : {}),
      ...(patch.spawnFrequency !== undefined ? { spawnFrequency: patch.spawnFrequency } : {}),
      ...(patch.encounterTimeoutSec !== undefined
        ? { encounterTimeoutSec: patch.encounterTimeoutSec }
        : {}),
      ...(patch.shinyCap !== undefined ? { shinyCap: patch.shinyCap } : {}),
      ...(patch.evolveCap !== undefined ? { evolveCap: patch.evolveCap } : {}),
      ...(patch.tradesEnabled !== undefined ? { tradesEnabled: patch.tradesEnabled } : {}),
      ...(patch.battlesEnabled !== undefined ? { battlesEnabled: patch.battlesEnabled } : {}),
      ...(patch.tournamentsEnabled !== undefined
        ? { tournamentsEnabled: patch.tournamentsEnabled }
        : {}),
      ...(patch.language !== undefined ? { language: patch.language } : {}),
    };

    const record = await prisma.groupChat.upsert({
      where: { chatId },
      create: {
        chatId,
        title: patch.title ?? null,
        scheduledSpawnsEnabled:
          patch.scheduledSpawnsEnabled ?? DEFAULT_GROUP_SETTINGS.scheduledSpawnsEnabled,
        messageSpawnsEnabled:
          patch.messageSpawnsEnabled ?? DEFAULT_GROUP_SETTINGS.messageSpawnsEnabled,
        spawnFrequency: patch.spawnFrequency ?? DEFAULT_GROUP_SETTINGS.spawnFrequency,
        encounterTimeoutSec:
          patch.encounterTimeoutSec ?? DEFAULT_GROUP_SETTINGS.encounterTimeoutSec,
        shinyCap: patch.shinyCap ?? DEFAULT_GROUP_SETTINGS.shinyCap,
        evolveCap: patch.evolveCap ?? DEFAULT_GROUP_SETTINGS.evolveCap,
        tradesEnabled: patch.tradesEnabled ?? DEFAULT_GROUP_SETTINGS.tradesEnabled,
        battlesEnabled: patch.battlesEnabled ?? DEFAULT_GROUP_SETTINGS.battlesEnabled,
        tournamentsEnabled: patch.tournamentsEnabled ?? DEFAULT_GROUP_SETTINGS.tournamentsEnabled,
        language: patch.language ?? DEFAULT_GROUP_SETTINGS.language,
        consecutiveMissed: 0,
      },
      update: updateData,
    });
    return GroupChatEntity.fromObject(record);
  }

  public async resetGroupSettings(chatId: bigint): Promise<GroupChatEntity> {
    return this.updateGroupSettings(chatId, { ...DEFAULT_GROUP_SETTINGS });
  }

  public async migrateChatId(oldChatId: bigint, newChatId: bigint): Promise<void> {
    const existingNew = await prisma.groupChat.findUnique({ where: { chatId: newChatId } });
    if (existingNew) {
      await prisma.groupChat.deleteMany({ where: { chatId: oldChatId } });
      return;
    }
    await prisma.groupChat.updateMany({
      where: { chatId: oldChatId },
      data: { chatId: newChatId },
    });
  }

  public async deleteGroup(chatId: bigint): Promise<void> {
    await prisma.groupChat.deleteMany({ where: { chatId } });
  }

  public async getGroupStats(
    maxConsecutiveMissed: number = GROUP_SCHEDULED_MAX_MISSED,
  ): Promise<GroupChatStats> {
    const [total, enabled, paused] = await Promise.all([
      prisma.groupChat.count(),
      prisma.groupChat.count({ where: { scheduledSpawnsEnabled: true } }),
      prisma.groupChat.count({
        where: {
          scheduledSpawnsEnabled: true,
          consecutiveMissed: { gte: maxConsecutiveMissed },
        },
      }),
    ]);
    return { total, enabled, paused };
  }
}
