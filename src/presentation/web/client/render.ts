import { getTypeEffectiveness } from "../../../domain/battle/typeEffectiveness.js";
import type {
  BattleEvent,
  BattleMove,
  BattlePokemonStats,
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
import type { SerializedPokemon, SerializedProfile } from "../serialize.js";
import { escapeHtml, initialOf, spriteImg, stripBattleMarkdown, typeChips } from "./dom.js";
import type { Translator, TranslationKey } from "./i18n.js";
import type { AppState } from "./types.js";

const REASON_KEYS: Record<ArenaFinishReason, TranslationKey> = {
  knockout: "reasonKnockout",
  forfeit: "reasonForfeit",
  abandoned: "reasonAbandoned",
  turn_limit: "reasonTurnLimit",
};

const LOG_ICONS: Record<string, string> = {
  round: "&#9876;",
  switch: "&#128260;",
  timeout: "&#9203;",
  system: "&#128227;",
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
  return `<div class="app-shell"><main class="screen"><section class="card loading-card">
    <div class="spinner" aria-hidden="true"></div>
    <p>${escapeHtml(t("loading"))}</p>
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
  options: { title: string; subtitle?: string; connection?: boolean },
): string {
  const subtitle = options.subtitle
    ? `<p class="topbar-subtitle">${escapeHtml(options.subtitle)}</p>`
    : "";

  return `<div class="app-shell">
    ${state.busy ? '<div class="busy-bar" aria-hidden="true"></div>' : ""}
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">&#9889;</span>
        <div>
          <h1>${escapeHtml(options.title)}</h1>
          ${subtitle}
        </div>
      </div>
      ${options.connection ? connectionBadge(state, t) : ""}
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

function renderHome(state: AppState, t: Translator): string {
  const profile = state.profile;
  if (!profile) return renderLoading(t);

  const { user, party } = profile;
  const battles = user.wins + user.losses;
  const winRate = battles === 0 ? 0 : Math.round((user.wins / battles) * 100);
  const canCreate = party.length > 0 && !state.busy;
  const partyStrip =
    party.length > 0
      ? `<div class="party-strip">${party
          .map((pokemon) =>
            spriteImg(
              pokemon.isShiny ? pokemon.sprites.frontShiny : pokemon.sprites.frontDefault,
              pokemon.nickname ?? pokemon.name,
              "strip-sprite",
            ),
          )
          .join("")}</div>`
      : `<p class="warning">${escapeHtml(t("emptyParty"))}</p>`;

  const content = `<section class="card profile-card">
      <div class="profile-head">
        <div class="avatar">${escapeHtml(initialOf(user.username))}</div>
        <div class="profile-meta">
          <h2>@${escapeHtml(user.username)}</h2>
          <p>${escapeHtml(t("trainer"))}</p>
        </div>
      </div>
      <dl class="stat-grid">
        <div><dt>${user.wins}</dt><dd>${escapeHtml(t("wins"))}</dd></div>
        <div><dt>${user.losses}</dt><dd>${escapeHtml(t("losses"))}</dd></div>
        <div><dt>${winRate}%</dt><dd>${escapeHtml(t("winRate"))}</dd></div>
      </dl>
      ${partyStrip}
    </section>

    <section class="card">
      <h2>${escapeHtml(t("createRoom"))}</h2>
      <p class="muted">${escapeHtml(t("createHint"))}</p>
      <div class="format-picker" role="radiogroup" aria-label="${escapeHtml(t("formatLabel"))}">
        <button type="button" class="btn format-btn ${state.selectedFormat === "3v3" ? "active" : ""}" data-command="format" data-format="3v3" ${state.busy ? "disabled" : ""}>${escapeHtml(t("format3v3"))}</button>
        <button type="button" class="btn format-btn ${state.selectedFormat === "6v6" ? "active" : ""}" data-command="format" data-format="6v6" ${state.busy ? "disabled" : ""}>${escapeHtml(t("format6v6"))}</button>
      </div>
      ${
        state.quickMatchQueuedFormat
          ? `<div class="queue-box">
              <div class="spinner" aria-hidden="true"></div>
              <p>${escapeHtml(t("quickMatchSearching", { format: state.quickMatchQueuedFormat }))}</p>
              <button type="button" class="btn btn-ghost btn-block" data-command="cancel-quick-match" ${state.busy ? "disabled" : ""}>${escapeHtml(t("cancelSearch"))}</button>
            </div>`
          : `<div class="home-mode-actions">
              <button type="button" class="btn btn-primary btn-block" data-command="create" ${canCreate ? "" : "disabled"}>${escapeHtml(t("createRoom"))}</button>
              <button type="button" class="btn btn-secondary btn-block" data-command="quick-match" ${canCreate ? "" : "disabled"}>${escapeHtml(t("quickMatch"))}</button>
              <button type="button" class="btn btn-ghost btn-block" data-command="create-cpu" ${canCreate ? "" : "disabled"}>${escapeHtml(t("practiceCpu"))}</button>
            </div>`
      }
    </section>

    <section class="card">
      <h2>${escapeHtml(t("joinRoom"))}</h2>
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
        <button type="submit" class="btn btn-primary" ${state.busy ? "disabled" : ""}>${escapeHtml(t("join"))}</button>
      </form>
    </section>`;

  return shell(state, t, content, { title: t("appTitle") });
}

function renderRoom(state: AppState, t: Translator): string {
  const room = state.room;
  if (!room) return renderHome(state, t);

  const content =
    room.status === "open"
      ? renderLobby(state, room, t)
      : room.status === "battle"
        ? renderBattle(state, room, t)
        : renderFinished(state, room, t);

  const phaseLabel = room.status === "open" ? t("lobby") : t("battle");
  const spectatorSuffix =
    room.spectatorCount > 0 ? ` · ${t("spectatorsWatching", { count: room.spectatorCount })}` : "";
  return shell(state, t, content, {
    title: `#${room.code}`,
    subtitle: `${phaseLabel} · ${room.format}${spectatorSuffix}`,
    connection: true,
  });
}

function renderLobby(state: AppState, room: ArenaRoomDto, t: Translator): string {
  const myId = myTelegramId(state);
  const isSpectator = !room.participants.some((participant) => participant.telegramId === myId);
  const me = isSpectator
    ? (room.participants[0] ?? null)
    : (room.participants.find((participant) => participant.telegramId === myId) ?? null);
  const rival = isSpectator
    ? (room.participants[1] ?? null)
    : (room.participants.find((participant) => participant.telegramId !== myId) ?? null);
  const hint = room.participants.length < 2 ? t("waitingRival") : t("waitingPicks");

  const headerCard =
    room.mode === "cpu"
      ? `<section class="card code-card">
          <span class="eyebrow">${escapeHtml(t("practiceCpuBadge"))} · ${escapeHtml(room.format)}</span>
        </section>`
      : `<section class="card code-card">
          <span class="eyebrow">${escapeHtml(t("roomCode"))} · ${escapeHtml(room.format)}${isSpectator ? ` · ${escapeHtml(t("spectatorBadge"))}` : ""}</span>
          <div class="room-code">${escapeHtml(room.code)}</div>
          <div class="code-actions">
            <button type="button" class="btn btn-small btn-ghost" data-command="copy-code">${escapeHtml(state.copiedCode ? t("copied") : t("copyCode"))}</button>
            <button type="button" class="btn btn-small btn-primary" data-command="share">${escapeHtml(t("shareInvite"))}</button>
          </div>
        </section>`;

  return `${headerCard}

    <section class="duel-slots">
      ${me ? renderParticipantSlot(me, !isSpectator, t) : ""}
      <div class="vs" aria-hidden="true">VS</div>
      ${
        rival
          ? renderParticipantSlot(rival, false, t)
          : `<article class="slot empty"><span class="slot-role">${escapeHtml(t("rival"))}</span><p>${escapeHtml(t("waitingRival"))}</p></article>`
      }
    </section>

    ${!isSpectator && state.profile ? renderPartyPicker(state, room, state.profile, t) : ""}

    <p class="muted center">${escapeHtml(hint)}</p>

    <div class="footer-actions">
      ${
        isSpectator
          ? `<button type="button" class="btn btn-ghost" data-command="leave-spectate" ${state.busy ? "disabled" : ""}>${escapeHtml(t("leaveSpectate"))}</button>`
          : `<button type="button" class="btn btn-ghost" data-command="leave" ${state.busy ? "disabled" : ""}>${escapeHtml(t("leaveRoom"))}</button>`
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
        : `<div class="slot-placeholder" aria-hidden="true">&#9679;</div>`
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

  return `<section class="card">
    <h2>${escapeHtml(t("pickTeam", { max: maxSelectable }))}</h2>
    <p class="muted">${escapeHtml(t("pickTeamHint"))}</p>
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

  return `<button
      type="button"
      class="party-card ${isSelected ? "selected" : ""}"
      data-command="toggle-pick"
      data-pokemon-id="${pokemon.id}"
      ${state.busy ? "disabled" : ""}
      aria-pressed="${isSelected}"
      title="${escapeHtml(name)}"
    >
      ${spriteImg(source, name, "party-sprite")}
      <span class="party-name">${pokemon.isShiny ? "&#10022; " : ""}${escapeHtml(name)}</span>
      <span class="party-level">Lv. ${level}</span>
      <span class="party-types">${typeChips(pokemon.types)}</span>
      ${isSelected ? `<span class="party-check">${escapeHtml(badgeText)}</span>` : ""}
    </button>`;
}

function renderBattle(state: AppState, room: ArenaRoomDto, t: Translator): string {
  const battle = room.battle;
  if (!battle) return renderLobby(state, room, t);

  const myId = myTelegramId(state);
  const isSpectator = !room.participants.some((participant) => participant.telegramId === myId);
  const { mine, rival } = trainersFor(battle.trainerA, battle.trainerB, myId);
  const turn = room.turn;
  const deadline = turn?.deadline ?? null;

  const isSwitchPhase = turn?.phase === "switch";
  const iMustSwitch = Boolean(
    !isSpectator && myId && turn?.requiredSwitchTelegramIds.includes(myId),
  );
  const iAlreadySubmitted = Boolean(
    !isSpectator && myId && turn?.pendingReadyTelegramIds.includes(myId),
  );

  let bannerText = isSpectator ? t("spectatorBadge") : t("chooseMove");
  let bannerMine = !isSpectator;
  if (!isSpectator && isSwitchPhase) {
    bannerText = iMustSwitch ? t("mustSwitch") : t("rivalSwitching");
    bannerMine = iMustSwitch;
  } else if (!isSpectator && iAlreadySubmitted) {
    bannerText = t("actionLocked");
    bannerMine = false;
  }

  const movesDisabled = state.busy || isSwitchPhase || iAlreadySubmitted;
  const switchDisabled = state.busy || iAlreadySubmitted || (isSwitchPhase && !iMustSwitch);

  const moveButtons = !isSpectator
    ? mine.pokemon.moves
        .map((move, idx) => renderMoveButton(move, idx, rival.pokemon, movesDisabled, t))
        .join("")
    : "";

  const benchButtons = !isSpectator
    ? renderBenchSwitcher(mine, switchDisabled, isSwitchPhase && iMustSwitch, t)
    : "";

  return `<section class="turn-banner ${bannerMine ? "mine" : ""}">
      <div class="turn-main"><span class="turn-dot" aria-hidden="true"></span><strong>${escapeHtml(bannerText)}</strong></div>
      <div class="turn-meta">
        <span>${escapeHtml(t("turn"))} ${battle.turnCount}</span>
        ${
          deadline
            ? `<span class="countdown" data-countdown="${escapeHtml(deadline)}" title="${escapeHtml(t("timeLeft"))}">--:--</span>`
            : ""
        }
      </div>
    </section>

    <section class="arena">
      ${renderFighter(mine, !isSpectator, !isSpectator && !iAlreadySubmitted, state, t)}
      <div class="arena-mid" aria-hidden="true">VS</div>
      ${renderFighter(rival, false, false, state, t)}
    </section>

    ${
      !isSpectator && !isSwitchPhase
        ? `<section class="card">
            <h2 class="section-label">${escapeHtml(t("movesHeading"))}</h2>
            <div class="actions" aria-label="${escapeHtml(t("movesHeading"))}">${moveButtons}</div>
          </section>`
        : ""
    }

    ${benchButtons}

    <div class="footer-actions">
      ${
        isSpectator
          ? `<button type="button" class="btn btn-ghost btn-block" data-command="leave-spectate" ${state.busy ? "disabled" : ""}>${escapeHtml(t("leaveSpectate"))}</button>`
          : `<button type="button" class="btn btn-danger btn-block" data-command="leave" ${state.busy ? "disabled" : ""}>${escapeHtml(t("forfeit"))}</button>`
      }
    </div>
    ${!isSpectator && state.confirmLeave ? renderConfirm(t("forfeitConfirm"), "leave-confirm", "leave-cancel", t("forfeit"), t("cancel"), state.busy) : ""}

    <section class="card log-card">
      <h2>${escapeHtml(t("battleLog"))}</h2>
      ${renderLog(room, t)}
    </section>`;
}

function renderMoveButton(
  move: BattleMove,
  index: number,
  rivalActive: BattlePokemonStats,
  disabled: boolean,
  t: Translator,
): string {
  const categoryLabel =
    move.category === "physical"
      ? t("physical")
      : move.category === "special"
        ? t("specialCat")
        : t("statusCat");

  let effBadge = "";
  if (move.category !== "status") {
    const mult = getTypeEffectiveness(move.type, rivalActive.types);
    if (mult >= 2) effBadge = `<span class="eff-badge eff-super">${mult}x</span>`;
    else if (mult === 0) effBadge = `<span class="eff-badge eff-zero">0x</span>`;
    else if (mult < 1) effBadge = `<span class="eff-badge eff-resist">${mult}x</span>`;
  }

  const meta =
    move.category === "status"
      ? `${categoryLabel} · PP ${move.pp}/${move.maxPp}`
      : `${categoryLabel} · ${t("powerShort")} ${move.power} · PP ${move.pp}/${move.maxPp}`;

  const isOutOfPp = move.pp <= 0;
  return `<button
      type="button"
      class="action move-btn"
      data-move-index="${index}"
      ${disabled || isOutOfPp ? "disabled" : ""}
    >
      <div class="move-top">
        <span class="action-name">${escapeHtml(move.name)}</span>
        ${effBadge}
      </div>
      <div class="move-bottom">
        <span class="type" data-type="${escapeHtml(move.type)}">${escapeHtml(move.type)}</span>
        <span class="action-hint">${escapeHtml(meta)}</span>
      </div>
    </button>`;
}

function renderBenchSwitcher(
  mine: ArenaBattleTrainerDto,
  disabled: boolean,
  forced: boolean,
  t: Translator,
): string {
  const bench = mine.team
    .map((mon, idx) => ({ mon, idx }))
    .filter(({ idx }) => idx !== mine.activeIndex);

  if (bench.length === 0) return "";

  const hasHealthy = bench.some(({ mon }) => mon.currentHp > 0);
  const items = bench
    .map(({ mon, idx }) => {
      const fainted = mon.currentHp <= 0;
      const hpPct = mon.maxHp > 0 ? Math.round((mon.currentHp / mon.maxHp) * 100) : 0;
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
          <strong>${escapeHtml(mon.name)}</strong>
          <span>Lv.${mon.level} · ${hpPct}% ${statusBadge}</span>
        </div>
      </button>`;
    })
    .join("");

  return `<section class="card ${forced ? "forced-switch-card" : ""}">
    <h2 class="section-label">${escapeHtml(t("switchHeading"))}</h2>
    ${hasHealthy ? `<div class="bench-grid">${items}</div>` : `<p class="muted">${escapeHtml(t("noBenchAvailable"))}</p>`}
  </section>`;
}

