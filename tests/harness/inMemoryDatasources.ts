import type { BattleMatchDataSource } from "../../src/domain/datasource/battleMatch.datasource.js";
import type {
  GroupChatDataSource,
  GroupChatStats,
  UpsertGroupChatData,
} from "../../src/domain/datasource/groupChat.datasource.js";
import type {
  DailyClaimParams,
  ExchangeBallsParams,
  UserDataSource,
  UserItemField,
} from "../../src/domain/datasource/user.datasource.js";
import type {
  SaveTeamPresetParams,
  TeamPresetDataSource,
} from "../../src/domain/datasource/teamPreset.datasource.js";
import type { PokemonDataSource } from "../../src/domain/datasource/pokemon.datasource.js";
import { BattleMatchEntity } from "../../src/domain/entities/battleMatch.entity.js";
import { MAX_TEAM_PRESETS, TeamPresetEntity } from "../../src/domain/entities/teamPreset.entity.js";
import { GroupChatEntity } from "../../src/domain/entities/groupChat.entity.js";
import {
  DEFAULT_GROUP_SETTINGS,
  sanitizeGroupSettingsPatch,
  type GroupSettingsPatch,
} from "../../src/domain/entities/groupSettings.js";
import { UserEntity } from "../../src/domain/entities/users.entity.js";
import { PokemonEntity } from "../../src/domain/entities/pokemon.entity.js";
import { getBallUserField, type BallType } from "../../src/domain/items/ballTypes.js";
import { GROUP_SCHEDULED_MAX_MISSED, MAX_PKMN_PARTY } from "../../src/domain/data/constants.js";
import { normalizeTelegramUsername } from "../../src/features/common/stringHelper.js";

export class InMemoryUserDataSource implements UserDataSource {
  public users = new Map<number, UserEntity>();
  public groupMembers = new Map<bigint, Set<bigint>>();
  private nextUserId = 1;

  public async findUserByTelegramId(telegramId: number | bigint): Promise<UserEntity | null> {
    const targetBigInt = BigInt(telegramId);
    for (const user of this.users.values()) {
      if (user.telegramId !== null && BigInt(user.telegramId) === targetBigInt) {
        return user;
      }
    }
    return null;
  }

  public async findUserByUsername(username: string): Promise<UserEntity | null> {
    const target = normalizeTelegramUsername(username);
    if (!target) return null;
    for (const user of this.users.values()) {
      if (normalizeTelegramUsername(user.username) === target) {
        return user;
      }
    }
    return null;
  }

  public async createUser(user: UserEntity): Promise<UserEntity> {
    const id = user.id ?? this.nextUserId++;
    const createdUser = new UserEntity({
      id,
      telegramId: user.telegramId,
      username: user.username,
      createdAt: user.createdAt ?? new Date(),
      updatedAt: user.updatedAt ?? new Date(),
      pokemons: user.pokemons ?? [],
      pokeballs: user.pokeballs,
      greatballs: user.greatballs,
      ultraballs: user.ultraballs,
      masterballs: user.masterballs,
      lastDailyAt: user.lastDailyAt,
      dailyStreak: user.dailyStreak,
      wins: user.wins,
      losses: user.losses,
      buddyPokemonId: user.buddyPokemonId,
    });
    this.users.set(id, createdUser);
    return createdUser;
  }

  public async updateUser(user: UserEntity, data: Partial<UserEntity>): Promise<UserEntity> {
    const existing = await this.findUserByTelegramId(user.telegramId!);
    if (!existing || existing.id === null) {
      throw new Error("User not found");
    }
    const updated = new UserEntity({
      id: existing.id,
      telegramId: existing.telegramId,
      username: data.username ?? existing.username,
      createdAt: existing.createdAt,
      updatedAt: new Date(),
      pokemons: data.pokemons ?? existing.pokemons,
      pokeballs: data.pokeballs ?? existing.pokeballs,
      greatballs: data.greatballs ?? existing.greatballs,
      ultraballs: data.ultraballs ?? existing.ultraballs,
      masterballs: data.masterballs ?? existing.masterballs,
      lastDailyAt: data.lastDailyAt !== undefined ? data.lastDailyAt : existing.lastDailyAt,
      dailyStreak: data.dailyStreak ?? existing.dailyStreak,
      wins: data.wins ?? existing.wins,
      losses: data.losses ?? existing.losses,
      buddyPokemonId:
        data.buddyPokemonId !== undefined ? data.buddyPokemonId : existing.buddyPokemonId,
    });
    this.users.set(existing.id, updated);
    return updated;
  }

