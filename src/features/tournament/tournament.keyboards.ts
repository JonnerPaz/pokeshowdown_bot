import { InlineKeyboard } from "grammy";

import type { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import type { TeamPresetEntity } from "../../domain/entities/teamPreset.entity.js";
import type { Tournament, TournamentMatch } from "./tournament.types.js";

export function createTournamentSetupKeyboard(adminId: number): InlineKeyboard {
  return new InlineKeyboard()
    .text("4 Players · 3v3", `tny:create:4:3v3:${adminId}`)
    .text("4 Players · 6v6", `tny:create:4:6v6:${adminId}`)
    .row()
    .text("8 Players · 3v3", `tny:create:8:3v3:${adminId}`)
    .text("8 Players · 6v6", `tny:create:8:6v6:${adminId}`);
}

export function createTournamentLobbyKeyboard(
  tournament: Tournament,
  botUsername?: string,
): InlineKeyboard {
  const kb = new InlineKeyboard()
    .text("✅ Join", `tny:join:${tournament.id}`)
    .text("🚪 Leave", `tny:leave:${tournament.id}`)
    .row()
    .text("🚀 Start Early", `tny:start:${tournament.id}`)
    .text("❌ Cancel", `tny:cancel:${tournament.id}`);

  if (botUsername) {
    kb.row().url(
      "🔒 Declare Team in DM",
      `https://t.me/${botUsername}?start=tourney_${tournament.id}`,
    );
  }
  return kb;
}

export function createDmTeamPickerKeyboard(
  tournamentId: string,
  presets: TeamPresetEntity[],
): InlineKeyboard {
  const kb = new InlineKeyboard().text(
    "🎒 Use Current Active Party",
    `tny:dm:party:${tournamentId}`,
  );
  for (const preset of presets) {
    kb.row().text(
      `📋 ${preset.name} (${preset.format.toUpperCase()})`,
      `tny:dm:preset:${tournamentId}:${preset.id}`,
    );
  }
  kb.row().text("🎯 Pick Custom Team", `tny:dm:pick:${tournamentId}`);
  return kb;
}

export function createDmCustomTeamKeyboard(
  tournamentId: string,
  partyPokemons: PokemonEntity[],
  selectedIds: number[],
  maxSize: number,
): InlineKeyboard {
  const kb = new InlineKeyboard();
  partyPokemons.forEach((mon, idx) => {
    if (mon.id === null) return;
    const order = selectedIds.indexOf(mon.id);
    const prefix = order !== -1 ? `✅#${order + 1} ` : "";
    const shiny = mon.isShiny ? " ✨" : "";
    const label = mon.nickname ?? mon.name.charAt(0).toUpperCase() + mon.name.slice(1);
    kb.text(`${prefix}${label}${shiny}`, `tny:dm:tog:${tournamentId}:${mon.id}`);
    if (idx % 2 === 1) kb.row();
  });

  if (partyPokemons.length % 2 !== 0) kb.row();

  if (selectedIds.length >= 1) {
    kb.text(
      `🔒 Lock Team (${selectedIds.length}/${maxSize})`,
      `tny:dm:confirm:${tournamentId}`,
    ).row();
  }
  kb.text("⬅️ Back", `tny:dm:back:${tournamentId}`);
  return kb;
}

export function createMatchReadyKeyboard(
  botUsername: string,
  roomCode: string,
  tournament: Tournament,
  match: TournamentMatch,
): InlineKeyboard {
  const deepLink = `https://t.me/${botUsername}?startapp=${roomCode}`;
  const kb = new InlineKeyboard().url("⚔️ Open Arena Match", deepLink);

  const playerA = tournament.players.find((p) => p.telegramId === match.playerAId);
  const playerB = tournament.players.find((p) => p.telegramId === match.playerBId);
  if (playerA && playerB) {
    kb.row()
      .text(
        `🏆 Walkover @${playerA.username}`,
        `tny:wo:${tournament.id}:${match.id}:${playerA.telegramId}`,
      )
      .text(
        `🏆 Walkover @${playerB.username}`,
        `tny:wo:${tournament.id}:${match.id}:${playerB.telegramId}`,
      );
  }

  return kb;
}

export function createMatchDmKeyboard(botUsername: string, roomCode: string): InlineKeyboard {
  const deepLink = `https://t.me/${botUsername}?startapp=${roomCode}`;
  return new InlineKeyboard().url("⚔️ Open Arena Match", deepLink);
}
