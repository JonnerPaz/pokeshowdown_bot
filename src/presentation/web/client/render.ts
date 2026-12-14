import type { BattleRewardGrant } from "../../../domain/battle/battleRewards.js";
import { getHeldItemName, isChoiceItem } from "../../../domain/battle/heldItems.js";
import { getTypeEffectiveness } from "../../../domain/battle/typeEffectiveness.js";
import type {
  BattleMove,
  BattlePokemonStats,
  BattleWeather,
  SideHazards,
  StatStageKey,
  StatusCondition,
} from "../../../domain/battle/types.js";
import type {
  ArenaBattleTrainerDto,
  ArenaLogDto,
  ArenaParticipantDto,
  ArenaRoomDto,
} from "../../../features/arena/arena.serializer.js";
import type { ArenaFinishReason } from "../../../features/arena/arena.types.js";
import type { SerializedBattleMatch, SerializedPokemon, SerializedProfile } from "../serialize.js";
import { escapeHtml, initialOf, spriteImg, stripBattleMarkdown, typeChips } from "./dom.js";
import type { TranslationKey, Translator } from "./i18n.js";
import { moveCategoryIcon, pokeballIcon, uiIcon } from "./icons.js";
import { formatBattleEventCaption, type TrainerDisplayOverride } from "./playback.js";
import type { AppState } from "./types.js";
import { renderStageVfx, type BattleSide, type StageVfxCue, typeHexColor } from "./vfx.js";

const REASON_KEYS: Record<ArenaFinishReason, TranslationKey> = {
  knockout: "reasonKnockout",
  forfeit: "reasonForfeit",
  abandoned: "reasonAbandoned",
  turn_limit: "reasonTurnLimit",
};

const LOG_ICONS: Record<string, string> = {
  move: "&#9876;",
  switch: "&#8644;",
  status: "&#10022;",
  timeout: "&#9201;",
  system: "&#9670;",
};

const STATUS_BADGE: Record<StatusCondition, { label: string; cls: string }> = {
  burn: { label: "BRN", cls: "status-brn" },
  paralysis: { label: "PAR", cls: "status-par" },
  poison: { label: "PSN", cls: "status-psn" },
  sleep: { label: "SLP", cls: "status-slp" },
  freeze: { label: "FRZ", cls: "status-frz" },
};

const STAGE_LABELS: Record<StatStageKey, string> = {
  attack: "ATK",
  defense: "DEF",
  specialAttack: "SpA",
  specialDefense: "SpD",
  speed: "SPE",
};

export function renderLoading(t: Translator): string {
  return `<div class="app-shell"><main class="screen"><section class="rpg-box loading-card">
    <div class="pokeball-loader" aria-hidden="true"></div>
    <p class="pixel-label">${escapeHtml(t("loading"))}</p>
  </section></main></div>`;
}

export function renderScreen(state: AppState, t: Translator): string {
  if (state.view === "error") return renderError(state, t);
  if (state.view === "home" || !state.room) return renderHome(state, t);
  return renderRoom(state, t);
}

function shell(
  state: AppState,
  t: Translator,
  content: string,
  options: { title: string; subtitle?: string; connection?: boolean; compact?: boolean },
): string {
  const subtitle = options.subtitle
    ? `<p class="topbar-subtitle">${escapeHtml(options.subtitle)}</p>`
    : "";
  const soundLabel = state.soundMuted ? t("soundOff") : t("soundOn");

  return `<div class="app-shell ${options.compact ? "is-battle-shell" : ""}">
    ${state.busy ? '<div class="busy-bar" aria-hidden="true"></div>' : ""}
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">${uiIcon("pokeball", "brand-icon")}</span>
        <div class="brand-copy">
          <h1>${escapeHtml(options.title)}</h1>
          ${subtitle}
        </div>
      </div>
      <div class="topbar-right">
        ${options.connection ? connectionBadge(state, t) : ""}
        <button
          type="button"
          class="icon-pill ${state.soundMuted ? "is-muted" : ""}"
          data-command="sound-toggle"
          title="${escapeHtml(soundLabel)}"
          aria-label="${escapeHtml(soundLabel)}"
          aria-pressed="${!state.soundMuted}"
        >${uiIcon(state.soundMuted ? "soundOff" : "soundOn")}</button>
      </div>
    </header>
    <main class="screen">
      ${renderNotice(state)}
      ${content}
    </main>
  </div>`;
}

function connectionBadge(state: AppState, t: Translator): string {
  if (state.streamStatus === "off") return "";

  const label =
    state.streamStatus === "live"
      ? t("live")
      : state.streamStatus === "reconnecting"
        ? t("reconnecting")
        : t("connecting");

  return `<span class="connection ${state.streamStatus}"><span class="dot"></span>${escapeHtml(label)}</span>`;
}

function renderNotice(state: AppState): string {
  if (!state.notice) return "";
  return `<div class="notice" role="alert">${escapeHtml(state.notice)}</div>`;
}

function renderPartyDock(party: SerializedPokemon[], t: Translator): string {
  if (party.length === 0) {
    return `<p class="warning">${escapeHtml(t("emptyParty"))}</p>`;
  }

  const slots = Array.from({ length: 6 }, (_, index) => {
    const pokemon = party[index];
    if (!pokemon) {
      return `<div class="dock-slot is-empty" aria-hidden="true"><span class="dock-empty-dot"></span></div>`;
    }
    const name = pokemon.nickname ?? pokemon.name;
    const src = pokemon.isShiny ? pokemon.sprites.frontShiny : pokemon.sprites.frontDefault;
    const level = Math.min(100, 20 + pokemon.timesCaught * 5);
    const primaryColor = typeHexColor(pokemon.types[0]);
    return `<div class="dock-slot" style="--slot-accent: ${primaryColor}" title="${escapeHtml(name)}">
      ${pokemon.isShiny ? `<span class="dock-shiny">${uiIcon("sparkle", "tiny-icon")}</span>` : ""}
      ${spriteImg(src, name, "dock-sprite")}
      <span class="dock-lv">Lv${level}</span>
    </div>`;
  });

  return `<div class="party-dock" aria-label="${escapeHtml(t("party"))}">${slots.join("")}</div>`;
}

function formatTeamList(
  team: Array<{ name: string; nickname?: string | null | undefined; isShiny: boolean }>,
): string {
  return team
    .map((m) => {
      const label = m.nickname ? m.nickname : m.name;
      return `${escapeHtml(label)}${m.isShiny ? " ✨" : ""}`;
    })
    .join(", ");
}

