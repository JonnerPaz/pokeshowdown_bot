import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "../../../src/data/postgres/index.js";
import { BattleMatchEntity } from "../../../src/domain/entities/battleMatch.entity.js";
import { PokemonEntity } from "../../../src/domain/entities/pokemon.entity.js";
import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import { BattleMatchDataSourceImpl } from "../../../src/infrastructure/datasource/battleMatch.datasource.impl.js";
import { GroupChatDataSourceImpl } from "../../../src/infrastructure/datasource/groupChat.datasource.impl.js";
import { PokemonDataSourceImpl } from "../../../src/infrastructure/datasource/pokemon.datasource.impl.js";
import { TeamPresetDataSourceImpl } from "../../../src/infrastructure/datasource/teamPreset.datasource.impl.js";
import { UserDataSourceImpl } from "../../../src/infrastructure/datasource/user.datasource.impl.js";

const runPgTests = Boolean(process.env.DATABASE_URL);

function makeSprites(name: string) {
  return {
    frontDefault: `https://example.com/${name}.png`,
    backDefault: `https://example.com/${name}-back.png`,
    frontShiny: `https://example.com/${name}-shiny.png`,
    backShiny: `https://example.com/${name}-back-shiny.png`,
  };
}

describe.skipIf(!runPgTests)("PostgreSQL Real Integration Suite", () => {
  const userDs = new UserDataSourceImpl();
  const pokemonDs = new PokemonDataSourceImpl();
  const groupDs = new GroupChatDataSourceImpl();
  const matchDs = new BattleMatchDataSourceImpl();
  const presetDs = new TeamPresetDataSourceImpl();

  const TEST_USER_A_TG = 91000001;
  const TEST_USER_B_TG = 91000002;
  const TEST_GROUP_ID = BigInt(-91000001);

  async function cleanupTestRecords(): Promise<void> {
    await prisma.battleMatch.deleteMany({
      where: {
        roomCode: { startsWith: "PG_" },
      },
    });
    await prisma.groupChat.deleteMany({
      where: { chatId: TEST_GROUP_ID },
    });
    await prisma.user.deleteMany({
      where: {
        telegramId: { in: [BigInt(TEST_USER_A_TG), BigInt(TEST_USER_B_TG)] },
      },
    });
  }

  beforeEach(async () => {
    await cleanupTestRecords();
  });

  afterAll(async () => {
    await cleanupTestRecords();
    await prisma.$disconnect();
  });

  it("enforces atomic decrementBall, exchangeBalls, and claimDaily under concurrency", async () => {
    await userDs.createUser(
      new UserEntity({
        id: null,
        telegramId: TEST_USER_A_TG,
        username: "pg_atomic_user",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [],
        pokeballs: 7,
        greatballs: 0,
        ultraballs: 0,
        masterballs: 0,
      }),
    );

    const user = (await userDs.findUserByTelegramId(TEST_USER_A_TG))!;

    // 10 concurrent decrements on 7 balls -> exactly 7 succeed, balance stops at 0
    const decrements = await Promise.all(
      Array.from({ length: 10 }, () => userDs.decrementBall(user, "pokeball")),
    );
    expect(decrements.filter(Boolean).length).toBe(7);

    // Top up 5 pokeballs and run 3 concurrent exchanges costing 5 each -> only 1 succeeds
    await userDs.addBalls(TEST_USER_A_TG, { pokeballs: 5 });
    const exchanges = await Promise.all(
      Array.from({ length: 3 }, () =>
        userDs.exchangeBalls(TEST_USER_A_TG, {
          costField: "pokeballs",
          costAmount: 5,
          rewardField: "greatballs",
          rewardAmount: 1,
        }),
      ),
    );
    expect(exchanges.filter(Boolean).length).toBe(1);

    // 5 concurrent daily claims -> only 1 succeeds
    const now = new Date();
    const claims = await Promise.all(
      Array.from({ length: 5 }, () =>
        userDs.claimDaily(TEST_USER_A_TG, {
          now,
          cooldownMs: 20 * 60 * 60 * 1000,
          newStreak: 1,
          rewards: { pokeballs: 5, greatballs: 2, ultraballs: 0, masterballs: 0 },
        }),
      ),
    );
    expect(claims.filter(Boolean).length).toBe(1);

    const finalUser = (await userDs.findUserByTelegramId(TEST_USER_A_TG))!;
    expect(finalUser.pokeballs).toBe(5);
    expect(finalUser.greatballs).toBe(3);
  });

  it("handles pokemon creation, trading, batch release, and team presets transactionally", async () => {
    const userA = await userDs.createUser(
      new UserEntity({
        id: null,
        telegramId: TEST_USER_A_TG,
        username: "pg_trader_a",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [],
      }),
    );
    const userB = await userDs.createUser(
      new UserEntity({
        id: null,
        telegramId: TEST_USER_B_TG,
        username: "pg_trader_b",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [],
      }),
    );

    const pA1 = await pokemonDs.createPokemon(
      new PokemonEntity({
        id: null,
        name: "pikachu",
        types: ["electric"],
        ability: "static",
        sprites: makeSprites("pikachu"),
        isInParty: true,
      }),
      userA,
    );
    const pA2 = await pokemonDs.createPokemon(
      new PokemonEntity({
        id: null,
        name: "rattata",
        types: ["normal"],
        ability: "run-away",
        sprites: makeSprites("rattata"),
        isInParty: false,
      }),
      userA,
    );
    const pB1 = await pokemonDs.createPokemon(
      new PokemonEntity({
        id: null,
        name: "eevee",
        types: ["normal"],
        ability: "adaptability",
        sprites: makeSprites("eevee"),
        isInParty: true,
      }),
      userB,
    );

    await pokemonDs.tradePokemon(userA, pA1, userB, pB1);
    const refreshedA = (await userDs.findUserByTelegramId(TEST_USER_A_TG))!;
    const refreshedB = (await userDs.findUserByTelegramId(TEST_USER_B_TG))!;
    expect(refreshedA.pokemons.some((p) => p.name === "eevee")).toBe(true);
    expect(refreshedB.pokemons.some((p) => p.name === "pikachu")).toBe(true);

    // Presets
    const preset = await presetDs.savePreset({
      userId: userA.id!,
      name: "Starter",
      format: "3v3",
      pokemonIds: [pA2.id!],
    });
    expect(preset.name).toBe("Starter");
    const activated = await pokemonDs.applyPartyPreset(userA.id!, [pA2.id!]);
    expect(activated).toEqual([pA2.id!]);

    // Batch delete
    const deletedCount = await pokemonDs.deletePokemonsBatch([pA2.id!], userA.id!);
    expect(deletedCount).toBe(1);
  });

  it("persists BattleMatch history and GroupChat statistics", async () => {
    await matchDs.recordMatch(
      new BattleMatchEntity({
        id: null,
        roomCode: "PG_ROOM1",
        format: "3v3",
        isCpu: false,
        player1TelegramId: BigInt(TEST_USER_A_TG),
        player1Username: "pg_a",
        player1Team: [{ name: "pikachu", isShiny: false }],
        player2TelegramId: BigInt(TEST_USER_B_TG),
        player2Username: "pg_b",
        player2Team: [{ name: "eevee", isShiny: false }],
        winnerTelegramId: BigInt(TEST_USER_A_TG),
        winnerSide: "player1",
        finishReason: "knockout",
        turnsPlayed: 4,
        finishedAt: new Date(),
      }),
    );

    const recent = await matchDs.findRecentByTelegramId(TEST_USER_A_TG, 10);
    expect(recent.some((m) => m.roomCode === "PG_ROOM1")).toBe(true);

    await groupDs.upsertGroup(TEST_GROUP_ID, { title: "PG Test Group" });
    await groupDs.setScheduledSpawnsEnabled(TEST_GROUP_ID, true);
    const stats = await groupDs.getGroupStats(3);
    expect(stats.total).toBeGreaterThanOrEqual(1);
  });
});
