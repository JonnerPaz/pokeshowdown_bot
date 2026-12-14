import { randomInt, randomUUID } from "node:crypto";

import { BattleEngine } from "../../domain/battle/battleEngine.js";
import {
  calculateBattleReward,
  hasAnyBallReward,
  PVP_PAIR_COOLDOWN_MS,
  rewardBucketForMode,
  type BallRewardDelta,
} from "../../domain/battle/battleRewards.js";
import {
  buildCpuTeam,
  chooseCpuAction,
  CPU_TRAINER_TELEGRAM_ID,
  CPU_TRAINER_USERNAME,
} from "../../domain/battle/cpu.js";
import type {
  BattleAction,
  BattleEvent,
  BattleFormat,
  BattlePokemonStats,
  TrainerBattleProfile,
} from "../../domain/battle/types.js";
import type { BattleMatchDataSource } from "../../domain/datasource/battleMatch.datasource.js";
import { BattleMatchEntity } from "../../domain/entities/battleMatch.entity.js";
import type { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import type { UserEntity } from "../../domain/entities/users.entity.js";
import { ArenaRoomStore } from "./arena.store.js";
import {
  ArenaError,
  type ArenaEvent,
  type ArenaFinishReason,
  type ArenaListener,
  type ArenaLockedTeam,
  type ArenaLogAction,
  type ArenaLogEventKey,
  type ArenaParticipant,
  type ArenaRoom,
  type ArenaRoomMode,
  type SpectatorReaction,
} from "./arena.types.js";

/** Total rounds allowed before the battle is declared a draw. */
export const ARENA_MAX_TURNS = 99;
export const ARENA_DEFAULT_TURN_TIMEOUT_MS = 90_000;
export const ARENA_LOBBY_TTL_MS = 15 * 60_000;
export const ARENA_FINISHED_TTL_MS = 10 * 60_000;
export const ARENA_SWEEP_INTERVAL_MS = 60_000;
export const ARENA_QUEUE_TTL_MS = 5 * 60_000;
export const MAX_SPECTATORS_PER_ROOM = 20;
export const SPECTATOR_REACTION_MAX_LENGTH = 60;
export const SPECTATOR_REACTION_COOLDOWN_MS = 3_000;

export type QuickMatchResult =
  | { status: "queued"; format: BattleFormat }
  | { status: "matched"; room: ArenaRoom }
  | { status: "idle" };

interface QuickMatchEntry {
  telegramId: number;
  user: UserEntity;
  queuedAt: number;
}

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_CODE_LENGTH = 6;
const VALID_FORMATS: readonly BattleFormat[] = ["3v3", "6v6"];

export function isBattleFormat(value: unknown): value is BattleFormat {
  return typeof value === "string" && (VALID_FORMATS as readonly string[]).includes(value);
}

export function maxTeamSizeForFormat(format: BattleFormat): number {
  return format === "6v6" ? 6 : 3;
}

export function isBattleAction(value: unknown): value is BattleAction {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.type === "move") {
    return typeof candidate.moveIndex === "number" && Number.isInteger(candidate.moveIndex);
  }
  if (candidate.type === "switch") {
    return typeof candidate.targetIndex === "number" && Number.isInteger(candidate.targetIndex);
  }
  return false;
}

export interface ArenaBattlePort {
  resolveBattlePokemon(pokemon: PokemonEntity): BattlePokemonStats | Promise<BattlePokemonStats>;
  recordBattleOutcome(
    winnerTelegramId: number | bigint,
    loserTelegramId: number | bigint,
    winningPokemonId?: number,
  ): Promise<unknown>;
  awardBattleBalls?(winnerTelegramId: number | bigint, balls: BallRewardDelta): Promise<unknown>;
}

export interface ArenaServiceOptions {
  battleService: ArenaBattlePort;
  battleMatchDataSource?: BattleMatchDataSource | undefined;
  /** Used only to break speed ties, roll accuracy/crits/damage. Injectable for tests. */
  rng?: (() => number) | undefined;
  now?: (() => number) | undefined;
  turnTimeoutMs?: number | undefined;
  /** Set to 0 to disable the background sweeper (tests). */
  sweepIntervalMs?: number | undefined;
  logger?: Pick<Console, "error" | "warn"> | undefined;
  /** Invoked once after a room transitions from lobby to active battle. */
  onBattleStarted?: ((room: ArenaRoom) => Promise<void> | void) | undefined;
  /** Invoked once after a running battle transitions to finished. */
  onFinished?: ((room: ArenaRoom) => Promise<void> | void) | undefined;
}

export class ArenaService {
  private readonly store = new ArenaRoomStore();
  private readonly listeners = new Map<string, Set<ArenaListener>>();
  private readonly quickMatchQueue = new Map<BattleFormat, QuickMatchEntry[]>();
  private readonly dailyRewardCounts = new Map<string, number>();
  private readonly pairRewardCooldowns = new Map<string, number>();
  private readonly spectatorReactionCooldowns = new Map<string, number>();
  private readonly battleService: ArenaBattlePort;
  private readonly battleMatchDataSource?: BattleMatchDataSource | undefined;
  private readonly rng: () => number;
  private readonly now: () => number;
  private readonly turnTimeoutMs: number;
  private readonly logger: Pick<Console, "error" | "warn">;
  private readonly onBattleStarted?: ((room: ArenaRoom) => Promise<void> | void) | undefined;
  private readonly onFinished?: ((room: ArenaRoom) => Promise<void> | void) | undefined;
  private sweepTimer: NodeJS.Timeout | null = null;

  public getRoomCount(): number {
    return this.store.size;
  }

  public getRoom(rawCode: string): ArenaRoom | null {
    const code = rawCode.trim().toUpperCase();
    return this.store.get(code) ?? null;
  }

  public listRooms(): ArenaRoom[] {
    return Array.from(this.store.values());
  }

  public forceCloseRoom(rawCode: string): ArenaRoom | null {
    const code = rawCode.trim().toUpperCase();
    const room = this.store.get(code);
    if (!room) return null;

    this.clearTurnTimer(room);
    for (const participant of room.participants) {
      this.store.release(participant.telegramId, room.code);
    }
    if (room.status !== "finished") {
      room.status = "finished";
      room.finishReason = "abandoned";
      room.updatedAt = this.now();
      room.revision += 1;
      this.emit({ type: "finished", room });
    }
    return room;
  }