  public async decrementBall(user: UserEntity, ballType: BallType): Promise<UserEntity | null> {
    const targetBigInt = BigInt(user.telegramId!);
    let existing: UserEntity | undefined;
    for (const candidate of this.users.values()) {
      if (candidate.telegramId !== null && BigInt(candidate.telegramId) === targetBigInt) {
        existing = candidate;
        break;
      }
    }
    if (!existing || existing.id === null) {
      throw new Error("User not found");
    }
    const field = getBallUserField(ballType);
    if (existing[field] <= 0) {
      return null;
    }
    const updated = new UserEntity({
      id: existing.id,
      telegramId: existing.telegramId,
      username: existing.username,
      createdAt: existing.createdAt,
      updatedAt: new Date(),
      pokemons: existing.pokemons,
      pokeballs: field === "pokeballs" ? existing.pokeballs - 1 : existing.pokeballs,
      greatballs: field === "greatballs" ? existing.greatballs - 1 : existing.greatballs,
      ultraballs: field === "ultraballs" ? existing.ultraballs - 1 : existing.ultraballs,
      masterballs: field === "masterballs" ? existing.masterballs - 1 : existing.masterballs,
      lastDailyAt: existing.lastDailyAt,
      dailyStreak: existing.dailyStreak,
      wins: existing.wins,
      losses: existing.losses,
      buddyPokemonId: existing.buddyPokemonId,
    });
    this.users.set(existing.id, updated);
    return updated;
  }

  public async addBalls(
    telegramId: number | bigint,
    delta: {
      pokeballs?: number;
      greatballs?: number;
      ultraballs?: number;
      masterballs?: number;
    },
  ): Promise<UserEntity> {
    const existing = await this.findUserByTelegramId(telegramId);
    if (!existing || existing.id === null) {
      throw new Error("User not found");
    }
    return this.updateUser(existing, {
      pokeballs: existing.pokeballs + (delta.pokeballs ?? 0),
      greatballs: existing.greatballs + (delta.greatballs ?? 0),
      ultraballs: existing.ultraballs + (delta.ultraballs ?? 0),
      masterballs: existing.masterballs + (delta.masterballs ?? 0),
    });
  }

  public async claimDaily(telegramId: number | bigint, params: DailyClaimParams): Promise<boolean> {
    const targetBigInt = BigInt(telegramId);
    let existing: UserEntity | undefined;
    for (const user of this.users.values()) {
      if (user.telegramId !== null && BigInt(user.telegramId) === targetBigInt) {
        existing = user;
        break;
      }
    }
    if (!existing || existing.id === null) {
      return false;
    }
    if (existing.lastDailyAt) {
      const elapsed = params.now.getTime() - new Date(existing.lastDailyAt).getTime();
      if (elapsed < params.cooldownMs) {
        return false;
      }
    }

    // Mutate synchronously before returning so concurrent callers observe the claim
    // atomically, matching PostgreSQL's single conditional UPDATE statement.
    const updated = new UserEntity({
      id: existing.id,
      telegramId: existing.telegramId,
      username: existing.username,
      createdAt: existing.createdAt,
      updatedAt: params.now,
      pokemons: existing.pokemons,
      pokeballs: existing.pokeballs + params.rewards.pokeballs,
      greatballs: existing.greatballs + params.rewards.greatballs,
      ultraballs: existing.ultraballs + params.rewards.ultraballs,
      masterballs: existing.masterballs + params.rewards.masterballs,
      lastDailyAt: params.now,
      dailyStreak: params.newStreak,
      wins: existing.wins,
      losses: existing.losses,
      buddyPokemonId: existing.buddyPokemonId,
    });
    this.users.set(existing.id, updated);
    return true;
  }

