import "@fontsource/silkscreen/400.css";
import "@fontsource/silkscreen/700.css";
import "@fontsource/chakra-petch/500.css";
import "@fontsource/chakra-petch/600.css";
import "@fontsource/chakra-petch/700.css";
import "@fontsource/jetbrains-mono/600.css";
import "@fontsource/jetbrains-mono/700.css";
import "./styles.css";

import type { BattleAction, BattleFormat } from "../../../domain/battle/types.js";
import type { ArenaRoomDto } from "../../../features/arena/arena.serializer.js";
import type { SpectatorReaction } from "../../../features/arena/arena.types.js";
import { ApiError, ArenaApi } from "./api.js";
import { createTranslator, detectLanguage, translateError } from "./i18n.js";
import {
  buildPlaybackTimeline,
  extractUnplayedEvents,
  type HapticCue,
  type PlaybackStep,
} from "./playback.js";
import { renderLoading, renderScreen } from "./render.js";
import { SoundEngine } from "./sound.js";
import { subscribeToRoom } from "./sse.js";
import { getTelegramWebApp, type TelegramThemeParams } from "./telegram.js";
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
const sound = new SoundEngine();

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
  battleTab: "fight",
  logOpen: false,
  statsInspectSide: null,
  soundMuted: sound.isMuted(),
  playback: null,
  historyOpen: false,
  historyLoading: false,
  historyError: null,
  historyMatches: null,
  presets: [],
  reactions: [],
  reactionsHidden: false,
};

let stopStream: (() => void) | null = null;
let lastErrorCode: string | null = null;
let playbackQueue: PlaybackStep[] = [];
let playbackRevision: number | null = null;
let playbackTimer: number | null = null;
let lastPlayedEventRevision = 0;
let copyResetTimer: number | null = null;
let quickMatchPollTimer: number | null = null;
const refreshedRooms = new Set<string>();
const celebratedRooms = new Set<string>();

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
  const fills = appRoot.querySelectorAll<HTMLElement>(
    ".hp-fill[data-target-width], .hp-trail[data-target-width]",
  );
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
  if (state.logOpen) {
    state.logOpen = false;
    render();
    return;
  }
  if (state.statsInspectSide) {
    state.statsInspectSide = null;
    render();
    return;
  }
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
  clearPlayback();
  lastPlayedEventRevision = 0;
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
    const [profile, currentRoom, presets] = await Promise.all([
      api.getProfile(),
      api.getCurrentRoom(),
      api.getPresets().catch(() => []),
    ]);
    state.presets = presets;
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

async function loadMatchHistory(): Promise<void> {
  if (state.historyLoading) return;
  state.historyLoading = true;
  state.historyError = null;
  render();

  try {
    state.historyMatches = await api.getMatchHistory(20);
  } catch (error) {
    state.historyError = messageFor(error);
  } finally {
    state.historyLoading = false;
    render();
  }
}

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
    if (state.playback === null) render();
  }
}

function clearPlayback(): void {
  if (playbackTimer !== null) {
    window.clearTimeout(playbackTimer);
    playbackTimer = null;
  }
  playbackQueue = [];
  playbackRevision = null;
  state.playback = null;
}

function playFinishedFanfare(room: ArenaRoomDto): void {
  if (room.status !== "finished" || celebratedRooms.has(room.code)) return;
  celebratedRooms.add(room.code);
  const myId = state.profile?.user.telegramId ?? null;
  const winnerId = room.result?.winnerTelegramId ?? null;
  if (winnerId === null) {
    sound.play("confirm");
    return;
  }
  if (!myId || isSpectating(room) || winnerId === myId) {
    sound.play("victory");
    haptic("success");
  } else {
    sound.play("defeat");
    haptic("warning");
  }
}

function presentPlaybackStep(index: number): void {
  const step = playbackQueue[index];
  if (!step || playbackRevision === null) {
    finishPlayback();
    return;
  }

  state.playback = {
    revision: playbackRevision,
    step,
    stepIndex: index,
    totalSteps: playbackQueue.length,
  };
  if (step.sfx) sound.play(step.sfx);
  if (step.haptic) triggerPlaybackHaptic(step.haptic);
  render();

  if (playbackTimer !== null) window.clearTimeout(playbackTimer);
  playbackTimer = window.setTimeout(() => {
    presentPlaybackStep(index + 1);
  }, step.durationMs);
}

function startPlayback(revision: number, steps: PlaybackStep[]): void {
  clearPlayback();
  if (steps.length === 0) return;

  playbackQueue = steps;
  playbackRevision = revision;
  presentPlaybackStep(0);
}

