import type { TeamPresetEntity } from "../../domain/entities/teamPreset.entity.js";
import type { UserEntity } from "../../domain/entities/users.entity.js";
import { escapeMarkdown } from "../common/stringHelper.js";
import { formatTournamentRewardItems, hasTournamentReward } from "./tournament.rewards.js";
import type { Tournament, TournamentMatch } from "./tournament.types.js";

function playerLabel(tournament: Tournament, telegramId: number | null): string {
  if (telegramId === null) return "TBD";
  const player = tournament.players.find((p) => p.telegramId === telegramId);
  return player ? `@${escapeMarkdown(player.username)}` : `Trainer #${telegramId}`;
}

function roundTitle(roundIndex: number, totalRounds: number): string {
  const fromEnd = totalRounds - roundIndex;
  if (fromEnd === 1) return "🏆 Final";
  if (fromEnd === 2) return "⚔️ Semifinals";
  return "🥊 Quarterfinals";
}

export function formatTournamentLobby(tournament: Tournament, nowMs = Date.now()): string {
  const lockedCount = tournament.players.filter((p) => p.team !== null).length;
  const remainingSec = Math.max(0, Math.ceil((tournament.registrationDeadline - nowMs) / 1000));
  const mins = Math.floor(remainingSec / 60);
  const secs = String(remainingSec % 60).padStart(2, "0");

  const playerLines =
    tournament.players.length === 0
      ? "_No trainers joined yet._"
      : tournament.players
          .map((p, idx) => {
            const status = p.team ? "🔒 Team Locked" : "⏳ Declaring in DM";
            return `${idx + 1}. @${escapeMarkdown(p.username)} — ${status}`;
          })
          .join("\n");

  const earlyHint =
    tournament.maxPlayers === 8
      ? "Admins can start early once 4+ teams are locked (auto-adjusts to 4-player bracket if < 8)."
      : "Admins can start once all 4 teams are locked.";

  return (
    `🏟️ *Group Tournament Registration* (\`#${tournament.id}\`)\n` +
    `📋 Format: *${tournament.format.toUpperCase()}* · Slots: *${tournament.players.length}/${tournament.maxPlayers}* (${lockedCount} locked)\n` +
    `⏳ Time left: *${mins}:${secs}*\n\n` +
    `*Registered Trainers:*\n${playerLines}\n\n` +
    `_${earlyHint}_`
  );
}

export function formatTournamentBracket(tournament: Tournament): string {
  const totalRounds = tournament.rounds.length;
  const sections = tournament.rounds.map((round, rIdx) => {
    const header = `*${roundTitle(rIdx, totalRounds)}*`;
    const rows = round.map((match) => {
      const a = playerLabel(tournament, match.playerAId);
      const b = playerLabel(tournament, match.playerBId);
      if (match.status === "finished") {
        const winner = playerLabel(tournament, match.winnerId);
        const tag = match.finishReason === "walkover" ? " (walkover)" : "";
        return `• ${a} vs ${b} → ✅ *${winner}*${tag}`;
      }
      if (match.status === "in_battle" && match.arenaRoomCode) {
        return `• ${a} vs ${b} → ⚔️ In Battle (\`#${match.arenaRoomCode}\`)`;
      }
      if (match.status === "ready" && match.arenaRoomCode) {
        return `• ${a} vs ${b} → ⏳ Check-in (\`#${match.arenaRoomCode}\`)`;
      }
      return `• ${a} vs ${b} → ⏳ Pending`;
    });
    return `${header}\n${rows.join("\n")}`;
  });

  const footer =
    tournament.status === "finished" && tournament.championId !== null
      ? `\n\n👑 *Champion:* ${playerLabel(tournament, tournament.championId)}!`
      : "";

  return `🏆 *Tournament Bracket* (\`#${tournament.id}\` · ${tournament.format.toUpperCase()})\n\n${sections.join("\n\n")}${footer}`;
}