  public async exchangeBalls(
    telegramId: number | bigint,
    params: ExchangeBallsParams,
  ): Promise<UserEntity | null> {
    if (params.costAmount <= 0 || params.rewardAmount <= 0) {
      return null;
    }

    const targetBigInt = BigInt(telegramId);
    let existing: UserEntity | undefined;
    for (const user of this.users.values()) {
      if (user.telegramId !== null && BigInt(user.telegramId) === targetBigInt) {
        existing = user;
        break;
      }
    }
    if (!existing || existing.id === null) {
      return null;
    }
    if (existing[params.costField] < params.costAmount) {
      return null;
    }

    const nextCounts = {
      pokeballs: existing.pokeballs,
      greatballs: existing.greatballs,
      ultraballs: existing.ultraballs,
      masterballs: existing.masterballs,
      rareCandies: existing.rareCandies,
      incenses: existing.incenses,
    };
    nextCounts[params.costField] -= params.costAmount;
    nextCounts[params.rewardField] += params.rewardAmount;

    const updated = new UserEntity({
      id: existing.id,
      telegramId: existing.telegramId,
      username: existing.username,
      createdAt: existing.createdAt,
      updatedAt: new Date(),
      pokemons: existing.pokemons,
      pokeballs: nextCounts.pokeballs,
      greatballs: nextCounts.greatballs,
      ultraballs: nextCounts.ultraballs,
      masterballs: nextCounts.masterballs,
      rareCandies: nextCounts.rareCandies,
      incenses: nextCounts.incenses,
      lastDailyAt: existing.lastDailyAt,
      dailyStreak: existing.dailyStreak,
      wins: existing.wins,
      losses: existing.losses,
      buddyPokemonId: existing.buddyPokemonId,
    });
    this.users.set(existing.id, updated);
    return updated;
  }

  public async consumeItem(
    telegramId: number | bigint,
    itemField: UserItemField,
  ): Promise<UserEntity | null> {
    const existing = await this.findUserByTelegramId(telegramId);
    if (!existing || existing.id === null) return null;
    if (existing[itemField] <= 0) return null;

    const updated = new UserEntity({
      ...existing,
      [itemField]: existing[itemField] - 1,
      updatedAt: new Date(),
    });
    this.users.set(existing.id, updated);
    return updated;
  }

  public async touchGroupMember(chatId: bigint, telegramId: bigint): Promise<void> {
    let members = this.groupMembers.get(chatId);
    if (!members) {
      members = new Set();
      this.groupMembers.set(chatId, members);
    }
    members.add(telegramId);
  }

  public async getGroupLeaderboard(chatId: bigint, limit: number = 10): Promise<UserEntity[]> {
    const members = this.groupMembers.get(chatId);
    if (!members || members.size === 0) return [];
    return Array.from(this.users.values())
      .filter(
        (u) =>
          u.telegramId !== null &&
          members.has(BigInt(u.telegramId)) &&
          (u.wins > 0 || u.losses > 0),
      )
      .sort((a, b) => {
        if (b.wins !== a.wins) return b.wins - a.wins;
        return a.losses - b.losses;
      })
      .slice(0, limit);
  }

  public async getLeaderboard(limit: number = 10): Promise<UserEntity[]> {
    return Array.from(this.users.values())
      .filter((u) => u.wins > 0 || u.losses > 0)
      .sort((a, b) => {
        if (b.wins !== a.wins) return b.wins - a.wins;
        return a.losses - b.losses;
      })
      .slice(0, limit);
  }

  public async countUsers(): Promise<number> {
    return this.users.size;
  }

