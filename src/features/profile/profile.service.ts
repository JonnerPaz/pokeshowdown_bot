import type { UserEntity } from "../../domain/entities/users.entity.js";
import type { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import { t, type BotLocale } from "../common/i18n.js";
import { escapeMarkdown } from "../common/stringHelper.js";

export function getTrainerRankTitle(wins: number, locale: BotLocale = "en"): string {
  if (wins >= 50) return t(locale, "profile.rankChampion");
  if (wins >= 25) return t(locale, "profile.rankMaster");
  if (wins >= 10) return t(locale, "profile.rankAce");
  if (wins >= 3) return t(locale, "profile.rankGym");
  return t(locale, "profile.rankRookie");
}

export function calculateWinRate(wins: number, losses: number): number {
  const total = wins + losses;
  if (total === 0) return 0;
  return Number(((wins / total) * 100).toFixed(1));
}

export function getBuddyPokemon(user: UserEntity): PokemonEntity | null {
  if (user.buddyPokemonId === null || user.buddyPokemonId === undefined) {
    return null;
  }
  return user.pokemons.find((p) => p.id === user.buddyPokemonId) ?? null;
}

export function formatProfileCard(
  user: UserEntity,
  locale: BotLocale = "en",
): { text: string; spriteUrl?: string } {
  const title = getTrainerRankTitle(user.wins, locale);
  const totalBattles = user.wins + user.losses;
  const winRate = calculateWinRate(user.wins, user.losses);

  const uniqueCount = new Set(user.pokemons.map((p) => p.name.toLowerCase())).size;
  const shinyCount = user.pokemons.filter((p) => p.isShiny).length;
  const buddy = getBuddyPokemon(user);

  let buddySection = t(locale, "profile.noBuddySection");
  let spriteUrl: string | undefined;

  if (buddy) {
    const rawBuddyName = buddy.nickname ? `${buddy.nickname} (${buddy.name})` : buddy.name;
    const buddyName = escapeMarkdown(rawBuddyName);
    const buddyLevel = Math.min(100, 20 + buddy.timesCaught * 5);
    const shinyMarker = buddy.isShiny ? " ✨" : "";
    buddySection = t(locale, "profile.buddySection", {
      buddyName,
      shinyMarker,
      level: buddyLevel,
      timesCaught: buddy.timesCaught,
    });
    spriteUrl = buddy.isShiny ? buddy.sprites.frontShiny : buddy.sprites.frontDefault;
  }

  const escapedUsername = escapeMarkdown(user.username);

  const text = t(locale, "profile.card", {
    username: escapedUsername,
    title,
    totalBattles,
    wins: user.wins,
    losses: user.losses,
    winRate,
    owned: user.pokemons.length,
    unique: uniqueCount,
    shinies: shinyCount,
    buddySection,
  });

  return {
    text,
    ...(spriteUrl ? { spriteUrl } : {}),
  };
}

export function formatLeaderboard(
  topUsers: UserEntity[],
  callerTelegramId?: number | bigint,
  locale: BotLocale = "en",
  groupTitle?: string | null,
): string {
  const resolvedTitle = groupTitle
    ? escapeMarkdown(groupTitle)
    : t(locale, "settings.groupTitleFallback");

  if (topUsers.length === 0) {
    return t(locale, "profile.leaderboardEmpty", { groupTitle: resolvedTitle });
  }

  const medals = ["🥇", "🥈", "🥉"];
  const lines: string[] = [];

  topUsers.forEach((u, index) => {
    const rankLabel = medals[index] ?? `${index + 1}.`;
    const winRate = calculateWinRate(u.wins, u.losses);
    const buddy = getBuddyPokemon(u);
    const buddyStr = buddy ? ` • ${escapeMarkdown(buddy.name)}${buddy.isShiny ? " ✨" : ""}` : "";
    const username = escapeMarkdown(u.username);
    lines.push(
      t(locale, "profile.leaderboardLine", {
        rankLabel,
        username,
        wins: u.wins,
        losses: u.losses,
        winRate,
        buddyStr,
      }),
    );
  });

  let footer = "";
  if (callerTelegramId !== undefined) {
    const callerRank = topUsers.findIndex(
      (u) => u.telegramId !== null && BigInt(u.telegramId) === BigInt(callerTelegramId),
    );
    if (callerRank !== -1) {
      const caller = topUsers[callerRank];
      const callerUsername = caller ? escapeMarkdown(caller.username) : "";
      footer = t(locale, "profile.leaderboardFooter", {
        rank: callerRank + 1,
        username: callerUsername,
      });
    }
  }

  return t(locale, "profile.leaderboard", {
    groupTitle: resolvedTitle,
    lines: lines.join("\n"),
    footer,
  });
}

export function findPokemonForBuddy(
  user: UserEntity,
  query: string,
  locale: BotLocale = "en",
): { found: PokemonEntity } | { error: string } {
  const clean = query.trim().toLowerCase();
  if (!clean) {
    return { error: t(locale, "profile.buddyPromptEmpty") };
  }

  const match = user.pokemons.find(
    (p) => p.name.toLowerCase() === clean || (p.nickname && p.nickname.toLowerCase() === clean),
  );

  if (!match) {
    return { error: t(locale, "profile.buddyNotFound", { query }) };
  }

  return { found: match };
}