  constructor(options: ArenaServiceOptions) {
    this.battleService = options.battleService;
    this.battleMatchDataSource = options.battleMatchDataSource;
    this.rng = options.rng ?? Math.random;
    this.now = options.now ?? Date.now;
    this.turnTimeoutMs = options.turnTimeoutMs ?? ARENA_DEFAULT_TURN_TIMEOUT_MS;
    this.logger = options.logger ?? console;
    this.onBattleStarted = options.onBattleStarted;
    this.onFinished = options.onFinished;

    const sweepIntervalMs = options.sweepIntervalMs ?? ARENA_SWEEP_INTERVAL_MS;
    if (sweepIntervalMs > 0) {
      this.sweepTimer = setInterval(() => this.sweep(), sweepIntervalMs);
      this.sweepTimer.unref?.();
    }
  }

  // ---------------------------------------------------------------------------
  // Lobby
  // ---------------------------------------------------------------------------

  public createRoom(
    user: UserEntity,
    chatId: number | null = null,
    format: BattleFormat = "3v3",
    mode: ArenaRoomMode = "pvp",
    options?: { rewardsEnabled?: boolean | undefined; locale?: "en" | "es" | undefined },
  ): ArenaRoom {
    const telegramId = this.requireTelegramId(user);
    if (!isBattleFormat(format)) {
      throw new ArenaError("invalid_format", 400, "Format must be 3v3 or 6v6");
    }
    if (user.party.length === 0) {
      throw new ArenaError("empty_party", 409, "Move at least one Pokemon to your party");
    }
    if (this.store.getActiveRoom(telegramId)) {
      throw new ArenaError("already_in_room", 409, "You are already in an active room");
    }

    this.leaveQuickMatch(telegramId);

    const now = this.now();
    const room: ArenaRoom = {
      code: this.allocateCode(),
      mode,
      format,
      status: "open",
      revision: 1,
      createdAt: now,
      updatedAt: now,
      creatorTelegramId: telegramId,
      participants: [this.toParticipant(user, now)],
      spectatorIds: new Set(),
      chatId,
      ...(options?.rewardsEnabled !== undefined ? { rewardsEnabled: options.rewardsEnabled } : {}),
      ...(options?.locale !== undefined ? { locale: options.locale } : {}),
      state: null,
      pendingActions: new Map(),
      turnDeadline: null,
      log: [],
      finishReason: null,
      winnerTelegramId: null,
      rankingRecorded: false,
      reward: null,
      rematchCode: null,
      turnTimer: null,
    };

    this.store.create(room);
    this.store.markActive(telegramId, room.code);
    this.emit({ type: "room", room });
    return room;
  }

  /**
   * Creates an open PvP room reserved for two tournament competitors whose
   * teams are already locked. Each player auto-locks their frozen team upon
   * joining, and the battle starts automatically once both check in.
   */
  public createTournamentRoom(options: {
    tournamentId: string;
    chatId: number;
    format: BattleFormat;
    players: Array<{ telegramId: number; pokemonIds: number[]; team: BattlePokemonStats[] }>;
  }): ArenaRoom {
    if (options.players.length !== 2) {
      throw new ArenaError("invalid_team", 400, "Tournament match requires exactly two players");
    }

    const [pA, pB] = options.players as [
      { telegramId: number; pokemonIds: number[]; team: BattlePokemonStats[] },
      { telegramId: number; pokemonIds: number[]; team: BattlePokemonStats[] },
    ];
    const now = this.now();
    const lockedTeams = new Map<number, ArenaLockedTeam>([
      [pA.telegramId, { pokemonIds: [...pA.pokemonIds], team: pA.team }],
      [pB.telegramId, { pokemonIds: [...pB.pokemonIds], team: pB.team }],
    ]);

    const room: ArenaRoom = {
      code: this.allocateCode(),
      mode: "pvp",
      format: options.format,
      status: "open",
      revision: 1,
      createdAt: now,
      updatedAt: now,
      creatorTelegramId: pA.telegramId,
      participants: [],
      spectatorIds: new Set(),
      chatId: options.chatId,
      tournamentId: options.tournamentId,
      allowedParticipantIds: new Set([pA.telegramId, pB.telegramId]),
      lockedTeams,
      state: null,
      pendingActions: new Map(),
      turnDeadline: null,
      log: [],
      finishReason: null,
      winnerTelegramId: null,
      rankingRecorded: false,
      reward: null,
      rematchCode: null,
      turnTimer: null,
    };

    this.store.create(room);
    this.emit({ type: "room", room });
    return room;
  }

  public createCpuRoom(user: UserEntity, format: BattleFormat = "3v3"): ArenaRoom {
    const room = this.createRoom(user, null, format, "cpu");
    room.participants.push({
      telegramId: CPU_TRAINER_TELEGRAM_ID,
      userId: null,
      username: CPU_TRAINER_USERNAME,
      joinedAt: this.now(),
      pokemonIds: [],
      team: null,
      consecutiveMisses: 0,
    });
    this.touch(room);
    this.emit({ type: "room", room });
    return room;
  }

  public joinQuickMatch(user: UserEntity, format: BattleFormat = "3v3"): QuickMatchResult {
    const telegramId = this.requireTelegramId(user);
    if (!isBattleFormat(format)) {
      throw new ArenaError("invalid_format", 400, "Format must be 3v3 or 6v6");
    }
    if (user.party.length === 0) {
      throw new ArenaError("empty_party", 409, "Move at least one Pokemon to your party");
    }
    const existing = this.store.getActiveRoom(telegramId);
    if (existing && existing.status !== "finished") {
      return { status: "matched", room: existing };
    }

    this.leaveQuickMatch(telegramId);
    const queue = this.quickMatchQueue.get(format) ?? [];

    while (queue.length > 0) {
      const rival = queue.shift()!;
      if (rival.telegramId === telegramId) continue;
      if (this.store.getActiveRoom(rival.telegramId)) continue;
      if (this.now() - rival.queuedAt >= ARENA_QUEUE_TTL_MS) continue;

      this.quickMatchQueue.set(format, queue);
      const room = this.createRoom(rival.user, null, format, "quick");
      this.joinRoom(room.code, user);
      return { status: "matched", room };
    }

    queue.push({ telegramId, user, queuedAt: this.now() });
    this.quickMatchQueue.set(format, queue);
    return { status: "queued", format };
  }