function renderMatchHistoryPanel(state: AppState, t: Translator): string {
  const toggleLabel = state.historyOpen
    ? `▾ ${t("matchHistoryTitle")}`
    : `▸ ${t("matchHistoryTitle")}`;

  if (!state.historyOpen) {
    return `<section class="rpg-box history-box">
      <button type="button" class="btn btn-ghost btn-block" data-command="toggle-history">${escapeHtml(toggleLabel)}</button>
    </section>`;
  }

  let bodyHtml: string;
  if (state.historyLoading && !state.historyMatches) {
    bodyHtml = `<p class="muted center">${escapeHtml(t("matchHistoryLoading"))}</p>`;
  } else if (state.historyError) {
    bodyHtml = `<p class="notice">${escapeHtml(state.historyError)}</p>`;
  } else if (!state.historyMatches || state.historyMatches.length === 0) {
    bodyHtml = `<p class="muted center">${escapeHtml(t("matchHistoryEmpty"))}</p>`;
  } else {
    const items = state.historyMatches.map((match: SerializedBattleMatch) => {
      const badgeKey =
        match.result === "win"
          ? "matchHistoryWin"
          : match.result === "loss"
            ? "matchHistoryLoss"
            : "matchHistoryDraw";
      const badgeClass =
        match.result === "win" ? "is-win" : match.result === "loss" ? "is-loss" : "is-draw";
      const opponent = match.isCpu ? "CPU" : `@${escapeHtml(match.opponentUsername)}`;
      const dateStr = match.finishedAt.slice(0, 10);
      return `<li class="history-item">
        <div class="history-top">
          <span class="history-badge ${badgeClass}">${escapeHtml(t(badgeKey))}</span>
          <strong class="history-vs">vs ${opponent}</strong>
          <span class="history-meta">${escapeHtml(match.format)}${match.isCpu ? " · CPU" : ""} · ${escapeHtml(t("matchHistoryTurns", { turns: match.turnsPlayed }))}</span>
        </div>
        <div class="history-teams">
          <span>${escapeHtml(t("you"))}: ${formatTeamList(match.myTeam)}</span>
          <span>${escapeHtml(t("rival"))}: ${formatTeamList(match.opponentTeam)}</span>
        </div>
        <div class="history-date">${escapeHtml(dateStr)}</div>
      </li>`;
    });
    bodyHtml = `<ul class="history-list">${items.join("")}</ul>`;
  }

  return `<section class="rpg-box history-box">
    <div class="section-head">
      <button type="button" class="btn btn-ghost btn-sm" data-command="toggle-history">${escapeHtml(toggleLabel)}</button>
      <button type="button" class="btn btn-ghost btn-sm" data-command="refresh-history" ${state.historyLoading ? "disabled" : ""}>↻</button>
    </div>
    ${bodyHtml}
  </section>`;
}

function renderHome(state: AppState, t: Translator): string {
  const profile = state.profile;
  if (!profile) return renderLoading(t);

  const { user, party } = profile;
  const battles = user.wins + user.losses;
  const winRate = battles === 0 ? 0 : Math.round((user.wins / battles) * 100);
  const canCreate = party.length > 0 && !state.busy;

  const modePanel = state.quickMatchQueuedFormat
    ? `<div class="queue-box">
        <div class="radar-spinner" aria-hidden="true">${uiIcon("radar", "radar-icon")}</div>
        <p class="pixel-label">${escapeHtml(t("quickMatchSearching", { format: state.quickMatchQueuedFormat }))}</p>
        <button type="button" class="btn btn-ghost btn-block" data-command="cancel-quick-match" ${state.busy ? "disabled" : ""}>${escapeHtml(t("cancelSearch"))}</button>
      </div>`
    : `<div class="mode-stack">
        <button type="button" class="mode-card is-pvp is-featured" data-command="create" ${canCreate ? "" : "disabled"}>
          <span class="mode-icon">${uiIcon("pvp")}</span>
          <span class="mode-copy">
            <strong>${escapeHtml(t("createRoom"))}</strong>
            <small>${escapeHtml(t("createHintShort"))}</small>
          </span>
          <span class="mode-arrow" aria-hidden="true">&#8250;</span>
        </button>
        <div class="mode-secondary-row">
          <button type="button" class="mode-card is-quick" data-command="quick-match" ${canCreate ? "" : "disabled"}>
            <span class="mode-icon">${uiIcon("radar")}</span>
            <span class="mode-copy">
              <strong>${escapeHtml(t("quickMatch"))}</strong>
              <small>${escapeHtml(t("quickMatchHint"))}</small>
            </span>
          </button>
          <button type="button" class="mode-card is-cpu" data-command="create-cpu" ${canCreate ? "" : "disabled"}>
            <span class="mode-icon">${uiIcon("cpu")}</span>
            <span class="mode-copy">
              <strong>${escapeHtml(t("practiceCpu"))}</strong>
              <small>${escapeHtml(t("practiceCpuHint"))}</small>
            </span>
          </button>
        </div>
      </div>`;

  const content = `<section class="rpg-box trainer-card">
      <div class="trainer-banner">
        <div class="trainer-avatar">${escapeHtml(initialOf(user.username))}</div>
        <div class="trainer-meta">
          <h2>@${escapeHtml(user.username)}</h2>
          <p class="trainer-record">
            <span><strong>${user.wins}</strong> ${escapeHtml(t("wins"))}</span>
            <span class="record-sep" aria-hidden="true">/</span>
            <span><strong>${user.losses}</strong> ${escapeHtml(t("losses"))}</span>
            <span class="record-sep" aria-hidden="true">/</span>
            <span><strong>${winRate}%</strong> ${escapeHtml(t("winRate"))}</span>
          </p>
        </div>
        <div class="trainer-party-count" aria-label="${escapeHtml(t("party"))}">${uiIcon("pokeball", "tiny-icon")} ${party.length}/6</div>
      </div>
      ${renderPartyDock(party, t)}
    </section>

    <section class="rpg-box battle-station">
      <div class="section-head">
        <h2>${escapeHtml(t("formatLabel"))}</h2>
        <div class="format-picker" role="radiogroup" aria-label="${escapeHtml(t("formatLabel"))}">
          <button type="button" class="format-btn ${state.selectedFormat === "3v3" ? "active" : ""}" data-command="format" data-format="3v3" ${state.busy ? "disabled" : ""}>3v3</button>
          <button type="button" class="format-btn ${state.selectedFormat === "6v6" ? "active" : ""}" data-command="format" data-format="6v6" ${state.busy ? "disabled" : ""}>6v6</button>
        </div>
      </div>
      ${modePanel}
      <div class="station-divider" aria-hidden="true"></div>
      <div class="join-section">
        <h3 class="compact-heading">${escapeHtml(t("joinRoom"))}</h3>
        <form class="join-form" data-command="join-form">
          <input
            name="code"
            type="text"
            maxlength="6"
            placeholder="${escapeHtml(t("joinPlaceholder"))}"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
            aria-label="${escapeHtml(t("joinPlaceholder"))}"
            ${state.busy ? "disabled" : ""}
          >
          <button type="submit" class="btn btn-secondary" ${state.busy ? "disabled" : ""}>${escapeHtml(t("join"))}</button>
        </form>
      </div>
    </section>

    ${renderMatchHistoryPanel(state, t)}`;

  return shell(state, t, content, { title: t("appTitle") });
}

