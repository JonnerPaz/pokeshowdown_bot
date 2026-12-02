import "./styles.css";

import type { BattleAction, BattleFormat } from "../../../domain/battle/types.js";
import type { ArenaRoomDto } from "../../../features/arena/arena.serializer.js";
import { ApiError, ArenaApi } from "./api.js";
import { createTranslator, detectLanguage, translateError } from "./i18n.js";
import { renderLoading, renderScreen } from "./render.js";
import { subscribeToRoom } from "./sse.js";
import { getTelegramWebApp } from "./telegram.js";
import type { TelegramThemeParams } from "./telegram.js";
import type { RoundAnimationState } from "./types.js";
import type { AppState } from "./types.js";

const THEME_VARIABLES: Array<[string, keyof TelegramThemeParams]> = [
  ["--tg-bg", "bg_color"],
  ["--tg-text", "text_color"],
  ["--tg-hint", "hint_color"],
  ["--tg-link", "link_color"],
  ["--tg-button", "button_color"],
  ["--tg-button-text", "button_text_color"],
  ["--tg-secondary-bg", "secondary_bg_color"],
  ["--tg-header-bg", "header_bg_color"],
];

const rootElement = document.querySelector<HTMLElement>("#app");
if (!rootElement) throw new Error("Mini App root element is missing");
const appRoot: HTMLElement = rootElement;

const telegram = getTelegramWebApp();
const initData = telegram?.initData ?? "";
const language = detectLanguage(telegram?.initDataUnsafe.user?.language_code);
const t = createTranslator(language);
const api = new ArenaApi(initData);

document.documentElement.lang = language;

const state: AppState = {
  view: "home",
  profile: null,
  room: null,
  selectedFormat: "3v3",
  draftTeamIds: [],
  error: null,
  retryable: false,
  notice: null,
  busy: false,
  streamStatus: "off",
  confirmLeave: false,
  copiedCode: false,
  quickMatchQueuedFormat: null,
  roundAnimation: null,
};

let stopStream: (() => void) | null = null;
let lastErrorCode: string | null = null;
let animClearTimer: number | null = null;
let copyResetTimer: number | null = null;
let quickMatchPollTimer: number | null = null;
const refreshedRooms = new Set<string>();

function applyTheme(): void {
  if (!telegram) return;

  for (const [cssVariable, key] of THEME_VARIABLES) {
    const value = telegram.themeParams[key];
    if (value) {
      document.documentElement.style.setProperty(
        cssVariable,
        value.startsWith("#") ? value : `#${value}`,
      );
    }
  }

  document.documentElement.dataset.theme = telegram.colorScheme;
  telegram.setHeaderColor?.("secondary_bg_color");
  telegram.setBackgroundColor?.("bg_color");
}

function render(): void {
  appRoot.innerHTML = renderScreen(state, t);
  animateHpBars();
  updateCountdowns();
  scrollBattleLog();
  syncBackButton();
}

function animateHpBars(): void {
  const fills = appRoot.querySelectorAll<HTMLElement>(".hp-fill[data-target-width]");
  if (fills.length === 0) return;

  requestAnimationFrame(() => {
    for (const fill of fills) {
      const target = fill.dataset.targetWidth;
      if (target !== undefined) {
        fill.style.width = `${target}%`;
      }
    }
  });
}

function isSpectating(room: ArenaRoomDto | null): boolean {
  if (!room) return false;
  const myId = state.profile?.user.telegramId;
  return !room.participants.some((p) => p.telegramId === myId);
}

function handleBackButton(): void {
  if (state.view !== "room" || !state.room) return;
  if (state.confirmLeave) {
    state.confirmLeave = false;
    render();
    return;
  }
  if (isSpectating(state.room)) {
    void leaveSpectate();
    return;
  }
  if (state.room.status === "finished") {
    goHome();
    return;
  }
  state.confirmLeave = true;
  render();
}

function syncBackButton(): void {
  const backButton = telegram?.BackButton;
  if (!backButton) return;
  if (state.view === "room" && state.room) {
    backButton.show();
  } else {
    backButton.hide();
  }
}

function showLoading(): void {
  appRoot.innerHTML = renderLoading(t);
}

function showFatal(message: string, retryable: boolean): void {
  stopStream?.();
  stopStream = null;
  state.view = "error";
  state.error = message;
  state.retryable = retryable;
  state.busy = false;
  state.streamStatus = "off";
  render();
}

function messageFor(error: unknown): string {
  if (error instanceof ApiError) return translateError(t, error.code);
  return t("noticeError");
}

