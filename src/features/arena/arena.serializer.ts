import { BattleEngine } from "../../domain/battle/battleEngine.js";
import type { BattleRewardGrant } from "../../domain/battle/battleRewards.js";
import type {
  BattleEvent,
  BattleFormat,
  BattlePokemonStats,
  BattleState,
  BattleWeather,
  SideHazards,
  TrainerBattleProfile,
} from "../../domain/battle/types.js";
import type {
  ArenaFinishReason,
  ArenaLogAction,
  ArenaLogEntry,
  ArenaLogEventKey,
  ArenaParticipant,
  ArenaRoom,
  ArenaRoomMode,
  ArenaRoomStatus,
} from "./arena.types.js";

export interface ArenaParticipantPokemonDto {
  id: number | null;
  name: string;
  level: number;
  spriteUrl: string | null;
  isShiny: boolean;
  types: string[];
}

export interface ArenaParticipantDto {
  telegramId: string;
  username: string;
  joinedAt: string;
  pokemonIds: number[];
  hasPicked: boolean;
  consecutiveMisses: number;
  /** Public summary of the picked team (lead first), safe to show in the lobby. */
  team: ArenaParticipantPokemonDto[];
}

export interface ArenaBattleTrainerDto {
  telegramId: string;
  name: string;
  activeIndex: number;
  pokemon: BattlePokemonStats;
  team: BattlePokemonStats[];
}

export interface ArenaBattleDto {
  battleId: string;
  format: BattleFormat;
  turnCount: number;
  isFinished: boolean;
  winnerTelegramId: string | null;
  trainerA: ArenaBattleTrainerDto;
  trainerB: ArenaBattleTrainerDto;
  weather?: BattleWeather | null | undefined;
  hazards?: { trainerA: SideHazards; trainerB: SideHazards } | undefined;
  lastRoundEvents: BattleEvent[];
}

export interface ArenaTurnDto {
  phase: "action" | "switch";
  /** Trainers who have already locked in their choice for the current phase (choices stay hidden). */
  pendingReadyTelegramIds: string[];
  /** Trainers who must choose a replacement Pokemon before the next round starts. */
  requiredSwitchTelegramIds: string[];
  deadline: string | null;
}

export interface ArenaLogDto {
  revision: number;
  at: string;
  turn: number;
  telegramId: string | null;
  action: ArenaLogAction;
  message: string;
  event?: BattleEvent | undefined;
  eventKey?: ArenaLogEventKey | undefined;
  params?: Record<string, string | number> | undefined;
}

export interface ArenaResultDto {
  winnerTelegramId: string | null;
  reason: ArenaFinishReason;
  reward: BattleRewardGrant | null;
}

export interface ArenaRoomDto {
  code: string;
  mode: ArenaRoomMode;
  format: BattleFormat;
  status: ArenaRoomStatus;
  revision: number;
  createdAt: string;
  updatedAt: string;
  creatorTelegramId: string;
  participants: ArenaParticipantDto[];
  spectatorCount: number;
  chatId: string | null;
  tournamentId: string | null;
  battle: ArenaBattleDto | null;
  turn: ArenaTurnDto | null;
  log: ArenaLogDto[];
  result: ArenaResultDto | null;
  rematchCode: string | null;
}

export function serializeRoom(room: ArenaRoom): ArenaRoomDto {
  return {
    code: room.code,
    mode: room.mode,
    format: room.format,
    status: room.status,
    revision: room.revision,
    createdAt: new Date(room.createdAt).toISOString(),
    updatedAt: new Date(room.updatedAt).toISOString(),
    creatorTelegramId: String(room.creatorTelegramId),
    participants: room.participants.map(serializeParticipant),
    spectatorCount: room.spectatorIds.size,
    chatId: room.chatId === null ? null : String(room.chatId),
    tournamentId: room.tournamentId ?? null,
    battle: room.state ? serializeBattle(room.state) : null,
    turn:
      room.status === "battle" && room.state
        ? {
            phase: room.state.pendingSwitches.length > 0 ? "switch" : "action",
            pendingReadyTelegramIds: [...room.pendingActions.keys()].map(String),
            requiredSwitchTelegramIds: room.state.pendingSwitches.map(String),
            deadline: room.turnDeadline === null ? null : new Date(room.turnDeadline).toISOString(),
          }
        : null,
    log: room.log.map(serializeLogEntry),
    result:
      room.status === "finished" && room.finishReason
        ? {
            winnerTelegramId: room.winnerTelegramId === null ? null : String(room.winnerTelegramId),
            reason: room.finishReason,
            reward: room.reward
              ? {
                  ...room.reward,
                  balls: { ...room.reward.balls },
                }
              : null,
          }
        : null,
    rematchCode: room.rematchCode,
  };
}

function serializeParticipant(participant: ArenaParticipant): ArenaParticipantDto {
  return {
    telegramId: String(participant.telegramId),
    username: participant.username,
    joinedAt: new Date(participant.joinedAt).toISOString(),
    pokemonIds: [...participant.pokemonIds],
    hasPicked: participant.team !== null && participant.team.length > 0,
    consecutiveMisses: participant.consecutiveMisses,
    team: (participant.team ?? []).map((mon) => ({
      id: mon.id ?? null,
      name: mon.name,
      level: mon.level,
      spriteUrl: mon.spriteUrl ?? null,
      isShiny: mon.isShiny,
      types: [...mon.types],
    })),
  };
}

function cloneStatsForDto(mon: BattlePokemonStats): BattlePokemonStats {
  return {
    ...mon,
    types: [...mon.types],
    stages: { ...mon.stages },
    moves: mon.moves.map((move) => ({ ...move })),
  };
}

function serializeTrainer(trainer: TrainerBattleProfile): ArenaBattleTrainerDto {
  const active = BattleEngine.getActivePokemon(trainer);
  return {
    telegramId: String(trainer.telegramId ?? trainer.id),
    name: trainer.name,
    activeIndex: trainer.activeIndex,
    pokemon: cloneStatsForDto(active),
    team: trainer.team.map(cloneStatsForDto),
  };
}

export function serializeBattle(state: BattleState): ArenaBattleDto {
  return {
    battleId: state.battleId,
    format: state.format,
    turnCount: state.turnCount,
    isFinished: state.isFinished,
    winnerTelegramId:
      state.winnerTrainerId === undefined || state.winnerTrainerId === null
        ? null
        : String(state.winnerTrainerId),
    trainerA: serializeTrainer(state.trainerA),
    trainerB: serializeTrainer(state.trainerB),
    weather: state.weather ? { ...state.weather } : null,
    hazards: state.hazards
      ? {
          trainerA: { ...state.hazards.trainerA },
          trainerB: { ...state.hazards.trainerB },
        }
      : {
          trainerA: { stealthRock: false, spikes: 0 },
          trainerB: { stealthRock: false, spikes: 0 },
        },
    lastRoundEvents: state.lastRoundEvents.map((event) => ({ ...event })),
  };
}

function serializeLogEntry(entry: ArenaLogEntry): ArenaLogDto {
  return {
    revision: entry.revision,
    at: new Date(entry.at).toISOString(),
    turn: entry.turn,
    telegramId: entry.telegramId === null ? null : String(entry.telegramId),
    action: entry.action,
    message: entry.message,
    ...(entry.event ? { event: { ...entry.event } } : {}),
    ...(entry.eventKey ? { eventKey: entry.eventKey } : {}),
    ...(entry.params ? { params: { ...entry.params } } : {}),
  };
}