function renderRoom(state: AppState, t: Translator): string {
  const room = state.room;
  if (!room) return renderHome(state, t);

  const isPlayingFinalRound = room.status === "finished" && state.playback !== null;
  const isBattleView = room.status === "battle" || isPlayingFinalRound;

  const content =
    room.status === "open"
      ? renderLobby(state, room, t)
      : isBattleView
        ? renderBattle(state, room, t)
        : renderFinished(state, room, t);

  const phaseLabel = room.status === "open" ? t("lobby") : t("battle");
  const spectatorSuffix =
    room.spectatorCount > 0 ? ` · ${t("spectatorsWatching", { count: room.spectatorCount })}` : "";

  return shell(state, t, content, {
    title: `#${room.code}`,
    subtitle: `${phaseLabel} · ${room.format}${spectatorSuffix}`,
    connection: true,
    compact: isBattleView,
  });
}

function renderLobby(state: AppState, room: ArenaRoomDto, t: Translator): string {
  const myId = myTelegramId(state);
  const isSpectator = !room.participants.some((participant) => participant.telegramId === myId);
  const isTournament = room.tournamentId !== null;
  const me = isSpectator
    ? (room.participants[0] ?? null)
    : (room.participants.find((participant) => participant.telegramId === myId) ?? null);
  const rival = isSpectator
    ? (room.participants[1] ?? null)
    : (room.participants.find((participant) => participant.telegramId !== myId) ?? null);
  const hint = isTournament
    ? t("tournamentLockedHint")
    : room.participants.length < 2
      ? t("waitingRival")
      : t("waitingPicks");

  const headerCard = isTournament
    ? `<section class="rpg-box code-card">
          <div class="code-strip">
            <div>
              <div class="room-code">${escapeHtml(room.code)}</div>
              <p class="code-meta">${escapeHtml(t("tournamentBadge"))} · ${escapeHtml(room.format)}${isSpectator ? ` · ${escapeHtml(t("spectatorBadge"))}` : ""}</p>
            </div>
          </div>
        </section>`
    : room.mode === "cpu"
      ? `<section class="rpg-box code-card is-cpu">
          <p class="code-meta">${uiIcon("cpu", "tiny-icon")} ${escapeHtml(t("practiceCpuBadge"))} · ${escapeHtml(room.format)}</p>
        </section>`
      : `<section class="rpg-box code-card">
          <div class="code-strip">
            <div>
              <div class="room-code">${escapeHtml(room.code)}</div>
              <p class="code-meta">${escapeHtml(t("roomCode"))} · ${escapeHtml(room.format)}${isSpectator ? ` · ${escapeHtml(t("spectatorBadge"))}` : ""}</p>
            </div>
            <div class="code-actions">
              <button type="button" class="btn btn-small btn-ghost" data-command="copy-code">${uiIcon(state.copiedCode ? "check" : "copy", "btn-icon")} ${escapeHtml(state.copiedCode ? t("copied") : t("copyCode"))}</button>
              <button type="button" class="btn btn-small btn-primary" data-command="share">${uiIcon("share", "btn-icon")} ${escapeHtml(t("shareInvite"))}</button>
            </div>
          </div>
        </section>`;

  return `${headerCard}

    <section class="duel-slots">
      ${me ? renderParticipantSlot(me, !isSpectator, t) : ""}
      <div class="vs-medallion" aria-hidden="true">VS</div>
      ${
        rival
          ? renderParticipantSlot(rival, false, t)
          : `<article class="slot empty">
              <span class="slot-role">${escapeHtml(t("rival"))}</span>
              <p>${escapeHtml(t("waitingRival"))}</p>
              ${
                !isSpectator && !isTournament && room.mode === "pvp"
                  ? `<button type="button" class="btn btn-small btn-cpu" data-command="switch-to-cpu" ${state.busy ? "disabled" : ""}>${uiIcon("cpu", "btn-icon")} ${escapeHtml(t("practiceCpu"))}</button>`
                  : ""
              }
            </article>`
      }
    </section>

    ${!isSpectator && !isTournament && state.profile ? renderPartyPicker(state, room, state.profile, t) : ""}

    <p class="muted center">${escapeHtml(hint)}</p>

    <div class="footer-actions">
      ${
        isSpectator
          ? `<button type="button" class="btn btn-ghost btn-block" data-command="leave-spectate" ${state.busy ? "disabled" : ""}>${escapeHtml(t("leaveSpectate"))}</button>`
          : `<button type="button" class="btn btn-ghost btn-block" data-command="leave" ${state.busy ? "disabled" : ""}>${escapeHtml(t("leaveRoom"))}</button>`
      }
    </div>
    ${!isSpectator && state.confirmLeave ? renderConfirm(t("leaveConfirm"), "leave-confirm", "leave-cancel", t("leave"), t("cancel"), state.busy) : ""}`;
}

function renderParticipantSlot(
  participant: ArenaParticipantDto,
  isMe: boolean,
  t: Translator,
): string {
  const team = participant.team;
  const role = isMe ? t("you") : t("rival");
  const status = participant.hasPicked ? `${t("ready")} (${team.length})` : "...";

  return `<article class="slot ${isMe ? "is-me" : ""}">
    <div class="slot-head">
      <span class="slot-role">${escapeHtml(role)}</span>
      <span class="slot-status ${participant.hasPicked ? "ready" : ""}">${escapeHtml(status)}</span>
    </div>
    <div class="slot-name">@${escapeHtml(participant.username)}</div>
    ${
      team.length > 0
        ? `<div class="slot-team">${team
            .map((mon) => spriteImg(mon.spriteUrl, mon.name, "slot-mini-sprite"))
            .join("")}</div>`
        : `<div class="slot-placeholder" aria-hidden="true">${uiIcon("pokeball", "slot-ball")}</div>`
    }
  </article>`;
}

