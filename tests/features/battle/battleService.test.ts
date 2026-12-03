import { describe, expect, it, vi } from "vitest";
import { BattleService } from "../../../src/features/battle/battle.service.js";
import { PokemonEntity } from "../../../src/domain/entities/pokemon.entity.js";
import type { PokeApiService } from "../../../src/presentation/services/pokeapi.service.js";
import type { UserDataSource } from "../../../src/domain/datasource/user.datasource.js";
import type { PokemonDataSource } from "../../../src/domain/datasource/pokemon.datasource.js";
import { UserEntity } from "../../../src/domain/entities/users.entity.js";

const makePokemon = (overrides: Partial<PokemonEntity> = {}): PokemonEntity =>
  new PokemonEntity({
    id: 1,
    name: "charizard",
    types: ["fire", "flying"],
    ability: "blaze",
    isShiny: false,
    sprites: {
      frontDefault: "https://example.com/charizard.png",
      backDefault: "https://example.com/charizard-back.png",
      frontShiny: "https://example.com/charizard-shiny.png",
      backShiny: "https://example.com/charizard-back-shiny.png",
    },
    timesCaught: 3,
    ...overrides,
  });

describe("BattleService", () => {
  it("resolves battle pokemon stats and moves strictly from DB data with zero PokeAPI calls", () => {
    const mockPokeApi = {
      getPokemonBaseStats: vi.fn(),
    } as unknown as PokeApiService;

    const mockUserDataSource = {} as unknown as UserDataSource;
    const mockPokemonDataSource = {} as unknown as PokemonDataSource;
    const battleService = new BattleService(mockPokeApi, mockUserDataSource, mockPokemonDataSource);

    const pokemon = makePokemon({ timesCaught: 2, nickname: "Ignis" });
    const battlePokemon = battleService.resolveBattlePokemon(pokemon);

    expect(mockPokeApi.getPokemonBaseStats).not.toHaveBeenCalled();
    expect(battlePokemon.name).toBe("Ignis");
    expect(battlePokemon.primaryType).toBe("fire");
    expect(battlePokemon.ability).toBe("blaze");
    expect(battlePokemon.level).toBe(30);
    expect(battlePokemon.moves).toHaveLength(4);
    expect(battlePokemon.currentHp).toBe(battlePokemon.maxHp);
    expect(battlePokemon.maxHp).toBeGreaterThan(50);
    expect(battlePokemon.attack).toBeGreaterThan(0);
    expect(battlePokemon.speed).toBeGreaterThan(0);
    expect(battlePokemon.spriteUrl).toBe("https://example.com/charizard.png");
  });

  it("escapes Markdown characters in the battle display name", () => {
    const mockPokeApi = {
      getPokemonBaseStats: vi.fn(),
    } as unknown as PokeApiService;

    const battleService = new BattleService(
      mockPokeApi,
      {} as unknown as UserDataSource,
      {} as unknown as PokemonDataSource,
    );

    const pokemon = makePokemon({ nickname: "Mr_Mime*" });
    const battlePokemon = battleService.resolveBattlePokemon(pokemon);

    expect(mockPokeApi.getPokemonBaseStats).not.toHaveBeenCalled();
    expect(battlePokemon.name).toBe("Mr\\_Mime\\*");
  });

  it("awards victory by incrementing wins and timesCaught for the winning pokemon", async () => {
    const mockPokemon = makePokemon({ id: 42, timesCaught: 5 });
    const mockUser = new UserEntity({
      id: 1,
      telegramId: 99999n,
      username: "ash_ketchum",
      createdAt: new Date(),
      updatedAt: new Date(),
      pokemons: [mockPokemon],
    });

    const mockUpdatePokemon = vi.fn().mockResolvedValue({
      ...mockPokemon,
      timesCaught: 6,
    });

    const mockUserDataSource = {
      findUserByTelegramId: vi.fn((id: bigint) => Promise.resolve(id === 99999n ? mockUser : null)),
      updateUser: vi.fn().mockResolvedValue(mockUser),
    } as unknown as UserDataSource;

    const mockPokemonDataSource = {
      updatePokemon: mockUpdatePokemon,
    } as unknown as PokemonDataSource;

    const battleService = new BattleService(
      {} as PokeApiService,
      mockUserDataSource,
      mockPokemonDataSource,
    );

    const outcome = await battleService.recordBattleOutcome(99999n, 88888n, 42);

    expect(mockUserDataSource.findUserByTelegramId).toHaveBeenCalledWith(99999n);
    expect(mockUserDataSource.updateUser).toHaveBeenCalledWith(mockUser, { wins: 1 });
    expect(mockUpdatePokemon).toHaveBeenCalledWith(mockPokemon, { timesCaught: 6 });
    expect(outcome.upgradedPokemon?.timesCaught).toBe(6);
    expect(outcome.loser).toBeNull();
  });

  it("records battle outcome with winner victory and loser defeat", async () => {
    const winnerPokemon = makePokemon({ id: 10, timesCaught: 2 });
    const winner = new UserEntity({
      id: 1,
      telegramId: 100n,
      username: "winner_ash",
      createdAt: new Date(),
      updatedAt: new Date(),
      pokemons: [winnerPokemon],
      wins: 3,
      losses: 1,
    });
    const loser = new UserEntity({
      id: 2,
      telegramId: 200n,
      username: "loser_gary",
      createdAt: new Date(),
      updatedAt: new Date(),
      pokemons: [],
      wins: 2,
      losses: 2,
    });

    const mockUserDataSource = {
      findUserByTelegramId: vi.fn((id: bigint) => {
        if (id === 100n) return Promise.resolve(winner);
        if (id === 200n) return Promise.resolve(loser);
        return Promise.resolve(null);
      }),
      updateUser: vi.fn((_user: UserEntity, data: Partial<UserEntity>) =>
        Promise.resolve({ ..._user, ...data }),
      ),
    } as unknown as UserDataSource;

    const mockPokemonDataSource = {
      updatePokemon: vi.fn((pokemon: PokemonEntity, data: Partial<PokemonEntity>) =>
        Promise.resolve({ ...pokemon, ...data }),
      ),
    } as unknown as PokemonDataSource;

    const battleService = new BattleService(
      {} as PokeApiService,
      mockUserDataSource,
      mockPokemonDataSource,
    );

    const outcome = await battleService.recordBattleOutcome(100n, 200n, 10);
    expect(outcome.winner?.wins).toBe(4);
    expect(outcome.loser?.losses).toBe(3);
    expect(outcome.upgradedPokemon?.timesCaught).toBe(3);
  });

  it("returns empty results when users are not found while recording an outcome", async () => {
    const mockUserDataSource = {
      findUserByTelegramId: vi.fn().mockResolvedValue(null),
    } as unknown as UserDataSource;

    const battleService = new BattleService(
      {} as PokeApiService,
      mockUserDataSource,
      {} as unknown as PokemonDataSource,
    );

    const outcome = await battleService.recordBattleOutcome(12345n, 54321n, 99);
    expect(outcome.winner).toBeNull();
    expect(outcome.loser).toBeNull();
    expect(outcome.upgradedPokemon).toBeNull();
  });

  it("awards battle Pokeballs atomically via UserDataSource.addBalls and skips empty deltas", async () => {
    const mockAddBalls = vi.fn().mockResolvedValue({});
    const mockUserDataSource = {
      addBalls: mockAddBalls,
    } as unknown as UserDataSource;

    const battleService = new BattleService(
      {} as PokeApiService,
      mockUserDataSource,
      {} as unknown as PokemonDataSource,
    );

    const skipped = await battleService.awardBattleBalls(100n, {
      pokeballs: 0,
      greatballs: 0,
      ultraballs: 0,
      masterballs: 0,
    });
    expect(skipped).toBeNull();
    expect(mockAddBalls).not.toHaveBeenCalled();

    await battleService.awardBattleBalls(100n, {
      pokeballs: 2,
      greatballs: 1,
      ultraballs: 0,
      masterballs: 1,
    });
    expect(mockAddBalls).toHaveBeenCalledWith(100n, {
      pokeballs: 2,
      greatballs: 1,
      masterballs: 1,
    });
  });
});