function resolveStartRoomCode(): string | null {
  const fromStartParam = telegram?.initDataUnsafe.start_param?.trim().toUpperCase();
  if (fromStartParam) return fromStartParam;

  const fromQuery = new URLSearchParams(window.location.search).get("room")?.trim().toUpperCase();
  return fromQuery || null;
}

async function boot(): Promise<void> {
  if (!telegram || !initData) {
    showFatal(t("notInTelegram"), false);
    return;
  }

  telegram.ready();
  telegram.expand();
  applyTheme();
  showLoading();

  try {
    const [profile, currentRoom] = await Promise.all([api.getProfile(), api.getCurrentRoom()]);
    state.profile = profile;
    state.error = null;
    state.retryable = false;
    state.notice = null;

    const startCode = resolveStartRoomCode();
    let activeRoom = currentRoom;

    if (!activeRoom && startCode) {
      try {
        activeRoom = await api.joinRoom(startCode);
      } catch (error) {
        if (
          error instanceof ApiError &&
          (error.code === "room_full" || error.code === "invalid_state")
        ) {
          try {
            activeRoom = await api.spectateRoom(startCode);
          } catch (spectateError) {
            state.notice = messageFor(spectateError);
          }
        } else {
          state.notice = messageFor(error);
        }
      }
    }

    if (activeRoom) {
      enterRoom(activeRoom);
    } else {
      state.room = null;
      state.view = "home";
      telegram.disableClosingConfirmation?.();
      render();
    }
  } catch (error) {
    showFatal(messageFor(error), true);
  }
}

type BusyResult<T> = { ok: true; value: T } | { ok: false };

async function withBusy<T>(operation: () => Promise<T>): Promise<BusyResult<T>> {
  if (state.busy) return { ok: false };

  state.busy = true;
  state.notice = null;
  lastErrorCode = null;
  render();

  try {
    return { ok: true, value: await operation() };
  } catch (error) {
    lastErrorCode = error instanceof ApiError ? error.code : null;
    state.notice = messageFor(error);
    return { ok: false };
  } finally {
    state.busy = false;
    render();
  }
}

function hpPercentOf(currentHp: number, maxHp: number): number {
  if (maxHp <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((currentHp / maxHp) * 100)));
}

function buildRoundAnimation(
  previousRoom: ArenaRoomDto | null,
  nextRoom: ArenaRoomDto,
): RoundAnimationState | null {
  const nextBattle = nextRoom.battle;
  if (!nextBattle) return null;
  if (!previousRoom?.battle || previousRoom.code !== nextRoom.code) return null;
  if (nextRoom.revision <= previousRoom.revision) return null;

  const events = nextBattle.lastRoundEvents;
  if (events.length === 0) return null;

  const damaged = new Set<string>();
  const crit = new Set<string>();
  const healed = new Set<string>();
  const buffed = new Set<string>();
  const floatTotals = new Map<string, number>();

  for (const ev of events) {
    if (ev.kind === "damage") {
      const id = String(ev.targetTrainerId);
      damaged.add(id);
      if (ev.isCritical) crit.add(id);
      floatTotals.set(id, (floatTotals.get(id) ?? 0) - ev.damage);
    } else if (ev.kind === "recoil" || ev.kind === "status_damage") {
      const id = String(ev.trainerId);
      damaged.add(id);
      floatTotals.set(id, (floatTotals.get(id) ?? 0) - ev.damage);
    } else if (ev.kind === "heal") {
      const id = String(ev.trainerId);
      healed.add(id);
      floatTotals.set(id, (floatTotals.get(id) ?? 0) + ev.amount);
    } else if (ev.kind === "stat_change") {
      buffed.add(String(ev.targetTrainerId));
    }
  }

  const floatByTrainerId: Record<string, string> = {};
  for (const [id, net] of floatTotals) {
    if (net < 0) floatByTrainerId[id] = `${net} HP`;
    else if (net > 0) floatByTrainerId[id] = `+${net} HP`;
  }

  const prevBattle = previousRoom.battle;
  const prevHpPercentByTrainerId: Record<string, number> = {
    [prevBattle.trainerA.telegramId]: hpPercentOf(
      prevBattle.trainerA.pokemon.currentHp,
      prevBattle.trainerA.pokemon.maxHp,
    ),
    [prevBattle.trainerB.telegramId]: hpPercentOf(
      prevBattle.trainerB.pokemon.currentHp,
      prevBattle.trainerB.pokemon.maxHp,
    ),
  };

  return {
    revision: nextRoom.revision,
    damagedTrainerIds: [...damaged],
    critTrainerIds: [...crit],
    healedTrainerIds: [...healed],
    buffTrainerIds: [...buffed],
    floatByTrainerId,
    prevHpPercentByTrainerId,
  };
}