function renderPartyPicker(
  state: AppState,
  room: ArenaRoomDto,
  profile: SerializedProfile,
  t: Translator,
): string {
  const maxTeam = room.format === "6v6" ? 6 : 3;
  const maxSelectable = Math.min(maxTeam, profile.party.length);
  const myId = profile.user.telegramId;
  const me = room.participants.find((participant) => participant.telegramId === myId) ?? null;
  const selectedIds = state.draftTeamIds.length > 0 ? state.draftTeamIds : (me?.pokemonIds ?? []);

  const cards = profile.party.map((pokemon) => {
    const order = pokemon.id !== null ? selectedIds.indexOf(pokemon.id) : -1;
    return renderPartyCard(pokemon, order, state, t);
  });

  const canConfirm = selectedIds.length >= 1 && selectedIds.length <= maxTeam && !state.busy;
  const presetChips = state.presets
    .map((preset) => {
      if (preset.id === null) return "";
      return `<button type="button" class="btn btn-secondary" data-command="apply-preset" data-preset-id="${preset.id}" ${state.busy ? "disabled" : ""}>${escapeHtml(preset.name)} (${preset.format})</button>`;
    })
    .join("");
  const canSavePreset = selectedIds.length >= 1 && state.presets.length < 3 && !state.busy;
  const presetsBar =
    presetChips || canSavePreset
      ? `<div class="preset-bar">
          <span class="muted">${escapeHtml(t("presetsLabel"))}:</span>
          <div class="btn-row">
            ${presetChips}
            ${canSavePreset ? `<button type="button" class="btn btn-secondary" data-command="save-preset">${escapeHtml(t("presetSaveBtn"))}</button>` : ""}
          </div>
        </div>`
      : "";

  return `<section class="rpg-box">
    <h2>${escapeHtml(t("pickTeam", { max: maxSelectable }))}</h2>
    <p class="muted">${escapeHtml(t("pickTeamHint"))}</p>
    ${presetsBar}
    <div class="party-grid">${cards.join("")}</div>
    <div class="team-confirm-bar">
      <button type="button" class="btn btn-primary btn-block" data-command="confirm-team" ${canConfirm ? "" : "disabled"}>
        ${escapeHtml(t("confirmTeam", { count: selectedIds.length, max: maxSelectable }))}
      </button>
    </div>
  </section>`;
}

function renderPartyCard(
  pokemon: SerializedPokemon,
  selectionOrder: number,
  state: AppState,
  t: Translator,
): string {
  if (pokemon.id === null) return "";

  const name = pokemon.nickname ?? pokemon.name;
  const source = pokemon.isShiny ? pokemon.sprites.frontShiny : pokemon.sprites.frontDefault;
  const level = Math.min(100, 20 + pokemon.timesCaught * 5);
  const isSelected = selectionOrder !== -1;
  const badgeText = selectionOrder === 0 ? `1 · ${t("leadBadge")}` : `#${selectionOrder + 1}`;
  const accent = typeHexColor(pokemon.types[0]);

  return `<button
      type="button"
      class="party-card ${isSelected ? "selected" : ""}"
      style="--card-accent: ${accent}"
      data-command="toggle-pick"
      data-pokemon-id="${pokemon.id}"
      ${state.busy ? "disabled" : ""}
      aria-pressed="${isSelected}"
      title="${escapeHtml(name)}"
    >
      <div class="party-card-stage">
        ${spriteImg(source, name, "party-sprite")}
      </div>
      <span class="party-name">${pokemon.isShiny ? "&#10022; " : ""}${escapeHtml(name)}</span>
      <span class="party-level">Lv.${level}</span>
      <span class="party-types">${typeChips(pokemon.types)}</span>
      ${isSelected ? `<span class="party-check">${escapeHtml(badgeText)}</span>` : ""}
    </button>`;
}

function resolveDisplayPokemon(
  trainer: ArenaBattleTrainerDto,
  override: TrainerDisplayOverride | null,
): {
  pokemon: BattlePokemonStats;
  activeIndex: number;
  currentHp: number;
  maxHp: number;
  status: StatusCondition | null;
  faintedIndices: Set<number>;
} {
  if (!override) {
    const fainted = new Set<number>();
    trainer.team.forEach((mon, idx) => {
      if (mon.currentHp <= 0) fainted.add(idx);
    });
    return {
      pokemon: trainer.pokemon,
      activeIndex: trainer.activeIndex,
      currentHp: trainer.pokemon.currentHp,
      maxHp: trainer.pokemon.maxHp,
      status: trainer.pokemon.status,
      faintedIndices: fainted,
    };
  }

  const activeMon = trainer.team[override.activeIndex] ?? trainer.pokemon;
  return {
    pokemon: activeMon,
    activeIndex: override.activeIndex,
    currentHp: override.currentHp,
    maxHp: override.maxHp,
    status: override.status,
    faintedIndices: new Set(override.faintedIndices),
  };
}

function spriteAnimationClass(
  side: BattleSide,
  vfx: StageVfxCue | null,
  isFainted: boolean,
): string {
  if (vfx) {
    if (vfx.kind === "lunge" && vfx.side === side) return `anim-lunge-${side}`;
    if (vfx.kind === "crit" && vfx.side === side) return "anim-hit anim-crit";
    if (vfx.kind === "hit" && vfx.side === side) return "anim-hit";
    if (vfx.kind === "switch" && vfx.side === side) return "anim-sendout";
    if (vfx.kind === "faint" && vfx.side === side) return "anim-faint";
    if (vfx.kind === "miss" && vfx.side === side) return "anim-dodge";
  }
  if (isFainted) return "is-fainted";
  return `idle-float-${side}`;
}

function renderHudPlate(
  trainer: ArenaBattleTrainerDto,
  side: BattleSide,
  override: TrainerDisplayOverride | null,
  prevHpPct: number | undefined,
  hazards: SideHazards | null,
  t: Translator,
): string {
  const display = resolveDisplayPokemon(trainer, override);
  const { pokemon, currentHp, maxHp, status, activeIndex, faintedIndices } = display;
  const percent = maxHp > 0 ? Math.max(0, Math.min(100, Math.round((currentHp / maxHp) * 100))) : 0;
  const startPercent = prevHpPct !== undefined ? prevHpPct : percent;
  const hpState = percent <= 25 ? "low" : percent <= 50 ? "mid" : "high";

  const pokeballs = trainer.team
    .map((_, idx) => {
      const ballState = faintedIndices.has(idx)
        ? "fainted"
        : idx === activeIndex
          ? "active"
          : "alive";
      return pokeballIcon(ballState);
    })
    .join("");

  const statusPill = status
    ? `<span class="status-pill ${STATUS_BADGE[status].cls}">${STATUS_BADGE[status].label}</span>`
    : "";
  const confusionPill =
    (pokemon.confusionTurns ?? 0) > 0 ? `<span class="status-pill status-cnf">CNF</span>` : "";

  const hazardPills: string[] = [];
  if (hazards?.stealthRock) {
    hazardPills.push(`<span class="hazard-chip">${escapeHtml(t("hazardStealthRock"))}</span>`);
  }
  if (hazards && hazards.spikes > 0) {
    hazardPills.push(
      `<span class="hazard-chip">${escapeHtml(t("hazardSpikes", { layers: hazards.spikes }))}</span>`,
    );
  }

  const stagePills = (Object.keys(STAGE_LABELS) as StatStageKey[])
    .filter((key) => pokemon.stages[key] !== 0)
    .map((key) => {
      const val = pokemon.stages[key];
      const sign = val > 0 ? `+${val}` : String(val);
      return `<span class="stage-chip ${val > 0 ? "stage-up" : "stage-down"}">${sign}${STAGE_LABELS[key]}</span>`;
    })
    .join("");

  const hpText = side === "mine" ? `${currentHp}/${maxHp}` : `${percent}%`;
  const activeTags = `${statusPill}${confusionPill}${hazardPills.join("")}${stagePills}`;

  return `<article
    class="hud-plate is-${side}"
    data-command="inspect-stats"
    data-side="${side}"
    role="button"
    tabindex="0"
    aria-label="${escapeHtml(`${pokemon.name} — ${t("inspectStats")}`)}"
  >
    <div class="hud-top">
      <div class="hud-identity">
        <strong class="hud-name">${pokemon.isShiny ? "&#10022;" : ""}${escapeHtml(pokemon.name)}</strong>
        <span class="hud-lv">Lv${pokemon.level}</span>
      </div>
      <span class="hud-info-btn" aria-hidden="true">${uiIcon("info", "tiny-icon")}</span>
    </div>
    <div class="hud-sub">
      <span class="hud-trainer">@${escapeHtml(trainer.name)}</span>
      <span class="hud-balls" aria-hidden="true">${pokeballs}</span>
    </div>
    <div class="hp-bar-shell">
      <span class="hp-tag">${escapeHtml(t("hp"))}</span>
      <div class="hp-track">
        <div class="hp-trail" style="width: ${startPercent}%" data-target-width="${percent}"></div>
        <div class="hp-fill ${hpState}" style="width: ${startPercent}%" data-target-width="${percent}"></div>
      </div>
      <span class="hp-numbers">${hpText}</span>
    </div>
    ${activeTags ? `<div class="hud-tags">${activeTags}</div>` : ""}
  </article>`;
}

