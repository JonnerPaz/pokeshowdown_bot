import type { BattleFormat } from "../../../domain/battle/types.js";
import type { ArenaRoomDto } from "../../../features/arena/arena.serializer.js";
import type { SpectatorReaction } from "../../../features/arena/arena.types.js";
import type {
  SerializedBattleMatch,
  SerializedProfile,
  SerializedTeamPreset,
} from "../serialize.js";
import type { PlaybackStep } from "./playback.js";
import type { RoomStreamStatus } from "./sse.js";
import type { BattleSide } from "./vfx.js";

export interface FloatingReaction extends SpectatorReaction {
  expiresAt: number;
}

export type View = "home" | "room" | "error";
export type StreamState = "off" | RoomStreamStatus;
export type BattleTab = "fight" | "switch";

export interface PlaybackFrame {
  revision: number;
  step: PlaybackStep;
  stepIndex: number;
  totalSteps: number;
}

export interface AppState {
  view: View;
  profile: SerializedProfile | null;
  room: ArenaRoomDto | null;
  selectedFormat: BattleFormat;
  /** Draft team selection in lobby (ordered: index 0 is lead). */
  draftTeamIds: number[];
  error: string | null;
  retryable: boolean;
  notice: string | null;
  busy: boolean;
  streamStatus: StreamState;
  confirmLeave: boolean;
  copiedCode: boolean;
  quickMatchQueuedFormat: BattleFormat | null;
  battleTab: BattleTab;
  logOpen: boolean;
  statsInspectSide: BattleSide | null;
  soundMuted: boolean;
  playback: PlaybackFrame | null;
  historyOpen: boolean;
  historyLoading: boolean;
  historyError: string | null;
  historyMatches: SerializedBattleMatch[] | null;
  presets: SerializedTeamPreset[];
  reactions: FloatingReaction[];
  reactionsHidden: boolean;
}
