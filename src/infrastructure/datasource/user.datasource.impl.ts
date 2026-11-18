import { prisma } from "../../data/postgres/index.js";
import { UserDataSource } from "../../domain/datasource/user.datasource.js";
import { UserEntity } from "../../domain/entities/users.entity.js";
import { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import { getBallUserField, type BallType } from "../../domain/items/ballTypes.js";

export class UserDataSourceImpl implements UserDataSource {
  private hydrateUser(user: {
    id: number;
    telegramId: bigint | null;
    username: string;
    createdAt: Date;
    updatedAt: Date;
    pokeballs: number;
    greatballs: number;
    ultraballs: number;
    masterballs: number;
    lastDailyAt: Date | null;
    dailyStreak: number;
    wins: number;
    losses: number;
    buddyPokemonId: number | null;
    pokemons: Array<{
      id: number;
      name: string;
      types: string[];
      ability: string;
      sprites: unknown;
      isShiny: boolean;
      timesCaught: number;
      nickname: string | null;
      isInParty: boolean;
    }>;
  }): UserEntity {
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

  public async findUserByTelegramId(telegramId: number | bigint): Promise<UserEntity | null> {
    const user = await prisma.user.findUnique({
      where: { telegramId: BigInt(telegramId) },
      include: { pokemons: true },
    });

    if (!user) return null;
    return this.hydrateUser(user);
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
        isShiny: entity.isShiny,
        nickname: entity.nickname ?? null,
        isInParty: entity.isInParty,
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
      include: { pokemons: true },
    });

    return this.hydrateUser(createdUser);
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
      include: { pokemons: true },
    });

    return this.hydrateUser(updatedUser);
  }

  public async decrementBall(user: UserEntity, ballType: BallType): Promise<UserEntity> {
    if (!user.telegramId) {
      throw new Error("Cannot decrement balls for a user without telegramId");
    }

    const field = getBallUserField(ballType);
    const telegramId = BigInt(user.telegramId);

    const updatedUser = await prisma.$transaction(async (tx) => {
      await tx.user.updateMany({
        where: { telegramId, [field]: { gt: 0 } },
        data: { [field]: { decrement: 1 } },
      });

      return tx.user.findUnique({
        where: { telegramId },
        include: { pokemons: true },
      });
    });

    if (!updatedUser) {
      throw new Error("User not found when decrementing ball");
    }

    return this.hydrateUser(updatedUser);
  }

  public async getLeaderboard(limit: number = 10): Promise<UserEntity[]> {
    const users = await prisma.user.findMany({
      where: {
        OR: [{ wins: { gt: 0 } }, { losses: { gt: 0 } }],
      },
      orderBy: [{ wins: "desc" }, { losses: "asc" }],
      take: limit,
      include: { pokemons: true },
    });

    return users.map((user) => this.hydrateUser(user));
  }

  public async deleteUserByTelegramId(telegramId: number | bigint): Promise<void> {
    await prisma.user.delete({ where: { telegramId: BigInt(telegramId) } });
  }
}