function renderWeatherPill(weather: BattleWeather | null | undefined, t: Translator): string {
  if (!weather) return "";
  const label =
    weather.type === "sun"
      ? t("weatherSun")
      : weather.type === "rain"
        ? t("weatherRain")
        : weather.type === "sand"
          ? t("weatherSand")
          : t("weatherSnow");
  return `<div class="weather-pill is-${weather.type}">${escapeHtml(label)} · ${weather.turnsLeft}t</div>`;
}

function renderStatsPopover(
  trainer: ArenaBattleTrainerDto,
  side: BattleSide,
  t: Translator,
): string {
  const mon = trainer.pokemon;
  const itemText =
    mon.heldItem && !mon.heldItemConsumed
      ? ` · ${t("itemLabel")}: ${getHeldItemName(mon.heldItem)}`
      : "";
  return `<div class="stats-popover side-${side}" role="dialog" aria-label="${escapeHtml(mon.name)}">
    <div class="popover-head">
      <div>
        <strong>${escapeHtml(mon.name)}</strong>
        <span class="popover-ability">${escapeHtml(t("abilityLabel"))}: ${escapeHtml(mon.ability)}${escapeHtml(itemText)}</span>
      </div>
      <button type="button" class="popover-close" data-command="inspect-stats" data-side="${side}" aria-label="${escapeHtml(t("closeLog"))}">${uiIcon("close", "tiny-icon")}</button>
    </div>
    <div class="popover-types">${typeChips(mon.types)}</div>
    <dl class="popover-stats">
      <div><dt>${escapeHtml(t("statAtk"))}</dt><dd>${mon.attack}</dd></div>
      <div><dt>${escapeHtml(t("statDef"))}</dt><dd>${mon.defense}</dd></div>
      <div><dt>${escapeHtml(t("statSpa"))}</dt><dd>${mon.specialAttack}</dd></div>
      <div><dt>${escapeHtml(t("statSpd"))}</dt><dd>${mon.specialDefense}</dd></div>
      <div><dt>${escapeHtml(t("statSpe"))}</dt><dd>${mon.speed}</dd></div>
    </dl>
  </div>`;
}