function appendPlayback(revision: number, steps: PlaybackStep[]): void {
  if (steps.length === 0) return;
  if (state.playback === null || playbackQueue.length === 0) {
    startPlayback(revision, steps);
    return;
  }

  playbackQueue = [...playbackQueue, ...steps];
  playbackRevision = revision;
  state.playback = {
    ...state.playback,
    revision,
    totalSteps: playbackQueue.length,
  };
}

function finishPlayback(): void {
  const wasPlaying = state.playback !== null;
  clearPlayback();
  if (state.room?.status === "finished") {
    playFinishedFanfare(state.room);
  }
  if (wasPlaying) render();
}

function enterRoom(room: ArenaRoomDto): void {
  clearPlayback();
  lastPlayedEventRevision = room.revision;
  state.room = room;
  state.view = "room";
  state.confirmLeave = false;
  state.copiedCode = false;
  state.logOpen = false;
  state.statsInspectSide = null;
  state.battleTab = "fight";
  const myId = state.profile?.user.telegramId;
  const me = room.participants.find((p) => p.telegramId === myId);
  state.draftTeamIds = me?.pokemonIds.length ? [...me.pokemonIds] : [];
  updateClosingConfirmation(room);
  attachStream(room.code);
  render();
}

function syncBattleTabForTurn(room: ArenaRoomDto): void {
  const myId = state.profile?.user.telegramId ?? null;
  const turn = room.turn;
  if (!turn || !myId) return;

  if (turn.phase === "switch" && turn.requiredSwitchTelegramIds.includes(myId)) {
    state.battleTab = "switch";
  } else if (turn.phase === "action") {
    state.battleTab = "fight";
  }
}

