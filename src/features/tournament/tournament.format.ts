import type { TeamPresetEntity } from "../../domain/entities/teamPreset.entity.js";
import type { UserEntity } from "../../domain/entities/users.entity.js";
import { t, type BotLocale } from "../common/i18n.js";
import { escapeMarkdown } from "../common/stringHelper.js";
import { formatTournamentRewardItems, hasTournamentReward } from "./tournament.rewards.js";
import type { Tournament, TournamentMatch } from "./tournament.types.js";

function playerLabel(
  tournament: Tournament,
  telegramId: number | null,
  locale: BotLocale = tournament.locale,
): string {
  if (telegramId === null) return t(locale, "tournament.tbd");
  const player = tournament.players.find((p) => p.telegramId === telegramId);
  return player
    ? `@${escapeMarkdown(player.username)}`
    : t(locale, "tournament.trainerFallback", { id: telegramId });
}

function roundTitle(roundIndex: number, totalRounds: number, locale: BotLocale): string {
  const fromEnd = totalRounds - roundIndex;
  if (fromEnd === 1) return t(locale, "tournament.roundFinal");
  if (fromEnd === 2) return t(locale, "tournament.roundSemifinals");
  return t(locale, "tournament.roundQuarterfinals");
}

export function formatTournamentLobby(
  tournament: Tournament,
  nowMs = Date.now(),
  locale: BotLocale = tournament.locale,
): string {
  const lockedCount = tournament.players.filter((p) => p.team !== null).length;
  const remainingSec = Math.max(0, Math.ceil((tournament.registrationDeadline - nowMs) / 1000));
  const mins = Math.floor(remainingSec / 60);
  const secs = String(remainingSec % 60).padStart(2, "0");

  const playerLines =
    tournament.players.length === 0
      ? t(locale, "tournament.noTrainersYet")
      : tournament.players
          .map((p, idx) => {
            const status = p.team
              ? t(locale, "tournament.statusLocked")
              : t(locale, "tournament.statusDeclaring");
            return `${idx + 1}. @${escapeMarkdown(p.username)} — ${status}`;
          })
          .join("\n");

  const earlyHint =
    tournament.maxPlayers === 8
      ? t(locale, "tournament.earlyHint8")
      : t(locale, "tournament.earlyHint4");

  return t(locale, "tournament.lobby", {
    id: tournament.id,
    format: tournament.format.toUpperCase(),
    joined: tournament.players.length,
    maxPlayers: tournament.maxPlayers,
    locked: lockedCount,
    mins,
    secs,
    playerLines,
    earlyHint,
  });
}

export function formatTournamentBracket(
  tournament: Tournament,
  locale: BotLocale = tournament.locale,
): string {
  const totalRounds = tournament.rounds.length;
  const sections = tournament.rounds.map((round, rIdx) => {
    const header = `*${roundTitle(rIdx, totalRounds, locale)}*`;
    const rows = round.map((match) => {
      const a = playerLabel(tournament, match.playerAId, locale);
      const b = playerLabel(tournament, match.playerBId, locale);
      if (match.status === "finished") {
        const winner = playerLabel(tournament, match.winnerId, locale);
        const tag = match.finishReason === "walkover" ? t(locale, "tournament.walkoverTag") : "";
        return `• ${a} vs ${b} → ✅ *${winner}*${tag}`;
      }
      if (match.status === "in_battle" && match.arenaRoomCode) {
        return t(locale, "tournament.matchInBattle", { a, b, code: match.arenaRoomCode });
      }
      if (match.status === "ready" && match.arenaRoomCode) {
        return t(locale, "tournament.matchCheckIn", { a, b, code: match.arenaRoomCode });
      }
      return t(locale, "tournament.matchPending", { a, b });
    });
    return `${header}\n${rows.join("\n")}`;
  });

  const footer =
    tournament.status === "finished" && tournament.championId !== null
      ? t(locale, "tournament.bracketChampionFooter", {
          champion: playerLabel(tournament, tournament.championId, locale),
        })
      : "";

  return t(locale, "tournament.bracket", {
    id: tournament.id,
    format: tournament.format.toUpperCase(),
    sections: sections.join("\n\n"),
    footer,
  });
}

