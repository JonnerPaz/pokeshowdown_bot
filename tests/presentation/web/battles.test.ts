import { createHmac } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";

import express from "express";
import { afterEach, describe, expect, it } from "vitest";

import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import type { ArenaRoomDto } from "../../../src/features/arena/arena.serializer.js";
import { createAppDeps } from "../../../src/presentation/deps.js";
import { createWebApp } from "../../../src/presentation/web/app.js";
import { createTestArena } from "../../harness/arena.js";
import {
  InMemoryPokemonDataSource,
  InMemoryUserDataSource,
} from "../../harness/inMemoryDatasources.js";
import { createMockPokemon } from "../../harness/testHarness.js";

const BOT_TOKEN = "123456:TEST_TOKEN";

function signInitData(telegramId: number): string {
  const params: Record<string, string> = {
    auth_date: String(Math.floor(Date.now() / 1000)),
    query_id: "AAHdF6IQAAAAAN0XohDhrOrc",
    user: JSON.stringify({ id: telegramId, first_name: "Trainer" }),
  };

  const dataCheckString = Object.entries(params)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  const hash = createHmac("sha256", secret).update(dataCheckString).digest("hex");

  return new URLSearchParams({ ...params, hash }).toString();
}

function headers(telegramId: number): Record<string, string> {
  return {
    "content-type": "application/json",
    "x-telegram-init-data": signInitData(telegramId),
  };
}

class SseReader {
  private buffer = "";
  private readonly decoder = new TextDecoder();
  private readonly reader: ReadableStreamDefaultReader<Uint8Array>;

  constructor(response: Response) {
    if (!response.body) throw new Error("SSE response has no body");
    this.reader = response.body.getReader();
  }

  public async next(): Promise<{ event: string; data: string }> {
    for (;;) {
      const boundary = this.buffer.indexOf("\n\n");
      if (boundary !== -1) {
        const frame = this.buffer.slice(0, boundary);
        this.buffer = this.buffer.slice(boundary + 2);
        const lines = frame.split("\n");

        return {
          event: lines.find((line) => line.startsWith("event: "))?.slice(7) ?? "message",
          data: lines
            .filter((line) => line.startsWith("data: "))
            .map((line) => line.slice(6))
            .join("\n"),
        };
      }

      const { value, done } = await this.reader.read();
      if (done) throw new Error("SSE stream ended before the expected frame");
      this.buffer += this.decoder.decode(value, { stream: true });
    }
  }

  public async done(): Promise<boolean> {
    const { done } = await this.reader.read();
    return done;
  }
}

function seedTrainer(
  userDataSource: InMemoryUserDataSource,
  telegramId: number,
  username: string,
  pokemonIds: number[],
): void {
  const user = new UserEntity({
    id: telegramId,
    telegramId,
    username,
    createdAt: new Date(),
    updatedAt: new Date(),
    pokemons: pokemonIds.map((id, i) =>
      createMockPokemon(i === 0 ? "pikachu" : "charizard", i === 0 ? "electric" : "fire", { id }),
    ),
  });
  userDataSource.seedUser(user);
}