  public leaveQuickMatch(telegramId: number): void {
    for (const [format, queue] of this.quickMatchQueue) {
      const filtered = queue.filter((entry) => entry.telegramId !== telegramId);
      if (filtered.length === 0) this.quickMatchQueue.delete(format);
      else this.quickMatchQueue.set(format, filtered);
    }
  }

  public getQuickMatchStatus(telegramId: number): QuickMatchResult {
    const active = this.getCurrentRoom(telegramId);
    if (active) {
      return { status: "matched", room: active };
    }
    for (const [format, queue] of this.quickMatchQueue) {
      if (queue.some((entry) => entry.telegramId === telegramId)) {
        return { status: "queued", format };
      }
    }
    return { status: "idle" };
  }

  public spectateRoom(code: string, user: UserEntity): ArenaRoom {
    const room = this.findRoom(code);
    const telegramId = this.requireTelegramId(user);

    if (room.participants.some((p) => p.telegramId === telegramId)) {
      return room;
    }

    if (!room.spectatorIds.has(telegramId)) {
      if (room.spectatorIds.size >= MAX_SPECTATORS_PER_ROOM) {
        throw new ArenaError("spectator_limit", 429, "Too many spectators in this room");
      }
      room.spectatorIds.add(telegramId);
      this.touch(room);
      this.emit({ type: "room", room });
    }
    return room;
  }

  public joinRoom(code: string, user: UserEntity): ArenaRoom {
    const room = this.findRoom(code);
    const telegramId = this.requireTelegramId(user);

    if (room.status !== "open") {
      throw new ArenaError("invalid_state", 409, "This room is no longer accepting trainers");
    }
    if (room.allowedParticipantIds && !room.allowedParticipantIds.has(telegramId)) {
      throw new ArenaError(
        "not_participant",
        403,
        "This tournament match is reserved for its scheduled players",
      );
    }
    if (room.participants.some((participant) => participant.telegramId === telegramId)) {
      throw new ArenaError("already_joined", 409, "You are already in this room");
    }
    if (this.store.getActiveRoom(telegramId)) {
      throw new ArenaError("already_in_room", 409, "You are already in an active room");
    }
    if (room.participants.length >= 2) {
      throw new ArenaError("room_full", 409, "This room already has two trainers");
    }
    if (!room.lockedTeams?.has(telegramId) && user.party.length === 0) {
      throw new ArenaError("empty_party", 409, "Move at least one Pokemon to your party");
    }

    const participant = this.toParticipant(user, this.now());
    const locked = room.lockedTeams?.get(telegramId);
    if (locked) {
      participant.pokemonIds = [...locked.pokemonIds];
      participant.team = locked.team;
    }

    room.participants.push(participant);
    this.store.markActive(telegramId, room.code);
    this.touch(room);

    if (
      room.participants.length === 2 &&
      room.participants.every((candidate) => candidate.team !== null && candidate.team.length > 0)
    ) {
      this.beginBattle(room);
    }

    this.emit({ type: "room", room });
    return room;
  }

  public async pickTeam(code: string, user: UserEntity, pokemonIds: number[]): Promise<ArenaRoom> {
    const room = this.findRoom(code);
    const participant = this.requireParticipant(room, this.requireTelegramId(user));

    if (room.tournamentId) {
      throw new ArenaError(
        "invalid_state",
        409,
        "Tournament teams are locked and cannot be changed",
      );
    }

    if (room.status !== "open") {
      throw new ArenaError("invalid_state", 409, "The battle already started");
    }

    const maxSize = maxTeamSizeForFormat(room.format);
    const uniqueIds = [...new Set(pokemonIds)];
    if (
      pokemonIds.length === 0 ||
      uniqueIds.length !== pokemonIds.length ||
      pokemonIds.length > maxSize
    ) {
      throw new ArenaError(
        "invalid_team",
        400,
        `Select between 1 and ${maxSize} unique party Pokemon for ${room.format}`,
      );
    }

    const selectedEntities: PokemonEntity[] = [];
    for (const pokemonId of pokemonIds) {
      const pokemon = user.pokemons.find((candidate) => candidate.id === pokemonId);
      if (!pokemon) {
        throw new ArenaError("pokemon_not_owned", 403, "You do not own that Pokemon");
      }
      if (!pokemon.isInParty) {
        throw new ArenaError("pokemon_not_in_party", 409, "Move that Pokemon to your party first");
      }
      selectedEntities.push(pokemon);
    }

    const resolvedTeam: BattlePokemonStats[] = [];
    for (const pokemon of selectedEntities) {
      const stats = await this.battleService.resolveBattlePokemon(pokemon);
      // resolveBattlePokemon escapes the name for Markdown; the web API wants it raw.
      resolvedTeam.push({ ...stats, name: pokemon.nickname ?? pokemon.name });
    }

    if (
      room.status !== "open" ||
      !room.participants.includes(participant) ||
      this.store.get(room.code) !== room
    ) {
      throw new ArenaError("invalid_state", 409, "The room is no longer available");
    }

    participant.pokemonIds = [...pokemonIds];
    participant.team = resolvedTeam;

    // In CPU practice rooms, auto-generate a matched CPU team as soon as the trainer locks in.
    if (room.mode === "cpu") {
      const cpuParticipant = room.participants.find(
        (candidate) => candidate.telegramId === CPU_TRAINER_TELEGRAM_ID,
      );
      if (cpuParticipant) {
        const avgCatches =
          resolvedTeam.reduce((sum, mon) => sum + mon.timesCaught, 0) / resolvedTeam.length;
        const cpuTeam = buildCpuTeam(room.format, resolvedTeam.length, avgCatches, this.rng);
        cpuParticipant.team = cpuTeam;
        cpuParticipant.pokemonIds = cpuTeam.map((m) => m.id ?? -1);
      }
    }

    this.touch(room);

    if (
      room.participants.length === 2 &&
      room.participants.every((candidate) => candidate.team !== null && candidate.team.length > 0)
    ) {
      this.beginBattle(room);
    }
    this.emit({ type: "room", room });
    return room;
  }