export function formatDmTeamDeclarationPrompt(
  tournament: Tournament,
  user: UserEntity,
  presets: TeamPresetEntity[],
  locale: BotLocale = "en",
): string {
  const groupName = tournament.chatTitle
    ? escapeMarkdown(tournament.chatTitle)
    : t(locale, "tournament.groupFallback");
  const partyPreview = user.party
    .slice(0, tournament.format === "6v6" ? 6 : 3)
    .map((p) => escapeMarkdown(p.nickname ?? p.name))
    .join(", ");

  const presetNote =
    presets.length > 0
      ? t(locale, "tournament.dmPresetNote", { count: presets.length })
      : t(locale, "tournament.dmNoPresetNote");

  return t(locale, "tournament.dmDeclarationPrompt", {
    id: tournament.id,
    groupName,
    format: tournament.format.toUpperCase(),
    partyPreview: partyPreview || t(locale, "common.none"),
    presetNote,
  });
}

export function formatMatchReadyGroup(
  tournament: Tournament,
  match: TournamentMatch,
  locale: BotLocale = tournament.locale,
): string {
  const a = playerLabel(tournament, match.playerAId, locale);
  const b = playerLabel(tournament, match.playerBId, locale);
  const title = roundTitle(match.roundIndex, tournament.rounds.length, locale);
  return t(locale, "tournament.matchReadyGroup", {
    title,
    a,
    b,
    code: match.arenaRoomCode ?? "",
    format: tournament.format.toUpperCase(),
  });
}

export function formatMatchReadyDm(
  tournament: Tournament,
  match: TournamentMatch,
  opponentId: number,
  locale: BotLocale = "en",
): string {
  const opponent = playerLabel(tournament, opponentId, locale);
  const title = roundTitle(match.roundIndex, tournament.rounds.length, locale);
  const groupName = tournament.chatTitle
    ? escapeMarkdown(tournament.chatTitle)
    : t(locale, "tournament.yourGroupFallback");
  return t(locale, "tournament.matchReadyDm", {
    title,
    groupName,
    id: tournament.id,
    opponent,
    code: match.arenaRoomCode ?? "",
  });
}

export function formatDmCustomTeamPrompt(
  tournament: Tournament,
  user: UserEntity,
  selectedIds: number[],
  maxSize: number,
  locale: BotLocale = "en",
): string {
  const byId = new Map(user.party.map((p) => [p.id, p]));
  const pickedList =
    selectedIds.length === 0
      ? t(locale, "tournament.noneSelected")
      : selectedIds
          .map((id, idx) => {
            const mon = byId.get(id);
            const name = mon ? escapeMarkdown(mon.nickname ?? mon.name) : `#${id}`;
            return `${idx + 1}. ${name}${idx === 0 ? t(locale, "tournament.leadTag") : ""}`;
          })
          .join("\n");

  return t(locale, "tournament.dmCustomPrompt", {
    id: tournament.id,
    format: tournament.format.toUpperCase(),
    maxSize,
    pickedList,
  });
}

export function formatPlayerUpNextDm(
  tournament: Tournament,
  nextRoundIndex: number,
  locale: BotLocale = "en",
): string {
  const title = roundTitle(nextRoundIndex, tournament.rounds.length, locale);
  const groupName = tournament.chatTitle
    ? escapeMarkdown(tournament.chatTitle)
    : t(locale, "tournament.yourGroupFallback");
  return t(locale, "tournament.upNextDm", {
    title,
    groupName,
    id: tournament.id,
  });
}

export function formatMatchFinishedGroup(
  tournament: Tournament,
  match: TournamentMatch,
  locale: BotLocale = tournament.locale,
): string {
  const winner = playerLabel(tournament, match.winnerId, locale);
  const title = roundTitle(match.roundIndex, tournament.rounds.length, locale);
  const suffix = match.finishReason === "walkover" ? t(locale, "tournament.walkoverSuffix") : "";
  return t(locale, "tournament.matchFinishedGroup", { title, winner, suffix });
}

export function formatChampionAnnouncement(
  tournament: Tournament,
  locale: BotLocale = tournament.locale,
): string {
  const champion = playerLabel(tournament, tournament.championId, locale);
  const rewardLine =
    tournament.championReward && hasTournamentReward(tournament.championReward)
      ? t(locale, "tournament.championPrizeLine", {
          items: formatTournamentRewardItems(tournament.championReward),
        })
      : "\n";
  return t(locale, "tournament.championAnnouncement", {
    champion,
    id: tournament.id,
    format: tournament.format.toUpperCase(),
    rewardLine,
    bracket: formatTournamentBracket(tournament, locale),
  });
}