function renderBattle(state: AppState, room: ArenaRoomDto, t: Translator): string {
  const battle = room.battle;
  if (!battle) return renderLobby(state, room, t);

  const myId = myTelegramId(state);
  const isSpectator = !room.participants.some((participant) => participant.telegramId === myId);
  const { mine, rival } = trainersFor(battle.trainerA, battle.trainerB, myId);
  const turn = room.turn;
  const deadline = turn?.deadline ?? null;

  const isPlaying = state.playback !== null;
  const step = state.playback?.step ?? null;
  const vfx = step?.vfx ?? null;

  const mineDisplay = resolveDisplayPokemon(mine, step?.mine ?? null);
  const rivalDisplay = resolveDisplayPokemon(rival, step?.rival ?? null);

  const isSwitchPhase = turn?.phase === "switch";
  const iMustSwitch = Boolean(
    !isSpectator && myId && turn?.requiredSwitchTelegramIds.includes(myId),
  );
  const iAlreadySubmitted = Boolean(
    !isSpectator && myId && turn?.pendingReadyTelegramIds.includes(myId),
  );

  let dialogueText = t("whatWillDo", { pokemon: mineDisplay.pokemon.name });
  if (step) {
    dialogueText = step.caption;
  } else if (isSpectator) {
    dialogueText = t("spectatorBadge");
  } else if (isSwitchPhase) {
    dialogueText = iMustSwitch ? t("mustSwitch") : t("rivalSwitching");
  } else if (iAlreadySubmitted) {
    dialogueText = t("actionLocked");
  }

  const movesDisabled = state.busy || isPlaying || isSwitchPhase || iAlreadySubmitted;
  const switchDisabled =
    state.busy || isPlaying || iAlreadySubmitted || (isSwitchPhase && !iMustSwitch);
  const activeTab = iMustSwitch ? "switch" : state.battleTab;

  const mineSpriteClass = spriteAnimationClass("mine", vfx, mineDisplay.currentHp <= 0);
  const rivalSpriteClass = spriteAnimationClass("rival", vfx, rivalDisplay.currentHp <= 0);

  const inspectTrainer =
    state.statsInspectSide === "mine" ? mine : state.statsInspectSide === "rival" ? rival : null;

  const stageCommand = isPlaying ? 'data-command="skip-playback"' : "";

  const commandDeck = isSpectator
    ? `<div class="spectator-bar">
        <span class="spectator-pill">${uiIcon("eye", "tiny-icon")} ${escapeHtml(t("spectatorBadge"))}</span>
        <button type="button" class="btn btn-small btn-ghost" data-command="leave-spectate" ${state.busy ? "disabled" : ""}>${escapeHtml(t("leaveSpectate"))}</button>
      </div>
      <form class="rpg-box reaction-form" data-reaction-form>
        <div class="reaction-quick-row">
          ${["🔥", "👏", "😱", "💀"].map((emoji) => `<button type="button" class="btn btn-small btn-secondary reaction-quick-btn" data-command="quick-reaction" data-emoji="${emoji}">${emoji}</button>`).join("")}
        </div>
        <div class="reaction-input-row">
          <input type="text" name="reaction" maxlength="60" placeholder="${escapeHtml(t("reactionPlaceholder"))}" autocomplete="off" />
          <button type="submit" class="btn btn-small btn-primary">${escapeHtml(t("reactionSend"))}</button>
        </div>
      </form>
      <section class="rpg-box log-card">
        <h2>${escapeHtml(t("battleLog"))}</h2>
        ${renderLog(room, t)}
      </section>`
    : renderCommandDeck(
        mine,
        rival,
        activeTab,
        movesDisabled,
        switchDisabled,
        isSwitchPhase && iMustSwitch,
        t,
      );

  const mineIsTrainerA = mine.telegramId === battle.trainerA.telegramId;
  const mineHazards = battle.hazards
    ? mineIsTrainerA
      ? battle.hazards.trainerA
      : battle.hazards.trainerB
    : null;
  const rivalHazards = battle.hazards
    ? mineIsTrainerA
      ? battle.hazards.trainerB
      : battle.hazards.trainerA
    : null;
  const weatherClass = battle.weather ? `weather-${battle.weather.type}` : "";

  return `<section class="battle-topbar">
      <div class="battle-round-pill">
        <span class="pixel-label">${escapeHtml(t("turn"))} ${battle.turnCount}</span>
        ${
          deadline
            ? `<span class="countdown" data-countdown="${escapeHtml(deadline)}" title="${escapeHtml(t("timeLeft"))}">--:--</span>`
            : ""
        }
      </div>
      <div class="battle-top-actions">
        <button type="button" class="mini-hud-btn ${state.reactionsHidden ? "" : "is-active"}" data-command="toggle-reactions">
          ${escapeHtml(state.reactionsHidden ? t("reactionsShow") : t("reactionsHide"))}
        </button>
        <button type="button" class="mini-hud-btn ${state.logOpen ? "is-active" : ""}" data-command="toggle-log">
          ${uiIcon("log", "tiny-icon")} ${escapeHtml(t("logToggle"))}
        </button>
        ${
          !isSpectator
            ? `<button type="button" class="mini-hud-btn is-danger" data-command="leave" ${state.busy ? "disabled" : ""} title="${escapeHtml(t("forfeit"))}" aria-label="${escapeHtml(t("forfeit"))}">${uiIcon("flag", "tiny-icon")}</button>`
            : ""
        }
      </div>
    </section>

    <section class="battle-stage ${weatherClass} ${step?.shakeStage ? "stage-shake" : ""} ${isPlaying ? "is-playing" : ""}" ${stageCommand}>
      <div class="stage-sky" aria-hidden="true"></div>
      <div class="stage-beams" aria-hidden="true"></div>
      <div class="stage-horizon" aria-hidden="true"></div>
      <div class="stage-ground" aria-hidden="true"></div>
      ${renderWeatherPill(battle.weather, t)}

      ${renderHudPlate(rival, "rival", step?.rival ?? null, step?.rivalPrevHpPct, rivalHazards, t)}

      <div class="stage-fighter is-rival">
        <div class="battle-pad is-rival" aria-hidden="true"></div>
        <div class="fighter-sprite-wrap ${rivalSpriteClass}">
          ${spriteImg(rivalDisplay.pokemon.spriteUrl, rivalDisplay.pokemon.name, "stage-sprite is-rival")}
        </div>
      </div>

      <div class="stage-fighter is-mine">
        <div class="battle-pad is-mine" aria-hidden="true"></div>
        <div class="fighter-sprite-wrap ${mineSpriteClass}">
          ${spriteImg(mineDisplay.pokemon.spriteUrl, mineDisplay.pokemon.name, "stage-sprite is-mine")}
        </div>
      </div>

      ${renderHudPlate(mine, "mine", step?.mine ?? null, step?.minePrevHpPct, mineHazards, t)}

      <div class="vfx-layer">${renderStageVfx(vfx)}</div>
      ${
        !state.reactionsHidden && state.reactions.length > 0
          ? `<div class="reaction-layer" aria-live="polite">${state.reactions
              .map(
                (reaction) =>
                  `<div class="reaction-bubble"><span class="reaction-author">@${escapeHtml(reaction.senderUsername)}</span> <span class="reaction-text">${escapeHtml(reaction.message)}</span></div>`,
              )
              .join("")}</div>`
          : ""
      }
      ${inspectTrainer && state.statsInspectSide ? renderStatsPopover(inspectTrainer, state.statsInspectSide, t) : ""}
    </section>

    <button type="button" class="rpg-textbox ${isPlaying ? "is-skippable" : ""}" ${isPlaying ? 'data-command="skip-playback"' : "disabled"}>
      <span class="rpg-textbox-text">${escapeHtml(dialogueText)}</span>
      <span class="rpg-textbox-meta">
        ${isPlaying ? `<span class="skip-hint">${escapeHtml(t("tapToSkip"))}</span>` : ""}
        <span class="rpg-caret" aria-hidden="true">&#9660;</span>
      </span>
    </button>

    ${!isSpectator && state.confirmLeave ? renderConfirm(t("forfeitConfirm"), "leave-confirm", "leave-cancel", t("forfeit"), t("cancel"), state.busy) : ""}

    ${commandDeck}

    ${state.logOpen && !isSpectator ? renderLogDrawer(room, t) : ""}`;
}

function renderCommandDeck(
  mine: ArenaBattleTrainerDto,
  rival: ArenaBattleTrainerDto,
  activeTab: "fight" | "switch",
  movesDisabled: boolean,
  switchDisabled: boolean,
  forcedSwitch: boolean,
  t: Translator,
): string {
  const lockedId =
    isChoiceItem(mine.pokemon.heldItem) && !mine.pokemon.heldItemConsumed
      ? (mine.pokemon.lockedMoveId ?? null)
      : null;
  const moveButtons = mine.pokemon.moves
    .map((move, idx) =>
      renderMoveButton(
        move,
        idx,
        rival.pokemon,
        movesDisabled || (lockedId !== null && move.id !== lockedId),
        t,
      ),
    )
    .join("");

  const healthyBenchCount = mine.team.filter(
    (mon, idx) => idx !== mine.activeIndex && mon.currentHp > 0,
  ).length;

  return `<section class="command-deck ${forcedSwitch ? "is-forced-switch" : ""}">
    <div class="deck-tabs" role="tablist">
      <button
        type="button"
        role="tab"
        class="deck-tab is-fight ${activeTab === "fight" ? "active" : ""}"
        data-command="battle-tab"
        data-tab="fight"
        aria-selected="${activeTab === "fight"}"
        ${forcedSwitch ? "disabled" : ""}
      >${uiIcon("sword", "btn-icon")} ${escapeHtml(t("tabFight"))}</button>
      <button
        type="button"
        role="tab"
        class="deck-tab is-switch ${activeTab === "switch" ? "active" : ""}"
        data-command="battle-tab"
        data-tab="switch"
        aria-selected="${activeTab === "switch"}"
      >${uiIcon("switch", "btn-icon")} ${escapeHtml(t("tabSwitch"))} <span class="tab-count">${healthyBenchCount}</span></button>
    </div>
    <div class="deck-body">
      ${
        activeTab === "fight"
          ? `<div class="moves-grid" aria-label="${escapeHtml(t("movesHeading"))}">${moveButtons}</div>`
          : renderBenchSwitcher(mine, switchDisabled, t)
      }
    </div>
  </section>`;
}