function enterRoom(room: ArenaRoomDto): void {
  state.room = room;
  state.view = "room";
  state.confirmLeave = false;
  state.copiedCode = false;
  state.roundAnimation = null;
  const myId = state.profile?.user.telegramId;
  const me = room.participants.find((p) => p.telegramId === myId);
  state.draftTeamIds = me?.pokemonIds.length ? [...me.pokemonIds] : [];
  updateClosingConfirmation(room);
  attachStream(room.code);
  render();
}

function applyRoom(room: ArenaRoomDto): void {
  if (state.room && state.room.code === room.code && room.revision < state.room.revision) return;

  const previousRoom = state.room;
  const previousStatus = previousRoom?.status;
  const roundAnim = buildRoundAnimation(previousRoom, room);
  if (roundAnim) {
    state.roundAnimation = roundAnim;
    if (animClearTimer !== null) window.clearTimeout(animClearTimer);
    animClearTimer = window.setTimeout(() => {
      state.roundAnimation = null;
      animClearTimer = null;
      render();
    }, 1100);
  }

  state.room = room;
  state.view = "room";
  if (previousStatus !== undefined && previousStatus !== room.status) {
    state.confirmLeave = false;
  }
  updateClosingConfirmation(room);

  if (room.status === "battle" && previousStatus === "open") {
    haptic("success");
  }

  if (room.status === "finished") {
    stopStream?.();
    stopStream = null;
    state.streamStatus = "off";
    if (!refreshedRooms.has(room.code)) {
      refreshedRooms.add(room.code);
      void refreshProfile();
    }
  }

  render();
}

async function refreshProfile(): Promise<void> {
  try {
    state.profile = await api.getProfile();
    render();
  } catch {
    // Non-critical: the finished card already has everything it needs.
  }
}

function updateClosingConfirmation(room: ArenaRoomDto | null): void {
  if (room?.status === "battle") telegram?.enableClosingConfirmation?.();
  else telegram?.disableClosingConfirmation?.();
}

function attachStream(code: string): void {
  stopStream?.();
  stopStream = subscribeToRoom({
    code,
    api,
    onStatus(status) {
      if (state.streamStatus === status) return;
      state.streamStatus = status;
      render();
    },
    onRoom(room) {
      applyRoom(room);
    },
    onFatal(error) {
      state.streamStatus = "off";
      state.notice = messageFor(error);
      render();
    },
  });
}

function stopQuickMatchPolling(): void {
  if (quickMatchPollTimer !== null) {
    window.clearInterval(quickMatchPollTimer);
    quickMatchPollTimer = null;
  }
  state.quickMatchQueuedFormat = null;
}

function startQuickMatchPolling(): void {
  if (quickMatchPollTimer !== null) window.clearInterval(quickMatchPollTimer);
  quickMatchPollTimer = window.setInterval(() => {
    void (async () => {
      try {
        const res = await api.getQuickMatchStatus();
        if (res.status === "matched") {
          stopQuickMatchPolling();
          haptic("success");
          enterRoom(res.room);
        } else if (res.status === "idle") {
          stopQuickMatchPolling();
          render();
        }
      } catch {
        // Keep polling transiently on hiccups.
      }
    })();
  }, 2_000);
}

async function createRoom(): Promise<void> {
  stopQuickMatchPolling();
  refreshedRooms.clear();
  const result = await withBusy(() => api.createRoom(state.selectedFormat));
  if (!result.ok) return;
  enterRoom(result.value);
}

async function createCpuRoom(): Promise<void> {
  stopQuickMatchPolling();
  refreshedRooms.clear();
  const result = await withBusy(() => api.createCpuRoom(state.selectedFormat));
  if (!result.ok) return;
  enterRoom(result.value);
}

async function startQuickMatch(): Promise<void> {
  refreshedRooms.clear();
  const result = await withBusy(() => api.joinQuickMatch(state.selectedFormat));
  if (!result.ok) return;

  if (result.value.status === "matched") {
    stopQuickMatchPolling();
    haptic("success");
    enterRoom(result.value.room);
    return;
  }
  if (result.value.status === "queued") {
    state.quickMatchQueuedFormat = result.value.format;
    startQuickMatchPolling();
    render();
  }
}

