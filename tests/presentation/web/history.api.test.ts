import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import type { Server as HttpServer } from "node:http";
import os from "node:os";
import path from "node:path";

import express from "express";
import { afterEach, describe, expect, it } from "vitest";

import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import { createAppDeps } from "../../../src/presentation/deps.js";
import { createWebApp } from "../../../src/presentation/web/app.js";
import type { SerializedBattleMatch } from "../../../src/presentation/web/serialize.js";
import { createTestArena } from "../../harness/arena.js";
import {
  InMemoryBattleMatchDataSource,
  InMemoryPokemonDataSource,
  InMemoryUserDataSource,
} from "../../harness/inMemoryDatasources.js";
import { createMockPokemon } from "../../harness/testHarness.js";

const BOT_TOKEN = "123456:HISTORY_TEST_TOKEN";

function signInitData(telegramId: number, token: string = BOT_TOKEN): string {
  const params: Record<string, string> = {
    auth_date: String(Math.floor(Date.now() / 1000)),
    query_id: "AAHdF6IQAAAAAN0XohDhrOrc",
    user: JSON.stringify({ id: telegramId, first_name: `Trainer_${telegramId}` }),
  };
  const dataCheckString = Object.entries(params)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", secret).update(dataCheckString).digest("hex");
  return new URLSearchParams({ ...params, hash }).toString();
}

describe("BattleMatch history persistence & GET /api/me/matches", () => {
  const servers: HttpServer[] = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (servers.length > 0) {
      const s = servers.pop()!;
      await new Promise<void>((resolve) => s.close(() => resolve()));
    }
    while (tempDirs.length > 0) {
      rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  async function bootApp() {
    const staticDir = mkdtempSync(path.join(os.tmpdir(), "pokebot-hist-"));
    tempDirs.push(staticDir);
    writeFileSync(path.join(staticDir, "index.html"), "<!doctype html><html></html>");

    const userDataSource = new InMemoryUserDataSource();
    const pokemonDataSource = new InMemoryPokemonDataSource(userDataSource);
    const battleMatchDataSource = new InMemoryBattleMatchDataSource();
    const arena = createTestArena({ battleMatchDataSource });
    const deps = createAppDeps({
      userDataSource,
      pokemonDataSource,
      battleMatchDataSource,
      arena,
    });

    const app = express();
    app.use(express.json());
    app.use(createWebApp({ deps, botToken: BOT_TOKEN, arena, staticDir }));

    const server = await new Promise<HttpServer>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    servers.push(server);
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    return { baseUrl, userDataSource, battleMatchDataSource, arena };
  }

  it("persists PvP and CPU matches and serializes /api/me/matches from each viewer perspective", async () => {
    const { baseUrl, userDataSource, arena } = await bootApp();

    const ash = new UserEntity({
      id: 1,
      telegramId: BigInt(101),
      username: "ash",
      createdAt: new Date(),
      updatedAt: new Date(),
      pokemons: [createMockPokemon("pikachu", "electric", { id: 11, isShiny: true })],
    });
    const gary = new UserEntity({
      id: 2,
      telegramId: BigInt(202),
      username: "gary",
      createdAt: new Date(),
      updatedAt: new Date(),
      pokemons: [createMockPokemon("eevee", "normal", { id: 22 })],
    });
    const bystander = new UserEntity({
      id: 3,
      telegramId: BigInt(303),
      username: "misty",
      createdAt: new Date(),
      updatedAt: new Date(),
      pokemons: [createMockPokemon("starmie", "water", { id: 33 })],
    });
    userDataSource.seedUser(ash);
    userDataSource.seedUser(gary);
    userDataSource.seedUser(bystander);

    // 1. PvP match: ash creates, gary joins, both pick teams, gary leaves/forfeits -> ash wins
    const room = arena.createRoom(ash, null, "3v3");
    arena.joinRoom(room.code, gary);
    await arena.pickTeam(room.code, ash, [11]);
    await arena.pickTeam(room.code, gary, [22]);
    await arena.leaveRoom(room.code, gary);

    // 2. CPU match: ash practices vs CPU and leaves/forfeits -> CPU wins
    const cpuRoom = arena.createCpuRoom(ash, "3v3");
    await arena.pickTeam(cpuRoom.code, ash, [11]);
    await arena.leaveRoom(cpuRoom.code, ash);

    const ashRes = await fetch(`${baseUrl}/api/me/matches?limit=10`, {
      headers: { "x-telegram-init-data": signInitData(101) },
    });
    expect(ashRes.status).toBe(200);
    const ashBody = (await ashRes.json()) as { matches: SerializedBattleMatch[] };
    expect(ashBody.matches).toHaveLength(2);

    const cpuMatch = ashBody.matches.find((m) => m.isCpu);
    const pvpMatch = ashBody.matches.find((m) => !m.isCpu);
    expect(cpuMatch?.result).toBe("loss");
    expect(cpuMatch?.finishReason).toBe("forfeit");
    expect(pvpMatch?.result).toBe("win");
    expect(pvpMatch?.opponentUsername).toBe("gary");
    expect(pvpMatch?.myTeam[0]?.isShiny).toBe(true);

    // Gary sees the same PvP match as a loss against ash
    const garyRes = await fetch(`${baseUrl}/api/me/matches`, {
      headers: { "x-telegram-init-data": signInitData(202) },
    });
    const garyBody = (await garyRes.json()) as { matches: SerializedBattleMatch[] };
    expect(garyBody.matches).toHaveLength(1);
    expect(garyBody.matches[0]?.result).toBe("loss");
    expect(garyBody.matches[0]?.opponentUsername).toBe("ash");

    // Bystander sees an empty list
    const mistyRes = await fetch(`${baseUrl}/api/me/matches`, {
      headers: { "x-telegram-init-data": signInitData(303) },
    });
    const mistyBody = (await mistyRes.json()) as { matches: SerializedBattleMatch[] };
    expect(mistyBody.matches).toEqual([]);
  });
});