function renderMoveButton(
  move: BattleMove,
  index: number,
  rivalActive: BattlePokemonStats,
  disabled: boolean,
  t: Translator,
): string {
  const typeColor = typeHexColor(move.type);
  let effBadge = "";
  if (move.category !== "status") {
    const mult = getTypeEffectiveness(move.type, rivalActive.types);
    if (mult >= 2) effBadge = `<span class="eff-badge eff-super">${mult}x</span>`;
    else if (mult === 0) effBadge = `<span class="eff-badge eff-zero">0x</span>`;
    else if (mult < 1) effBadge = `<span class="eff-badge eff-resist">${mult}x</span>`;
  }

  const powerMeta = move.category === "status" ? "—" : `${t("powerShort")} ${move.power}`;
  const isOutOfPp = move.pp <= 0;

  return `<button
      type="button"
      class="move-card"
      style="--move-accent: ${typeColor}"
      data-move-index="${index}"
      ${disabled || isOutOfPp ? "disabled" : ""}
    >
      <div class="move-top">
        <span class="move-name">${escapeHtml(move.name)}</span>
        ${effBadge}
      </div>
      <div class="move-bottom">
        <span class="move-type-group">
          <span class="type" data-type="${escapeHtml(move.type)}">${escapeHtml(move.type)}</span>
          ${moveCategoryIcon(move.category)}
        </span>
        <span class="move-meta">${escapeHtml(powerMeta)} · ${move.pp}/${move.maxPp}</span>
      </div>
    </button>`;
}

function renderBenchSwitcher(
  mine: ArenaBattleTrainerDto,
  disabled: boolean,
  t: Translator,
): string {
  const bench = mine.team
    .map((mon, idx) => ({ mon, idx }))
    .filter(({ idx }) => idx !== mine.activeIndex);

  if (bench.length === 0) {
    return `<p class="muted center">${escapeHtml(t("noBenchAvailable"))}</p>`;
  }

  const hasHealthy = bench.some(({ mon }) => mon.currentHp > 0);
  if (!hasHealthy) {
    return `<p class="muted center">${escapeHtml(t("noBenchAvailable"))}</p>`;
  }

  const items = bench
    .map(({ mon, idx }) => {
      const fainted = mon.currentHp <= 0;
      const hpPct = mon.maxHp > 0 ? Math.round((mon.currentHp / mon.maxHp) * 100) : 0;
      const hpState = hpPct <= 25 ? "low" : hpPct <= 50 ? "mid" : "high";
      const statusBadge = mon.status
        ? `<span class="status-pill ${STATUS_BADGE[mon.status].cls}">${STATUS_BADGE[mon.status].label}</span>`
        : "";
      return `<button
        type="button"
        class="bench-btn ${fainted ? "fainted" : ""}"
        data-switch-index="${idx}"
        ${disabled || fainted ? "disabled" : ""}
      >
        ${spriteImg(mon.spriteUrl, mon.name, "bench-sprite")}
        <div class="bench-info">
          <div class="bench-row">
            <strong>${escapeHtml(mon.name)}</strong>
            <span class="bench-lv">Lv${mon.level}</span>
          </div>
          <div class="bench-hp-row">
            <div class="mini-hp-track"><div class="mini-hp-fill ${hpState}" style="width: ${hpPct}%"></div></div>
            <span>${hpPct}%</span>
            ${statusBadge}
          </div>
        </div>
      </button>`;
    })
    .join("");

  return `<div class="bench-grid">${items}</div>`;
}

function renderLogDrawer(room: ArenaRoomDto, t: Translator): string {
  return `<div class="log-backdrop" data-command="toggle-log"></div>
  <aside class="log-drawer rpg-box" role="dialog" aria-label="${escapeHtml(t("battleLog"))}">
    <div class="log-drawer-head">
      <h2>${uiIcon("log", "btn-icon")} ${escapeHtml(t("battleLog"))}</h2>
      <button type="button" class="btn btn-small btn-ghost" data-command="toggle-log">${uiIcon("close", "tiny-icon")} ${escapeHtml(t("closeLog"))}</button>
    </div>
    ${renderLog(room, t)}
  </aside>`;
}

export function formatLogEntryText(entry: ArenaLogDto, t: Translator): string {
  if (entry.event) return formatBattleEventCaption(entry.event, t);
  if (entry.eventKey === "battle_started" && entry.params) {
    return t("logBattleStarted", entry.params);
  }
  if (entry.eventKey === "abandoned_win" && entry.params) {
    return t("logAbandonedWin", entry.params);
  }
  if (entry.eventKey === "abandoned_draw") {
    return t("logAbandonedDraw");
  }
  if (entry.eventKey === "timeout_auto" && entry.params) {
    return t("logTimeoutAuto", entry.params);
  }
  return stripBattleMarkdown(entry.message);
}

function renderLog(room: ArenaRoomDto, t: Translator): string {
  if (room.log.length === 0) {
    return `<p class="muted">${escapeHtml(t("noLog"))}</p>`;
  }

  const entries = room.log
    .slice(-24)
    .map(
      (entry) => `<li class="log-entry ${escapeHtml(entry.action)}">
        <span class="log-icon" aria-hidden="true">${LOG_ICONS[entry.action] ?? "&#9679;"}</span>
        <span class="log-text">${escapeHtml(formatLogEntryText(entry, t))}</span>
      </li>`,
    )
    .join("");

  return `<ol class="battle-log">${entries}</ol>`;
}

function renderVictoryRewards(reward: BattleRewardGrant | null, t: Translator): string {
  if (!reward) return "";

  if (!reward.granted) {
    if (reward.skipReason === "daily_cap") {
      return `<div class="reward-note">${escapeHtml(t("rewardSkippedCap", { count: reward.dailyCount, cap: reward.dailyCap }))}</div>`;
    }
    if (reward.skipReason === "early_forfeit") {
      return `<div class="reward-note">${escapeHtml(t("rewardSkippedForfeit"))}</div>`;
    }
    if (reward.skipReason === "pair_cooldown") {
      return `<div class="reward-note">${escapeHtml(t("rewardSkippedCooldown"))}</div>`;
    }
    return "";
  }

  const chips: string[] = [];
  if (reward.balls.pokeballs > 0) {
    chips.push(
      `<span class="reward-chip is-pokeball"><span class="ball-dot"></span>+${reward.balls.pokeballs} ${escapeHtml(t("rewardPokeball"))}</span>`,
    );
  }
  if (reward.balls.greatballs > 0) {
    chips.push(
      `<span class="reward-chip is-greatball"><span class="ball-dot"></span>+${reward.balls.greatballs} ${escapeHtml(t("rewardGreatball"))}</span>`,
    );
  }
  if (reward.balls.ultraballs > 0) {
    chips.push(
      `<span class="reward-chip is-ultraball"><span class="ball-dot"></span>+${reward.balls.ultraballs} ${escapeHtml(t("rewardUltraball"))}</span>`,
    );
  }
  if (reward.balls.masterballs > 0) {
    chips.push(
      `<span class="reward-chip is-masterball"><span class="ball-dot"></span>+${reward.balls.masterballs} ${escapeHtml(t("rewardMasterball"))}</span>`,
    );
  }
  if (reward.mvpCatchBoost > 0 && reward.mvpPokemonName) {
    chips.push(
      `<span class="reward-chip is-mvp">${uiIcon("sparkle", "tiny-icon")} ${escapeHtml(t("rewardMvpBoost", { boost: reward.mvpCatchBoost, pokemon: reward.mvpPokemonName }))}</span>`,
    );
  }

  const milestone = reward.milestoneWins
    ? `<div class="reward-milestone">${uiIcon("trophy", "tiny-icon")} ${escapeHtml(t("rewardMilestone", { wins: reward.milestoneWins }))}</div>`
    : "";

  return `<div class="reward-box">
    <div class="reward-head">
      <span class="pixel-label">${escapeHtml(t("rewardsTitle"))}</span>
      <span class="reward-daily">${escapeHtml(t("rewardDailyProgress", { count: reward.dailyCount, cap: reward.dailyCap }))}</span>
    </div>
    ${milestone}
    <div class="reward-chips">${chips.join("")}</div>
  </div>`;
}

