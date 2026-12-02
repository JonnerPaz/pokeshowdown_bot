import type { BattleFormat } from "../../../domain/battle/types.js";
import type { ArenaRoomDto } from "../../../features/arena/arena.serializer.js";
import type { SerializedProfile } from "../serialize.js";
import type { RoomStreamStatus } from "./sse.js";

export type View = "home" | "room" | "error";
export type StreamState = "off" | RoomStreamStatus;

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
}
