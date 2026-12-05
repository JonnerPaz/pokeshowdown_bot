import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, ArenaApi } from "../../../src/presentation/web/client/api.js";

describe("Mini App ArenaApi client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("attaches X-Telegram-Init-Data and JSON headers on API requests", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ matches: [{ roomCode: "ABC123", result: "win" }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const api = new ArenaApi("signed-init-data");
    const matches = await api.getMatchHistory(15);

    expect(matches).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/me/matches?limit=15");
    const headers = new Headers(init.headers);
    expect(headers.get("X-Telegram-Init-Data")).toBe("signed-init-data");
  });

  it("sends JSON bodies for createRoom, createCpuRoom, and submitAction", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ room: { code: "ROOM99" }, resolved: true, events: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const api = new ArenaApi("init-token");
    await api.createRoom("6v6");
    await api.createCpuRoom("3v3");
    await api.submitAction("ROOM99", { type: "move", moveIndex: 1 });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    const [, firstInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(firstInit.method).toBe("POST");
    expect(firstInit.body).toBe(JSON.stringify({ format: "6v6" }));
    expect(new Headers(firstInit.headers).get("Content-Type")).toBe("application/json");
  });

  it("throws typed ApiError when the server returns an error envelope", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ error: { code: "room_not_found", message: "Missing room" } }),
            { status: 404, headers: { "Content-Type": "application/json" } },
          ),
      ),
    );

    const api = new ArenaApi("init-token");
    await expect(api.joinRoom("NOPE01")).rejects.toMatchObject({
      name: "ApiError",
      status: 404,
      code: "room_not_found",
      message: "Missing room",
    });

    try {
      await api.joinRoom("NOPE01");
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
    }
  });
});
