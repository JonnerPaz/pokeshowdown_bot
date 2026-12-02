import type { UserDataSource } from "../../src/domain/datasource/user.datasource.js";
import type { PokemonDataSource } from "../../src/domain/datasource/pokemon.datasource.js";
import { UserEntity } from "../../src/domain/entities/users.entity.js";
import { PokemonEntity } from "../../src/domain/entities/pokemon.entity.js";
import { getBallUserField, type BallType } from "../../src/domain/items/ballTypes.js";
import { MAX_PKMN_PARTY } from "../../src/domain/data/constants.js";
import { normalizeTelegramUsername } from "../../src/features/common/stringHelper.js";

export class InMemoryUserDataSource implements UserDataSource {
  public users = new Map<number, UserEntity>();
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
    const existing = await this.findUserByTelegramId(user.telegramId!);
    if (!existing || existing.id === null) {
      throw new Error("User not found");
    }
    const field = getBallUserField(ballType);
    if (existing[field] <= 0) {
      return null;
    }
    return this.updateUser(existing, { [field]: existing[field] - 1 });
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

  public async getLeaderboard(limit: number = 10): Promise<UserEntity[]> {
    return Array.from(this.users.values())
      .filter((u) => u.wins > 0 || u.losses > 0)
      .sort((a, b) => {
        if (b.wins !== a.wins) return b.wins - a.wins;
        return a.losses - b.losses;
      })
      .slice(0, limit);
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
    const created = PokemonEntity.fromObject({
      ...pokemon,
      id,
    });

    if (user && user.id !== null && user.id !== undefined) {
      this.pokemons.set(id, { pokemon: created, userId: user.id });
      const storedUser = this.userDataSource.users.get(user.id);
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

  public async tradePokemon(
    userA: UserEntity,
    pokemonA: PokemonEntity,
    userB: UserEntity,
    pokemonB: PokemonEntity,
  ): Promise<void> {
    const entityA = PokemonEntity.fromObject(pokemonA);
    const entityB = PokemonEntity.fromObject(pokemonB);

    const targetA =
      (userA.id !== null ? this.userDataSource.users.get(userA.id) : undefined) ?? userA;
    const targetB =
      (userB.id !== null ? this.userDataSource.users.get(userB.id) : undefined) ?? userB;

    targetA.pokemons = targetA.pokemons.filter((p) => p.id !== entityA.id);
    targetB.pokemons = targetB.pokemons.filter((p) => p.id !== entityB.id);

    targetA.pokemons.push(entityB);
    targetB.pokemons.push(entityA);

    // Mirror the production datasource: a pokemon received in the party is moved
    // to the box when the receiver's battle party is already full.
    if (entityB.isInParty && targetA.pokemons.filter((p) => p.isInParty).length > MAX_PKMN_PARTY) {
      entityB.isInParty = false;
    }
    if (entityA.isInParty && targetB.pokemons.filter((p) => p.isInParty).length > MAX_PKMN_PARTY) {
      entityA.isInParty = false;
    }

    if (targetA.buddyPokemonId === entityA.id) {
      targetA.buddyPokemonId = null;
    }
    if (targetB.buddyPokemonId === entityB.id) {
      targetB.buddyPokemonId = null;
    }

    if (entityA.id !== null && targetB.id !== null) {
      this.pokemons.set(entityA.id, { pokemon: entityA, userId: targetB.id });
    }
    if (entityB.id !== null && targetA.id !== null) {
      this.pokemons.set(entityB.id, { pokemon: entityB, userId: targetA.id });
    }
  }

  public async setPokemonPartyStatus(
    pokemonId: number,
    isInParty: boolean,
  ): Promise<PokemonEntity> {
    const entry = this.pokemons.get(pokemonId);
    let target = entry?.pokemon;

    if (!target) {
      for (const user of this.userDataSource.users.values()) {
        const found = user.pokemons.find((p) => p.id === pokemonId);
        if (found) {
          target = found;
          break;
        }
      }
    }

    if (!target) {
      throw new Error("Pokemon not found");
    }

    return this.updatePokemon(target, { isInParty });
  }

  public async swapPokemonPartyStatus(boxPokemonId: number, partyPokemonId: number): Promise<void> {
    await this.setPokemonPartyStatus(boxPokemonId, true);
    await this.setPokemonPartyStatus(partyPokemonId, false);
  }

  public clear(): void {
    this.pokemons.clear();
    this.nextPokemonId = 1;
  }
}
