import "./styles.css";

import type { BattleAction, BattleFormat } from "../../../domain/battle/types.js";
import type { ArenaRoomDto } from "../../../features/arena/arena.serializer.js";
import { ApiError, ArenaApi } from "./api.js";
import { createTranslator, detectLanguage, translateError } from "./i18n.js";
import { renderLoading, renderScreen } from "./render.js";
import { subscribeToRoom } from "./sse.js";
import { getTelegramWebApp } from "./telegram.js";
import type { TelegramThemeParams } from "./telegram.js";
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
};

let stopStream: (() => void) | null = null;
let lastErrorCode: string | null = null;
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
  updateCountdowns();
  scrollBattleLog();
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
        state.notice = messageFor(error);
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

function enterRoom(room: ArenaRoomDto): void {
  state.room = room;
  state.view = "room";
  state.confirmLeave = false;
  const myId = state.profile?.user.telegramId;
  const me = room.participants.find((p) => p.telegramId === myId);
  state.draftTeamIds = me?.pokemonIds.length ? [...me.pokemonIds] : [];
  updateClosingConfirmation(room);
  attachStream(room.code);
  render();
}

function applyRoom(room: ArenaRoomDto): void {
  if (state.room && state.room.code === room.code && room.revision < state.room.revision) return;

  const previousStatus = state.room?.status;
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

async function createRoom(): Promise<void> {
  refreshedRooms.clear();
  const result = await withBusy(() => api.createRoom(state.selectedFormat));
  if (!result.ok) return;
  enterRoom(result.value);
}

async function joinRoom(rawCode: string): Promise<void> {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    state.notice = t("roomNotFound");
    render();
    return;
  }

  const result = await withBusy(() => api.joinRoom(code));
  if (result.ok) {
    enterRoom(result.value);
    return;
  }

  if (lastErrorCode === "already_in_room") {
    await syncCurrentRoom();
  }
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

function goHome(): void {
  stopStream?.();
  stopStream = null;
  state.room = null;
  state.draftTeamIds = [];
  state.view = "home";
  state.streamStatus = "off";
  state.notice = null;
  state.confirmLeave = false;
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

setInterval(updateCountdowns, 1_000);
void boot();
