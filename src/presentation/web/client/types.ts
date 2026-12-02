import type { BattleFormat } from "../../../domain/battle/types.js";
import type { ArenaRoomDto } from "../../../features/arena/arena.serializer.js";
import type { SerializedProfile } from "../serialize.js";
import type { RoomStreamStatus } from "./sse.js";

export type View = "home" | "room" | "error";
export type StreamState = "off" | RoomStreamStatus;

export interface RoundAnimationState {
  revision: number;
  damagedTrainerIds: string[];
  critTrainerIds: string[];
  healedTrainerIds: string[];
  buffTrainerIds: string[];
  /** Floating badge text per trainerId (e.g. "-42 HP", "+24 HP"). */
  floatByTrainerId: Record<string, string>;
  /** Previous HP percentage per trainerId so HP bars transition smoothly after render. */
  prevHpPercentByTrainerId: Record<string, number>;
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
  roundAnimation: RoundAnimationState | null;
}