  public async deleteUserByTelegramId(telegramId: number | bigint): Promise<void> {
    const existing = await this.findUserByTelegramId(telegramId);
    if (!existing || existing.id === null) return;
    this.users.delete(existing.id);
  }

  public seedUser(user: UserEntity): void {
    const id = user.id ?? this.nextUserId++;
    user.id = id;
    this.users.set(id, user);
  }

  public clear(): void {
    this.users.clear();
    this.groupMembers.clear();
    this.nextUserId = 1;
  }
}

export class InMemoryPokemonDataSource implements PokemonDataSource {
  public pokemons = new Map<number, { pokemon: PokemonEntity; userId?: number }>();
  private nextPokemonId = 1;

  constructor(private readonly userDataSource: InMemoryUserDataSource) {}

  public async findUserPokemonByNameAndVariant(
    userId: number,
    name: string,
    isShiny: boolean,
  ): Promise<PokemonEntity | null> {
    const user = this.userDataSource.users.get(userId);
    if (!user) return null;
    return (
      user.pokemons.find(
        (p) => p.name.toLowerCase() === name.toLowerCase() && p.isShiny === isShiny,
      ) ?? null
    );
  }

  public async createPokemon(pokemon: PokemonEntity, user?: UserEntity): Promise<PokemonEntity> {
    const id = pokemon.id ?? this.nextPokemonId++;
    let effectiveIsInParty = pokemon.isInParty ?? true;
    const storedUser =
      user && user.id !== null && user.id !== undefined
        ? this.userDataSource.users.get(user.id)
        : undefined;
    if (storedUser && effectiveIsInParty && storedUser.party.length >= MAX_PKMN_PARTY) {
      effectiveIsInParty = false;
    }

    const created = PokemonEntity.fromObject({
      ...pokemon,
      id,
      isInParty: effectiveIsInParty,
    });

    if (user && user.id !== null && user.id !== undefined) {
      this.pokemons.set(id, { pokemon: created, userId: user.id });
      if (storedUser) {
        storedUser.pokemons.push(created);
      } else {
        user.pokemons.push(created);
      }
    } else {
      this.pokemons.set(id, { pokemon: created });
    }

    return created;
  }

  public async updatePokemon(
    pokemon: PokemonEntity,
    data: Partial<PokemonEntity>,
  ): Promise<PokemonEntity> {
    if (pokemon.id === null) {
      throw new Error("Pokemon ID is required to update a pokemon");
    }
    const id = pokemon.id;
    const updated = PokemonEntity.fromObject({
      ...pokemon,
      ...data,
      id,
    });

    const entry = this.pokemons.get(id);
    if (entry) {
      entry.pokemon = updated;
      if (entry.userId) {
        const user = this.userDataSource.users.get(entry.userId);
        if (user) {
          user.pokemons = user.pokemons.map((p) => (p.id === id ? updated : p));
        }
      }
    } else {
      for (const user of this.userDataSource.users.values()) {
        const idx = user.pokemons.findIndex((p) => p.id === id);
        if (idx !== -1) {
          user.pokemons[idx] = updated;
          this.pokemons.set(id, {
            pokemon: updated,
            ...(user.id !== null ? { userId: user.id } : {}),
          });
        }
      }
    }

    return updated;
  }

  public async deletePokemon(target: PokemonEntity | number, userId?: number): Promise<boolean> {
    const id = typeof target === "number" ? target : target.id;
    if (id === null || id === undefined) return false;

    let deleted = false;
    for (const user of this.userDataSource.users.values()) {
      if (userId !== undefined && user.id !== userId) continue;
      const found = user.pokemons.find((p) => p.id === id);
      if (!found) continue;

      deleted = true;
      user.pokemons = user.pokemons.filter((p) => p.id !== id);
      if (user.buddyPokemonId === id) {
        user.buddyPokemonId = null;
      }
      if (found.isInParty && user.party.length === 0 && user.box.length > 0) {
        const promoted = user.box[0]!;
        promoted.isInParty = true;
      }
    }

    if (deleted || userId === undefined) {
      if (this.pokemons.delete(id)) {
        deleted = true;
      }
    }

    return deleted;
  }

