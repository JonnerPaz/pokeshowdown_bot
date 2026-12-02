import { prisma } from "../../data/postgres/index.js";
import { type DailyClaimParams, UserDataSource } from "../../domain/datasource/user.datasource.js";
import { UserEntity } from "../../domain/entities/users.entity.js";
import { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import { getBallUserField, type BallType } from "../../domain/items/ballTypes.js";
import { normalizeTelegramUsername } from "../../features/common/stringHelper.js";

export class UserDataSourceImpl implements UserDataSource {
  public async findUserByTelegramId(telegramId: number | bigint): Promise<UserEntity | null> {
    const user = await prisma.user.findUnique({
      where: { telegramId: BigInt(telegramId) },
      include: { pokemons: { orderBy: { id: "asc" } } },
    });

    if (!user) return null;

    const pokemons = user.pokemons.map((pokemon) => {
      const { nickname, ...pokemonData } = pokemon;
      const sprites = JSON.parse(JSON.stringify(pokemon.sprites));
      return PokemonEntity.fromObject({
        ...pokemonData,
        sprites,
        ...(nickname && { nickname }),
      });
    });
    return new UserEntity({
      ...user,
      telegramId: user.telegramId !== null ? Number(user.telegramId) : null,
      pokemons,
    });
  }

  public async findUserByUsername(username: string): Promise<UserEntity | null> {
    const normalized = normalizeTelegramUsername(username);
    if (!normalized) return null;

    const user = await prisma.user.findFirst({
      where: { username: { equals: normalized, mode: "insensitive" } },
      include: { pokemons: { orderBy: { id: "asc" } } },
    });

    if (!user) return null;

    const pokemons = user.pokemons.map((pokemon) => {
      const { nickname, ...pokemonData } = pokemon;
      const sprites = JSON.parse(JSON.stringify(pokemon.sprites));
      return PokemonEntity.fromObject({
        ...pokemonData,
        sprites,
        ...(nickname && { nickname }),
      });
    });
    return new UserEntity({
      ...user,
      telegramId: user.telegramId !== null ? Number(user.telegramId) : null,
      pokemons,
    });
  }

  public async createUser(user: UserEntity): Promise<UserEntity> {
    const {
      pokemons,
      updatedAt,
      createdAt,
      username,
      telegramId,
      pokeballs,
      greatballs,
      ultraballs,
      masterballs,
      lastDailyAt,
      dailyStreak,
    } = user;

    const pokemonData = pokemons.map((pokemon) => {
      const entity = PokemonEntity.fromObject(pokemon);
      return {
        name: entity.name,
        types: entity.types,
        ability: entity.ability,
        sprites: entity.sprites,
        timesCaught: entity.timesCaught,
      };
    });

    const createdUser = await prisma.user.create({
      data: {
        username,
        telegramId: telegramId !== null ? BigInt(telegramId) : null,
        createdAt,
        updatedAt,
        pokeballs,
        greatballs,
        ultraballs,
        masterballs,
        lastDailyAt,
        dailyStreak,
        wins: user.wins,
        losses: user.losses,
        buddyPokemonId: user.buddyPokemonId,
        pokemons: {
          create: pokemonData,
        },
      },
      include: { pokemons: { orderBy: { id: "asc" } } },
    });

    const createdPokemons = createdUser.pokemons.map((pokemon) => {
      const { nickname, ...createdData } = pokemon;
      const sprites = JSON.parse(JSON.stringify(pokemon.sprites));
      return PokemonEntity.fromObject({
        ...createdData,
        sprites,
        ...(nickname && { nickname }),
      });
    });

    return new UserEntity({
      ...createdUser,
      telegramId: createdUser.telegramId !== null ? Number(createdUser.telegramId) : null,
      pokemons: createdPokemons,
    });
  }

  public async updateUser(user: UserEntity, data: Partial<UserEntity>): Promise<UserEntity> {
    if (!user.telegramId) {
      throw new Error("Cannot update user without telegramId");
    }
    const updateData: {
      username?: string;
      pokeballs?: number;
      greatballs?: number;
      ultraballs?: number;
      masterballs?: number;
      lastDailyAt?: Date | null;
      dailyStreak?: number;
      wins?: number;
      losses?: number;
      buddyPokemonId?: number | null;
      updatedAt?: Date;
    } = {};

    if (data.username !== undefined) updateData.username = data.username;
    if (data.pokeballs !== undefined) updateData.pokeballs = data.pokeballs;
    if (data.greatballs !== undefined) updateData.greatballs = data.greatballs;
    if (data.ultraballs !== undefined) updateData.ultraballs = data.ultraballs;
    if (data.masterballs !== undefined) updateData.masterballs = data.masterballs;
    if (data.lastDailyAt !== undefined) updateData.lastDailyAt = data.lastDailyAt;
    if (data.dailyStreak !== undefined) updateData.dailyStreak = data.dailyStreak;
    if (data.wins !== undefined) updateData.wins = data.wins;
    if (data.losses !== undefined) updateData.losses = data.losses;
    if (data.buddyPokemonId !== undefined) updateData.buddyPokemonId = data.buddyPokemonId;
    updateData.updatedAt = new Date();

    const updatedUser = await prisma.user.update({
      where: { telegramId: BigInt(user.telegramId) },
      data: updateData,
      include: { pokemons: { orderBy: { id: "asc" } } },
    });

    const pokemons = updatedUser.pokemons.map((pokemon) => {
      const { nickname, ...pokemonData } = pokemon;
      const sprites = JSON.parse(JSON.stringify(pokemon.sprites));
      return PokemonEntity.fromObject({
        ...pokemonData,
        sprites,
        ...(nickname && { nickname }),
      });
    });

    return new UserEntity({
      ...updatedUser,
      telegramId: updatedUser.telegramId !== null ? Number(updatedUser.telegramId) : null,
      pokemons,
    });
  }

  public async decrementBall(user: UserEntity, ballType: BallType): Promise<UserEntity | null> {
    if (!user.telegramId) {
      throw new Error("Cannot decrement balls for a user without telegramId");
    }

    const field = getBallUserField(ballType);
    const result = await prisma.user.updateMany({
      where: {
        telegramId: BigInt(user.telegramId),
        [field]: { gt: 0 },
      },
      data: {
        [field]: { decrement: 1 },
        updatedAt: new Date(),
      },
    });

    if (result.count === 0) {
      return null;
    }

    return this.findUserByTelegramId(user.telegramId);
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
    const data: {
      pokeballs?: { increment: number };
      greatballs?: { increment: number };
      ultraballs?: { increment: number };
      masterballs?: { increment: number };
      updatedAt: Date;
    } = { updatedAt: new Date() };

    if (delta.pokeballs) data.pokeballs = { increment: delta.pokeballs };
    if (delta.greatballs) data.greatballs = { increment: delta.greatballs };
    if (delta.ultraballs) data.ultraballs = { increment: delta.ultraballs };
    if (delta.masterballs) data.masterballs = { increment: delta.masterballs };

    const updatedUser = await prisma.user.update({
      where: { telegramId: BigInt(telegramId) },
      data,
      include: { pokemons: { orderBy: { id: "asc" } } },
    });

    const pokemons = updatedUser.pokemons.map((pokemon) => {
      const { nickname, ...pokemonData } = pokemon;
      const sprites = JSON.parse(JSON.stringify(pokemon.sprites));
      return PokemonEntity.fromObject({
        ...pokemonData,
        sprites,
        ...(nickname && { nickname }),
      });
    });

    return new UserEntity({
      ...updatedUser,
      telegramId: updatedUser.telegramId !== null ? Number(updatedUser.telegramId) : null,
      pokemons,
    });
  }

  public async claimDaily(telegramId: number | bigint, params: DailyClaimParams): Promise<boolean> {
    const cutoff = new Date(params.now.getTime() - params.cooldownMs);
    const result = await prisma.user.updateMany({
      where: {
        telegramId: BigInt(telegramId),
        OR: [{ lastDailyAt: null }, { lastDailyAt: { lte: cutoff } }],
      },
      data: {
        pokeballs: { increment: params.rewards.pokeballs },
        greatballs: { increment: params.rewards.greatballs },
        ultraballs: { increment: params.rewards.ultraballs },
        masterballs: { increment: params.rewards.masterballs },
        lastDailyAt: params.now,
        dailyStreak: params.newStreak,
        updatedAt: params.now,
      },
    });

    return result.count > 0;
  }

  public async getLeaderboard(limit: number = 10): Promise<UserEntity[]> {
    const users = await prisma.user.findMany({
      where: {
        OR: [{ wins: { gt: 0 } }, { losses: { gt: 0 } }],
      },
      orderBy: [{ wins: "desc" }, { losses: "asc" }],
      take: limit,
      include: { pokemons: { orderBy: { id: "asc" } } },
    });

    return users.map((user) => {
      const pokemons = user.pokemons.map((pokemon) => {
        const { nickname, ...pokemonData } = pokemon;
        const sprites = JSON.parse(JSON.stringify(pokemon.sprites));
        return PokemonEntity.fromObject({
          ...pokemonData,
          sprites,
          ...(nickname && { nickname }),
        });
      });
      return new UserEntity({
        ...user,
        telegramId: user.telegramId !== null ? Number(user.telegramId) : null,
        pokemons,
      });
    });
  }

  public async deleteUserByTelegramId(telegramId: number | bigint): Promise<void> {
    await prisma.user.delete({ where: { telegramId: BigInt(telegramId) } });
  }
}