function renderFinished(state: AppState, room: ArenaRoomDto, t: Translator): string {
  const myId = myTelegramId(state);
  const isSpectator = !room.participants.some((participant) => participant.telegramId === myId);
  const winnerId = room.result?.winnerTelegramId ?? null;
  const outcome =
    winnerId === null ? "draw" : isSpectator ? "victory" : winnerId === myId ? "victory" : "defeat";
  const iconName = outcome === "victory" ? "trophy" : outcome === "defeat" ? "skull" : "handshake";
  const reasonKey = room.result ? REASON_KEYS[room.result.reason] : "reasonKnockout";
  const battle = room.battle;

  const winnerTrainer =
    battle && winnerId
      ? battle.trainerA.telegramId === winnerId
        ? battle.trainerA
        : battle.trainerB
      : null;

  const spotlightMon =
    winnerTrainer?.team.find((mon) => mon.currentHp > 0) ?? winnerTrainer?.pokemon ?? null;
  const aliveCount = winnerTrainer
    ? winnerTrainer.team.filter((mon) => mon.currentHp > 0).length
    : 0;

  const confetti =
    outcome === "victory"
      ? `<div class="confetti-burst" aria-hidden="true">${"<span></span>".repeat(12)}</div>`
      : "";

  const spotlight =
    spotlightMon && winnerTrainer
      ? `<div class="winner-spotlight">
          <div class="battle-pad is-spotlight" aria-hidden="true"></div>
          ${spriteImg(spotlightMon.spriteUrl, spotlightMon.name, "spotlight-sprite")}
          <div class="spotlight-caption">
            <strong>@${escapeHtml(winnerTrainer.name)}</strong>
            <span>${escapeHtml(spotlightMon.name)} · Lv.${spotlightMon.level}</span>
          </div>
        </div>`
      : "";

  const recap = battle
    ? `<dl class="recap-strip">
        <div><dt>${battle.turnCount}</dt><dd>${escapeHtml(t("turnsPlayed"))}</dd></div>
        ${winnerTrainer ? `<div><dt>${aliveCount}/${winnerTrainer.team.length}</dt><dd>${escapeHtml(t("remainingTeam"))}</dd></div>` : ""}
        <div><dt>${escapeHtml(room.format)}</dt><dd>${escapeHtml(t("formatLabel"))}</dd></div>
      </dl>`
    : "";

  const rewardsPanel =
    !isSpectator && winnerId !== null && winnerId === myId
      ? renderVictoryRewards(room.result?.reward ?? null, t)
      : "";

  const isTournament = room.tournamentId !== null;
  const rematchLabel = room.rematchCode ? t("rematchPending") : t("rematch");

  return `<section class="rpg-box result-card ${outcome}">
      ${confetti}
      <div class="result-icon" aria-hidden="true">${uiIcon(iconName, "result-svg")}</div>
      <h2>${escapeHtml(t(outcome))}</h2>
      <p class="muted">${escapeHtml(t(reasonKey))}</p>
      ${spotlight}
      ${rewardsPanel}
      ${recap}
      ${isTournament ? `<p class="muted center">${escapeHtml(t("tournamentFinishedHint"))}</p>` : ""}
    </section>
    <div class="footer-actions">
      ${!isSpectator && !isTournament && battle ? `<button type="button" class="btn btn-primary btn-block" data-command="rematch" ${state.busy ? "disabled" : ""}>${escapeHtml(rematchLabel)}</button>` : ""}
      ${!isSpectator && !isTournament ? `<button type="button" class="btn ${battle ? "btn-secondary" : "btn-primary"} btn-block" data-command="play-again" ${state.busy ? "disabled" : ""}>${escapeHtml(t("playAgain"))}</button>` : ""}
      <button type="button" class="btn btn-ghost btn-block" data-command="home">${escapeHtml(t("backHome"))}</button>
    </div>`;
}

function renderConfirm(
  message: string,
  confirmCommand: string,
  cancelCommand: string,
  confirmLabel: string,
  cancelLabel: string,
  busy: boolean,
): string {
  return `<div class="confirm rpg-box" role="alertdialog">
    <p>${escapeHtml(message)}</p>
    <div class="confirm-actions">
      <button type="button" class="btn btn-small btn-ghost" data-command="${cancelCommand}" ${busy ? "disabled" : ""}>${escapeHtml(cancelLabel)}</button>
      <button type="button" class="btn btn-small btn-danger" data-command="${confirmCommand}" ${busy ? "disabled" : ""}>${escapeHtml(confirmLabel)}</button>
    </div>
  </div>`;
}

function renderError(state: AppState, t: Translator): string {
  const retry = state.retryable
    ? `<button type="button" class="btn btn-primary btn-block" data-command="retry">${escapeHtml(t("retry"))}</button>`
    : "";

  return `<div class="app-shell"><main class="screen"><section class="rpg-box fatal">
    <div class="fatal-icon" aria-hidden="true">!</div>
    <h2>${escapeHtml(t("appTitle"))}</h2>
    <p>${escapeHtml(state.error ?? t("noticeError"))}</p>
    ${retry}
  </section></main></div>`;
}

function myTelegramId(state: AppState): string | null {
  return state.profile?.user.telegramId ?? null;
}

function trainersFor(
  trainerA: ArenaBattleTrainerDto,
  trainerB: ArenaBattleTrainerDto,
  myId: string | null,
): { mine: ArenaBattleTrainerDto; rival: ArenaBattleTrainerDto } {
  if (myId && trainerB.telegramId === myId) {
    return { mine: trainerB, rival: trainerA };
  }
  return { mine: trainerA, rival: trainerB };
}
