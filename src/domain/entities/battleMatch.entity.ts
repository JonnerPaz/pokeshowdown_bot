import type { BattleFormat } from "../battle/types.js";

export type BattleMatchFinishReason = "knockout" | "forfeit" | "abandoned" | "turn_limit";
export type BattleMatchSide = "player1" | "player2";

export interface MatchTeamMemberSnapshot {
  name: string;
  nickname?: string | null | undefined;
  isShiny: boolean;
}

export interface BattleMatchEntityProps {
  id?: number | null | undefined;
  roomCode: string;
  format: BattleFormat;
  isCpu: boolean;
  player1TelegramId: bigint;
  player1Username: string;
  player1Team: MatchTeamMemberSnapshot[];
  player2TelegramId?: bigint | null | undefined;
  player2Username: string;
  player2Team: MatchTeamMemberSnapshot[];
  winnerTelegramId?: bigint | null | undefined;
  winnerSide?: BattleMatchSide | null | undefined;
  finishReason: BattleMatchFinishReason;
  turnsPlayed: number;
  finishedAt: Date;
}

function parseTeamSnapshot(raw: unknown): MatchTeamMemberSnapshot[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    .map((item) => ({
      name: typeof item.name === "string" ? item.name : "unknown",
      nickname: typeof item.nickname === "string" ? item.nickname : null,
      isShiny: Boolean(item.isShiny),
    }));
}

export class BattleMatchEntity {
  public id: number | null;
  public roomCode: string;
  public format: BattleFormat;
  public isCpu: boolean;
  public player1TelegramId: bigint;
  public player1Username: string;
  public player1Team: MatchTeamMemberSnapshot[];
  public player2TelegramId: bigint | null;
  public player2Username: string;
  public player2Team: MatchTeamMemberSnapshot[];
  public winnerTelegramId: bigint | null;
  public winnerSide: BattleMatchSide | null;
  public finishReason: BattleMatchFinishReason;
  public turnsPlayed: number;
  public finishedAt: Date;

  constructor(props: BattleMatchEntityProps) {
    if (!props.roomCode) {
      throw new Error("BattleMatchEntity requires a roomCode");
    }
    this.id = props.id ?? null;
    this.roomCode = props.roomCode;
    this.format = props.format;
    this.isCpu = props.isCpu;
    this.player1TelegramId = props.player1TelegramId;
    this.player1Username = props.player1Username;
    this.player1Team = props.player1Team;
    this.player2TelegramId = props.player2TelegramId ?? null;
    this.player2Username = props.player2Username;
    this.player2Team = props.player2Team;
    this.winnerTelegramId = props.winnerTelegramId ?? null;
    this.winnerSide = props.winnerSide ?? null;
    this.finishReason = props.finishReason;
    this.turnsPlayed = props.turnsPlayed;
    this.finishedAt = props.finishedAt;
  }

  public static fromObject(raw: {
    id?: number | null;
    roomCode: string;
    format: string;
    isCpu: boolean;
    player1TelegramId: bigint | number;
    player1Username: string;
    player1Team: unknown;
    player2TelegramId?: bigint | number | null;
    player2Username: string;
    player2Team: unknown;
    winnerTelegramId?: bigint | number | null;
    winnerSide?: string | null;
    finishReason: string;
    turnsPlayed: number;
    finishedAt: Date;
  }): BattleMatchEntity {
    const format: BattleFormat = raw.format === "6v6" ? "6v6" : "3v3";
    const winnerSide: BattleMatchSide | null =
      raw.winnerSide === "player1" || raw.winnerSide === "player2" ? raw.winnerSide : null;

    return new BattleMatchEntity({
      id: raw.id ?? null,
      roomCode: raw.roomCode,
      format,
      isCpu: raw.isCpu,
      player1TelegramId: BigInt(raw.player1TelegramId),
      player1Username: raw.player1Username,
      player1Team: parseTeamSnapshot(raw.player1Team),
      player2TelegramId:
        raw.player2TelegramId !== undefined && raw.player2TelegramId !== null
          ? BigInt(raw.player2TelegramId)
          : null,
      player2Username: raw.player2Username,
      player2Team: parseTeamSnapshot(raw.player2Team),
      winnerTelegramId:
        raw.winnerTelegramId !== undefined && raw.winnerTelegramId !== null
          ? BigInt(raw.winnerTelegramId)
          : null,
      winnerSide,
      finishReason: raw.finishReason as BattleMatchFinishReason,
      turnsPlayed: raw.turnsPlayed,
      finishedAt: raw.finishedAt,
    });
  }
}