async function cancelQuickMatch(): Promise<void> {
  stopQuickMatchPolling();
  await withBusy(() => api.leaveQuickMatch());
  render();
}

async function joinRoom(rawCode: string): Promise<void> {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    state.notice = t("roomNotFound");
    render();
    return;
  }

  stopQuickMatchPolling();
  const result = await withBusy(() => api.joinRoom(code));
  if (result.ok) {
    enterRoom(result.value);
    return;
  }

  if (lastErrorCode === "room_full" || lastErrorCode === "invalid_state") {
    const spectate = await withBusy(() => api.spectateRoom(code));
    if (spectate.ok) {
      enterRoom(spectate.value);
      return;
    }
  }

  if (lastErrorCode === "already_in_room") {
    await syncCurrentRoom();
  }
}

async function leaveSpectate(): Promise<void> {
  const code = state.room?.code;
  if (code) {
    await withBusy(() => api.leaveRoom(code));
  }
  goHome();
}

async function syncCurrentRoom(): Promise<void> {
  try {
    const room = await api.getCurrentRoom();
    if (room) enterRoom(room);
  } catch {
    // Keep the notice already shown by the failed join attempt.
  }
}

function toggleDraftPokemon(pokemonId: number): void {
  const room = state.room;
  if (!room || room.status !== "open") return;
  const maxSize = room.format === "6v6" ? 6 : 3;

  const existingIndex = state.draftTeamIds.indexOf(pokemonId);
  if (existingIndex !== -1) {
    state.draftTeamIds = state.draftTeamIds.filter((id) => id !== pokemonId);
  } else if (state.draftTeamIds.length < maxSize) {
    state.draftTeamIds = [...state.draftTeamIds, pokemonId];
  } else {
    return;
  }

  haptic("selection");
  render();
}

async function confirmTeam(): Promise<void> {
  const code = state.room?.code;
  if (!code || state.draftTeamIds.length === 0) return;
  const result = await withBusy(() => api.pickTeam(code, state.draftTeamIds));
  if (result.ok) applyRoom(result.value);
}

async function submitAction(action: BattleAction): Promise<void> {
  const code = state.room?.code;
  if (!code) return;

  const result = await withBusy(() => api.submitAction(code, action));
  if (!result.ok) return;

  haptic("impact");
  applyRoom(result.value.room);
}

async function leaveRoom(): Promise<void> {
  const code = state.room?.code;
  if (!code) return;

  const result = await withBusy(() => api.leaveRoom(code));
  state.confirmLeave = false;
  if (!result.ok) {
    render();
    return;
  }

  const room = result.value;
  if (room && room.status === "finished") {
    haptic("warning");
    applyRoom(room);
    return;
  }

  haptic("selection");
  goHome();
}

async function requestRematch(): Promise<void> {
  const code = state.room?.code;
  if (!code) return;
  refreshedRooms.clear();
  const result = await withBusy(() => api.rematch(code));
  if (!result.ok) return;
  haptic("success");
  enterRoom(result.value);
}

async function copyCode(): Promise<void> {
  const code = state.room?.code;
  if (!code) return;

  let copied = false;
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(code);
      copied = true;
    } catch {
      copied = false;
    }
  }

  if (!copied) {
    const input = document.createElement("textarea");
    input.value = code;
    input.setAttribute("readonly", "");
    input.style.position = "fixed";
    input.style.opacity = "0";
    document.body.appendChild(input);
    input.select();
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    document.body.removeChild(input);
  }

  if (copied) {
    haptic("selection");
    state.copiedCode = true;
    if (copyResetTimer !== null) window.clearTimeout(copyResetTimer);
    copyResetTimer = window.setTimeout(() => {
      state.copiedCode = false;
      copyResetTimer = null;
      render();
    }, 1800);
    render();
  }
}

async function resyncActiveRoom(): Promise<void> {
  if (state.view !== "room" || !state.room || state.room.status === "finished") return;
  const code = state.room.code;
  try {
    const latest = await api.getRoom(code);
    applyRoom(latest);
    if (latest.status !== "finished" && state.streamStatus !== "live") {
      attachStream(latest.code);
    }
  } catch {
    // Keep current view; SSE will recover or notify if the room expired.
  }
}