  public async leaveRoom(code: string, user: UserEntity): Promise<ArenaRoom | null> {
    const room = this.findRoom(code);
    const telegramId = this.requireTelegramId(user);

    if (room.spectatorIds.has(telegramId)) {
      room.spectatorIds.delete(telegramId);
      if (room.status !== "finished") {
        this.touch(room);
        this.emit({ type: "room", room });
      }
      return null;
    }

    const participant = this.requireParticipant(room, telegramId);

    if (room.status === "battle") {
      return this.forfeit(room, participant);
    }

    if (room.status !== "open") {
      throw new ArenaError("invalid_state", 409, "This room is already finished");
    }

    if (room.creatorTelegramId === telegramId) {
      this.closeLobby(room);
      return null;
    }

    room.participants = room.participants.filter(
      (candidate) => candidate.telegramId !== participant.telegramId,
    );
    this.store.release(telegramId, room.code);
    this.touch(room);
    this.emit({ type: "room", room });
    return room;
  }

  public requestRematch(code: string, user: UserEntity): ArenaRoom {
    const finishedRoom = this.findRoom(code);
    const telegramId = this.requireTelegramId(user);
    this.requireParticipant(finishedRoom, telegramId);

    if (finishedRoom.status !== "finished") {
      throw new ArenaError("invalid_state", 409, "Rematch is only available after the battle ends");
    }
    if (finishedRoom.tournamentId) {
      throw new ArenaError("invalid_state", 409, "Tournament matches advance via the bracket");
    }
    if (this.store.getActiveRoom(telegramId)) {
      throw new ArenaError("already_in_room", 409, "You are already in an active room");
    }

    if (finishedRoom.rematchCode) {
      const existing = this.store.get(finishedRoom.rematchCode);
      if (existing && existing.status === "open") {
        if (existing.participants.some((p) => p.telegramId === telegramId)) {
          return existing;
        }
        if (existing.participants.length < 2) {
          return this.joinRoom(existing.code, user);
        }
      }
    }

    if (finishedRoom.mode === "cpu") {
      const cpuRematch = this.createCpuRoom(user, finishedRoom.format);
      finishedRoom.rematchCode = cpuRematch.code;
      this.touch(finishedRoom);
      return cpuRematch;
    }

    const nextRoom = this.createRoom(user, finishedRoom.chatId, finishedRoom.format);
    finishedRoom.rematchCode = nextRoom.code;
    this.touch(finishedRoom);
    this.emit({ type: "room", room: finishedRoom });
    return nextRoom;
  }

  // ---------------------------------------------------------------------------
  // Battle (simultaneous singles rounds + forced switches)
  // ---------------------------------------------------------------------------

  private beginBattle(room: ArenaRoom): void {
    const [first, second] = room.participants;
    if (!first || !second) return;

    room.state = BattleEngine.initBattle(
      room.code,
      this.toBattleProfile(first),
      this.toBattleProfile(second),
      room.format,
      this.rng,
    );
    room.status = "battle";
    room.pendingActions.clear();

    const leadA = BattleEngine.getActivePokemon(room.state.trainerA);
    const leadB = BattleEngine.getActivePokemon(room.state.trainerB);
    this.appendLog(
      room,
      "system",
      null,
      `Battle started (${room.format}): ${first.username} (${leadA.name}) vs ${second.username} (${leadB.name}).`,
      {
        eventKey: "battle_started",
        params: {
          format: room.format,
          trainerA: first.username,
          pokemonA: leadA.name,
          trainerB: second.username,
          pokemonB: leadB.name,
        },
      },
    );
    this.armTurnTimer(room);
    if (this.onBattleStarted) {
      Promise.resolve(this.onBattleStarted(room)).catch((error: unknown) => {
        this.logger.error("arena onBattleStarted callback failed", { error, code: room.code });
      });
    }
  }

  public async submitAction(
    code: string,
    user: UserEntity,
    rawAction: unknown,
  ): Promise<{ room: ArenaRoom; resolved: boolean; events: BattleEvent[] }> {
    const room = this.findRoom(code);
    const participant = this.requireParticipant(room, this.requireTelegramId(user));

    if (room.status !== "battle" || !room.state) {
      throw new ArenaError("invalid_state", 409, "This room is not in battle");
    }
    if (!isBattleAction(rawAction)) {
      throw new ArenaError(
        "invalid_action",
        400,
        "Action must be { type: 'move', moveIndex } or { type: 'switch', targetIndex }",
      );
    }

    const state = room.state;
    const trainer = this.trainerProfileOf(state, participant.telegramId);
    if (!trainer) {
      throw new ArenaError("not_participant", 403, "You are not part of this battle");
    }

    const isForcedSwitchPhase = state.pendingSwitches.length > 0;

    if (isForcedSwitchPhase) {
      const mustSwitch = state.pendingSwitches.some((id) => Number(id) === participant.telegramId);
      if (!mustSwitch) {
        throw new ArenaError("not_your_turn", 403, "Waiting for your rival to send out a Pokemon");
      }
      if (rawAction.type !== "switch") {
        throw new ArenaError("invalid_switch", 400, "You must switch to a healthy Pokemon");
      }
      const validIndices = BattleEngine.getAvailableSwitchIndices(trainer);
      if (!validIndices.includes(rawAction.targetIndex)) {
        throw new ArenaError("invalid_switch", 400, "Selected Pokemon cannot be switched in");
      }
    } else {
      this.validateRoundAction(trainer, rawAction);
    }

    if (room.pendingActions.has(participant.telegramId)) {
      throw new ArenaError(
        "already_submitted",
        409,
        "You already locked in your action this round",
      );
    }

    participant.consecutiveMisses = 0;
    room.pendingActions.set(participant.telegramId, rawAction);

    // In CPU practice mode, immediately compute the AI's action for this phase.
    if (room.mode === "cpu" && !room.pendingActions.has(CPU_TRAINER_TELEGRAM_ID)) {
      const cpuMustAct =
        !isForcedSwitchPhase ||
        state.pendingSwitches.some((id) => Number(id) === CPU_TRAINER_TELEGRAM_ID);
      if (cpuMustAct) {
        room.pendingActions.set(
          CPU_TRAINER_TELEGRAM_ID,
          chooseCpuAction(state, CPU_TRAINER_TELEGRAM_ID, this.rng),
        );
      }
    }

    const requiredIds = isForcedSwitchPhase
      ? state.pendingSwitches.map(Number)
      : room.participants.map((p) => p.telegramId);

    const allReady = requiredIds.every((id) => room.pendingActions.has(id));
    if (!allReady) {
      this.touch(room);
      this.emit({ type: "room", room });
      return { room, resolved: false, events: [] };
    }

    const events = await this.resolvePendingPhase(room, isForcedSwitchPhase);

    // If only the CPU fainted after the round, resolve the CPU's forced switch immediately.
    if (
      room.mode === "cpu" &&
      room.status === "battle" &&
      room.state &&
      room.state.pendingSwitches.length === 1 &&
      Number(room.state.pendingSwitches[0]) === CPU_TRAINER_TELEGRAM_ID
    ) {
      room.pendingActions.set(
        CPU_TRAINER_TELEGRAM_ID,
        chooseCpuAction(room.state, CPU_TRAINER_TELEGRAM_ID, this.rng),
      );
      const switchEvents = await this.resolvePendingPhase(room, true);
      events.push(...switchEvents);
    }

    return { room, resolved: true, events };
  }

