import type { Api } from "grammy";

import type { GroupChatDataSource } from "../../domain/datasource/groupChat.datasource.js";
import {
  GROUP_SCHEDULED_ENCOUNTER_TIMEOUT_MS,
  GROUP_SCHEDULED_MAX_MISSED,
  GROUP_SCHEDULED_SPAWN_INTERVAL_MS,
  GROUP_SCHEDULED_SWEEP_INTERVAL_MS,
} from "../../domain/data/constants.js";
import {
  DEFAULT_ENCOUNTER_TIMEOUT_MINUTES,
  DEFAULT_GROUP_SPAWN_INTERVAL_HOURS,
  MIN_GROUP_SPAWN_INTERVAL_HOURS,
} from "../../domain/entities/groupSettings.js";
import type { PokeApiService } from "../../presentation/services/pokeapi.service.js";
import type { GroupEncounterService } from "./groupEncounter.service.js";

export interface ScheduledGroupSpawnServiceOptions {
  api: Api;
  groupChatDataSource: GroupChatDataSource;
  groupEncounterService: GroupEncounterService;
  pokeApi: PokeApiService;
  intervalMs?: number | undefined;
  encounterTimeoutMs?: number | undefined;
  sweepIntervalMs?: number | undefined;
  maxConsecutiveMissed?: number | undefined;
  staggerMs?: number | undefined;
  now?: (() => number) | undefined;
}

interface TelegramLikeError {
  error_code?: number;
  description?: string;
  parameters?: {
    migrate_to_chat_id?: number;
  };
}

function asTelegramError(error: unknown): TelegramLikeError | null {
  if (!error || typeof error !== "object") return null;
  return error as TelegramLikeError;
}

function isPermanentChatGoneError(error: TelegramLikeError): boolean {
  if (error.error_code === 403) return true;
  if (error.error_code === 400) {
    const desc = (error.description ?? "").toLowerCase();
    return (
      desc.includes("chat not found") ||
      desc.includes("group chat was deactivated") ||
      desc.includes("not enough rights to send")
    );
  }
  return false;
}

function delay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    if (typeof t.unref === "function") {
      t.unref();
    }
  });
}

export class ScheduledGroupSpawnService {
  private readonly api: Api;
  private readonly groupChatDataSource: GroupChatDataSource;
  private readonly groupEncounterService: GroupEncounterService;
  private readonly pokeApi: PokeApiService;
  private readonly intervalMs: number;
  private readonly customGlobalInterval: boolean;
  private readonly encounterTimeoutMs: number;
  private readonly sweepIntervalMs: number;
  private readonly maxConsecutiveMissed: number;
  private readonly staggerMs: number;
  private readonly now: () => number;

  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;

  constructor(options: ScheduledGroupSpawnServiceOptions) {
    this.api = options.api;
    this.groupChatDataSource = options.groupChatDataSource;
    this.groupEncounterService = options.groupEncounterService;
    this.pokeApi = options.pokeApi;
    this.intervalMs = options.intervalMs ?? GROUP_SCHEDULED_SPAWN_INTERVAL_MS;
    this.customGlobalInterval = options.intervalMs !== undefined;
    this.encounterTimeoutMs = options.encounterTimeoutMs ?? GROUP_SCHEDULED_ENCOUNTER_TIMEOUT_MS;
    this.sweepIntervalMs = options.sweepIntervalMs ?? GROUP_SCHEDULED_SWEEP_INTERVAL_MS;
    this.maxConsecutiveMissed = options.maxConsecutiveMissed ?? GROUP_SCHEDULED_MAX_MISSED;
    this.staggerMs = options.staggerMs ?? 500;
    this.now = options.now ?? (() => Date.now());
  }

