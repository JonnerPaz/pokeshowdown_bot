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
      const created = await tx.pokemon.create({
        data: {
          name,
          types,
          ability,
          sprites,
          timesCaught,
          isShiny,
          nickname: nickname ?? null,
          isInParty,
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

  async tradePokemon(
    userA: UserEntity,
    pokemonA: PokemonEntity,
    userB: UserEntity,
    pokemonB: PokemonEntity,
  ): Promise<void> {
    if (!userA.id || !userB.id) throw new Error("User ID is missing for trade");
    if (!pokemonA.id || !pokemonB.id) throw new Error("Pokemon ID is missing for trade");

    await prisma.$transaction(async (tx) => {
      await tx.pokemon.update({
        where: { id: pokemonA.id! },
        data: { userId: userB.id! },
      });
      await tx.pokemon.update({
        where: { id: pokemonB.id! },
        data: { userId: userA.id! },
      });

      // Ownership already moved, so a pokemon received in the party keeps the
      // receiver within the party limit by being stored in the box instead.
      const receiverPartyA = await tx.pokemon.count({
        where: { userId: userA.id!, isInParty: true },
      });
      if (pokemonB.isInParty && receiverPartyA > MAX_PKMN_PARTY) {
        await tx.pokemon.update({ where: { id: pokemonB.id! }, data: { isInParty: false } });
      }

      const receiverPartyB = await tx.pokemon.count({
        where: { userId: userB.id!, isInParty: true },
      });
      if (pokemonA.isInParty && receiverPartyB > MAX_PKMN_PARTY) {
        await tx.pokemon.update({ where: { id: pokemonA.id! }, data: { isInParty: false } });
      }

      if (userA.buddyPokemonId === pokemonA.id) {
        await tx.user.update({
          where: { id: userA.id! },
          data: { buddyPokemonId: null },
        });
      }
      if (userB.buddyPokemonId === pokemonB.id) {
        await tx.user.update({
          where: { id: userB.id! },
          data: { buddyPokemonId: null },
        });
      }
    });
  }

  async setPokemonPartyStatus(pokemonId: number, isInParty: boolean): Promise<PokemonEntity> {
    const updated = await prisma.pokemon.update({
      where: { id: pokemonId },
      data: { isInParty },
    });
    const { nickname: updatedNickname, ...updatedData } = updated;
    const sprites = JSON.parse(JSON.stringify(updated.sprites));
    return PokemonEntity.fromObject({
      ...updatedData,
      sprites,
      ...(updatedNickname && { nickname: updatedNickname }),
    });
  }

  async swapPokemonPartyStatus(boxPokemonId: number, partyPokemonId: number): Promise<void> {
    await prisma.$transaction([
      prisma.pokemon.update({
        where: { id: boxPokemonId },
        data: { isInParty: true },
      }),
      prisma.pokemon.update({
        where: { id: partyPokemonId },
        data: { isInParty: false },
      }),
    ]);
  }
}