  private validateRoundAction(trainer: TrainerBattleProfile, action: BattleAction): void {
    if (action.type === "switch") {
      const validIndices = BattleEngine.getAvailableSwitchIndices(trainer);
      if (!validIndices.includes(action.targetIndex)) {
        throw new ArenaError("invalid_switch", 400, "Selected Pokemon cannot be switched in");
      }
      return;
    }

    const active = BattleEngine.getActivePokemon(trainer);
    if (action.moveIndex < 0 || action.moveIndex >= active.moves.length) {
      throw new ArenaError("invalid_action", 400, "Invalid move index");
    }
  }

  private async resolvePendingPhase(
    room: ArenaRoom,
    isForcedSwitchPhase: boolean,
  ): Promise<BattleEvent[]> {
    const state = room.state!;
    let resolution;

    if (isForcedSwitchPhase) {
      const switches = state.pendingSwitches.map((id) => {
        const action = room.pendingActions.get(Number(id));
        if (!action || action.type !== "switch") {
          throw new ArenaError("invalid_switch", 400, "Missing switch target");
        }
        return { trainerId: id, targetIndex: action.targetIndex };
      });
      resolution = BattleEngine.resolveForcedSwitches(state, switches, this.rng);
    } else {
      const idA = Number(state.trainerA.telegramId ?? state.trainerA.id);
      const idB = Number(state.trainerB.telegramId ?? state.trainerB.id);
      const actionA = room.pendingActions.get(idA)!;
      const actionB = room.pendingActions.get(idB)!;
      resolution = BattleEngine.resolveRound(state, actionA, actionB, this.rng);
    }

    room.pendingActions.clear();
    room.state = resolution.state;
    this.clearTurnTimer(room);
    room.turnDeadline = null;
    this.touch(room);

    const logKind: ArenaLogAction = isForcedSwitchPhase ? "switch" : "round";
    resolution.logMessages.forEach((msg, index) => {
      const ev = resolution.events[index];
      this.appendLog(room, logKind, null, msg, ev ? { event: ev } : undefined);
    });

    await this.afterPhase(room, resolution.events);
    return resolution.events;
  }

  private async forfeit(room: ArenaRoom, participant: ArenaParticipant): Promise<ArenaRoom> {
    const opponent = this.opponentOf(room, participant.telegramId);
    await this.finishBattle(room, "forfeit", opponent?.telegramId ?? null, true);
    return room;
  }

  // ---------------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------------

  public canWatchRoom(room: ArenaRoom, telegramId: number): boolean {
    return (
      room.participants.some((entry) => entry.telegramId === telegramId) ||
      room.spectatorIds.has(telegramId)
    );
  }

  public getRoomFor(code: string, telegramId: number): ArenaRoom {
    const room = this.findRoom(code);
    if (!this.canWatchRoom(room, telegramId)) {
      throw new ArenaError("not_participant", 403, "You are not part of this room");
    }
    return room;
  }

  public getCurrentRoom(telegramId: number): ArenaRoom | null {
    const room = this.store.getActiveRoom(telegramId);
    if (!room || room.status === "finished") return null;
    return room;
  }