  public start(): void {
    if (this.intervalMs <= 0 || this.timer) {
      return;
    }

    this.timer = setInterval(() => {
      void this.runTick().catch((error) => {
        console.error("scheduledGroupSpawn.runTick failed", { error });
      });
    }, this.sweepIntervalMs);

    if (typeof this.timer.unref === "function") {
      this.timer.unref();
    }
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public async runTick(): Promise<number> {
    if (this.intervalMs <= 0 || this.isRunning) {
      return 0;
    }

    this.isRunning = true;
    let spawnedCount = 0;

    try {
      const currentNow = this.now();
      const minIntervalMs = MIN_GROUP_SPAWN_INTERVAL_HOURS * 60 * 60 * 1000;
      const queryWindowMs = this.customGlobalInterval
        ? Math.min(this.intervalMs, minIntervalMs)
        : minIntervalMs;
      const cutoff = new Date(currentNow - queryWindowMs);
      const candidates = await this.groupChatDataSource.listEligibleForScheduledSpawn(
        cutoff,
        this.maxConsecutiveMissed,
      );

      for (let i = 0; i < candidates.length; i += 1) {
        const group = candidates[i];
        if (!group) continue;

        const groupIntervalMs =
          this.customGlobalInterval &&
          group.scheduledSpawnIntervalHours === DEFAULT_GROUP_SPAWN_INTERVAL_HOURS
            ? this.intervalMs
            : Math.max(MIN_GROUP_SPAWN_INTERVAL_HOURS, group.scheduledSpawnIntervalHours) *
              60 *
              60 *
              1000;
        const lastRefMs = (group.lastSpawnAt ?? group.createdAt).getTime();
        if (currentNow - lastRefMs < groupIntervalMs) {
          continue;
        }

        if (this.groupEncounterService.hasActiveEncounter(group.chatId)) {
          continue;
        }

        if (spawnedCount > 0 && this.staggerMs > 0) {
          await delay(this.staggerMs);
        }

        const chatId = group.chatId;
        const groupLocale = group.language === "es" ? "es" : "en";
        const timeoutMs =
          group.encounterTimeoutMinutes !== DEFAULT_ENCOUNTER_TIMEOUT_MINUTES
            ? group.encounterTimeoutMinutes * 60 * 1000
            : this.encounterTimeoutMs;
        try {
          await this.groupEncounterService.spawnGroupPokemon(
            this.api,
            chatId,
            { pokeApi: this.pokeApi },
            {
              source: "scheduled",
              locale: groupLocale,
              timeoutMs,
              onUnattendedFlee: async () => {
                await this.groupChatDataSource.incrementMissedSpawns(chatId);
              },
              onInteraction: async () => {
                await this.groupChatDataSource.resetMissedSpawns(chatId);
              },
            },
          );
          await this.groupChatDataSource.recordSpawn(chatId, new Date(this.now()));
          spawnedCount += 1;
        } catch (error) {
          await this.handleSpawnError(chatId, error);
        }
      }
    } finally {
      this.isRunning = false;
    }

    return spawnedCount;
  }

  private async handleSpawnError(chatId: bigint, error: unknown): Promise<void> {
    const tgError = asTelegramError(error);
    if (tgError?.parameters?.migrate_to_chat_id) {
      const newChatId = BigInt(tgError.parameters.migrate_to_chat_id);
      await this.groupChatDataSource.migrateChatId(chatId, newChatId).catch((migrateError) => {
        console.error("scheduledGroupSpawn.migrateChatId failed", {
          oldChatId: chatId.toString(),
          newChatId: newChatId.toString(),
          error: migrateError,
        });
      });
      return;
    }

    if (tgError && isPermanentChatGoneError(tgError)) {
      await this.groupChatDataSource.deleteGroup(chatId).catch((deleteError) => {
        console.error("scheduledGroupSpawn.deleteGroup failed", {
          chatId: chatId.toString(),
          error: deleteError,
        });
      });
      return;
    }

    console.error("scheduledGroupSpawn.spawn failed", {
      chatId: chatId.toString(),
      error,
    });
  }
}
