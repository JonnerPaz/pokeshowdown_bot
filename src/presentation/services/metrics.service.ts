export type BotMetricEvent =
  | "catch.success"
  | "catch.miss"
  | "catch.flee"
  | "group_spawn"
  | "trade.completed"
  | "battle.finished"
  | "inline.query"
  | "donation.completed";

interface CommandStat {
  count: number;
  failures: number;
  totalDurationMs: number;
}

export interface MetricsSnapshot {
  uptimeSec: number;
  totalCommands: number;
  totalErrors: number;
  topCommands: Array<{ command: string; count: number; avgMs: number }>;
  events: Record<BotMetricEvent, number>;
}

const ALL_EVENTS: readonly BotMetricEvent[] = [
  "catch.success",
  "catch.miss",
  "catch.flee",
  "group_spawn",
  "trade.completed",
  "battle.finished",
  "inline.query",
  "donation.completed",
];

export class MetricsService {
  private readonly startedAtMs: number;
  private readonly commands = new Map<string, CommandStat>();
  private readonly events = new Map<BotMetricEvent, number>();
  private totalCommands = 0;
  private totalErrors = 0;

  constructor(nowMs: number = Date.now()) {
    this.startedAtMs = nowMs;
  }

  public recordCommand(command: string, ok: boolean, durationMs: number): void {
    const normalized = command.replace(/^\//, "").split("@")[0]?.toLowerCase() ?? "unknown";
    if (!normalized) return;

    this.totalCommands += 1;
    const prev = this.commands.get(normalized) ?? {
      count: 0,
      failures: 0,
      totalDurationMs: 0,
    };
    prev.count += 1;
    if (!ok) {
      prev.failures += 1;
    }
    prev.totalDurationMs += Math.max(0, durationMs);
    this.commands.set(normalized, prev);
  }

  public recordEvent(event: BotMetricEvent): void {
    this.events.set(event, (this.events.get(event) ?? 0) + 1);
  }

  public recordError(): void {
    this.totalErrors += 1;
  }

  public getSnapshot(topLimit: number = 5, nowMs: number = Date.now()): MetricsSnapshot {
    const topCommands = [...this.commands.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, topLimit)
      .map(([command, stat]) => ({
        command,
        count: stat.count,
        avgMs: stat.count > 0 ? Math.round(stat.totalDurationMs / stat.count) : 0,
      }));

    const eventsSnapshot = {} as Record<BotMetricEvent, number>;
    for (const event of ALL_EVENTS) {
      eventsSnapshot[event] = this.events.get(event) ?? 0;
    }

    return {
      uptimeSec: Math.max(0, Math.floor((nowMs - this.startedAtMs) / 1000)),
      totalCommands: this.totalCommands,
      totalErrors: this.totalErrors,
      topCommands,
      events: eventsSnapshot,
    };
  }
}
