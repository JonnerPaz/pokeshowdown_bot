import type { GroupChatDataSource } from "../../domain/datasource/groupChat.datasource.js";
import { GroupChatEntity } from "../../domain/entities/groupChat.entity.js";
import type { GroupSettingsPatch } from "../../domain/entities/groupSettings.js";

export const GROUP_SETTINGS_CACHE_TTL_MS = 60_000;

interface CacheEntry {
  entity: GroupChatEntity;
  expiresAt: number;
}

/**
 * Lightweight cached facade over `GroupChatDataSource` for per-group settings.
 * Avoids hitting PostgreSQL on every incoming group message while invalidating
 * immediately whenever an admin updates or resets group settings.
 */
export class GroupSettingsService {
  private readonly cache = new Map<bigint, CacheEntry>();
  private readonly ttlMs: number;
  private readonly now: () => number;

  constructor(
    private readonly groupChatDataSource: GroupChatDataSource,
    options: { ttlMs?: number | undefined; now?: (() => number) | undefined } = {},
  ) {
    this.ttlMs = options.ttlMs ?? GROUP_SETTINGS_CACHE_TTL_MS;
    this.now = options.now ?? Date.now;
  }

  public async getSettings(chatId: bigint): Promise<GroupChatEntity> {
    const cached = this.cache.get(chatId);
    const current = this.now();
    if (cached && cached.expiresAt > current) {
      return cached.entity;
    }

    const found = await this.groupChatDataSource.findGroupByChatId(chatId);
    const entity = found ?? new GroupChatEntity({ id: null, chatId });
    this.setCache(chatId, entity);
    return entity;
  }

  public async ensureSettings(chatId: bigint, title?: string | null): Promise<GroupChatEntity> {
    const cached = this.cache.get(chatId);
    const current = this.now();
    if (cached && cached.expiresAt > current && cached.entity.id !== null) {
      return cached.entity;
    }

    const entity = await this.groupChatDataSource.upsertGroup(
      chatId,
      title !== undefined ? { title } : {},
    );
    this.setCache(chatId, entity);
    return entity;
  }

  public async updateSettings(
    chatId: bigint,
    patch: GroupSettingsPatch,
    title?: string | null,
  ): Promise<GroupChatEntity> {
    const updated = await this.groupChatDataSource.updateGroupSettings(chatId, patch, title);
    this.setCache(chatId, updated);
    return updated;
  }

  public async resetSettings(chatId: bigint, title?: string | null): Promise<GroupChatEntity> {
    const reset = await this.groupChatDataSource.resetGroupSettings(chatId, title);
    this.setCache(chatId, reset);
    return reset;
  }

  public invalidate(chatId: bigint): void {
    this.cache.delete(chatId);
  }

  public clear(): void {
    this.cache.clear();
  }

  private setCache(chatId: bigint, entity: GroupChatEntity): void {
    if (this.ttlMs <= 0) return;
    this.cache.set(chatId, { entity, expiresAt: this.now() + this.ttlMs });
  }
}
