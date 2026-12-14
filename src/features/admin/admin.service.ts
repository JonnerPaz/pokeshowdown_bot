import type { GroupChatStats } from "../../domain/datasource/groupChat.datasource.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import type { UserEntity } from "../../domain/entities/users.entity.js";
import { BALL_CONFIGS, type BallType } from "../../domain/items/ballTypes.js";
import type { AppContext } from "../../presentation/data/types.js";
import type { MetricsSnapshot } from "../../presentation/services/metrics.service.js";
import { t, type BotLocale } from "../common/i18n.js";
import { escapeMarkdown } from "../common/stringHelper.js";

export type AdminBallTarget = BallType | "all";

export const MAX_ADMIN_BALL_GIFT = 999;

export function parseBallTypeArg(raw: string | undefined): AdminBallTarget | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  switch (normalized) {
    case "pokeball":
    case "poke":
    case "pb":
      return "pokeball";
    case "greatball":
    case "great":
    case "gb":
      return "greatball";
    case "ultraball":
    case "ultra":
    case "ub":
      return "ultraball";
    case "masterball":
    case "master":
    case "mb":
      return "masterball";
    case "all":
    case "todos":
    case "pack":
      return "all";
    default:
      return null;
  }
}

export function parsePositiveAmount(
  raw: string | undefined,
  max: number = MAX_ADMIN_BALL_GIFT,
): number | null {
  if (!raw || !/^\d+$/.test(raw.trim())) return null;
  const value = Number(raw.trim());
  if (!Number.isInteger(value) || value < 1 || value > max) return null;
  return value;
}

export function buildBallDelta(
  target: AdminBallTarget,
  amount: number,
): {
  pokeballs?: number;
  greatballs?: number;
  ultraballs?: number;
  masterballs?: number;
} {
  if (target === "all") {
    return {
      pokeballs: amount,
      greatballs: amount,
      ultraballs: amount,
      masterballs: amount,
    };
  }
  switch (target) {
    case "pokeball":
      return { pokeballs: amount };
    case "greatball":
      return { greatballs: amount };
    case "ultraball":
      return { ultraballs: amount };
    case "masterball":
      return { masterballs: amount };
  }
}

export function formatBallGiftLabel(
  target: AdminBallTarget,
  amount: number,
  locale: BotLocale = "en",
): string {
  if (target === "all") {
    return t(locale, "admin.ballGiftAll", { amount });
  }
  const cfg = BALL_CONFIGS[target];
  return `${amount}x ${cfg.emoji} ${cfg.name}`;
}

export async function resolveTargetUser(
  ctx: AppContext,
  rawTarget: string | undefined,
  userDataSource: UserDataSource,
): Promise<UserEntity | null> {
  if (rawTarget && rawTarget.trim().length > 0) {
    const cleaned = rawTarget.trim();
    if (/^\d+$/.test(cleaned)) {
      return userDataSource.findUserByTelegramId(BigInt(cleaned));
    }
    return userDataSource.findUserByUsername(cleaned);
  }

  const replyUser = ctx.message?.reply_to_message?.from;
  if (replyUser && !replyUser.is_bot) {
    return userDataSource.findUserByTelegramId(replyUser.id);
  }

  return null;
}

export function formatUserInfoCard(user: UserEntity, locale: BotLocale = "en"): string {
  const totalBattles = user.wins + user.losses;
  const winRate = totalBattles > 0 ? Math.round((user.wins / totalBattles) * 100) : 0;
  const buddy =
    user.buddyPokemonId !== null && user.buddyPokemonId !== undefined
      ? user.pokemons.find((p) => p.id === user.buddyPokemonId)
      : undefined;
  const buddyLabel = buddy
    ? `${escapeMarkdown(buddy.nickname ?? buddy.name)}${buddy.isShiny ? " ✨" : ""}`
    : t(locale, "common.none");
  const lastDaily = user.lastDailyAt
    ? user.lastDailyAt.toISOString()
    : t(locale, "admin.neverReset");

  return t(locale, "admin.userInfoCard", {
    username: escapeMarkdown(user.username),
    dbId: user.id ?? "N/A",
    telegramId:
      user.telegramId !== null && user.telegramId !== undefined ? String(user.telegramId) : "N/A",
    wins: user.wins,
    losses: user.losses,
    winRate,
    total: user.pokemons.length,
    party: user.party.length,
    box: user.box.length,
    buddyLabel,
    pokeballs: user.pokeballs,
    greatballs: user.greatballs,
    ultraballs: user.ultraballs,
    masterballs: user.masterballs,
    streak: user.dailyStreak,
    lastDaily,
  });
}

function formatUptime(uptimeSec: number): string {
  const hours = Math.floor(uptimeSec / 3600);
  const mins = Math.floor((uptimeSec % 3600) / 60);
  const secs = uptimeSec % 60;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatAdminStatsCard(
  stats: {
    usersCount: number;
    pokemonsCount: number;
    groupStats: GroupChatStats;
    activeGroupEncounters: number;
    activeArenaRooms: number | null;
    metrics?: MetricsSnapshot | undefined;
  },
  locale: BotLocale = "en",
): string {
  const activeGroups = Math.max(0, stats.groupStats.enabled - stats.groupStats.paused);
  const disabledGroups = Math.max(0, stats.groupStats.total - stats.groupStats.enabled);
  const arenaLine =
    stats.activeArenaRooms !== null
      ? t(locale, "admin.arenaRoomsEnabled", { count: stats.activeArenaRooms })
      : t(locale, "admin.arenaRoomsDisabled");

  let telemetrySection = "";
  if (stats.metrics) {
    const m = stats.metrics;
    const topStr =
      m.topCommands.length > 0
        ? m.topCommands
            .map((c) => `/${escapeMarkdown(c.command)} (${c.count}, ~${c.avgMs}ms)`)
            .join(", ")
        : t(locale, "admin.noneYet");
    telemetrySection = t(locale, "admin.telemetrySection", {
      uptime: formatUptime(m.uptimeSec),
      commands: m.totalCommands,
      errors: m.totalErrors,
      topStr,
      catchOk: m.events["catch.success"],
      catchMiss: m.events["catch.miss"],
      catchFlee: m.events["catch.flee"],
      spawns: m.events.group_spawn,
      trades: m.events["trade.completed"],
      battles: m.events["battle.finished"],
    });
  }

  return t(locale, "admin.statsCard", {
    usersCount: stats.usersCount,
    pokemonsCount: stats.pokemonsCount,
    totalGroups: stats.groupStats.total,
    activeGroups,
    pausedGroups: stats.groupStats.paused,
    disabledGroups,
    encounters: stats.activeGroupEncounters,
    arenaLine,
    telemetrySection,
  });
}
