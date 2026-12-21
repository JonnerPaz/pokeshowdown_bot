import type { BattleFormat, BattlePokemonStats } from "../../domain/battle/types.js";
import type { GroupTournamentRewardTier } from "../../domain/entities/groupSettings.js";
import type { BotLocale } from "../common/i18n.js";
import type { TournamentRewardConfig } from "./tournament.rewards.js";

export type TournamentSize = 4 | 8;

export type TournamentStatus = "registration" | "in_progress" | "finished" | "cancelled";

export type TournamentMatchStatus = "pending" | "ready" | "in_battle" | "finished";

export interface TournamentPlayer {
  telegramId: number;
  userId: number | null;
  username: string;
  locale: BotLocale;
  joinedAt: number;
  teamLabel: string | null;
  pokemonIds: number[] | null;
  team: BattlePokemonStats[] | null;
}

export interface TournamentMatch {
  id: string;
  roundIndex: number;
  matchIndex: number;
  playerAId: number | null;
  playerBId: number | null;
  winnerId: number | null;
  arenaRoomCode: string | null;
  status: TournamentMatchStatus;
  checkInDeadline: number | null;
  checkInTimer: NodeJS.Timeout | null;
  finishReason: string | null;
}

export interface Tournament {
  id: string;
  chatId: number;
  chatTitle: string | null;
  creatorTelegramId: number;
  locale: BotLocale;
  rewardTier: GroupTournamentRewardTier;
  format: BattleFormat;
  maxPlayers: TournamentSize;
  status: TournamentStatus;
  messageId: number | null;
  createdAt: number;
  registrationDeadline: number;
  registrationTimer: NodeJS.Timeout | null;
  players: TournamentPlayer[];
  rounds: TournamentMatch[][];
  championId: number | null;
  championReward: TournamentRewardConfig | null;
}

export type TournamentErrorCode =
  | "tournament_exists"
  | "tournament_not_found"
  | "invalid_state"
  | "invalid_size"
  | "invalid_format"
  | "tournament_full"
  | "already_joined"
  | "not_joined"
  | "empty_party"
  | "not_enough_players"
  | "invalid_team"
  | "pokemon_not_owned"
  | "match_not_found"
  | "invalid_winner";

export class TournamentError extends Error {
  public readonly code: TournamentErrorCode;

  constructor(code: TournamentErrorCode, message: string) {
    super(message);
    this.name = "TournamentError";
    this.code = code;
  }
}