function goHome(): void {
  stopStream?.();
  stopStream = null;
  state.room = null;
  state.draftTeamIds = [];
  state.view = "home";
  state.streamStatus = "off";
  state.notice = null;
  state.confirmLeave = false;
  state.copiedCode = false;
  state.roundAnimation = null;
  telegram?.disableClosingConfirmation?.();
  render();
}

function shareCode(): void {
  const code = state.room?.code;
  if (!code) return;

  const text = t("shareText", { code });
  const botUsername = state.profile?.botUsername;
  const url = botUsername
    ? `https://t.me/${encodeURIComponent(botUsername)}?startapp=${encodeURIComponent(code)}`
    : `${window.location.origin}?room=${encodeURIComponent(code)}`;

  if (telegram?.openTelegramLink) {
    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
    telegram.openTelegramLink(shareUrl);
    return;
  }

  if (navigator.share) {
    void navigator.share({ text, url }).catch(() => undefined);
  }
}

function haptic(kind: "impact" | "success" | "selection" | "warning"): void {
  const feedback = telegram?.HapticFeedback;
  if (!feedback) return;

  if (kind === "impact") feedback.impactOccurred("light");
  else if (kind === "selection") feedback.selectionChanged();
  else feedback.notificationOccurred(kind);
}

function updateCountdowns(): void {
  const now = Date.now();

  for (const node of document.querySelectorAll<HTMLElement>("[data-countdown]")) {
    const iso = node.dataset.countdown;
    if (!iso) continue;

    const deadline = Date.parse(iso);
    if (Number.isNaN(deadline)) continue;

    node.textContent = formatDuration(Math.max(0, deadline - now));
  }
}

function formatDuration(milliseconds: number): string {
  const totalSeconds = Math.ceil(milliseconds / 1_000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function scrollBattleLog(): void {
  const log = appRoot?.querySelector<HTMLElement>(".battle-log");
  if (log) log.scrollTop = log.scrollHeight;
}

function handleCommand(command: string, element: HTMLElement): void {
  switch (command) {
    case "retry":
      void boot();
      break;
    case "format": {
      const fmt = element.dataset.format;
      if (fmt === "3v3" || fmt === "6v6") {
        state.selectedFormat = fmt as BattleFormat;
        haptic("selection");
        render();
      }
      break;
    }
    case "create":
    case "play-again":
      void createRoom();
      break;
    case "create-cpu":
      void createCpuRoom();
      break;
    case "quick-match":
      void startQuickMatch();
      break;
    case "cancel-quick-match":
      void cancelQuickMatch();
      break;
    case "leave-spectate":
      void leaveSpectate();
      break;
    case "rematch":
      void requestRematch();
      break;
    case "copy-code":
      void copyCode();
      break;
    case "share":
      shareCode();
      break;
    case "toggle-pick": {
      const raw = element.dataset.pokemonId;
      const pokemonId = raw ? Number(raw) : Number.NaN;
      if (Number.isInteger(pokemonId)) toggleDraftPokemon(pokemonId);
      break;
    }
    case "confirm-team":
      void confirmTeam();
      break;
    case "leave":
      state.confirmLeave = true;
      render();
      break;
    case "leave-cancel":
      state.confirmLeave = false;
      render();
      break;
    case "leave-confirm":
      void leaveRoom();
      break;
    case "home":
      goHome();
      break;
    default:
      break;
  }
}

appRoot.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;

  const moveButton = target.closest<HTMLElement>("button[data-move-index]");
  if (moveButton) {
    event.preventDefault();
    const idx = Number(moveButton.dataset.moveIndex);
    if (Number.isInteger(idx)) void submitAction({ type: "move", moveIndex: idx });
    return;
  }

  const switchButton = target.closest<HTMLElement>("button[data-switch-index]");
  if (switchButton) {
    event.preventDefault();
    const idx = Number(switchButton.dataset.switchIndex);
    if (Number.isInteger(idx)) void submitAction({ type: "switch", targetIndex: idx });
    return;
  }

  const commandButton = target.closest<HTMLElement>("button[data-command]");
  if (!commandButton) return;

  event.preventDefault();
  const command = commandButton.dataset.command;
  if (command) handleCommand(command, commandButton);
});

appRoot.addEventListener("submit", (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || form.dataset.command !== "join-form") return;

  event.preventDefault();
  const code = new FormData(form).get("code");
  if (typeof code === "string") void joinRoom(code);
});

telegram?.BackButton?.onClick(handleBackButton);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    void resyncActiveRoom();
  }
});

window.addEventListener("online", () => {
  void resyncActiveRoom();
});

setInterval(updateCountdowns, 1_000);
void boot();