  public async deletePokemonsBatch(pokemonIds: number[], userId: number): Promise<number> {
    const uniqueIds = new Set(pokemonIds);
    if (uniqueIds.size === 0) return 0;

    const user = this.userDataSource.users.get(userId);
    if (!user) return 0;

    const toDelete = user.pokemons.filter((p) => p.id !== null && uniqueIds.has(p.id));
    if (toDelete.length === 0) return 0;

    const deleteSet = new Set(toDelete.map((p) => p.id!));
    user.pokemons = user.pokemons.filter((p) => p.id === null || !deleteSet.has(p.id));
    if (user.buddyPokemonId !== null && deleteSet.has(user.buddyPokemonId)) {
      user.buddyPokemonId = null;
    }

    if (toDelete.some((p) => p.isInParty) && user.party.length === 0 && user.box.length > 0) {
      user.box[0]!.isInParty = true;
    }

    for (const id of deleteSet) {
      this.pokemons.delete(id);
    }

    return deleteSet.size;
  }

  public async tradePokemon(
    userA: UserEntity,
    pokemonA: PokemonEntity,
    userB: UserEntity,
    pokemonB: PokemonEntity,
  ): Promise<void> {
    if (userA.id === userB.id || pokemonA.id === pokemonB.id) {
      throw new Error("Cannot trade with yourself or trade the same pokemon");
    }

    const targetA =
      (userA.id !== null ? this.userDataSource.users.get(userA.id) : undefined) ?? userA;
    const targetB =
      (userB.id !== null ? this.userDataSource.users.get(userB.id) : undefined) ?? userB;

    const liveA = targetA.pokemons.find((p) => p.id === pokemonA.id);
    const liveB = targetB.pokemons.find((p) => p.id === pokemonB.id);
    if (!liveA || !liveB) {
      throw new Error("One of the traded Pokémon is no longer owned by its trainer");
    }

    const entityA = PokemonEntity.fromObject(liveA);
    const entityB = PokemonEntity.fromObject(liveB);

    targetA.pokemons = targetA.pokemons.filter((p) => p.id !== entityA.id);
    targetB.pokemons = targetB.pokemons.filter((p) => p.id !== entityB.id);

    if (targetA.buddyPokemonId === entityA.id) {
      targetA.buddyPokemonId = null;
    }
    if (targetB.buddyPokemonId === entityB.id) {
      targetB.buddyPokemonId = null;
    }

    const reconcile = (receiver: UserEntity, received: PokemonEntity) => {
      const duplicate = receiver.pokemons.find(
        (p) =>
          p.name.toLowerCase() === received.name.toLowerCase() && p.isShiny === received.isShiny,
      );
      if (duplicate) {
        duplicate.timesCaught += received.timesCaught;
        if (received.id !== null) this.pokemons.delete(received.id);
      } else {
        receiver.pokemons.push(received);
        if (received.id !== null && receiver.id !== null) {
          this.pokemons.set(received.id, { pokemon: received, userId: receiver.id });
        }
        if (received.isInParty && receiver.party.length > MAX_PKMN_PARTY) {
          received.isInParty = false;
        }
      }

      if (receiver.party.length === 0) {
        if (!duplicate) {
          received.isInParty = true;
        } else if (receiver.box.length > 0) {
          receiver.box[0]!.isInParty = true;
        }
      }
    };

    reconcile(targetA, entityB);
    reconcile(targetB, entityA);
  }