function applyRoom(room: ArenaRoomDto): void {
  if (state.room && state.room.code === room.code && room.revision <= state.room.revision) return;

  const previousRoom = state.room;
  const previousStatus = previousRoom?.status;
  const isSameRoom = previousRoom !== null && previousRoom.code === room.code;

  if (!isSameRoom) {
    clearPlayback();
    lastPlayedEventRevision = room.revision;
  }

  state.room = room;
  state.view = "room";
  state.statsInspectSide = null;
  if (previousStatus !== undefined && previousStatus !== room.status) {
    state.confirmLeave = false;
  }
  syncBattleTabForTurn(room);
  updateClosingConfirmation(room);

  if (room.status === "battle" && previousStatus === "open") {
    haptic("success");
    sound.play("confirm");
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

  if (isSameRoom && room.battle) {
    const { events: newEvents, maxRevision } = extractUnplayedEvents(room, lastPlayedEventRevision);
    if (maxRevision > lastPlayedEventRevision) {
      lastPlayedEventRevision = maxRevision;
    }

    if (newEvents.length > 0) {
      const myId = state.profile?.user.telegramId ?? null;
      const tailStep = playbackQueue[playbackQueue.length - 1];
      const steps = buildPlaybackTimeline(
        previousRoom?.battle ?? null,
        room.battle,
        myId,
        t,
        newEvents,
        state.playback && tailStep ? { mine: tailStep.mine, rival: tailStep.rival } : undefined,
      );
      if (steps.length > 0) {
        appendPlayback(room.revision, steps);
        return;
      }
    }
  }

  // Avoid interrupting an active playback sequence with non-event frames
  // (e.g. rival action lock-in, spectator join, or trailing `finished` revision).
  if (state.playback !== null) return;

  if (room.status === "finished") {
    playFinishedFanfare(room);
  }
  render();
}

async function refreshProfile(): Promise<void> {
  try {
    state.profile = await api.getProfile();
    if (state.playback === null) render();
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
      if (state.playback === null) render();
    },
    onRoom(room) {
      applyRoom(room);
    },
    onReaction(reaction) {
      pushFloatingReaction(reaction);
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
          sound.play("confirm");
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
  celebratedRooms.clear();
  sound.play("confirm");
  const result = await withBusy(() => api.createRoom(state.selectedFormat));
  if (!result.ok) return;
  enterRoom(result.value);
}

async function createCpuRoom(): Promise<void> {
  stopQuickMatchPolling();
  refreshedRooms.clear();
  celebratedRooms.clear();
  sound.play("confirm");
  const result = await withBusy(() => api.createCpuRoom(state.selectedFormat));
  if (!result.ok) return;
  enterRoom(result.value);
}

async function switchToCpuRoom(): Promise<void> {
  const current = state.room;
  if (!current || current.status !== "open" || current.mode !== "pvp") return;

  const format = current.format;
  sound.play("confirm");
  const result = await withBusy(async () => {
    await api.leaveRoom(current.code);
    return api.createCpuRoom(format);
  });
  if (!result.ok) return;

  stopQuickMatchPolling();
  refreshedRooms.clear();
  celebratedRooms.clear();
  haptic("selection");
  enterRoom(result.value);
}

async function startQuickMatch(): Promise<void> {
  refreshedRooms.clear();
  celebratedRooms.clear();
  sound.play("tap");
  const result = await withBusy(() => api.joinQuickMatch(state.selectedFormat));
  if (!result.ok) return;

  if (result.value.status === "matched") {
    stopQuickMatchPolling();
    haptic("success");
    sound.play("confirm");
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
  sound.play("tap");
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
  refreshedRooms.clear();
  celebratedRooms.clear();
  sound.play("confirm");
  const result = await withBusy(() => api.joinRoom(code));
  if (result.ok) {
    enterRoom(result.value);
    return;
  }

  if (lastErrorCode === "already_in_room") {
    await syncCurrentRoom();
    return;
  }

  if (lastErrorCode === "room_full" || lastErrorCode === "invalid_state") {
    const spectate = await withBusy(() => api.spectateRoom(code));
    if (spectate.ok) enterRoom(spectate.value);
  }
}

async function leaveSpectate(): Promise<void> {
  sound.play("tap");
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

  sound.play("tap");
  haptic("selection");
  render();
}

async function sendSpectatorReaction(rawMessage: string): Promise<void> {
  const code = state.room?.code;
  const trimmed = rawMessage.trim();
  if (!code || !trimmed) return;

  try {
    await api.sendReaction(code, trimmed);
    sound.play("tap");
  } catch (error) {
    state.notice = messageFor(error);
    render();
  }
}

function pushFloatingReaction(reaction: SpectatorReaction): void {
  const nowMs = Date.now();
  const active = state.reactions.filter(
    (item) => item.expiresAt > nowMs && item.id !== reaction.id,
  );
  state.reactions = [...active.slice(-7), { ...reaction, expiresAt: nowMs + 4_500 }];
  if (!state.reactionsHidden) render();

  window.setTimeout(() => {
    const before = state.reactions.length;
    state.reactions = state.reactions.filter((item) => item.id !== reaction.id);
    if (state.reactions.length !== before && !state.reactionsHidden) render();
  }, 4_600);
}

async function confirmTeam(): Promise<void> {
  const code = state.room?.code;
  if (!code || state.draftTeamIds.length === 0) return;
  sound.play("confirm");
  const result = await withBusy(() => api.pickTeam(code, state.draftTeamIds));
  if (result.ok) applyRoom(result.value);
}

function applyPresetToDraft(presetId: number): void {
  const room = state.room;
  const profile = state.profile;
  if (!room || room.status !== "open" || !profile) return;

  const preset = state.presets.find((item) => item.id === presetId);
  if (!preset) return;

  const maxSize = room.format === "6v6" ? 6 : 3;
  const partyIds = new Set(
    profile.party.map((pokemon) => pokemon.id).filter((id): id is number => id !== null),
  );
  const matching = preset.pokemonIds.filter((id) => partyIds.has(id)).slice(0, maxSize);
  if (matching.length === 0) {
    state.notice = t("presetNoMatch");
    render();
    return;
  }

  state.draftTeamIds = matching;
  state.notice = t("presetApplied", { name: preset.name });
  sound.play("confirm");
  haptic("selection");
  render();
}

async function saveCurrentDraftPreset(): Promise<void> {
  const room = state.room;
  if (!room || state.draftTeamIds.length === 0) return;

  const defaultName = `Team ${state.presets.length + 1}`;
  const rawName = window.prompt(t("presetSaveBtn"), defaultName);
  const name = rawName?.trim();
  if (!name) return;

  const result = await withBusy(() => api.savePreset(name, room.format, state.draftTeamIds));
  if (!result.ok) return;

  state.presets = [
    result.value,
    ...state.presets.filter((item) => item.id !== result.value.id),
  ].slice(0, 3);
  state.notice = t("presetSaved", { name: result.value.name });
  render();
}

async function submitAction(action: BattleAction): Promise<void> {
  const code = state.room?.code;
  if (!code || state.playback !== null) return;

  sound.play("tap");
  const result = await withBusy(() => api.submitAction(code, action));
  if (!result.ok) return;

  haptic("impact");
  applyRoom(result.value.room);
}

async function leaveRoom(): Promise<void> {
  const code = state.room?.code;
  if (!code) return;

  sound.play("tap");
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
  celebratedRooms.clear();
  sound.play("confirm");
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
    sound.play("tap");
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
  clearPlayback();
  lastPlayedEventRevision = 0;
  stopStream?.();
  stopStream = null;
  state.room = null;
  state.draftTeamIds = [];
  state.view = "home";
  state.streamStatus = "off";
  state.notice = null;
  state.confirmLeave = false;
  state.copiedCode = false;
  state.logOpen = false;
  state.statsInspectSide = null;
  state.battleTab = "fight";
  updateClosingConfirmation(null);
  render();
}

function shareCode(): void {
  const code = state.room?.code;
  if (!code) return;

  sound.play("tap");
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

function triggerPlaybackHaptic(cue: HapticCue): void {
  const feedback = telegram?.HapticFeedback;
  if (!feedback) return;
  if (cue === "light" || cue === "medium" || cue === "heavy") {
    feedback.impactOccurred(cue);
  } else {
    feedback.notificationOccurred(cue);
  }
}

function updateCountdowns(): void {
  const now = Date.now();

  for (const node of document.querySelectorAll<HTMLElement>("[data-countdown]")) {
    const iso = node.dataset.countdown;
    if (!iso) continue;

    const deadline = Date.parse(iso);
    if (Number.isNaN(deadline)) continue;

    const remainingMs = Math.max(0, deadline - now);
    node.textContent = formatDuration(remainingMs);
    node.classList.toggle("is-urgent", remainingMs > 0 && remainingMs <= 15_000);
  }
}

function formatDuration(milliseconds: number): string {
  const totalSeconds = Math.ceil(milliseconds / 1_000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function scrollBattleLog(): void {
  const log = appRoot.querySelector<HTMLElement>(".battle-log");
  if (log) log.scrollTop = log.scrollHeight;
}

function handleCommand(command: string, element: HTMLElement): void {
  switch (command) {
    case "sound-toggle":
      state.soundMuted = sound.toggleMuted();
      haptic("selection");
      render();
      break;
    case "skip-playback":
      finishPlayback();
      break;
    case "battle-tab": {
      const tab = element.dataset.tab;
      if (tab === "fight" || tab === "switch") {
        state.battleTab = tab;
        sound.play("tap");
        haptic("selection");
        render();
      }
      break;
    }
    case "toggle-log":
      state.logOpen = !state.logOpen;
      sound.play("tap");
      render();
      break;
    case "inspect-stats": {
      const side = element.dataset.side;
      if (side === "mine" || side === "rival") {
        state.statsInspectSide = state.statsInspectSide === side ? null : side;
        sound.play("tap");
        render();
      }
      break;
    }
    case "retry":
      void boot();
      break;
    case "format": {
      const fmt = element.dataset.format;
      if (fmt === "3v3" || fmt === "6v6") {
        state.selectedFormat = fmt as BattleFormat;
        sound.play("tap");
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
    case "switch-to-cpu":
      void switchToCpuRoom();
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
    case "apply-preset": {
      const raw = element.dataset.presetId;
      const presetId = raw ? Number(raw) : Number.NaN;
      if (Number.isInteger(presetId)) applyPresetToDraft(presetId);
      break;
    }
    case "save-preset":
      void saveCurrentDraftPreset();
      break;
    case "toggle-reactions":
      sound.play("tap");
      state.reactionsHidden = !state.reactionsHidden;
      render();
      break;
    case "quick-reaction": {
      const emoji = element.dataset.emoji;
      if (emoji) void sendSpectatorReaction(emoji);
      break;
    }
    case "leave":
      sound.play("tap");
      state.confirmLeave = true;
      render();
      break;
    case "leave-cancel":
      sound.play("tap");
      state.confirmLeave = false;
      render();
      break;
    case "leave-confirm":
      void leaveRoom();
      break;
    case "home":
      sound.play("tap");
      state.historyMatches = null;
      goHome();
      break;
    case "toggle-history":
      sound.play("tap");
      state.historyOpen = !state.historyOpen;
      render();
      if (state.historyOpen && state.historyMatches === null && !state.historyLoading) {
        void loadMatchHistory();
      }
      break;
    case "refresh-history":
      sound.play("tap");
      void loadMatchHistory();
      break;
    default:
      break;
  }
}

appRoot.addEventListener("click", (event) => {
  sound.unlock();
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

  const commandEl = target.closest<HTMLElement>("[data-command]");
  if (!commandEl || commandEl instanceof HTMLFormElement) return;

  event.preventDefault();
  const command = commandEl.dataset.command;
  if (command) handleCommand(command, commandEl);
});

appRoot.addEventListener("submit", (event) => {
  sound.unlock();
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;

  if (form.dataset.command === "join-form") {
    event.preventDefault();
    const code = new FormData(form).get("code");
    if (typeof code === "string") void joinRoom(code);
    return;
  }

  if (form.hasAttribute("data-reaction-form")) {
    event.preventDefault();
    const message = new FormData(form).get("reaction");
    if (typeof message === "string") {
      form.reset();
      void sendSpectatorReaction(message);
    }
  }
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
