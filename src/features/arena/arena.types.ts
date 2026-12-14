import type { BattleRewardGrant } from "../../domain/battle/battleRewards.js";
import type {
  BattleAction,
  BattleEvent,
  BattleFormat,
  BattlePokemonStats,
  BattleState,
} from "../../domain/battle/types.js";

export type ArenaRoomStatus = "open" | "battle" | "finished";

export type ArenaRoomMode = "pvp" | "cpu" | "quick";

export type ArenaFinishReason = "knockout" | "forfeit" | "abandoned" | "turn_limit";

export interface ArenaParticipant {
  telegramId: number;
  userId: number | null;
  username: string;
  joinedAt: number;
  pokemonIds: number[];
  /** Team stats and moves resolved from DB when picked, frozen for the whole battle. */
  team: BattlePokemonStats[] | null;
  /** Consecutive rounds that expired without an action from this trainer. */
  consecutiveMisses: number;
}

export type ArenaLogAction = "round" | "switch" | "timeout" | "system";

export type ArenaLogEventKey =
  "battle_started" | "abandoned_win" | "abandoned_draw" | "timeout_auto";

export interface ArenaLogEntry {
  revision: number;
  at: number;
  turn: number;
  telegramId: number | null;
  action: ArenaLogAction;
  message: string;
  event?: BattleEvent | undefined;
  eventKey?: ArenaLogEventKey | undefined;
  params?: Record<string, string | number> | undefined;
}

export interface ArenaLockedTeam {
  pokemonIds: number[];
  team: BattlePokemonStats[];
}

export interface ArenaRoom {
  code: string;
  mode: ArenaRoomMode;
  format: BattleFormat;
  status: ArenaRoomStatus;
  revision: number;
  createdAt: number;
  updatedAt: number;
  creatorTelegramId: number;
  participants: ArenaParticipant[];
  spectatorIds: Set<number>;
  chatId: number | null;
  rewardsEnabled?: boolean | undefined;
  locale?: "en" | "es" | undefined;
  tournamentId?: string | undefined;
  allowedParticipantIds?: Set<number> | undefined;
  lockedTeams?: Map<number, ArenaLockedTeam> | undefined;
  state: BattleState | null;
  /** Actions submitted in secret for the current round or forced-switch phase. */
  pendingActions: Map<number, BattleAction>;
  turnDeadline: number | null;
  log: ArenaLogEntry[];
  finishReason: ArenaFinishReason | null;
  winnerTelegramId: number | null;
  rankingRecorded: boolean;
  reward: BattleRewardGrant | null;
  rematchCode: string | null;
  turnTimer: NodeJS.Timeout | null;
}

export type ArenaErrorCode =
  | "user_not_registered"
  | "empty_party"
  | "room_not_found"
  | "room_full"
  | "already_joined"
  | "already_in_room"
  | "not_participant"
  | "invalid_state"
  | "invalid_format"
  | "invalid_team"
  | "not_ready"
  | "not_your_turn"
  | "already_submitted"
  | "invalid_action"
  | "invalid_switch"
  | "pokemon_not_owned"
  | "pokemon_not_in_party"
  | "spectator_limit"
  | "not_spectator"
  | "invalid_reaction"
  | "reaction_cooldown";

export class ArenaError extends Error {
  public readonly code: ArenaErrorCode;
  public readonly status: number;

  constructor(code: ArenaErrorCode, status: number, message: string) {
    super(message);
    this.name = "ArenaError";
    this.code = code;
    this.status = status;
  }
}

export interface SpectatorReaction {
  id: string;
  roomCode: string;
  senderTelegramId: number;
  senderUsername: string;
  message: string;
  createdAt: string;
}

export type ArenaEvent =
  | { type: "room"; room: ArenaRoom }
  | { type: "turn"; room: ArenaRoom; events: BattleEvent[] }
  | { type: "finished"; room: ArenaRoom }
  | { type: "reaction"; room: ArenaRoom; reaction: SpectatorReaction };

export type ArenaListener = (event: ArenaEvent) => void;