  public async setPokemonPartyStatus(
    pokemonId: number,
    isInParty: boolean,
    userId?: number,
  ): Promise<PokemonEntity> {
    let owner: UserEntity | undefined;
    let target: PokemonEntity | undefined;

    for (const user of this.userDataSource.users.values()) {
      if (userId !== undefined && user.id !== userId) continue;
      const found = user.pokemons.find((p) => p.id === pokemonId);
      if (found) {
        owner = user;
        target = found;
        break;
      }
    }

    if (!target) {
      throw new Error("Pokemon not found for trainer");
    }

    if (target.isInParty === isInParty) {
      return target;
    }

    if (owner) {
      if (!isInParty && owner.party.length <= 1) {
        throw new Error("Cannot deposit the last party pokemon");
      }
      if (isInParty && owner.party.length >= MAX_PKMN_PARTY) {
        throw new Error("Battle party is already full");
      }
    }

    return this.updatePokemon(target, { isInParty });
  }

  public async swapPokemonPartyStatus(
    boxPokemonId: number,
    partyPokemonId: number,
    userId?: number,
  ): Promise<void> {
    let owner: UserEntity | undefined;
    let boxMon: PokemonEntity | undefined;
    let partyMon: PokemonEntity | undefined;

    for (const user of this.userDataSource.users.values()) {
      if (userId !== undefined && user.id !== userId) continue;
      const b = user.pokemons.find((p) => p.id === boxPokemonId);
      const p = user.pokemons.find((pk) => pk.id === partyPokemonId);
      if (b && p) {
        owner = user;
        boxMon = b;
        partyMon = p;
        break;
      }
    }

    if (!owner || !boxMon || !partyMon) {
      throw new Error("Pokemon not found for swap");
    }
    if (boxMon.isInParty || !partyMon.isInParty) {
      throw new Error("Invalid party status for swap");
    }

    await this.updatePokemon(boxMon, { isInParty: true });
    await this.updatePokemon(partyMon, { isInParty: false });
  }

  public async countPokemons(): Promise<number> {
    let count = 0;
    for (const user of this.userDataSource.users.values()) {
      count += user.pokemons.length;
    }
    return count;
  }

  public async applyPartyPreset(userId: number, pokemonIds: number[]): Promise<number[]> {
    const user = this.userDataSource.users.get(userId);
    if (!user) return [];

    const ownedIds = new Set(
      user.pokemons.map((p) => p.id).filter((id): id is number => id !== null),
    );
    const activeIds = Array.from(new Set(pokemonIds))
      .filter((id) => ownedIds.has(id))
      .slice(0, MAX_PKMN_PARTY);
    if (activeIds.length === 0) return [];

    const activeSet = new Set(activeIds);
    for (const p of user.pokemons) {
      p.isInParty = p.id !== null && activeSet.has(p.id);
    }
    return activeIds;
  }

  public clear(): void {
    this.pokemons.clear();
    this.nextPokemonId = 1;
  }
}

export class InMemoryGroupChatDataSource implements GroupChatDataSource {
  public groups = new Map<bigint, GroupChatEntity>();
  private nextId = 1;

  public async upsertGroup(
    chatId: bigint,
    options: UpsertGroupChatData = {},
  ): Promise<GroupChatEntity> {
    const now = options.now ?? new Date();
    const existing = this.groups.get(chatId);
    if (existing) {
      const updated = new GroupChatEntity({
        ...existing,
        title: options.title !== undefined ? options.title : existing.title,
        lastMessageAt: options.touchMessage ? now : existing.lastMessageAt,
        consecutiveMissed: options.resetMissed ? 0 : existing.consecutiveMissed,
        updatedAt: now,
      });
      this.groups.set(chatId, updated);
      return updated;
    }

    const created = new GroupChatEntity({
      id: this.nextId++,
      chatId,
      title: options.title ?? null,
      scheduledSpawnsEnabled: true,
      lastSpawnAt: null,
      lastMessageAt: options.touchMessage ? now : null,
      consecutiveMissed: 0,
      createdAt: now,
      updatedAt: now,
    });
    this.groups.set(chatId, created);
    return created;
  }

  public async findGroupByChatId(chatId: bigint): Promise<GroupChatEntity | null> {
    return this.groups.get(chatId) ?? null;
  }