describe("battles api (BattleEngine v2)", () => {
  let httpServer: HttpServer | undefined;
  let baseUrl = "";
  let userDataSource: InMemoryUserDataSource;

  afterEach(async () => {
    if (!httpServer) return;
    httpServer.closeAllConnections?.();
    await new Promise<void>((resolve, reject) => {
      httpServer?.close((error) => (error ? reject(error) : resolve()));
    });
    httpServer = undefined;
  });

  async function startWebLayer(): Promise<void> {
    userDataSource = new InMemoryUserDataSource();
    const pokemonDataSource = new InMemoryPokemonDataSource(userDataSource);
    const deps = createAppDeps({ userDataSource, pokemonDataSource });
    const arena = createTestArena({ rng: () => 0.5 });

    const app = express();
    app.use(express.json());
    app.use(createWebApp({ deps, botToken: BOT_TOKEN, arena, sseHeartbeatMs: 60_000 }));

    httpServer = app.listen(0);
    const address = httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  }

  async function call(
    path: string,
    options: { method?: string; telegramId?: number; body?: unknown } = {},
  ): Promise<Response> {
    const init: RequestInit = { method: options.method ?? "GET" };
    if (options.telegramId !== undefined) init.headers = headers(options.telegramId);
    if (options.body !== undefined) init.body = JSON.stringify(options.body);

    return fetch(`${baseUrl}${path}`, init);
  }

  async function openRoom(format: "3v3" | "6v6" = "3v3"): Promise<string> {
    const created = await call("/api/battles", {
      method: "POST",
      telegramId: 1,
      body: { format },
    });
    expect(created.status).toBe(201);
    const body = (await created.json()) as { room: ArenaRoomDto };
    return body.room.code;
  }

  async function getTicket(code: string, telegramId: number): Promise<string> {
    const res = await call(`/api/battles/${code}/ticket`, { method: "POST", telegramId });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ticket: string };
    return body.ticket;
  }

  it("walks a 3v3 singles duel with simultaneous rounds, switching, and leave-forfeit", async () => {
    await startWebLayer();
    seedTrainer(userDataSource, 1, "ash", [11, 12]);
    seedTrainer(userDataSource, 2, "gary", [21, 22]);

    const code = await openRoom("3v3");
    const joined = await call(`/api/battles/${code}/join`, { method: "POST", telegramId: 2 });
    expect(joined.status).toBe(200);

    const pickA = await call(`/api/battles/${code}/pokemon`, {
      method: "POST",
      telegramId: 1,
      body: { pokemonIds: [11, 12] },
    });
    expect(pickA.status).toBe(200);
    expect(((await pickA.json()) as { room: ArenaRoomDto }).room.status).toBe("open");

    const pickB = await call(`/api/battles/${code}/pokemon`, {
      method: "POST",
      telegramId: 2,
      body: { pokemonIds: [21, 22] },
    });
    expect(pickB.status).toBe(200);
    const started = ((await pickB.json()) as { room: ArenaRoomDto }).room;
    expect(started.status).toBe("battle");
    expect(started.format).toBe("3v3");
    expect(started.battle?.trainerA.team).toHaveLength(2);

    // Ash locks move 0 (waiting for Gary)
    const submitA = await call(`/api/battles/${code}/action`, {
      method: "POST",
      telegramId: 1,
      body: { action: { type: "move", moveIndex: 0 } },
    });
    expect(submitA.status).toBe(200);
    const bodyA = (await submitA.json()) as { room: ArenaRoomDto; resolved: boolean };
    expect(bodyA.resolved).toBe(false);
    expect(bodyA.room.turn?.pendingReadyTelegramIds).toEqual(["1"]);

    // Gary switches to index 1 -> round resolves simultaneously
    const submitB = await call(`/api/battles/${code}/action`, {
      method: "POST",
      telegramId: 2,
      body: { action: { type: "switch", targetIndex: 1 } },
    });
    expect(submitB.status).toBe(200);
    const bodyB = (await submitB.json()) as { room: ArenaRoomDto; resolved: boolean };
    expect(bodyB.resolved).toBe(true);
    expect(bodyB.room.battle?.turnCount).toBe(2);
    expect(bodyB.room.battle?.trainerB.activeIndex).toBe(1);

    // Gary forfeits
    const forfeited = await call(`/api/battles/${code}/leave`, { method: "POST", telegramId: 2 });
    expect(forfeited.status).toBe(200);
    expect(((await forfeited.json()) as { room: ArenaRoomDto }).room.result).toMatchObject({
      winnerTelegramId: "1",
      reason: "forfeit",
      reward: {
        granted: true,
        balls: { pokeballs: 2, greatballs: 1, ultraballs: 0, masterballs: 0 },
      },
    });
  });

  it("rejects invalid formats, malformed picks, and invalid actions", async () => {
    await startWebLayer();
    seedTrainer(userDataSource, 1, "ash", [11]);
    seedTrainer(userDataSource, 2, "gary", [21]);

    const badFormat = await call("/api/battles", {
      method: "POST",
      telegramId: 1,
      body: { format: "2v2" },
    });
    expect(badFormat.status).toBe(400);

    const code = await openRoom("6v6");
    await call(`/api/battles/${code}/join`, { method: "POST", telegramId: 2 });

    const badPick = await call(`/api/battles/${code}/pokemon`, {
      method: "POST",
      telegramId: 1,
      body: { pokemonIds: ["11"] },
    });
    expect(badPick.status).toBe(400);

    await call(`/api/battles/${code}/pokemon`, {
      method: "POST",
      telegramId: 1,
      body: { pokemonId: 11 },
    });
    await call(`/api/battles/${code}/pokemon`, {
      method: "POST",
      telegramId: 2,
      body: { pokemonId: 21 },
    });

    const badAction = await call(`/api/battles/${code}/action`, {
      method: "POST",
      telegramId: 1,
      body: { action: { type: "dance" } },
    });
    expect(badAction.status).toBe(400);
    expect(((await badAction.json()) as { error: { code: string } }).error.code).toBe(
      "invalid_action",
    );
  });

  it("streams snapshot, simultaneous round resolution, and final finished event via SSE", async () => {
    await startWebLayer();
    seedTrainer(userDataSource, 1, "ash", [11]);
    seedTrainer(userDataSource, 2, "gary", [21]);
    const code = await openRoom("3v3");
    await call(`/api/battles/${code}/join`, { method: "POST", telegramId: 2 });
    await call(`/api/battles/${code}/pokemon`, {
      method: "POST",
      telegramId: 1,
      body: { pokemonIds: [11] },
    });
    await call(`/api/battles/${code}/pokemon`, {
      method: "POST",
      telegramId: 2,
      body: { pokemonIds: [21] },
    });

    const ticket = await getTicket(code, 1);
    const stream = await fetch(
      `${baseUrl}/api/battles/${code}/events?ticket=${encodeURIComponent(ticket)}`,
    );
    expect(stream.status).toBe(200);

    const reader = new SseReader(stream);
    const snapshot = await reader.next();
    expect(snapshot.event).toBe("snapshot");

    await call(`/api/battles/${code}/action`, {
      method: "POST",
      telegramId: 1,
      body: { action: { type: "move", moveIndex: 0 } },
    });
    const pendingRoom = await reader.next();
    expect(pendingRoom.event).toBe("room");

    await call(`/api/battles/${code}/action`, {
      method: "POST",
      telegramId: 2,
      body: { action: { type: "move", moveIndex: 0 } },
    });
    const turn = await reader.next();
    expect(turn.event).toBe("turn");
    expect((JSON.parse(turn.data) as { events: unknown[] }).events.length).toBeGreaterThan(0);

    await call(`/api/battles/${code}/leave`, { method: "POST", telegramId: 2 });
    const finished = await reader.next();
    expect(finished.event).toBe("finished");
    expect(await reader.done()).toBe(true);
  });

  it("allows both trainers to enter a shared rematch room via POST /api/battles/:code/rematch", async () => {
    await startWebLayer();
    seedTrainer(userDataSource, 1, "ash", [11]);
    seedTrainer(userDataSource, 2, "gary", [21]);
    const code = await openRoom("6v6");
    await call(`/api/battles/${code}/join`, { method: "POST", telegramId: 2 });
    await call(`/api/battles/${code}/pokemon`, {
      method: "POST",
      telegramId: 1,
      body: { pokemonIds: [11] },
    });
    await call(`/api/battles/${code}/pokemon`, {
      method: "POST",
      telegramId: 2,
      body: { pokemonIds: [21] },
    });
    await call(`/api/battles/${code}/leave`, { method: "POST", telegramId: 2 });

    const rematchA = await call(`/api/battles/${code}/rematch`, {
      method: "POST",
      telegramId: 1,
    });
    expect(rematchA.status).toBe(200);
    const bodyA = (await rematchA.json()) as { room: ArenaRoomDto };
    expect(bodyA.room.format).toBe("6v6");
    expect(bodyA.room.participants).toHaveLength(1);

    const rematchB = await call(`/api/battles/${code}/rematch`, {
      method: "POST",
      telegramId: 2,
    });
    expect(rematchB.status).toBe(200);
    const bodyB = (await rematchB.json()) as { room: ArenaRoomDto };
    expect(bodyB.room.code).toBe(bodyA.room.code);
    expect(bodyB.room.participants).toHaveLength(2);
  });

  it("supports CPU practice rooms, Quick Match queue, and Spectator SSE streams", async () => {
    await startWebLayer();
    seedTrainer(userDataSource, 1, "ash", [11, 12]);
    seedTrainer(userDataSource, 2, "gary", [21, 22]);
    seedTrainer(userDataSource, 3, "brock", [31]);

    // 1. Solo CPU battle
    const cpuRes = await call("/api/battles/cpu", {
      method: "POST",
      telegramId: 3,
      body: { format: "3v3" },
    });
    expect(cpuRes.status).toBe(201);
    const cpuRoom = ((await cpuRes.json()) as { room: ArenaRoomDto }).room;
    expect(cpuRoom.mode).toBe("cpu");
    await call(`/api/battles/${cpuRoom.code}/leave`, { method: "POST", telegramId: 3 });

    // 2. Quick Match pairing
    const q1 = await call("/api/battles/quick-match", {
      method: "POST",
      telegramId: 1,
      body: { format: "3v3" },
    });
    expect(q1.status).toBe(200);
    expect(((await q1.json()) as { status: string }).status).toBe("queued");

    const q2 = await call("/api/battles/quick-match", {
      method: "POST",
      telegramId: 2,
      body: { format: "3v3" },
    });
    expect(q2.status).toBe(200);
    const matched = (await q2.json()) as { status: string; room: ArenaRoomDto };
    expect(matched.status).toBe("matched");

    // 3. Brock spectates and opens SSE stream
    const specRes = await call(`/api/battles/${matched.room.code}/spectate`, {
      method: "POST",
      telegramId: 3,
    });
    expect(specRes.status).toBe(200);
    expect(((await specRes.json()) as { room: ArenaRoomDto }).room.spectatorCount).toBe(1);

    const specTicket = await getTicket(matched.room.code, 3);
    const specStream = await fetch(
      `${baseUrl}/api/battles/${matched.room.code}/events?ticket=${encodeURIComponent(specTicket)}`,
    );
    expect(specStream.status).toBe(200);
    const reader = new SseReader(specStream);
    const snap = await reader.next();
    expect(snap.event).toBe("snapshot");

    // Brock leaving spectate closes cleanly without hurting the room
    const leaveSpec = await call(`/api/battles/${matched.room.code}/leave`, {
      method: "POST",
      telegramId: 3,
    });
    expect(leaveSpec.status).toBe(200);
  });
});