export function formatDmTeamDeclarationPrompt(
  tournament: Tournament,
  user: UserEntity,
  presets: TeamPresetEntity[],
): string {
  const groupName = tournament.chatTitle ? escapeMarkdown(tournament.chatTitle) : "the group";
  const partyPreview = user.party
    .slice(0, tournament.format === "6v6" ? 6 : 3)
    .map((p) => escapeMarkdown(p.nickname ?? p.name))
    .join(", ");

  const presetNote =
    presets.length > 0
      ? `\nSaved presets available below (${presets.length}).`
      : "\nTip: You can also save presets with /team for future tournaments.";

  return (
    `🔒 *Declare & Lock Tournament Team*\n` +
    `Tournament \`#${tournament.id}\` in *${groupName}* (${tournament.format.toUpperCase()})\n\n` +
    `Current Active Party: ${partyPreview || "None"}\n` +
    `Once locked, your team stays fixed for the entire bracket so rivals cannot scout it in group chat.${presetNote}`
  );
}

export function formatMatchReadyGroup(tournament: Tournament, match: TournamentMatch): string {
  const a = playerLabel(tournament, match.playerAId);
  const b = playerLabel(tournament, match.playerBId);
  const title = roundTitle(match.roundIndex, tournament.rounds.length);
  return (
    `${title} — *Match Ready!*\n` +
    `${a} 🆚 ${b}\n` +
    `Room: \`#${match.arenaRoomCode}\` (${tournament.format.toUpperCase()})\n` +
    `⏳ Both trainers have 3 minutes to open the Arena and check in!`
  );
}

export function formatMatchReadyDm(
  tournament: Tournament,
  match: TournamentMatch,
  opponentId: number,
): string {
  const opponent = playerLabel(tournament, opponentId);
  const title = roundTitle(match.roundIndex, tournament.rounds.length);
  const groupName = tournament.chatTitle ? escapeMarkdown(tournament.chatTitle) : "your group";
  return (
    `⚔️ *Your Tournament Match is Ready!*\n` +
    `${title} in *${groupName}* (\`#${tournament.id}\`)\n` +
    `Opponent: ${opponent}\n` +
    `Room: \`#${match.arenaRoomCode}\`\n\n` +
    `Tap below within 3 minutes to check in and battle!`
  );
}

export function formatDmCustomTeamPrompt(
  tournament: Tournament,
  user: UserEntity,
  selectedIds: number[],
  maxSize: number,
): string {
  const byId = new Map(user.party.map((p) => [p.id, p]));
  const pickedList =
    selectedIds.length === 0
      ? "_None selected yet._"
      : selectedIds
          .map((id, idx) => {
            const mon = byId.get(id);
            const name = mon ? escapeMarkdown(mon.nickname ?? mon.name) : `#${id}`;
            return `${idx + 1}. ${name}${idx === 0 ? " (Lead)" : ""}`;
          })
          .join("\n");

  return (
    `🎯 *Pick Your Tournament Team* (\`#${tournament.id}\` · ${tournament.format.toUpperCase()})\n` +
    `Tap up to *${maxSize}* Pokémon from your active party (first picked is your lead):\n\n` +
    `${pickedList}`
  );
}

export function formatPlayerUpNextDm(tournament: Tournament, nextRoundIndex: number): string {
  const title = roundTitle(nextRoundIndex, tournament.rounds.length);
  const groupName = tournament.chatTitle ? escapeMarkdown(tournament.chatTitle) : "your group";
  return (
    `🔜 *You're Up Next!*\n` +
    `You advanced to *${title}* in *${groupName}* (\`#${tournament.id}\`).\n\n` +
    `Stay ready — you'll get your Arena match link here as soon as your opponent finishes their match!`
  );
}

export function formatMatchFinishedGroup(tournament: Tournament, match: TournamentMatch): string {
  const winner = playerLabel(tournament, match.winnerId);
  const title = roundTitle(match.roundIndex, tournament.rounds.length);
  const suffix = match.finishReason === "walkover" ? " by walkover" : "";
  return `✅ ${title}: *${winner}* advances${suffix}!`;
}

export function formatChampionAnnouncement(tournament: Tournament): string {
  const champion = playerLabel(tournament, tournament.championId);
  const rewardLine =
    tournament.championReward && hasTournamentReward(tournament.championReward)
      ? `\n🎁 *Champion Prize:* ${formatTournamentRewardItems(tournament.championReward)}\n`
      : "\n";
  return (
    `👑 *TOURNAMENT CHAMPION!* 👑\n\n` +
    `Congratulations to ${champion} for winning Tournament \`#${tournament.id}\` (${tournament.format.toUpperCase()})!` +
    `${rewardLine}\n` +
    formatTournamentBracket(tournament)
  );
}