  public async listEligibleForScheduledSpawn(
    cutoff: Date,
    maxConsecutiveMissed: number,
  ): Promise<GroupChatEntity[]> {
    return Array.from(this.groups.values()).filter(
      (g) =>
        g.scheduledSpawnsEnabled &&
        g.consecutiveMissed < maxConsecutiveMissed &&
        (g.lastSpawnAt !== null
          ? g.lastSpawnAt.getTime() <= cutoff.getTime()
          : g.createdAt.getTime() <= cutoff.getTime()),
    );
  }

  public async recordSpawn(chatId: bigint, spawnedAt: Date): Promise<void> {
    const existing = this.groups.get(chatId);
    if (!existing) {
      const created = new GroupChatEntity({
        id: this.nextId++,
        chatId,
        title: null,
        scheduledSpawnsEnabled: true,
        lastSpawnAt: spawnedAt,
        lastMessageAt: null,
        consecutiveMissed: 0,
        createdAt: spawnedAt,
        updatedAt: spawnedAt,
      });
      this.groups.set(chatId, created);
      return;
    }
    this.groups.set(
      chatId,
      new GroupChatEntity({
        ...existing,
        lastSpawnAt: spawnedAt,
        updatedAt: spawnedAt,
      }),
    );
  }

  public async incrementMissedSpawns(chatId: bigint): Promise<number> {
    const existing = this.groups.get(chatId);
    if (!existing) return 0;
    const next = existing.consecutiveMissed + 1;
    this.groups.set(
      chatId,
      new GroupChatEntity({
        ...existing,
        consecutiveMissed: next,
        updatedAt: new Date(),
      }),
    );
    return next;
  }

  public async resetMissedSpawns(chatId: bigint): Promise<void> {
    const existing = this.groups.get(chatId);
    if (!existing) return;
    this.groups.set(
      chatId,
      new GroupChatEntity({
        ...existing,
        consecutiveMissed: 0,
        updatedAt: new Date(),
      }),
    );
  }

  public async setScheduledSpawnsEnabled(
    chatId: bigint,
    enabled: boolean,
  ): Promise<GroupChatEntity> {
    return this.updateGroupSettings(chatId, { scheduledSpawnsEnabled: enabled });
  }

  public async updateGroupSettings(
    chatId: bigint,
    patch: GroupSettingsPatch,
    title?: string | null,
  ): Promise<GroupChatEntity> {
    const clean = sanitizeGroupSettingsPatch(patch);
    const existing = await this.upsertGroup(chatId, title !== undefined ? { title } : {});
    const updated = new GroupChatEntity({
      ...existing,
      ...clean,
      ...(title !== undefined ? { title } : {}),
      consecutiveMissed: clean.scheduledSpawnsEnabled === true ? 0 : existing.consecutiveMissed,
      updatedAt: new Date(),
    });
    this.groups.set(chatId, updated);
    return updated;
  }

  public async resetGroupSettings(chatId: bigint, title?: string | null): Promise<GroupChatEntity> {
    return this.updateGroupSettings(chatId, { ...DEFAULT_GROUP_SETTINGS }, title);
  }

  public async migrateChatId(oldChatId: bigint, newChatId: bigint): Promise<void> {
    const existing = this.groups.get(oldChatId);
    if (!existing) return;
    this.groups.delete(oldChatId);
    if (!this.groups.has(newChatId)) {
      this.groups.set(
        newChatId,
        new GroupChatEntity({
          ...existing,
          chatId: newChatId,
          updatedAt: new Date(),
        }),
      );
    }
  }

  public async deleteGroup(chatId: bigint): Promise<void> {
    this.groups.delete(chatId);
  }

  public async getGroupStats(
    maxConsecutiveMissed: number = GROUP_SCHEDULED_MAX_MISSED,
  ): Promise<GroupChatStats> {
    let enabled = 0;
    let paused = 0;
    for (const group of this.groups.values()) {
      if (group.scheduledSpawnsEnabled) {
        enabled += 1;
        if (group.consecutiveMissed >= maxConsecutiveMissed) {
          paused += 1;
        }
      }
    }
    return {
      total: this.groups.size,
      enabled,
      paused,
    };
  }

