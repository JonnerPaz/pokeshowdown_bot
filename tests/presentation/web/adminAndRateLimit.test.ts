import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import type { Server as HttpServer } from "node:http";
import os from "node:os";
import path from "node:path";

import express from "express";
import { afterEach, describe, expect, it, vi } from "vitest";

import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import { createAppDeps } from "../../../src/presentation/deps.js";
import { RoomAuditService } from "../../../src/presentation/services/roomAudit.service.js";
import { createWebApp } from "../../../src/presentation/web/app.js";
import { createTestArena } from "../../harness/arena.js";
import {
  InMemoryBattleMatchDataSource,
  InMemoryGroupChatDataSource,
  InMemoryPokemonDataSource,
  InMemoryUserDataSource,
} from "../../harness/inMemoryDatasources.js";
import { createMockPokemon } from "../../harness/testHarness.js";

const BOT_TOKEN = "123456:ADMIN_TEST_TOKEN";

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

describe("RoomAuditService Unit Tests", () => {
  it("detects room creation bursts, ticket storms, and room abandons", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const audit = new RoomAuditService();

    for (let i = 1; i <= 5; i += 1) {
      audit.recordRoomCreate(100, "spammer", `RM${i}`);
    }
    for (let i = 1; i <= 10; i += 1) {
      audit.recordTicketRequest(100, "RM1");
    }
    audit.recordRoomAbandon(100, "spammer", "RM1", "forfeit");

    const events = audit.getRecentEvents(10);
    expect(events.map((e) => e.type)).toEqual([
      "room_abandon",
      "ticket_storm",
      "room_create_burst",
    ]);
    expect(audit.getSummary().warnEventsLastHour).toBe(2);
    warnSpy.mockRestore();
  });
});

describe("Web API Rate Limit & Admin Panel", () => {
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

  async function bootApp(rateLimitMax?: number) {
    const staticDir = mkdtempSync(path.join(os.tmpdir(), "pokebot-admin-"));
    tempDirs.push(staticDir);
    writeFileSync(path.join(staticDir, "index.html"), "<!doctype html><html></html>");

    const userDataSource = new InMemoryUserDataSource();
    const pokemonDataSource = new InMemoryPokemonDataSource(userDataSource);
    const groupChatDataSource = new InMemoryGroupChatDataSource();
    const battleMatchDataSource = new InMemoryBattleMatchDataSource();
    const roomAudit = new RoomAuditService();

    const p1 = createMockPokemon("pikachu", "electric", { id: 1, isInParty: true });
    const p2 = createMockPokemon("eevee", "normal", { id: 2, isInParty: true });

    userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: 1001,
        username: "admin_oak",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [p1],
      }),
    );
    userDataSource.seedUser(
      new UserEntity({
        id: 2,
        telegramId: 1002,
        username: "regular_red",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [p2],
      }),
    );

    await groupChatDataSource.upsertGroup(BigInt(-100555), { title: "Pallet Group" });

    const arena = createTestArena({ battleMatchDataSource });
    const deps = createAppDeps({
      userDataSource,
      pokemonDataSource,
      groupChatDataSource,
      battleMatchDataSource,
      roomAudit,
      arena,
      generateAllowedUsername: "admin_oak",
    });

    const app = express();
    app.use(express.json());
    app.use(
      createWebApp({
        deps,
        botToken: BOT_TOKEN,
        arena,
        staticDir,
        ...(rateLimitMax !== undefined ? { rateLimitMax, rateLimitWindowMs: 60_000 } : {}),
      }),
    );

    const server = await new Promise<HttpServer>((resolve) => {
      const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
    });
    servers.push(server);
    const address = server.address() as AddressInfo;
    return { baseUrl: `http://127.0.0.1:${address.port}`, roomAudit };
  }

  it("enforces global rate limit with 429 + Retry-After and records audit hit", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { baseUrl, roomAudit } = await bootApp(3);
    const headers = { "X-Telegram-Init-Data": signInitData(1002) };

    for (let i = 0; i < 3; i += 1) {
      const res = await fetch(`${baseUrl}/api/me`, { headers });
      expect(res.status).toBe(200);
    }

    const blocked = await fetch(`${baseUrl}/api/me`, { headers });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    expect(roomAudit.getRecentEvents(5).some((e) => e.type === "rate_limit_hit")).toBe(true);
    warnSpy.mockRestore();
  });

  it("gates /api/admin/* to admins and allows inspecting and force-closing active rooms", async () => {
    const { baseUrl, roomAudit } = await bootApp();
    const adminHeaders = {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": signInitData(1001),
    };
    const userHeaders = {
      "Content-Type": "application/json",
      "X-Telegram-Init-Data": signInitData(1002),
    };

    // Dashboard HTML is served
    const htmlRes = await fetch(`${baseUrl}/admin`);
    expect(htmlRes.status).toBe(200);
    expect(await htmlRes.text()).toContain("ShowdownBot Admin Panel");

    // Regular user denied
    const denied = await fetch(`${baseUrl}/api/admin/overview`, { headers: userHeaders });
    expect(denied.status).toBe(403);

    // Regular user creates a room
    const created = (await (
      await fetch(`${baseUrl}/api/battles`, {
        method: "POST",
        headers: userHeaders,
        body: JSON.stringify({ format: "3v3" }),
      })
    ).json()) as { room: { code: string } };

    // Admin fetches overview
    const overviewRes = await fetch(`${baseUrl}/api/admin/overview`, { headers: adminHeaders });
    expect(overviewRes.status).toBe(200);
    const overview = (await overviewRes.json()) as {
      totals: { users: number; groups: { total: number } };
      rooms: Array<{ code: string }>;
    };
    expect(overview.totals.users).toBe(2);
    expect(overview.totals.groups.total).toBe(1);
    expect(overview.rooms.map((r) => r.code)).toContain(created.room.code);

    // Admin force-closes the room
    const closeRes = await fetch(`${baseUrl}/api/admin/rooms/${created.room.code}/close`, {
      method: "POST",
      headers: adminHeaders,
    });
    expect(closeRes.status).toBe(200);
    const closedBody = (await closeRes.json()) as { room: { status: string } };
    expect(closedBody.room.status).toBe("finished");
    expect(roomAudit.getRecentEvents(5).some((e) => e.type === "admin_force_close")).toBe(true);
  });
});
