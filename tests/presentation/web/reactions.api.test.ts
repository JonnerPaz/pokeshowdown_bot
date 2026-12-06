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
import { createTestArena } from "../../harness/arena.js";
import {
  InMemoryBattleMatchDataSource,
  InMemoryPokemonDataSource,
  InMemoryUserDataSource,
} from "../../harness/inMemoryDatasources.js";
import { createMockPokemon } from "../../harness/testHarness.js";

const BOT_TOKEN = "123456:REACTION_TEST_TOKEN";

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

describe("Web API POST /api/battles/:code/reactions & SSE broadcast", () => {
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
    const staticDir = mkdtempSync(path.join(os.tmpdir(), "pokebot-react-"));
    tempDirs.push(staticDir);
    writeFileSync(path.join(staticDir, "index.html"), "<!doctype html><html></html>");

    const userDataSource = new InMemoryUserDataSource();
    const pokemonDataSource = new InMemoryPokemonDataSource(userDataSource);
    const battleMatchDataSource = new InMemoryBattleMatchDataSource();

    for (const [idx, tid] of [1001, 1002, 1003].entries()) {
      const p1 = createMockPokemon("pikachu", "electric", { id: idx * 10 + 1, isInParty: true });
      userDataSource.seedUser(
        new UserEntity({
          id: idx + 1,
          telegramId: tid,
          username: `trainer_${tid}`,
          createdAt: new Date(),
          updatedAt: new Date(),
          pokemons: [p1],
        }),
      );
    }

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
      const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
    });
    servers.push(server);
    const address = server.address() as AddressInfo;
    return { baseUrl: `http://127.0.0.1:${address.port}`, arena };
  }

  it("allows spectators to send reactions, enforces cooldown/length, and broadcasts via SSE", async () => {
    const { baseUrl, arena } = await bootApp();
    const h1 = { "Content-Type": "application/json", "X-Telegram-Init-Data": signInitData(1001) };
    const h2 = { "Content-Type": "application/json", "X-Telegram-Init-Data": signInitData(1002) };
    const h3 = { "Content-Type": "application/json", "X-Telegram-Init-Data": signInitData(1003) };

    const created = (await (
      await fetch(`${baseUrl}/api/battles`, {
        method: "POST",
        headers: h1,
        body: JSON.stringify({ format: "3v3" }),
      })
    ).json()) as { room: { code: string } };
    const code = created.room.code;

    await fetch(`${baseUrl}/api/battles/${code}/join`, { method: "POST", headers: h2 });
    await fetch(`${baseUrl}/api/battles/${code}/spectate`, { method: "POST", headers: h3 });

    // Non-spectator participant rejected
    const nonSpec = await fetch(`${baseUrl}/api/battles/${code}/reactions`, {
      method: "POST",
      headers: h1,
      body: JSON.stringify({ message: "🔥" }),
    });
    expect(nonSpec.status).toBe(403);

    // Too long rejected
    const tooLong = await fetch(`${baseUrl}/api/battles/${code}/reactions`, {
      method: "POST",
      headers: h3,
      body: JSON.stringify({ message: "a".repeat(61) }),
    });
    expect(tooLong.status).toBe(400);

    // Subscribe to arena events to verify ephemeral broadcast
    const received: string[] = [];
    const unsubscribe = arena.subscribe(code, (event) => {
      if (event.type === "reaction") received.push(event.reaction.message);
    });

    // Valid reaction succeeds
    const okRes = await fetch(`${baseUrl}/api/battles/${code}/reactions`, {
      method: "POST",
      headers: h3,
      body: JSON.stringify({ message: "🔥 What a clutch play!" }),
    });
    expect(okRes.status).toBe(200);
    expect(received).toEqual(["🔥 What a clutch play!"]);

    // Immediate second reaction hits cooldown
    const cdRes = await fetch(`${baseUrl}/api/battles/${code}/reactions`, {
      method: "POST",
      headers: h3,
      body: JSON.stringify({ message: "👏" }),
    });
    expect(cdRes.status).toBe(429);

    unsubscribe();
  });
});
