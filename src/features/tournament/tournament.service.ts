import { randomUUID } from "node:crypto";

import type { BattleFormat, BattlePokemonStats } from "../../domain/battle/types.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import type { GroupTournamentRewardTier } from "../../domain/entities/groupSettings.js";
import type { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import type { UserEntity } from "../../domain/entities/users.entity.js";
import {
  isBattleFormat,
  maxTeamSizeForFormat,
  type ArenaBattlePort,
  type ArenaService,
} from "../arena/arena.service.js";
import type { ArenaRoom } from "../arena/arena.types.js";
import type { BotLocale } from "../common/i18n.js";
import {
  GENEROUS_REWARD_COOLDOWN_MS,
  hasTournamentReward,
  TOURNAMENT_REWARDS,
  TOURNAMENT_REWARD_TIERS,
  type TournamentRewardConfig,
} from "./tournament.rewards.js";
import {
  TournamentError,
  type Tournament,
  type TournamentMatch,
  type TournamentPlayer,
  type TournamentSize,
} from "./tournament.types.js";

export const TOURNAMENT_REGISTRATION_MS = 5 * 60_000;
export const TOURNAMENT_CHECKIN_MS = 3 * 60_000;
export const TOURNAMENT_MIN_PLAYERS = 4;

export interface TournamentCallbacks {
  onLobbyUpdated?: ((tournament: Tournament) => Promise<void> | void) | undefined;
  onTournamentStarted?: ((tournament: Tournament) => Promise<void> | void) | undefined;
  onRegistrationExpired?: ((tournament: Tournament) => Promise<void> | void) | undefined;
  onMatchReady?:
    ((tournament: Tournament, match: TournamentMatch) => Promise<void> | void) | undefined;
  onPlayerUpNext?:
    | ((tournament: Tournament, winnerId: number, nextRoundIndex: number) => Promise<void> | void)
    | undefined;
  onMatchTimeoutNeedsAdmin?:
    ((tournament: Tournament, match: TournamentMatch) => Promise<void> | void) | undefined;
  onMatchFinished?:
    ((tournament: Tournament, match: TournamentMatch) => Promise<void> | void) | undefined;
  onChampion?: ((tournament: Tournament) => Promise<void> | void) | undefined;
}

export interface TournamentServiceOptions {
  arena: ArenaService;
  battleService: Pick<ArenaBattlePort, "resolveBattlePokemon">;
  userDataSource?: Pick<UserDataSource, "addBalls"> | undefined;
  rewards?: Partial<Record<TournamentSize, TournamentRewardConfig>> | undefined;
  now?: (() => number) | undefined;
  rng?: (() => number) | undefined;
  registrationMs?: number | undefined;
  checkInMs?: number | undefined;
  logger?: Pick<Console, "error" | "warn"> | undefined;
  callbacks?: TournamentCallbacks | undefined;
}

/**
 * In-memory coordinator for group-scoped 4- or 8-player bracket tournaments.
 * Enforces strictly one active tournament per group chat, private team locking,
 * randomized seeding, linked Arena rooms, and check-in / walkover handling.
 */
export class TournamentService {
  private readonly tournaments = new Map<string, Tournament>();
  private readonly activeByChat = new Map<number, string>();
  private readonly generousWinnerCooldowns = new Map<number, number>();
  private readonly arena: ArenaService;
  private readonly battleService: Pick<ArenaBattlePort, "resolveBattlePokemon">;
  private readonly userDataSource?: Pick<UserDataSource, "addBalls"> | undefined;
  private readonly rewards: Record<TournamentSize, TournamentRewardConfig>;
  private readonly customRewardsConfigured: boolean;
  private readonly now: () => number;
  private readonly rng: () => number;
  private readonly registrationMs: number;
  private readonly checkInMs: number;
  private readonly logger: Pick<Console, "error" | "warn">;
  private callbacks: TournamentCallbacks;

  constructor(options: TournamentServiceOptions) {
    this.arena = options.arena;
    this.battleService = options.battleService;
    this.userDataSource = options.userDataSource;
    this.customRewardsConfigured = Boolean(options.rewards);
    this.rewards = {
      4: options.rewards?.[4] ?? TOURNAMENT_REWARDS[4],
      8: options.rewards?.[8] ?? TOURNAMENT_REWARDS[8],
    };
    this.now = options.now ?? Date.now;
    this.rng = options.rng ?? Math.random;
    this.registrationMs = options.registrationMs ?? TOURNAMENT_REGISTRATION_MS;
    this.checkInMs = options.checkInMs ?? TOURNAMENT_CHECKIN_MS;
    this.logger = options.logger ?? console;
    this.callbacks = options.callbacks ?? {};
  }

  public setCallbacks(callbacks: TournamentCallbacks): void {
    this.callbacks = callbacks;
  }

  public getTournament(id: string): Tournament | null {
    return this.tournaments.get(id) ?? null;
  }

  public getActiveForChat(chatId: number): Tournament | null {
    const id = this.activeByChat.get(chatId);
    if (!id) return null;
    const tournament = this.tournaments.get(id) ?? null;
    if (!tournament || tournament.status === "finished" || tournament.status === "cancelled") {
      this.activeByChat.delete(chatId);
      return null;
    }
    return tournament;
  }

  public listActiveTournaments(): Tournament[] {
    const active: Tournament[] = [];
    for (const [chatId, id] of this.activeByChat) {
      const tournament = this.tournaments.get(id);
      if (!tournament || tournament.status === "finished" || tournament.status === "cancelled") {
        this.activeByChat.delete(chatId);
        continue;
      }
      active.push(tournament);
    }
    return active;
  }

  public createTournament(options: {
    chatId: number;
    chatTitle?: string | null | undefined;
    creatorTelegramId: number;
    maxPlayers?: number | undefined;
    format?: BattleFormat | undefined;
    locale?: BotLocale | undefined;
    rewardTier?: GroupTournamentRewardTier | undefined;
  }): Tournament {
    const existing = this.getActiveForChat(options.chatId);
    if (existing) {
      throw new TournamentError(
        "tournament_exists",
        "This group already has an active tournament in progress or registration.",
      );
    }

    const maxPlayers = options.maxPlayers ?? 4;
    if (maxPlayers !== 4 && maxPlayers !== 8) {
      throw new TournamentError("invalid_size", "Tournament size must be 4 or 8 players.");
    }

    const format = options.format ?? "3v3";
    if (!isBattleFormat(format)) {
      throw new TournamentError("invalid_format", "Format must be 3v3 or 6v6.");
    }

    const now = this.now();
    const id = randomUUID().slice(0, 8);
    const tournament: Tournament = {
      id,
      chatId: options.chatId,
      chatTitle: options.chatTitle ?? null,
      creatorTelegramId: options.creatorTelegramId,
      locale: options.locale ?? "en",
      rewardTier: options.rewardTier ?? "standard",
      format,
      maxPlayers: maxPlayers as TournamentSize,
      status: "registration",
      messageId: null,
      createdAt: now,
      registrationDeadline: now + this.registrationMs,
      registrationTimer: null,
      players: [],
      rounds: [],
      championId: null,
      championReward: null,
    };

    const timer = setTimeout(() => {
      void this.handleRegistrationTimeout(id);
    }, this.registrationMs);
    timer.unref?.();
    tournament.registrationTimer = timer;

    this.tournaments.set(id, tournament);
    this.activeByChat.set(options.chatId, id);
    return tournament;
  }

  public setLobbyMessageId(tournamentId: string, messageId: number): void {
    const tournament = this.tournaments.get(tournamentId);
    if (tournament) {
      tournament.messageId = messageId;
    }
  }

  public joinTournament(
    tournamentId: string,
    user: UserEntity,
    locale: BotLocale = "en",
  ): TournamentPlayer {
    const tournament = this.requireTournament(tournamentId);
    if (tournament.status !== "registration") {
      throw new TournamentError("invalid_state", "Tournament registration is already closed.");
    }

    const telegramId = this.requireTelegramId(user);
    if (tournament.players.some((p) => p.telegramId === telegramId)) {
      throw new TournamentError("already_joined", "You have already joined this tournament.");
    }
    if (tournament.players.length >= tournament.maxPlayers) {
      throw new TournamentError("tournament_full", "This tournament lobby is already full.");
    }
    if (user.party.length === 0) {
      throw new TournamentError("empty_party", "Move at least one Pokémon to your party first.");
    }

    const player: TournamentPlayer = {
      telegramId,
      userId: user.id ?? null,
      username: user.username,
      locale,
      joinedAt: this.now(),
      teamLabel: null,
      pokemonIds: null,
      team: null,
    };

    tournament.players.push(player);
    return player;
  }

  public leaveTournament(tournamentId: string, telegramId: number): Tournament {
    const tournament = this.requireTournament(tournamentId);
    if (tournament.status !== "registration") {
      throw new TournamentError("invalid_state", "Cannot leave once the tournament has started.");
    }

    const idx = tournament.players.findIndex((p) => p.telegramId === telegramId);
    if (idx === -1) {
      throw new TournamentError("not_joined", "You are not registered in this tournament.");
    }

    tournament.players.splice(idx, 1);
    return tournament;
  }

  /**
   * Resolves and freezes a player's team in private chat so it cannot be changed
   * or scouted in the group chat across tournament rounds.
   */
  public setPlayerLocale(tournamentId: string, telegramId: number, locale: BotLocale): void {
    const tournament = this.tournaments.get(tournamentId);
    const player = tournament?.players.find((p) => p.telegramId === telegramId);
    if (player) {
      player.locale = locale;
    }
  }

  public async lockPlayerTeam(
    tournamentId: string,
    user: UserEntity,
    pokemonIds: number[],
    teamLabel: string,
  ): Promise<TournamentPlayer> {
    const tournament = this.requireTournament(tournamentId);
    if (tournament.status !== "registration") {
      throw new TournamentError("invalid_state", "Team declaration is closed.");
    }

    const telegramId = this.requireTelegramId(user);
    const player = tournament.players.find((p) => p.telegramId === telegramId);
    if (!player) {
      throw new TournamentError("not_joined", "Join the tournament in the group chat first.");
    }

    const maxSize = maxTeamSizeForFormat(tournament.format);
    const uniqueIds = [...new Set(pokemonIds)];
    if (
      pokemonIds.length === 0 ||
      uniqueIds.length !== pokemonIds.length ||
      pokemonIds.length > maxSize
    ) {
      throw new TournamentError(
        "invalid_team",
        `Select between 1 and ${maxSize} unique Pokémon for ${tournament.format}.`,
      );
    }

    const selected: PokemonEntity[] = [];
    for (const id of pokemonIds) {
      const mon = user.pokemons.find((p) => p.id === id);
      if (!mon) {
        throw new TournamentError("pokemon_not_owned", "You do not own all selected Pokémon.");
      }
      selected.push(mon);
    }

    const resolvedTeam: BattlePokemonStats[] = [];
    for (const mon of selected) {
      const stats = await this.battleService.resolveBattlePokemon(mon);
      resolvedTeam.push({ ...stats, name: mon.nickname ?? mon.name });
    }

    if (tournament.status !== "registration") {
      throw new TournamentError("invalid_state", "Tournament already started while locking team.");
    }

    player.pokemonIds = [...pokemonIds];
    player.team = resolvedTeam;
    player.teamLabel = teamLabel;
    return player;
  }

  public async startTournament(tournamentId: string): Promise<Tournament> {
    const tournament = this.requireTournament(tournamentId);
    if (tournament.status !== "registration") {
      throw new TournamentError("invalid_state", "Tournament is not in registration.");
    }

    const lockedPlayers = tournament.players.filter((p) => p.team !== null && p.team.length > 0);
    if (lockedPlayers.length < TOURNAMENT_MIN_PLAYERS) {
      throw new TournamentError(
        "not_enough_players",
        `At least ${TOURNAMENT_MIN_PLAYERS} players with locked teams are required to start (${lockedPlayers.length} ready).`,
      );
    }

    let bracketSize: TournamentSize;
    let competitors: TournamentPlayer[];
    if (tournament.maxPlayers === 8 && lockedPlayers.length === 8) {
      bracketSize = 8;
      competitors = [...lockedPlayers];
    } else {
      bracketSize = 4;
      competitors = lockedPlayers.slice(0, 4);
    }

    this.clearRegistrationTimer(tournament);
    tournament.maxPlayers = bracketSize;
    tournament.players = competitors;
    tournament.status = "in_progress";

    const seeded = this.shuffle([...competitors]);
    tournament.rounds = this.buildBracket(tournament.id, seeded);

    await this.launchRound(tournament, 0);
    return tournament;
  }

  public async cancelTournament(tournamentId: string): Promise<Tournament> {
    const tournament = this.requireTournament(tournamentId);
    if (tournament.status === "finished" || tournament.status === "cancelled") {
      return tournament;
    }

    this.clearAllTimers(tournament);
    tournament.status = "cancelled";
    this.activeByChat.delete(tournament.chatId);

    for (const round of tournament.rounds) {
      for (const match of round) {
        if (match.arenaRoomCode && match.status !== "finished") {
          this.arena.forceCloseRoom(match.arenaRoomCode);
        }
      }
    }

    return tournament;
  }

  public handleArenaBattleStarted(room: ArenaRoom): void {
    if (!room.tournamentId) return;
    const tournament = this.tournaments.get(room.tournamentId);
    if (!tournament || tournament.status !== "in_progress") return;

    const match = this.findMatchByRoomCode(tournament, room.code);
    if (!match || match.status !== "ready") return;

    match.status = "in_battle";
    match.checkInDeadline = null;
    this.clearCheckInTimer(match);
  }

  public async handleArenaRoomFinished(room: ArenaRoom): Promise<void> {
    if (!room.tournamentId) return;
    const tournament = this.tournaments.get(room.tournamentId);
    if (!tournament || tournament.status !== "in_progress") return;

    const match = this.findMatchByRoomCode(tournament, room.code);
    if (!match || match.status === "finished") return;

    this.clearCheckInTimer(match);

    let winnerId = room.winnerTelegramId;
    if (winnerId === null) {
      // Break draws/double-abandonments deterministically by total remaining HP% or playerA seed.
      winnerId = this.resolveDrawWinner(room, match);
    }

    await this.completeMatch(tournament, match, winnerId, room.finishReason ?? "knockout");
  }

  public async adminWalkover(
    tournamentId: string,
    matchId: string,
    winnerId: number,
  ): Promise<TournamentMatch> {
    const tournament = this.requireTournament(tournamentId);
    if (tournament.status !== "in_progress") {
      throw new TournamentError("invalid_state", "Tournament is not active.");
    }

    const match = this.findMatchById(tournament, matchId);
    if (!match) {
      throw new TournamentError("match_not_found", "Tournament match not found.");
    }
    if (match.status === "finished") {
      throw new TournamentError("invalid_state", "This match has already finished.");
    }
    if (winnerId !== match.playerAId && winnerId !== match.playerBId) {
      throw new TournamentError("invalid_winner", "Winner must be one of the scheduled players.");
    }

    this.clearCheckInTimer(match);
    if (match.arenaRoomCode) {
      this.arena.forceCloseRoom(match.arenaRoomCode);
    }

    await this.completeMatch(tournament, match, winnerId, "walkover");
    return match;
  }

  public destroy(): void {
    for (const tournament of this.tournaments.values()) {
      this.clearAllTimers(tournament);
    }
    this.tournaments.clear();
    this.activeByChat.clear();
  }

  // ---------------------------------------------------------------------------
  // Internal lifecycle
  // ---------------------------------------------------------------------------

  private async handleRegistrationTimeout(tournamentId: string): Promise<void> {
    const tournament = this.tournaments.get(tournamentId);
    if (!tournament || tournament.status !== "registration") return;

    tournament.registrationTimer = null;
    const lockedCount = tournament.players.filter((p) => p.team !== null).length;

    if (lockedCount < TOURNAMENT_MIN_PLAYERS) {
      tournament.status = "cancelled";
      this.activeByChat.delete(tournament.chatId);
      await this.safeCallback(() => this.callbacks.onRegistrationExpired?.(tournament));
      return;
    }

    try {
      const started = await this.startTournament(tournamentId);
      await this.safeCallback(() => this.callbacks.onTournamentStarted?.(started));
    } catch (error) {
      this.logger.error("tournament auto-start on registration end failed", {
        error,
        tournamentId,
      });
      tournament.status = "cancelled";
      this.activeByChat.delete(tournament.chatId);
      await this.safeCallback(() => this.callbacks.onRegistrationExpired?.(tournament));
    }
  }

  private async handleCheckInTimeout(tournamentId: string, matchId: string): Promise<void> {
    const tournament = this.tournaments.get(tournamentId);
    if (!tournament || tournament.status !== "in_progress") return;

    const match = this.findMatchById(tournament, matchId);
    if (!match || match.status === "finished" || !match.arenaRoomCode) return;

    match.checkInTimer = null;

    const room = this.arena.getRoom(match.arenaRoomCode);
    if (!room) {
      await this.safeCallback(() => this.callbacks.onMatchTimeoutNeedsAdmin?.(tournament, match));
      return;
    }

    if (room.status === "battle" || room.status === "finished") {
      return;
    }

    if (room.participants.length === 1) {
      const presentId = room.participants[0]!.telegramId;
      this.arena.forceCloseRoom(room.code);
      await this.completeMatch(tournament, match, presentId, "walkover");
      return;
    }

    await this.safeCallback(() => this.callbacks.onMatchTimeoutNeedsAdmin?.(tournament, match));
  }

  private async launchRound(tournament: Tournament, roundIndex: number): Promise<void> {
    const round = tournament.rounds[roundIndex];
    if (!round) return;

    for (const match of round) {
      if (match.playerAId === null || match.playerBId === null || match.status === "finished") {
        continue;
      }

      const playerA = tournament.players.find((p) => p.telegramId === match.playerAId);
      const playerB = tournament.players.find((p) => p.telegramId === match.playerBId);
      if (!playerA?.team || !playerA.pokemonIds || !playerB?.team || !playerB.pokemonIds) {
        continue;
      }

      const room = this.arena.createTournamentRoom({
        tournamentId: tournament.id,
        chatId: tournament.chatId,
        format: tournament.format,
        players: [
          { telegramId: playerA.telegramId, pokemonIds: playerA.pokemonIds, team: playerA.team },
          { telegramId: playerB.telegramId, pokemonIds: playerB.pokemonIds, team: playerB.team },
        ],
      });

      match.arenaRoomCode = room.code;
      match.status = "ready";
      match.checkInDeadline = this.now() + this.checkInMs;

      const timer = setTimeout(() => {
        void this.handleCheckInTimeout(tournament.id, match.id);
      }, this.checkInMs);
      timer.unref?.();
      match.checkInTimer = timer;

      await this.safeCallback(() => this.callbacks.onMatchReady?.(tournament, match));
    }
  }

  private async completeMatch(
    tournament: Tournament,
    match: TournamentMatch,
    winnerId: number,
    finishReason: string,
  ): Promise<void> {
    match.winnerId = winnerId;
    match.status = "finished";
    match.finishReason = finishReason;
    match.checkInDeadline = null;
    this.clearCheckInTimer(match);

    const nextRound = tournament.rounds[match.roundIndex + 1];
    if (nextRound) {
      const nextMatch = nextRound[Math.floor(match.matchIndex / 2)];
      if (nextMatch) {
        if (match.matchIndex % 2 === 0) {
          nextMatch.playerAId = winnerId;
        } else {
          nextMatch.playerBId = winnerId;
        }
      }
    }

    await this.safeCallback(() => this.callbacks.onMatchFinished?.(tournament, match));

    const currentRound = tournament.rounds[match.roundIndex];
    const roundComplete = currentRound?.every((m) => m.status === "finished") ?? false;
    if (!roundComplete) {
      if (nextRound) {
        await this.safeCallback(() =>
          this.callbacks.onPlayerUpNext?.(tournament, winnerId, match.roundIndex + 1),
        );
      }
      return;
    }

    if (nextRound) {
      await this.launchRound(tournament, match.roundIndex + 1);
      return;
    }

    tournament.status = "finished";
    tournament.championId = winnerId;
    this.activeByChat.delete(tournament.chatId);

    const configuredReward = this.resolveChampionReward(tournament, winnerId);
    if (hasTournamentReward(configuredReward)) {
      tournament.championReward = { ...configuredReward };
      if (this.userDataSource) {
        try {
          await this.userDataSource.addBalls(winnerId, configuredReward);
        } catch (error) {
          this.logger.error("tournament champion reward grant failed", {
            error,
            tournamentId: tournament.id,
            winnerId,
          });
        }
      }
    }

    await this.safeCallback(() => this.callbacks.onChampion?.(tournament));
  }

  private resolveChampionReward(tournament: Tournament, winnerId: number): TournamentRewardConfig {
    if (this.customRewardsConfigured && tournament.rewardTier === "standard") {
      return this.rewards[tournament.maxPlayers];
    }

    if (tournament.rewardTier === "generous") {
      const now = this.now();
      const lastGenerousAt = this.generousWinnerCooldowns.get(winnerId);
      if (lastGenerousAt !== undefined && now - lastGenerousAt < GENEROUS_REWARD_COOLDOWN_MS) {
        return TOURNAMENT_REWARD_TIERS.standard[tournament.maxPlayers];
      }
      this.generousWinnerCooldowns.set(winnerId, now);
      return TOURNAMENT_REWARD_TIERS.generous[tournament.maxPlayers];
    }

    return TOURNAMENT_REWARD_TIERS[tournament.rewardTier][tournament.maxPlayers];
  }

  private resolveDrawWinner(room: ArenaRoom, match: TournamentMatch): number {
    if (room.state) {
      const pctA =
        room.state.trainerA.team.reduce((s, m) => s + m.currentHp / Math.max(1, m.maxHp), 0) /
        Math.max(1, room.state.trainerA.team.length);
      const pctB =
        room.state.trainerB.team.reduce((s, m) => s + m.currentHp / Math.max(1, m.maxHp), 0) /
        Math.max(1, room.state.trainerB.team.length);
      const idA = Number(room.state.trainerA.telegramId ?? room.state.trainerA.id);
      const idB = Number(room.state.trainerB.telegramId ?? room.state.trainerB.id);
      if (pctA !== pctB) {
        return pctA > pctB ? idA : idB;
      }
    }
    return match.playerAId!;
  }

  private buildBracket(tournamentId: string, seeded: TournamentPlayer[]): TournamentMatch[][] {
    const roundsCount = seeded.length === 8 ? 3 : 2;
    const rounds: TournamentMatch[][] = [];

    const firstRound: TournamentMatch[] = [];
    for (let i = 0; i < seeded.length; i += 2) {
      firstRound.push({
        id: `${tournamentId}_r0_m${i / 2}`,
        roundIndex: 0,
        matchIndex: i / 2,
        playerAId: seeded[i]!.telegramId,
        playerBId: seeded[i + 1]!.telegramId,
        winnerId: null,
        arenaRoomCode: null,
        status: "pending",
        checkInDeadline: null,
        checkInTimer: null,
        finishReason: null,
      });
    }
    rounds.push(firstRound);

    let matchesInRound = firstRound.length / 2;
    for (let r = 1; r < roundsCount; r += 1) {
      const round: TournamentMatch[] = [];
      for (let m = 0; m < matchesInRound; m += 1) {
        round.push({
          id: `${tournamentId}_r${r}_m${m}`,
          roundIndex: r,
          matchIndex: m,
          playerAId: null,
          playerBId: null,
          winnerId: null,
          arenaRoomCode: null,
          status: "pending",
          checkInDeadline: null,
          checkInTimer: null,
          finishReason: null,
        });
      }
      rounds.push(round);
      matchesInRound = Math.max(1, matchesInRound / 2);
    }

    return rounds;
  }

  private shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.rng() * (i + 1));
      const tmp = items[i]!;
      items[i] = items[j]!;
      items[j] = tmp;
    }
    return items;
  }

  private findMatchByRoomCode(tournament: Tournament, code: string): TournamentMatch | undefined {
    for (const round of tournament.rounds) {
      const found = round.find((m) => m.arenaRoomCode === code);
      if (found) return found;
    }
    return undefined;
  }

  private findMatchById(tournament: Tournament, matchId: string): TournamentMatch | undefined {
    for (const round of tournament.rounds) {
      const found = round.find((m) => m.id === matchId);
      if (found) return found;
    }
    return undefined;
  }

  private requireTournament(id: string): Tournament {
    const tournament = this.tournaments.get(id);
    if (!tournament) {
      throw new TournamentError("tournament_not_found", "Tournament not found or expired.");
    }
    return tournament;
  }

  private requireTelegramId(user: UserEntity): number {
    if (user.telegramId === null || user.telegramId === undefined) {
      throw new TournamentError("invalid_state", "Trainer account has no Telegram ID.");
    }
    return Number(user.telegramId);
  }

  private clearRegistrationTimer(tournament: Tournament): void {
    if (tournament.registrationTimer) {
      clearTimeout(tournament.registrationTimer);
      tournament.registrationTimer = null;
    }
  }

  private clearCheckInTimer(match: TournamentMatch): void {
    if (match.checkInTimer) {
      clearTimeout(match.checkInTimer);
      match.checkInTimer = null;
    }
  }

  private clearAllTimers(tournament: Tournament): void {
    this.clearRegistrationTimer(tournament);
    for (const round of tournament.rounds) {
      for (const match of round) {
        this.clearCheckInTimer(match);
      }
    }
  }

  private async safeCallback(fn: () => Promise<void> | void): Promise<void> {
    try {
      await fn();
    } catch (error) {
      this.logger.error("tournament callback failed", { error });
    }
  }
}
