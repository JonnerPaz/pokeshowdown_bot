import { createEmptyStages } from "../../domain/battle/battleEngine.js";
import { hasAnyBallReward, type BallRewardDelta } from "../../domain/battle/battleRewards.js";
import { recommendHeldItem } from "../../domain/battle/heldItems.js";
import { buildMovesetForPokemon } from "../../domain/battle/moveCatalog.js";
import { computeCombatStats } from "../../domain/battle/statDerivation.js";
import type { BattlePokemonStats } from "../../domain/battle/types.js";
import type { PokemonDataSource } from "../../domain/datasource/pokemon.datasource.js";
import type { UserDataSource } from "../../domain/datasource/user.datasource.js";
import type { PokemonEntity } from "../../domain/entities/pokemon.entity.js";
import type { UserEntity } from "../../domain/entities/users.entity.js";
import type { PokeApiService } from "../../presentation/services/pokeapi.service.js";
import { escapeMarkdown } from "../common/stringHelper.js";

export class BattleService {
  constructor(
    private readonly _pokeApi: PokeApiService,
    private readonly userDataSource: UserDataSource,
    private readonly pokemonDataSource: PokemonDataSource,
  ) {}

  /**
   * Builds battle-ready stats, moveset, and ability strictly from the persisted
   * PokemonEntity — zero PokeAPI network calls are made during battles.
   */
  public resolveBattlePokemon(pokemon: PokemonEntity): BattlePokemonStats {
    const stats = computeCombatStats(pokemon.name, pokemon.types, pokemon.timesCaught);
    const primaryType = pokemon.types[0] ?? "normal";
    const spriteUrl = pokemon.isShiny ? pokemon.sprites.frontShiny : pokemon.sprites.frontDefault;
    const moves = buildMovesetForPokemon(pokemon.types, stats, pokemon.name);
    const heldItem = recommendHeldItem(stats);

    return {
      id: pokemon.id,
      // Escape once here so every Markdown render is entity-safe.
      name: escapeMarkdown(pokemon.nickname ?? pokemon.name),
      nickname: pokemon.nickname,
      types: [...pokemon.types],
      primaryType,
      ability: pokemon.ability,
      level: stats.level,
      currentHp: stats.maxHp,
      maxHp: stats.maxHp,
      attack: stats.attack,
      defense: stats.defense,
      specialAttack: stats.specialAttack,
      specialDefense: stats.specialDefense,
      speed: stats.speed,
      moves,
      status: null,
      sleepTurns: 0,
      stages: createEmptyStages(),
      isProtected: false,
      protectStreak: 0,
      isShiny: pokemon.isShiny,
      timesCaught: pokemon.timesCaught,
      spriteUrl: spriteUrl || undefined,
      heldItem,
      heldItemConsumed: false,
      lockedMoveId: null,
      confusionTurns: 0,
      flinched: false,
    };
  }

  public async recordBattleOutcome(
    winnerTelegramId: number | bigint,
    loserTelegramId: number | bigint,
    winningPokemonId?: number,
  ): Promise<{
    winner: UserEntity | null;
    loser: UserEntity | null;
    upgradedPokemon: PokemonEntity | null;
  }> {
    const winner = await this.userDataSource.findUserByTelegramId(winnerTelegramId);
    const loser = await this.userDataSource.findUserByTelegramId(loserTelegramId);

    let updatedWinner: UserEntity | null = null;
    let updatedLoser: UserEntity | null = null;
    let upgradedPokemon: PokemonEntity | null = null;

    if (winner) {
      updatedWinner = await this.userDataSource.updateUser(winner, {
        wins: winner.wins + 1,
      });

      if (winningPokemonId) {
        const winningPokemon = winner.pokemons.find((p) => p.id === winningPokemonId);
        if (winningPokemon) {
          upgradedPokemon = await this.pokemonDataSource.updatePokemon(winningPokemon, {
            timesCaught: winningPokemon.timesCaught + 1,
          });
        }
      }
    }

    if (loser) {
      updatedLoser = await this.userDataSource.updateUser(loser, {
        losses: loser.losses + 1,
      });
    }

    return { winner: updatedWinner, loser: updatedLoser, upgradedPokemon };
  }

  public async awardBattleBalls(
    winnerTelegramId: number | bigint,
    balls: BallRewardDelta,
  ): Promise<UserEntity | null> {
    if (!hasAnyBallReward(balls)) return null;
    return this.userDataSource.addBalls(winnerTelegramId, {
      ...(balls.pokeballs > 0 ? { pokeballs: balls.pokeballs } : {}),
      ...(balls.greatballs > 0 ? { greatballs: balls.greatballs } : {}),
      ...(balls.ultraballs > 0 ? { ultraballs: balls.ultraballs } : {}),
      ...(balls.masterballs > 0 ? { masterballs: balls.masterballs } : {}),
    });
  }
}