function renderFighter(
  trainer: ArenaBattleTrainerDto,
  isMe: boolean,
  active: boolean,
  state: AppState,
  t: Translator,
): string {
  const pokemon = trainer.pokemon;
  const percent =
    pokemon.maxHp > 0
      ? Math.max(0, Math.min(100, Math.round((pokemon.currentHp / pokemon.maxHp) * 100)))
      : 0;
  const hpState = percent <= 25 ? "low" : percent <= 50 ? "mid" : "high";

  const anim = state.roundAnimation;
  const isDamaged = Boolean(anim?.damagedTrainerIds.includes(trainer.telegramId));
  const isCrit = Boolean(anim?.critTrainerIds.includes(trainer.telegramId));
  const isHealed = Boolean(anim?.healedTrainerIds.includes(trainer.telegramId));
  const isBuffed = Boolean(anim?.buffTrainerIds.includes(trainer.telegramId));
  const animClasses = [
    isDamaged ? "hit-shake" : "",
    isCrit ? "hit-crit" : "",
    isHealed || isBuffed ? "buff-pulse" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const floatBadge = anim?.floatByTrainerId[trainer.telegramId];
  const prevPercent = anim?.prevHpPercentByTrainerId[trainer.telegramId];
  const initialWidth = prevPercent !== undefined ? prevPercent : percent;

  const teamDots = trainer.team
    .map((mon, idx) => {
      const cls =
        mon.currentHp <= 0
          ? "team-dot fainted"
          : idx === trainer.activeIndex
            ? "team-dot active"
            : "team-dot alive";
      return `<span class="${cls}" title="${escapeHtml(mon.name)}"></span>`;
    })
    .join("");

  const statusPill = pokemon.status
    ? `<span class="status-pill ${STATUS_BADGE[pokemon.status].cls}">${STATUS_BADGE[pokemon.status].label}</span>`
    : "";

  const stagePills = (Object.keys(STAGE_LABELS) as StatStageKey[])
    .filter((key) => pokemon.stages[key] !== 0)
    .map((key) => {
      const val = pokemon.stages[key];
      const sign = val > 0 ? `+${val}` : String(val);
      return `<span class="buff ${val > 0 ? "stage-up" : "stage-down"}">${sign} ${STAGE_LABELS[key]}</span>`;
    })
    .join("");

  const statsStrip = `<div class="fighter-stats">
    <span>${escapeHtml(t("statAtk"))} ${pokemon.attack}</span>
    <span>${escapeHtml(t("statDef"))} ${pokemon.defense}</span>
    <span>${escapeHtml(t("statSpa"))} ${pokemon.specialAttack}</span>
    <span>${escapeHtml(t("statSpd"))} ${pokemon.specialDefense}</span>
    <span>${escapeHtml(t("statSpe"))} ${pokemon.speed}</span>
  </div>`;

  return `<article class="fighter ${isMe ? "is-me" : ""} ${active ? "active" : ""} ${pokemon.currentHp <= 0 ? "fainted" : ""} ${animClasses}">
    <div class="fighter-head">
      <span class="fighter-role">${escapeHtml(isMe ? t("you") : t("rival"))}</span>
      <span class="fighter-trainer">@${escapeHtml(trainer.name)}</span>
    </div>
    <div class="team-dots" aria-hidden="true">${teamDots}</div>
    <div class="sprite-stage">
      ${spriteImg(pokemon.spriteUrl, pokemon.name, "fighter-sprite")}
      ${floatBadge ? `<span class="damage-float ${isHealed ? "is-heal" : isCrit ? "is-crit" : ""}">${escapeHtml(floatBadge)}</span>` : ""}
    </div>
    <h3 class="fighter-name">${pokemon.isShiny ? "&#10022; " : ""}${escapeHtml(pokemon.name)} <small>Lv.${pokemon.level}</small></h3>
    <div class="fighter-ability">${escapeHtml(t("abilityLabel"))}: ${escapeHtml(pokemon.ability)}</div>
    <div class="type-row">${typeChips(pokemon.types)}${statusPill}</div>
    <div class="hp-row"><span>${escapeHtml(t("hp"))}</span><strong>${pokemon.currentHp} / ${pokemon.maxHp}</strong></div>
    <div class="hp-track"><div class="hp-fill ${hpState}" style="width: ${initialWidth}%" data-target-width="${percent}"></div></div>
    ${statsStrip}
    ${stagePills ? `<div class="buff-row">${stagePills}</div>` : ""}
    ${pokemon.currentHp <= 0 ? '<div class="ko">K.O.</div>' : ""}
  </article>`;
}

function localizedStatusName(status: StatusCondition, t: Translator): string {
  switch (status) {
    case "burn":
      return t("statusBurn");
    case "paralysis":
      return t("statusParalysis");
    case "poison":
      return t("statusPoison");
    case "sleep":
      return t("statusSleep");
    case "freeze":
      return t("statusFreeze");
  }
}

function localizedStatName(stat: StatStageKey, t: Translator): string {
  switch (stat) {
    case "attack":
      return t("statAtk");
    case "defense":
      return t("statDef");
    case "specialAttack":
      return t("statSpa");
    case "specialDefense":
      return t("statSpd");
    case "speed":
      return t("statSpe");
  }
}

function formatBattleEvent(event: BattleEvent, t: Translator): string {
  switch (event.kind) {
    case "switched":
      return t("logSwitched", { trainer: event.trainerName, pokemon: event.pokemonName });
    case "ability_triggered":
      return t("logAbilityTriggered", {
        pokemon: event.pokemonName,
        ability: event.ability,
        detail: event.detail,
      });
    case "status_blocked":
      if (event.status === "sleep")
        return t("logStatusBlockedSleep", { pokemon: event.pokemonName });
      if (event.status === "freeze") {
        return t("logStatusBlockedFreeze", { pokemon: event.pokemonName });
      }
      return t("logStatusBlockedPar", { pokemon: event.pokemonName });
    case "status_cured":
      if (event.status === "sleep") return t("logStatusCuredSleep", { pokemon: event.pokemonName });
      return t("logStatusCuredFreeze", { pokemon: event.pokemonName });
    case "move_used":
      return t("logMoveUsed", { pokemon: event.pokemonName, move: event.moveName });
    case "missed":
      return t("logMissed", { pokemon: event.pokemonName, move: event.moveName });
    case "protected":
      return t("logProtected", { pokemon: event.pokemonName });
    case "immune":
      return t("logImmune", { target: event.targetName });
    case "damage": {
      const notes: string[] = [];
      if (event.isCritical) notes.push(t("logCritNote"));
      if (event.typeMultiplier >= 2) notes.push(t("logSuperEffNote"));
      else if (event.typeMultiplier > 0 && event.typeMultiplier < 1) {
        notes.push(t("logNotVeryEffNote"));
      }
      if (event.sturdySaved) notes.push(t("logSturdyNote"));
      return t("logDamage", {
        target: event.targetName,
        damage: event.damage,
        notes: notes.length > 0 ? ` (${notes.join(", ")})` : "",
      });
    }
    case "status_inflicted":
      return t("logStatusInflicted", {
        target: event.targetName,
        status: localizedStatusName(event.status, t),
      });
    case "stat_change": {
      const stat = localizedStatName(event.stat, t);
      if (event.stages >= 2) return t("logStatRoseSharply", { target: event.targetName, stat });
      if (event.stages > 0) return t("logStatRose", { target: event.targetName, stat });
      if (event.stages <= -2) return t("logStatFellSharply", { target: event.targetName, stat });
      return t("logStatFell", { target: event.targetName, stat });
    }
    case "heal":
      return t("logHeal", { pokemon: event.pokemonName, amount: event.amount });
    case "recoil":
      return t("logRecoil", { pokemon: event.pokemonName, damage: event.damage });
    case "status_damage":
      return t("logStatusDamage", {
        pokemon: event.pokemonName,
        damage: event.damage,
        status: localizedStatusName(event.status, t),
      });
    case "fainted":
      return t("logFainted", { pokemon: event.pokemonName });
  }
}

export function formatLogEntryText(entry: ArenaLogDto, t: Translator): string {
  if (entry.event) return formatBattleEvent(entry.event, t);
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
    .slice(-16)
    .map(
      (entry) => `<li class="log-entry ${escapeHtml(entry.action)}">
        <span class="log-icon" aria-hidden="true">${LOG_ICONS[entry.action] ?? "&#9679;"}</span>
        <span class="log-text">${escapeHtml(formatLogEntryText(entry, t))}</span>
      </li>`,
    )
    .join("");

  return `<ol class="battle-log">${entries}</ol>`;
}

function renderFinished(state: AppState, room: ArenaRoomDto, t: Translator): string {
  const myId = myTelegramId(state);
  const isSpectator = !room.participants.some((participant) => participant.telegramId === myId);
  const winner = room.result?.winnerTelegramId ?? null;
  const outcome =
    winner === null ? "draw" : isSpectator ? "victory" : winner === myId ? "victory" : "defeat";
  const icon =
    outcome === "victory" ? "&#127942;" : outcome === "defeat" ? "&#128128;" : "&#129309;";
  const reasonKey = room.result ? REASON_KEYS[room.result.reason] : "reasonKnockout";
  const battle = room.battle;

  const arena = battle
    ? `<section class="arena finished">
        ${renderFighter(battle.trainerA, battle.trainerA.telegramId === myId, false, state, t)}
        <div class="arena-mid" aria-hidden="true">VS</div>
        ${renderFighter(battle.trainerB, battle.trainerB.telegramId === myId, false, state, t)}
      </section>`
    : "";

  const rematchLabel = room.rematchCode ? t("rematchPending") : t("rematch");

  return `<section class="card result-card ${outcome}">
      <div class="result-icon" aria-hidden="true">${icon}</div>
      <h2>${escapeHtml(t(outcome))}</h2>
      <p class="muted">${escapeHtml(t(reasonKey))}</p>
    </section>
    ${arena}
    <div class="footer-actions">
      ${!isSpectator && battle ? `<button type="button" class="btn btn-primary btn-block" data-command="rematch" ${state.busy ? "disabled" : ""}>${escapeHtml(rematchLabel)}</button>` : ""}
      ${!isSpectator ? `<button type="button" class="btn ${battle ? "btn-ghost" : "btn-primary"} btn-block" data-command="play-again" ${state.busy ? "disabled" : ""}>${escapeHtml(t("playAgain"))}</button>` : ""}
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
  return `<div class="confirm" role="alertdialog">
    <p>${escapeHtml(message)}</p>
    <div class="confirm-actions">
      <button type="button" class="btn btn-ghost" data-command="${cancelCommand}" ${busy ? "disabled" : ""}>${escapeHtml(cancelLabel)}</button>
      <button type="button" class="btn btn-danger" data-command="${confirmCommand}" ${busy ? "disabled" : ""}>${escapeHtml(confirmLabel)}</button>
    </div>
  </div>`;
}

function renderError(state: AppState, t: Translator): string {
  const retry = state.retryable
    ? `<button type="button" class="btn btn-primary btn-block" data-command="retry">${escapeHtml(t("retry"))}</button>`
    : "";

  return `<div class="app-shell"><main class="screen"><section class="card fatal">
    <div class="fatal-icon" aria-hidden="true">&#9888;</div>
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
  if (trainerA.telegramId === myId) return { mine: trainerA, rival: trainerB };
  if (trainerB.telegramId === myId) return { mine: trainerB, rival: trainerA };
  return { mine: trainerA, rival: trainerB };
}