  public clear(): void {
    this.groups.clear();
    this.nextId = 1;
  }
}

export class InMemoryBattleMatchDataSource implements BattleMatchDataSource {
  public matches: BattleMatchEntity[] = [];
  private nextId = 1;

  public async recordMatch(match: BattleMatchEntity): Promise<BattleMatchEntity> {
    const created = new BattleMatchEntity({
      id: match.id ?? this.nextId++,
      roomCode: match.roomCode,
      format: match.format,
      isCpu: match.isCpu,
      player1TelegramId: match.player1TelegramId,
      player1Username: match.player1Username,
      player1Team: match.player1Team,
      player2TelegramId: match.player2TelegramId,
      player2Username: match.player2Username,
      player2Team: match.player2Team,
      winnerTelegramId: match.winnerTelegramId,
      winnerSide: match.winnerSide,
      finishReason: match.finishReason,
      turnsPlayed: match.turnsPlayed,
      finishedAt: match.finishedAt,
    });
    this.matches.push(created);
    return created;
  }

  public async findRecentByTelegramId(
    telegramId: number | bigint,
    limit: number = 20,
  ): Promise<BattleMatchEntity[]> {
    const id = BigInt(telegramId);
    const bounded = Math.max(1, Math.min(50, limit));
    return this.matches
      .filter((m) => m.player1TelegramId === id || m.player2TelegramId === id)
      .sort((a, b) => b.finishedAt.getTime() - a.finishedAt.getTime())
      .slice(0, bounded);
  }

  public clear(): void {
    this.matches = [];
    this.nextId = 1;
  }
}

export class InMemoryTeamPresetDataSource implements TeamPresetDataSource {
  public presets: TeamPresetEntity[] = [];
  private nextId = 1;

  public async findByUserId(userId: number): Promise<TeamPresetEntity[]> {
    return this.presets
      .filter((p) => p.userId === userId)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime() || (a.id ?? 0) - (b.id ?? 0));
  }

  public async findById(id: number, userId: number): Promise<TeamPresetEntity | null> {
    return this.presets.find((p) => p.id === id && p.userId === userId) ?? null;
  }

  public async savePreset(params: SaveTeamPresetParams): Promise<TeamPresetEntity> {
    const cleanName = params.name.trim();
    const now = new Date();
    const existing = this.presets.find((p) => p.userId === params.userId && p.name === cleanName);
    if (existing) {
      existing.format = params.format;
      existing.pokemonIds = [...params.pokemonIds];
      existing.updatedAt = now;
      return existing;
    }

    const userCount = this.presets.filter((p) => p.userId === params.userId).length;
    if (userCount >= MAX_TEAM_PRESETS) {
      throw new Error(`Maximum of ${MAX_TEAM_PRESETS} team presets reached`);
    }

    const created = new TeamPresetEntity({
      id: this.nextId++,
      userId: params.userId,
      name: cleanName,
      format: params.format,
      pokemonIds: params.pokemonIds,
      createdAt: now,
      updatedAt: now,
    });
    this.presets.push(created);
    return created;
  }

  public async renamePreset(
    id: number,
    userId: number,
    newName: string,
  ): Promise<TeamPresetEntity | null> {
    const existing = this.presets.find((p) => p.id === id && p.userId === userId);
    if (!existing) return null;
    existing.name = newName.trim();
    existing.updatedAt = new Date();
    return existing;
  }

  public async deletePreset(id: number, userId: number): Promise<boolean> {
    const before = this.presets.length;
    this.presets = this.presets.filter((p) => !(p.id === id && p.userId === userId));
    return this.presets.length < before;
  }

  public clear(): void {
    this.presets = [];
    this.nextId = 1;
  }
}