  public subscribe(code: string, listener: ArenaListener): () => void {
    const normalized = code.trim().toUpperCase();
    const listeners = this.listeners.get(normalized) ?? new Set<ArenaListener>();
    listeners.add(listener);
    this.listeners.set(normalized, listeners);

    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) {
        this.listeners.delete(normalized);
      }
    };
  }

  public sendSpectatorReaction(
    code: string,
    user: UserEntity,
    rawMessage: string,
  ): SpectatorReaction {
    const room = this.findRoom(code);
    if (room.status === "finished") {
      throw new ArenaError("invalid_state", 409, "Cannot react in a finished battle");
    }

    const telegramId = this.requireTelegramId(user);
    if (!room.spectatorIds.has(telegramId)) {
      throw new ArenaError(
        "not_spectator",
        403,
        "Only active spectators can send battle reactions",
      );
    }

    const message = rawMessage.replace(/[\r\n]+/g, " ").trim();
    if (!message || Array.from(message).length > SPECTATOR_REACTION_MAX_LENGTH) {
      throw new ArenaError(
        "invalid_reaction",
        400,
        `Reaction must be 1–${SPECTATOR_REACTION_MAX_LENGTH} characters`,
      );
    }

    const nowMs = this.now();
    const cooldownKey = `${room.code}:${telegramId}`;
    const lastAt = this.spectatorReactionCooldowns.get(cooldownKey);
    if (lastAt !== undefined && nowMs - lastAt < SPECTATOR_REACTION_COOLDOWN_MS) {
      throw new ArenaError("reaction_cooldown", 429, "Please wait before sending another reaction");
    }

    this.spectatorReactionCooldowns.set(cooldownKey, nowMs);
    const reaction: SpectatorReaction = {
      id: randomUUID(),
      roomCode: room.code,
      senderTelegramId: telegramId,
      senderUsername: user.username,
      message,
      createdAt: new Date(nowMs).toISOString(),
    };

    this.emit({ type: "reaction", room, reaction });
    return reaction;
  }

  public destroy(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    for (const room of this.store.values()) {
      this.clearTurnTimer(room);
    }
    this.listeners.clear();
    this.quickMatchQueue.clear();
    this.dailyRewardCounts.clear();
    this.pairRewardCooldowns.clear();
    this.spectatorReactionCooldowns.clear();
    this.store.clear();
  }

  // ---------------------------------------------------------------------------
  // Phase resolution & timeouts
  // ---------------------------------------------------------------------------

  private async afterPhase(room: ArenaRoom, events: BattleEvent[]): Promise<void> {
    if (!room.state) return;

    const battleEnded = room.state.isFinished || room.state.turnCount > ARENA_MAX_TURNS;
    if (!battleEnded) {
      this.armTurnTimer(room);
    }
    this.emit({ type: "turn", room, events });

    if (room.state.isFinished) {
      const winnerId =
        room.state.winnerTrainerId !== undefined ? Number(room.state.winnerTrainerId) : null;
      await this.finishBattle(
        room,
        "knockout",
        winnerId !== null && Number.isFinite(winnerId) ? winnerId : null,
        winnerId !== null && Number.isFinite(winnerId),
      );
      return;
    }

    if (room.state.turnCount > ARENA_MAX_TURNS) {
      await this.finishBattle(room, "turn_limit", null, false);
    }
  }

  private async handleTurnTimeout(code: string, deadline: number): Promise<void> {
    const room = this.store.get(code);
    if (!room || room.status !== "battle" || !room.state || room.turnDeadline !== deadline) return;

    const state = room.state;
    const isForcedSwitchPhase = state.pendingSwitches.length > 0;
    const requiredIds = isForcedSwitchPhase
      ? state.pendingSwitches.map(Number)
      : room.participants.map((p) => p.telegramId);

    const missingParticipants = requiredIds
      .filter((id) => !room.pendingActions.has(id))
      .map((id) => room.participants.find((p) => p.telegramId === id))
      .filter((p): p is ArenaParticipant => p !== undefined);

    for (const missing of missingParticipants) {
      missing.consecutiveMisses += 1;
    }
    room.updatedAt = this.now();

    const abandoned = missingParticipants.filter((p) => p.consecutiveMisses >= 2);
    if (abandoned.length > 0) {
      const presentWinner =
        abandoned.length === 1
          ? (() => {
              const opp = this.opponentOf(room, abandoned[0]!.telegramId);
              return opp && opp.consecutiveMisses === 0 ? opp : null;
            })()
          : null;

      this.touch(room);
      this.appendLog(
        room,
        "system",
        null,
        presentWinner
          ? `${abandoned[0]!.username} missed two turns in a row. ${presentWinner.username} wins by abandonment.`
          : `Both trainers timed out. No contest.`,
        presentWinner
          ? {
              eventKey: "abandoned_win",
              params: { loser: abandoned[0]!.username, winner: presentWinner.username },
            }
          : { eventKey: "abandoned_draw" },
      );
      await this.finishBattle(
        room,
        "abandoned",
        presentWinner?.telegramId ?? null,
        presentWinner !== null,
      );
      return;
    }

    // Fill default action for timed-out trainer(s) and resolve the phase.
    for (const missing of missingParticipants) {
      const trainer = this.trainerProfileOf(state, missing.telegramId);
      if (!trainer) continue;

      if (isForcedSwitchPhase) {
        const nextIdx = BattleEngine.getAvailableSwitchIndices(trainer)[0];
        if (nextIdx !== undefined) {
          room.pendingActions.set(missing.telegramId, { type: "switch", targetIndex: nextIdx });
        }
      } else {
        room.pendingActions.set(missing.telegramId, BattleEngine.getDefaultAction(trainer));
      }
      this.appendLog(
        room,
        "timeout",
        missing.telegramId,
        `${missing.username} timed out and acted automatically.`,
        { eventKey: "timeout_auto", params: { trainer: missing.username } },
      );
    }

    await this.resolvePendingPhase(room, isForcedSwitchPhase);
  }

  private async finishBattle(
    room: ArenaRoom,
    reason: ArenaFinishReason,
    winnerTelegramId: number | null,
    ranked: boolean,
  ): Promise<void> {
    this.transitionToFinished(room, reason, winnerTelegramId);

    // Practice matches against the CPU are never ranked.
    const shouldRank = ranked && room.mode !== "cpu";
    const winner =
      winnerTelegramId !== null
        ? (room.participants.find((participant) => participant.telegramId === winnerTelegramId) ??
          null)
        : null;
    const loser =
      winnerTelegramId !== null
        ? (room.participants.find((participant) => participant.telegramId !== winnerTelegramId) ??
          null)
        : null;

    let winnerNewTotalWins: number | undefined;
    let mvpPokemonName: string | undefined;

    if (shouldRank && winner && loser) {
      const winningTrainer = room.state
        ? this.trainerProfileOf(room.state, winner.telegramId)
        : null;
      const activePokemon = winningTrainer ? BattleEngine.getActivePokemon(winningTrainer) : null;
      const activePokemonId = activePokemon?.id ?? winner.pokemonIds[0];

      try {
        const outcome = await this.battleService.recordBattleOutcome(
          winner.telegramId,
          loser.telegramId,
          activePokemonId ?? undefined,
        );
        room.rankingRecorded = true;
        const parsed = this.extractOutcomeSummary(outcome);
        winnerNewTotalWins = parsed.winnerWins;
        mvpPokemonName = parsed.upgradedPokemonName ?? activePokemon?.name;
      } catch (error) {
        this.logger.error("arena ranking update failed", { error, code: room.code });
      }
    }

    await this.applyVictoryRewards(room, reason, winnerTelegramId, loser?.telegramId ?? null, {
      winnerNewTotalWins,
      mvpPokemonName,
      mvpCatchBoost: shouldRank && room.rankingRecorded ? 1 : 0,
    });

    await this.recordFinishedMatch(room, reason, winnerTelegramId);

    this.emit({ type: "finished", room });

    if (this.onFinished) {
      try {
        await this.onFinished(room);
      } catch (error) {
        this.logger.error("arena onFinished hook failed", { error, code: room.code });
      }
    }
  }

  private extractOutcomeSummary(outcome: unknown): {
    winnerWins?: number | undefined;
    upgradedPokemonName?: string | undefined;
  } {
    if (typeof outcome !== "object" || outcome === null) return {};
    const record = outcome as {
      winner?: { wins?: unknown } | null;
      upgradedPokemon?: { name?: unknown; nickname?: unknown } | null;
    };
    const winnerWins = typeof record.winner?.wins === "number" ? record.winner.wins : undefined;
    const upgradedPokemonName =
      typeof record.upgradedPokemon?.nickname === "string" && record.upgradedPokemon.nickname
        ? record.upgradedPokemon.nickname
        : typeof record.upgradedPokemon?.name === "string"
          ? record.upgradedPokemon.name
          : undefined;
    return { winnerWins, upgradedPokemonName };
  }

  private async recordFinishedMatch(
    room: ArenaRoom,
    reason: ArenaFinishReason,
    winnerTelegramId: number | null,
  ): Promise<void> {
    if (!this.battleMatchDataSource) return;
    const p1 = room.participants[0];
    const p2 = room.participants[1];
    if (!p1 || !p2) return;

    const toSnapshot = (team: ArenaParticipant["team"]) =>
      (team ?? []).map((mon) => ({
        name: mon.name,
        nickname: mon.nickname ?? null,
        isShiny: Boolean(mon.isShiny),
      }));

    const winnerSide =
      winnerTelegramId === null
        ? null
        : winnerTelegramId === p1.telegramId
          ? "player1"
          : winnerTelegramId === p2.telegramId
            ? "player2"
            : null;

    try {
      await this.battleMatchDataSource.recordMatch(
        new BattleMatchEntity({
          roomCode: room.code,
          format: room.format,
          isCpu: room.mode === "cpu",
          player1TelegramId: BigInt(p1.telegramId),
          player1Username: p1.username,
          player1Team: toSnapshot(p1.team),
          player2TelegramId: room.mode === "cpu" ? null : BigInt(p2.telegramId),
          player2Username: p2.username,
          player2Team: toSnapshot(p2.team),
          winnerTelegramId:
            winnerTelegramId !== null && (room.mode !== "cpu" || winnerTelegramId === p1.telegramId)
              ? BigInt(winnerTelegramId)
              : null,
          winnerSide,
          finishReason: reason,
          turnsPlayed: room.state?.turnCount ?? 0,
          finishedAt: new Date(room.updatedAt || this.now()),
        }),
      );
    } catch (error) {
      this.logger.error("arena battle match history insert failed", { error, code: room.code });
    }
  }

  private async applyVictoryRewards(
    room: ArenaRoom,
    reason: ArenaFinishReason,
    winnerTelegramId: number | null,
    loserTelegramId: number | null,
    meta: {
      winnerNewTotalWins?: number | undefined;
      mvpPokemonName?: string | undefined;
      mvpCatchBoost: number;
    },
  ): Promise<void> {
    if (room.rewardsEnabled === false) {
      room.reward = null;
      return;
    }

    const now = this.now();
    const isDraw = winnerTelegramId === null;
    const isCpuWinner = winnerTelegramId === CPU_TRAINER_TELEGRAM_ID;
    const dailyKey =
      winnerTelegramId !== null && !isCpuWinner
        ? this.dailyRewardKey(winnerTelegramId, room.mode, now)
        : null;
    const dailyRewardsUsed = dailyKey ? (this.dailyRewardCounts.get(dailyKey) ?? 0) : 0;

    const pairKey =
      room.mode !== "cpu" && winnerTelegramId !== null && loserTelegramId !== null && !isCpuWinner
        ? `${winnerTelegramId}:${loserTelegramId}`
        : null;
    const lastPairRewardAt = pairKey ? this.pairRewardCooldowns.get(pairKey) : undefined;
    const pairOnCooldown =
      lastPairRewardAt !== undefined && now - lastPairRewardAt < PVP_PAIR_COOLDOWN_MS;

    const reward = calculateBattleReward({
      mode: room.mode,
      format: room.format,
      finishReason: reason,
      turnCount: room.state?.turnCount ?? 0,
      isDraw,
      isCpuWinner,
      winnerNewTotalWins: meta.winnerNewTotalWins,
      mvpPokemonName: meta.mvpPokemonName,
      mvpCatchBoost: meta.mvpCatchBoost,
      dailyRewardsUsed,
      pairOnCooldown,
    });

    if (reward.granted && winnerTelegramId !== null && hasAnyBallReward(reward.balls)) {
      try {
        if (this.battleService.awardBattleBalls) {
          await this.battleService.awardBattleBalls(winnerTelegramId, reward.balls);
        }
        if (dailyKey) {
          this.dailyRewardCounts.set(dailyKey, dailyRewardsUsed + 1);
        }
        if (pairKey) {
          this.pairRewardCooldowns.set(pairKey, now);
        }
      } catch (error) {
        this.logger.error("arena reward payout failed", { error, code: room.code });
        room.reward = null;
        return;
      }
    }

    room.reward = reward;
  }

  private utcDayKey(timestampMs: number): string {
    return new Date(timestampMs).toISOString().slice(0, 10);
  }

  private dailyRewardKey(telegramId: number, mode: ArenaRoomMode, timestampMs: number): string {
    return `${this.utcDayKey(timestampMs)}:${telegramId}:${rewardBucketForMode(mode)}`;
  }

  private transitionToFinished(
    room: ArenaRoom,
    reason: ArenaFinishReason,
    winnerTelegramId: number | null,
  ): void {
    this.clearTurnTimer(room);
    room.pendingActions.clear();
    room.status = "finished";
    room.finishReason = reason;
    room.winnerTelegramId = winnerTelegramId;
    room.turnDeadline = null;
    this.touch(room);

    for (const participant of room.participants) {
      this.store.release(participant.telegramId, room.code);
    }
  }

  private closeLobby(room: ArenaRoom): void {
    this.transitionToFinished(room, "abandoned", null);
    this.emit({ type: "finished", room });
    this.store.delete(room.code);
  }

  // ---------------------------------------------------------------------------
  // Timers and cleanup
  // ---------------------------------------------------------------------------

  private armTurnTimer(room: ArenaRoom): void {
    this.clearTurnTimer(room);
    const deadline = this.now() + this.turnTimeoutMs;
    room.turnDeadline = deadline;

    const timer = setTimeout(() => {
      void this.handleTurnTimeout(room.code, deadline).catch((error: unknown) => {
        this.logger.error("arena turn timeout failed", { error, code: room.code });
      });
    }, this.turnTimeoutMs);

    timer.unref?.();
    room.turnTimer = timer;
  }

  private clearTurnTimer(room: ArenaRoom): void {
    if (room.turnTimer) {
      clearTimeout(room.turnTimer);
      room.turnTimer = null;
    }
  }

  private sweep(): void {
    const now = this.now();

    for (const room of this.store.values()) {
      if (room.status === "finished") {
        if (now - room.updatedAt >= ARENA_FINISHED_TTL_MS) {
          this.store.delete(room.code);
        }
        continue;
      }

      if (room.status === "open" && now - room.updatedAt >= ARENA_LOBBY_TTL_MS) {
        this.closeLobby(room);
      }
    }

    for (const [format, queue] of this.quickMatchQueue) {
      const fresh = queue.filter((entry) => now - entry.queuedAt < ARENA_QUEUE_TTL_MS);
      if (fresh.length === 0) this.quickMatchQueue.delete(format);
      else this.quickMatchQueue.set(format, fresh);
    }

    const todayPrefix = `${this.utcDayKey(now)}:`;
    for (const key of this.dailyRewardCounts.keys()) {
      if (!key.startsWith(todayPrefix)) {
        this.dailyRewardCounts.delete(key);
      }
    }

    for (const [pairKey, rewardedAt] of this.pairRewardCooldowns) {
      if (now - rewardedAt >= PVP_PAIR_COOLDOWN_MS) {
        this.pairRewardCooldowns.delete(pairKey);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private requireTelegramId(user: UserEntity): number {
    if (user.telegramId === null) {
      throw new ArenaError("user_not_registered", 409, "Trainer is not registered");
    }
    return Number(user.telegramId);
  }

  private findRoom(rawCode: string): ArenaRoom {
    const code = rawCode.trim().toUpperCase();
    const room = this.store.get(code);
    if (!room) {
      throw new ArenaError("room_not_found", 404, "Room not found");
    }
    return room;
  }

  private requireParticipant(room: ArenaRoom, telegramId: number): ArenaParticipant {
    const participant = room.participants.find((entry) => entry.telegramId === telegramId);
    if (!participant) {
      throw new ArenaError("not_participant", 403, "You are not part of this room");
    }
    return participant;
  }

  private opponentOf(room: ArenaRoom, telegramId: number): ArenaParticipant | null {
    return room.participants.find((entry) => entry.telegramId !== telegramId) ?? null;
  }

  private trainerProfileOf(
    state: NonNullable<ArenaRoom["state"]>,
    telegramId: number,
  ): TrainerBattleProfile | null {
    if (Number(state.trainerA.telegramId ?? state.trainerA.id) === telegramId) {
      return state.trainerA;
    }
    if (Number(state.trainerB.telegramId ?? state.trainerB.id) === telegramId) {
      return state.trainerB;
    }
    return null;
  }

  private toParticipant(user: UserEntity, now: number): ArenaParticipant {
    return {
      telegramId: this.requireTelegramId(user),
      userId: user.id,
      username: user.username,
      joinedAt: now,
      pokemonIds: [],
      team: null,
      consecutiveMisses: 0,
    };
  }

  private toBattleProfile(participant: ArenaParticipant): TrainerBattleProfile {
    if (!participant.team || participant.team.length === 0) {
      throw new ArenaError("not_ready", 409, "Trainer has no battle team");
    }
    return {
      id: participant.telegramId,
      telegramId: participant.telegramId,
      name: participant.username,
      team: participant.team.map((mon) => ({ ...mon })),
      activeIndex: 0,
    };
  }

  private allocateCode(): string {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      let code = "";
      for (let index = 0; index < ROOM_CODE_LENGTH; index += 1) {
        code += ROOM_ALPHABET.charAt(randomInt(ROOM_ALPHABET.length));
      }
      if (!this.store.get(code)) return code;
    }
    throw new Error("Could not allocate a unique room code");
  }

  private touch(room: ArenaRoom): void {
    room.revision += 1;
    room.updatedAt = this.now();
  }

  private appendLog(
    room: ArenaRoom,
    action: ArenaLogAction,
    telegramId: number | null,
    message: string,
    meta?: {
      event?: BattleEvent | undefined;
      eventKey?: ArenaLogEventKey | undefined;
      params?: Record<string, string | number> | undefined;
    },
  ): void {
    room.log.push({
      revision: room.revision,
      at: this.now(),
      turn: room.state?.turnCount ?? 0,
      telegramId,
      action,
      message,
      ...(meta?.event ? { event: meta.event } : {}),
      ...(meta?.eventKey ? { eventKey: meta.eventKey } : {}),
      ...(meta?.params ? { params: meta.params } : {}),
    });
  }

  private emit(event: ArenaEvent): void {
    const listeners = this.listeners.get(event.room.code);
    if (!listeners) return;

    for (const listener of [...listeners]) {
      try {
        listener(event);
      } catch (error) {
        this.logger.error("arena listener failed", { error, code: event.room.code });
      }
    }
  }
}
