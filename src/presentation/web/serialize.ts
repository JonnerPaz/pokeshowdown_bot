import type { BattleFormat } from "../../domain/battle/types.js";
import type {
  BattleMatchEntity,
  BattleMatchFinishReason,
  MatchTeamMemberSnapshot,
} from "../../domain/entities/battleMatch.entity.js";
import type { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import type { TeamPresetEntity } from "../../domain/entities/teamPreset.entity.js";
import type { UserEntity } from "../../domain/entities/users.entity.js";

export interface SerializedPokemon {
  id: number | null;
  name: string;
  nickname?: string;
  types: string[];
  ability: string;
  isShiny: boolean;
  timesCaught: number;
  isInParty: boolean;
  sprites: {
    frontDefault: string;
    backDefault: string;
    frontShiny: string;
    backShiny: string;
  };
}

export interface SerializedUser {
  id: number | null;
  telegramId: string | null;
  username: string;
  createdAt: string;
  wins: number;
  losses: number;
  dailyStreak: number;
  buddyPokemonId: number | null;
  pokeballs: number;
  greatballs: number;
  ultraballs: number;
  masterballs: number;
}

export interface SerializedProfile {
  user: SerializedUser;
  party: SerializedPokemon[];
  botUsername: string | null;
}

export type MatchResultForViewer = "win" | "loss" | "draw";

export interface SerializedBattleMatch {
  id: number | null;
  roomCode: string;
  format: BattleFormat;
  isCpu: boolean;
  result: MatchResultForViewer;
  opponentUsername: string;
  myTeam: MatchTeamMemberSnapshot[];
  opponentTeam: MatchTeamMemberSnapshot[];
  finishReason: BattleMatchFinishReason;
  turnsPlayed: number;
  finishedAt: string;
}

export interface SerializedTeamPreset {
  id: number | null;
  name: string;
  format: BattleFormat;
  pokemonIds: number[];
  updatedAt: string;
}

export function serializePokemon(pokemon: PokemonEntity): SerializedPokemon {
  return {
    id: pokemon.id,
    name: pokemon.name,
    ...(pokemon.nickname ? { nickname: pokemon.nickname } : {}),
    types: [...pokemon.types],
    ability: pokemon.ability,
    isShiny: pokemon.isShiny,
    timesCaught: pokemon.timesCaught,
    isInParty: pokemon.isInParty,
    sprites: { ...pokemon.sprites },
  };
}

export function serializeUser(user: UserEntity): SerializedUser {
  return {
    id: user.id,
    // Telegram ids can exceed Number.MAX_SAFE_INTEGER; JSON cannot carry BigInt.
    telegramId: user.telegramId === null ? null : user.telegramId.toString(),
    username: user.username,
    createdAt: user.createdAt.toISOString(),
    wins: user.wins,
    losses: user.losses,
    dailyStreak: user.dailyStreak,
    buddyPokemonId: user.buddyPokemonId,
    pokeballs: user.pokeballs,
    greatballs: user.greatballs,
    ultraballs: user.ultraballs,
    masterballs: user.masterballs,
  };
}

export function serializeProfile(
  user: UserEntity,
  botUsername: string | null = null,
): SerializedProfile {
  return {
    user: serializeUser(user),
    party: user.party.map(serializePokemon),
    botUsername,
  };
}

export function serializeBattleMatchForUser(
  match: BattleMatchEntity,
  viewerTelegramId: number | bigint,
): SerializedBattleMatch {
  const viewerId = BigInt(viewerTelegramId);
  const viewerIsPlayer1 = match.player1TelegramId === viewerId;
  const myTeam = viewerIsPlayer1 ? match.player1Team : match.player2Team;
  const opponentTeam = viewerIsPlayer1 ? match.player2Team : match.player1Team;
  const opponentUsername = viewerIsPlayer1 ? match.player2Username : match.player1Username;

  let result: MatchResultForViewer = "draw";
  if (match.winnerSide !== null) {
    const wonAsP1 = viewerIsPlayer1 && match.winnerSide === "player1";
    const wonAsP2 = !viewerIsPlayer1 && match.winnerSide === "player2";
    result = wonAsP1 || wonAsP2 ? "win" : "loss";
  }

  return {
    id: match.id,
    roomCode: match.roomCode,
    format: match.format,
    isCpu: match.isCpu,
    result,
    opponentUsername,
    myTeam: myTeam.map((m) => ({ ...m })),
    opponentTeam: opponentTeam.map((m) => ({ ...m })),
    finishReason: match.finishReason,
    turnsPlayed: match.turnsPlayed,
    finishedAt: match.finishedAt.toISOString(),
  };
}

export function serializeTeamPreset(preset: TeamPresetEntity): SerializedTeamPreset {
  return {
    id: preset.id,
    name: preset.name,
    format: preset.format,
    pokemonIds: [...preset.pokemonIds],
    updatedAt: preset.updatedAt.toISOString(),
  };
}
