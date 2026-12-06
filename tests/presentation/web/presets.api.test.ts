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
import type { SerializedTeamPreset } from "../../../src/presentation/web/serialize.js";
import { createTestArena } from "../../harness/arena.js";
import {
  InMemoryBattleMatchDataSource,
  InMemoryPokemonDataSource,
  InMemoryTeamPresetDataSource,
  InMemoryUserDataSource,
} from "../../harness/inMemoryDatasources.js";
import { createMockPokemon } from "../../harness/testHarness.js";

const BOT_TOKEN = "123456:PRESET_TEST_TOKEN";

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

describe("Web API /api/me/presets", () => {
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
    const staticDir = mkdtempSync(path.join(os.tmpdir(), "pokebot-presets-"));
    tempDirs.push(staticDir);
    writeFileSync(path.join(staticDir, "index.html"), "<!doctype html><html></html>");

    const userDataSource = new InMemoryUserDataSource();
    const pokemonDataSource = new InMemoryPokemonDataSource(userDataSource);
    const battleMatchDataSource = new InMemoryBattleMatchDataSource();
    const teamPresetDataSource = new InMemoryTeamPresetDataSource();

    const p1 = createMockPokemon("pikachu", "electric", { id: 1, isInParty: true });
    const p2 = createMockPokemon("charizard", "fire", { id: 2, isInParty: true });
    userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: 1001,
        username: "red",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [p1, p2],
      }),
    );

    const arena = createTestArena({ battleMatchDataSource });
    const deps = createAppDeps({
      userDataSource,
      pokemonDataSource,
      battleMatchDataSource,
      teamPresetDataSource,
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
    return { baseUrl: `http://127.0.0.1:${address.port}` };
  }

  it("creates, lists, enforces 3-preset limit, and deletes presets", async () => {
    const { baseUrl } = await bootApp();
    const headers = {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": signInitData(1001),
    };

    for (const name of ["One", "Two", "Three"]) {
      const res = await fetch(`${baseUrl}/api/me/presets`, {
        method: "POST",
        headers,
        body: JSON.stringify({ name, format: "3v3", pokemonIds: [1, 2] }),
      });
      expect(res.status).toBe(200);
    }

    const fourth = await fetch(`${baseUrl}/api/me/presets`, {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "Four", format: "3v3", pokemonIds: [1] }),
    });
    expect(fourth.status).toBe(400);

    const listRes = await fetch(`${baseUrl}/api/me/presets`, { headers });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { presets: SerializedTeamPreset[] };
    expect(listBody.presets.length).toBe(3);

    const targetId = listBody.presets[0]!.id!;
    const delRes = await fetch(`${baseUrl}/api/me/presets/${targetId}`, {
      method: "DELETE",
      headers,
    });
    expect(delRes.status).toBe(200);

    const afterDel = (await (await fetch(`${baseUrl}/api/me/presets`, { headers })).json()) as {
      presets: SerializedTeamPreset[];
    };
    expect(afterDel.presets.length).toBe(2);
  });
});
