import type { PokemonDataSource } from "../../domain/datasource/pokemon.datasource.js";
import type { UserEntity } from "../../domain/entities/users.entity.js";
import { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import { MAX_PKMN_PARTY } from "../../domain/data/constants.js";
import { prisma } from "../../data/postgres/index.js";

export class PokemonDataSourceImpl implements PokemonDataSource {
  async findUserPokemonByNameAndVariant(
    userId: number,
    name: string,
    isShiny: boolean,
  ): Promise<PokemonEntity | null> {
    const pokemon = await prisma.pokemon.findFirst({
      where: {
        userId,
        name,
        isShiny,
      },
    });

    if (!pokemon) return null;

    const { nickname, ...pokemonData } = pokemon;
    const pokemonSprites = JSON.parse(JSON.stringify(pokemon.sprites));

    return PokemonEntity.fromObject({
      ...pokemonData,
      sprites: pokemonSprites,
      ...(nickname && { nickname }),
    });
  }

  async updatePokemon(
    pokemon: PokemonEntity,
    data: Partial<PokemonEntity>,
  ): Promise<PokemonEntity> {
    // Require a persisted identity: a name-only fallback could target another
    // trainer's pokemon that happens to share the same species name.
    if (!pokemon.id) {
      throw new Error("Pokemon ID is required to update a pokemon");
    }

    const dbPokemon = await prisma.pokemon.findUnique({
      where: { id: pokemon.id },
    });

    if (!dbPokemon) throw new Error("Pokemon not found in db");

    const updateData: {
      name?: string;
      types?: string[];
      ability?: string;
      sprites?: PokemonEntity["sprites"];
      timesCaught?: number;
      nickname?: string | null;
      isShiny?: boolean;
      isInParty?: boolean;
    } = {};

    if (typeof data.name === "string") updateData.name = data.name;
    if (Array.isArray(data.types)) updateData.types = data.types;
    if (typeof data.ability === "string") updateData.ability = data.ability;
    if (data.sprites) updateData.sprites = data.sprites;
    if (typeof data.timesCaught === "number") {
      updateData.timesCaught = data.timesCaught;
    }
    if (typeof data.nickname === "string") {
      updateData.nickname = data.nickname;
    }
    if (typeof data.isShiny === "boolean") {
      updateData.isShiny = data.isShiny;
    }
    if (typeof data.isInParty === "boolean") {
      updateData.isInParty = data.isInParty;
    }

    if (Object.keys(updateData).length === 0) {
      const { nickname, ...pokemonData } = dbPokemon;
      const sprites = JSON.parse(JSON.stringify(dbPokemon.sprites));
      return PokemonEntity.fromObject({
        ...pokemonData,
        sprites,
        ...(nickname && { nickname }),
      });
    }

    const updatedPokemon = await prisma.pokemon.update({
      where: { id: dbPokemon.id },
      data: updateData,
    });

    if (!updatedPokemon) throw new Error("Pokemon not found in db");

    const { nickname, ...pokemonData } = updatedPokemon;
    const sprites = JSON.parse(JSON.stringify(updatedPokemon.sprites));

    return PokemonEntity.fromObject({
      ...pokemonData,
      sprites,
      ...(nickname && { nickname }),
    });
  }

  async createPokemon(pokemon: PokemonEntity, user?: UserEntity): Promise<PokemonEntity> {
    const {
      name,
      types,
      ability,
      sprites,
      timesCaught,
      nickname,
      isShiny,
      isInParty = true,
    } = pokemon;

    const createdPokemon = await prisma.$transaction(async (tx) => {
      let effectiveIsInParty = isInParty;
      if (user?.id && effectiveIsInParty) {
        const partyCount = await tx.pokemon.count({
          where: { userId: user.id, isInParty: true },
        });
        if (partyCount >= MAX_PKMN_PARTY) {
          effectiveIsInParty = false;
        }
      }

      const created = await tx.pokemon.create({
        data: {
          name,
          types,
          ability,
          sprites,
          timesCaught,
          isShiny,
          nickname: nickname ?? null,
          isInParty: effectiveIsInParty,
          ...(user?.id && { userId: user.id }),
        },
      });

      if (user?.id) {
        await tx.user.update({
          where: { id: user.id },
          data: {
            pokemons: {
              connect: {
                id: created.id,
              },
            },
          },
        });
      }

      return created;
    });

    const { nickname: createdNickname, ...createdPokemonData } = createdPokemon;
    const pokemonSprites = JSON.parse(JSON.stringify(createdPokemon.sprites));

    return PokemonEntity.fromObject({
      ...createdPokemonData,
      sprites: pokemonSprites,
      ...(createdNickname && { nickname: createdNickname }),
    });
  }

  async deletePokemon(target: PokemonEntity | number, userId?: number): Promise<boolean> {
    const id = typeof target === "number" ? target : target.id;
    if (!id) throw new Error("Pokemon ID is required to delete a pokemon");

    return prisma.$transaction(async (tx) => {
      const existing = await tx.pokemon.findFirst({
        where: { id, ...(userId !== undefined ? { userId } : {}) },
        select: { id: true, userId: true, isInParty: true },
      });
      if (!existing) {
        return false;
      }

      await tx.user.updateMany({
        where: { buddyPokemonId: id },
        data: { buddyPokemonId: null },
      });

      const deleted = await tx.pokemon.deleteMany({
        where: { id, ...(userId !== undefined ? { userId } : {}) },
      });
      if (deleted.count === 0) {
        return false;
      }

      // If deleting the last active party Pokémon while boxed Pokémon exist,
      // promote the earliest boxed Pokémon so the battle party is never empty.
      if (existing.userId !== null && existing.isInParty) {
        const remainingParty = await tx.pokemon.count({
          where: { userId: existing.userId, isInParty: true },
        });
        if (remainingParty === 0) {
          const nextBoxed = await tx.pokemon.findFirst({
            where: { userId: existing.userId, isInParty: false },
            orderBy: { id: "asc" },
            select: { id: true },
          });
          if (nextBoxed) {
            await tx.pokemon.update({
              where: { id: nextBoxed.id },
              data: { isInParty: true },
            });
          }
        }
      }

      return true;
    });
  }

  async deletePokemonsBatch(pokemonIds: number[], userId: number): Promise<number> {
    const uniqueIds = Array.from(new Set(pokemonIds)).filter(
      (id) => Number.isInteger(id) && id > 0,
    );
    if (uniqueIds.length === 0) return 0;

    return prisma.$transaction(async (tx) => {
      const existing = await tx.pokemon.findMany({
        where: { id: { in: uniqueIds }, userId },
        select: { id: true, isInParty: true },
      });
      if (existing.length === 0) {
        return 0;
      }

      const existingIds = existing.map((p) => p.id);

      await tx.user.updateMany({
        where: { id: userId, buddyPokemonId: { in: existingIds } },
        data: { buddyPokemonId: null },
      });

      const deleted = await tx.pokemon.deleteMany({
        where: { id: { in: existingIds }, userId },
      });

      if (deleted.count > 0 && existing.some((p) => p.isInParty)) {
        const remainingParty = await tx.pokemon.count({
          where: { userId, isInParty: true },
        });
        if (remainingParty === 0) {
          const nextBoxed = await tx.pokemon.findFirst({
            where: { userId, isInParty: false },
            orderBy: { id: "asc" },
            select: { id: true },
          });
          if (nextBoxed) {
            await tx.pokemon.update({
              where: { id: nextBoxed.id },
              data: { isInParty: true },
            });
          }
        }
      }

      return deleted.count;
    });
  }

  async tradePokemon(
    userA: UserEntity,
    pokemonA: PokemonEntity,
    userB: UserEntity,
    pokemonB: PokemonEntity,
  ): Promise<void> {
    if (!userA.id || !userB.id) throw new Error("User ID is missing for trade");
    if (!pokemonA.id || !pokemonB.id) throw new Error("Pokemon ID is missing for trade");
    if (userA.id === userB.id || pokemonA.id === pokemonB.id) {
      throw new Error("Cannot trade with yourself or trade the same pokemon");
    }

    const userAId = userA.id;
    const userBId = userB.id;
    const pokemonAId = pokemonA.id;
    const pokemonBId = pokemonB.id;

    await prisma.$transaction(async (tx) => {
      const liveA = await tx.pokemon.findFirst({
        where: { id: pokemonAId, userId: userAId },
        select: { id: true, name: true, isShiny: true, isInParty: true, timesCaught: true },
      });
      const liveB = await tx.pokemon.findFirst({
        where: { id: pokemonBId, userId: userBId },
        select: { id: true, name: true, isShiny: true, isInParty: true, timesCaught: true },
      });
      if (!liveA || !liveB) {
        throw new Error("One of the traded Pokémon is no longer owned by its trainer");
      }

      const movedA = await tx.pokemon.updateMany({
        where: { id: pokemonAId, userId: userAId },
        data: { userId: userBId },
      });
      const movedB = await tx.pokemon.updateMany({
        where: { id: pokemonBId, userId: userBId },
        data: { userId: userAId },
      });
      if (movedA.count !== 1 || movedB.count !== 1) {
        throw new Error("Trade ownership verification failed");
      }

      await tx.user.updateMany({
        where: { id: userAId, buddyPokemonId: pokemonAId },
        data: { buddyPokemonId: null },
      });
      await tx.user.updateMany({
        where: { id: userBId, buddyPokemonId: pokemonBId },
        data: { buddyPokemonId: null },
      });

      const reconcileReceiver = async (
        receiverId: number,
        received: {
          id: number;
          name: string;
          isShiny: boolean;
          isInParty: boolean;
          timesCaught: number;
        },
      ) => {
        const duplicate = await tx.pokemon.findFirst({
          where: {
            userId: receiverId,
            id: { not: received.id },
            name: { equals: received.name, mode: "insensitive" },
            isShiny: received.isShiny,
          },
          select: { id: true, timesCaught: true },
        });

        let keptId: number | null = received.id;
        if (duplicate) {
          await tx.pokemon.update({
            where: { id: duplicate.id },
            data: { timesCaught: duplicate.timesCaught + received.timesCaught },
          });
          await tx.pokemon.delete({ where: { id: received.id } });
          keptId = null;
        }

        const partyCount = await tx.pokemon.count({
          where: { userId: receiverId, isInParty: true },
        });

        if (keptId !== null && received.isInParty && partyCount > MAX_PKMN_PARTY) {
          await tx.pokemon.update({ where: { id: keptId }, data: { isInParty: false } });
        } else if (partyCount === 0) {
          const promoteId =
            keptId ??
            (
              await tx.pokemon.findFirst({
                where: { userId: receiverId, isInParty: false },
                orderBy: { id: "asc" },
                select: { id: true },
              })
            )?.id;
          if (promoteId) {
            await tx.pokemon.update({ where: { id: promoteId }, data: { isInParty: true } });
          }
        }
      };

      await reconcileReceiver(userAId, liveB);
      await reconcileReceiver(userBId, liveA);
    });
  }

  async setPokemonPartyStatus(
    pokemonId: number,
    isInParty: boolean,
    userId?: number,
  ): Promise<PokemonEntity> {
    const updated = await prisma.$transaction(async (tx) => {
      const target = await tx.pokemon.findFirst({
        where: { id: pokemonId, ...(userId !== undefined ? { userId } : {}) },
      });
      if (!target) {
        throw new Error("Pokemon not found for trainer");
      }
      if (target.isInParty === isInParty) {
        return target;
      }

      if (target.userId !== null) {
        const partyCount = await tx.pokemon.count({
          where: { userId: target.userId, isInParty: true },
        });
        if (!isInParty && partyCount <= 1) {
          throw new Error("Cannot deposit the last party pokemon");
        }
        if (isInParty && partyCount >= MAX_PKMN_PARTY) {
          throw new Error("Battle party is already full");
        }
      }

      return tx.pokemon.update({
        where: { id: pokemonId },
        data: { isInParty },
      });
    });

    const { nickname: updatedNickname, ...updatedData } = updated;
    const sprites = JSON.parse(JSON.stringify(updated.sprites));
    return PokemonEntity.fromObject({
      ...updatedData,
      sprites,
      ...(updatedNickname && { nickname: updatedNickname }),
    });
  }

  async swapPokemonPartyStatus(
    boxPokemonId: number,
    partyPokemonId: number,
    userId?: number,
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const boxPokemon = await tx.pokemon.findFirst({
        where: { id: boxPokemonId, ...(userId !== undefined ? { userId } : {}) },
        select: { id: true, userId: true, isInParty: true },
      });
      const partyPokemon = await tx.pokemon.findFirst({
        where: { id: partyPokemonId, ...(userId !== undefined ? { userId } : {}) },
        select: { id: true, userId: true, isInParty: true },
      });

      if (!boxPokemon || !partyPokemon) {
        throw new Error("Pokemon not found for swap");
      }
      if (boxPokemon.userId !== partyPokemon.userId) {
        throw new Error("Cannot swap pokemon across different trainers");
      }
      if (boxPokemon.isInParty || !partyPokemon.isInParty) {
        throw new Error("Invalid party status for swap");
      }

      await tx.pokemon.update({
        where: { id: boxPokemonId },
        data: { isInParty: true },
      });
      await tx.pokemon.update({
        where: { id: partyPokemonId },
        data: { isInParty: false },
      });
    });
  }

  async applyPartyPreset(userId: number, pokemonIds: number[]): Promise<number[]> {
    const requestedIds = Array.from(new Set(pokemonIds))
      .filter((id) => Number.isInteger(id) && id > 0)
      .slice(0, MAX_PKMN_PARTY);
    if (requestedIds.length === 0) {
      return [];
    }

    return prisma.$transaction(async (tx) => {
      const owned = await tx.pokemon.findMany({
        where: { userId, id: { in: requestedIds } },
        select: { id: true },
      });
      const ownedSet = new Set(owned.map((p) => p.id));
      const activeIds = requestedIds.filter((id) => ownedSet.has(id)).slice(0, MAX_PKMN_PARTY);
      if (activeIds.length === 0) {
        return [];
      }

      await tx.pokemon.updateMany({
        where: { userId, isInParty: true },
        data: { isInParty: false },
      });
      await tx.pokemon.updateMany({
        where: { userId, id: { in: activeIds } },
        data: { isInParty: true },
      });

      return activeIds;
    });
  }

  public async countPokemons(): Promise<number> {
    return prisma.pokemon.count();
  }
}
