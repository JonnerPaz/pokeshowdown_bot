import { InlineKeyboard } from "grammy";

import type { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import type { TeamPresetEntity } from "../../domain/entities/teamPreset.entity.js";
import { t, type BotLocale } from "../common/i18n.js";
import type { Tournament, TournamentMatch } from "./tournament.types.js";

export function createTournamentSetupKeyboard(
  adminId: number,
  locale: BotLocale = "en",
): InlineKeyboard {
  return new InlineKeyboard()
    .text(
      t(locale, "tournament.btnSetupPlayers", { size: 4, format: "3v3" }),
      `tny:create:4:3v3:${adminId}`,
    )
    .text(
      t(locale, "tournament.btnSetupPlayers", { size: 4, format: "6v6" }),
      `tny:create:4:6v6:${adminId}`,
    )
    .row()
    .text(
      t(locale, "tournament.btnSetupPlayers", { size: 8, format: "3v3" }),
      `tny:create:8:3v3:${adminId}`,
    )
    .text(
      t(locale, "tournament.btnSetupPlayers", { size: 8, format: "6v6" }),
      `tny:create:8:6v6:${adminId}`,
    );
}

export function createTournamentLobbyKeyboard(
  tournament: Tournament,
  botUsername?: string,
  locale: BotLocale = tournament.locale,
): InlineKeyboard {
  const kb = new InlineKeyboard()
    .text(t(locale, "tournament.btnJoin"), `tny:join:${tournament.id}`)
    .text(t(locale, "tournament.btnLeave"), `tny:leave:${tournament.id}`)
    .row()
    .text(t(locale, "tournament.btnStartEarly"), `tny:start:${tournament.id}`)
    .text(t(locale, "tournament.btnCancel"), `tny:cancel:${tournament.id}`);

  if (botUsername) {
    kb.row().url(
      t(locale, "tournament.btnDeclareDm"),
      `https://t.me/${botUsername}?start=tourney_${tournament.id}`,
    );
  }
  return kb;
}

export function createDmTeamPickerKeyboard(
  tournamentId: string,
  presets: TeamPresetEntity[],
  locale: BotLocale = "en",
): InlineKeyboard {
  const kb = new InlineKeyboard().text(
    t(locale, "tournament.btnUseActiveParty"),
    `tny:dm:party:${tournamentId}`,
  );
  for (const preset of presets) {
    kb.row().text(
      `📋 ${preset.name} (${preset.format.toUpperCase()})`,
      `tny:dm:preset:${tournamentId}:${preset.id}`,
    );
  }
  kb.row().text(t(locale, "tournament.btnPickCustom"), `tny:dm:pick:${tournamentId}`);
  return kb;
}

export function createDmCustomTeamKeyboard(
  tournamentId: string,
  partyPokemons: PokemonEntity[],
  selectedIds: number[],
  maxSize: number,
  locale: BotLocale = "en",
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
      t(locale, "tournament.btnLockTeam", { selected: selectedIds.length, maxSize }),
      `tny:dm:confirm:${tournamentId}`,
    ).row();
  }
  kb.text(t(locale, "tournament.btnBack"), `tny:dm:back:${tournamentId}`);
  return kb;
}

export function createMatchReadyKeyboard(
  botUsername: string,
  roomCode: string,
  tournament: Tournament,
  match: TournamentMatch,
  locale: BotLocale = tournament.locale,
): InlineKeyboard {
  const deepLink = `https://t.me/${botUsername}?startapp=${roomCode}`;
  const kb = new InlineKeyboard().url(t(locale, "tournament.btnOpenMatch"), deepLink);

  const playerA = tournament.players.find((p) => p.telegramId === match.playerAId);
  const playerB = tournament.players.find((p) => p.telegramId === match.playerBId);
  if (playerA && playerB) {
    kb.row()
      .text(
        t(locale, "tournament.btnWalkover", { username: playerA.username }),
        `tny:wo:${tournament.id}:${match.id}:${playerA.telegramId}`,
      )
      .text(
        t(locale, "tournament.btnWalkover", { username: playerB.username }),
        `tny:wo:${tournament.id}:${match.id}:${playerB.telegramId}`,
      );
  }

  return kb;
}

export function createMatchDmKeyboard(
  botUsername: string,
  roomCode: string,
  locale: BotLocale = "en",
): InlineKeyboard {
  const deepLink = `https://t.me/${botUsername}?startapp=${roomCode}`;
  return new InlineKeyboard().url(t(locale, "tournament.btnOpenMatch"), deepLink);
}
