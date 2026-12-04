import { describe, expect, it } from "vitest";

import { UserEntity } from "../../src/domain/entities/users.entity.js";
import { MetricsService } from "../../src/presentation/services/metrics.service.js";
import { createTestBot } from "../harness/testHarness.js";

describe("MetricsService and telemetry", () => {
  it("tracks command counts, top commands, events, errors, and uptime", () => {
    const startMs = 1_000_000;
    const metrics = new MetricsService(startMs);

    metrics.recordCommand("/start", true, 10);
    metrics.recordCommand("/pokedex", true, 20);
    metrics.recordCommand("/pokedex", true, 40);
    metrics.recordCommand("/battle", false, 30);
    metrics.recordEvent("catch.success");
    metrics.recordEvent("catch.success");
    metrics.recordEvent("trade.completed");
    metrics.recordError();

    const snap = metrics.getSnapshot(2, startMs + 45_000);

    expect(snap.uptimeSec).toBe(45);
    expect(snap.totalCommands).toBe(4);
    expect(snap.totalErrors).toBe(1);
    expect(snap.topCommands).toEqual([
      { command: "pokedex", count: 2, avgMs: 30 },
      { command: "start", count: 1, avgMs: 10 },
    ]);
    expect(snap.events["catch.success"]).toBe(2);
    expect(snap.events["trade.completed"]).toBe(1);
  });

  it("records live command usage via MainBot middleware and surfaces it in /adminstats", async () => {
    const bot = await createTestBot({ generateAllowedUsername: "admin_user" });
    bot.userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: BigInt(5001),
        username: "player_one",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [],
      }),
    );

    await bot.dispatchCommand("/help", { fromId: 5001, username: "player_one" });
    await bot.dispatchCommand("/pokedex pikachu", { fromId: 5001, username: "player_one" });
    await bot.dispatchCommand("/adminstats", { fromId: 1001, username: "admin_user" });

    const statsMsg = bot.client.getSentMessages().at(-1)?.text ?? "";
    expect(statsMsg).toContain("Session Telemetry");
    expect(statsMsg).toContain("Commands: *2*");
    expect(statsMsg).toContain("/help");
    expect(statsMsg).toContain("/pokedex");
  });
});
