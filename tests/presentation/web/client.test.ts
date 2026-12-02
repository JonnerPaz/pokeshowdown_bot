import { describe, expect, it, vi } from "vitest";

import type { ArenaRoomDto } from "../../../src/features/arena/arena.serializer.js";
import { createTranslator } from "../../../src/presentation/web/client/i18n.js";
import { formatLogEntryText, renderScreen } from "../../../src/presentation/web/client/render.js";
import { subscribeToRoom } from "../../../src/presentation/web/client/sse.js";
import type { AppState } from "../../../src/presentation/web/client/types.js";

class FakeEventSource {
  public readonly CONNECTING = 0 as const;
  public readonly OPEN = 1 as const;
  public readonly CLOSED = 2 as const;
  public readyState = 0;
  public closed = false;
  public onopen: (() => void) | null = null;
  public onerror: (() => void) | null = null;
  private readonly listeners = new Map<string, Set<(event: { data: string }) => void>>();

  constructor(public readonly url: string) {}

  public addEventListener(type: string, listener: EventListener): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener as unknown as (event: { data: string }) => void);
    this.listeners.set(type, set);
  }

  public emitOpen(): void {
    this.readyState = this.OPEN;
    this.onopen?.();
  }

  public emitEvent(type: string, payload: unknown): void {
    const data = JSON.stringify(payload);
    for (const listener of this.listeners.get(type) ?? []) {
      listener({ data });
    }
  }

  public emitError(closed: boolean): void {
    this.readyState = closed ? this.CLOSED : this.CONNECTING;
    this.onerror?.();
  }

  public close(): void {
    this.closed = true;
    this.readyState = this.CLOSED;
  }
}

describe("mini app EventSource subscriber", () => {
  it("fetches a stream ticket, connects EventSource, and forwards room events", async () => {
    const sources: FakeEventSource[] = [];
    const rooms: string[] = [];
    const statuses: string[] = [];

    const stop = subscribeToRoom({
      code: "ABC123",
      api: {
        getStreamTicket: vi.fn(async () => ({ ticket: "signed-ticket-1" })),
      },
      onRoom: (room) => rooms.push(`${room.code}:${room.revision}`),
      onStatus: (status) => statuses.push(status),
      onFatal: vi.fn(),
      createEventSource: (url) => {
        const source = new FakeEventSource(url);
        sources.push(source);
        return source as unknown as EventSource;
      },
    });

    await vi.waitFor(() => expect(sources).toHaveLength(1));
    expect(sources[0]?.url).toBe("/api/battles/ABC123/events?ticket=signed-ticket-1");

    sources[0]!.emitOpen();
    sources[0]!.emitEvent("snapshot", { code: "ABC123", revision: 1 } as ArenaRoomDto);
    sources[0]!.emitEvent("turn", {
      room: { code: "ABC123", revision: 2 } as ArenaRoomDto,
      result: {},
    });
    sources[0]!.emitEvent("finished", { code: "ABC123", revision: 3 } as ArenaRoomDto);

    expect(statuses).toEqual(["connecting", "live"]);
    expect(rooms).toEqual(["ABC123:1", "ABC123:2", "ABC123:3"]);
    expect(sources[0]?.closed).toBe(true);
    stop();
  });

  it("renews the ticket once when the EventSource closes unexpectedly", async () => {
    const sources: FakeEventSource[] = [];
    let ticketCounter = 0;
    const onFatal = vi.fn();

    const stop = subscribeToRoom({
      code: "ABC123",
      api: {
        getStreamTicket: vi.fn(async () => ({ ticket: `ticket-${++ticketCounter}` })),
      },
      onRoom: vi.fn(),
      onStatus: vi.fn(),
      onFatal,
      createEventSource: (url) => {
        const source = new FakeEventSource(url);
        sources.push(source);
        return source as unknown as EventSource;
      },
    });

    await vi.waitFor(() => expect(sources).toHaveLength(1));
    sources[0]!.emitOpen();

    // First unexpected close triggers ticket renewal
    sources[0]!.emitError(true);
    await vi.waitFor(() => expect(sources).toHaveLength(2));
    expect(sources[1]?.url).toBe("/api/battles/ABC123/events?ticket=ticket-2");
    expect(onFatal).not.toHaveBeenCalled();

    // Second consecutive close before opening is treated as fatal
    sources[1]!.emitError(true);
    expect(onFatal).toHaveBeenCalledTimes(1);
    stop();
  });

  it("closes EventSource immediately without invoking onFatal when snapshot arrives with status finished", async () => {
    const sources: FakeEventSource[] = [];
    const onStatus = vi.fn();
    const onFatal = vi.fn();
    const rooms: string[] = [];

    const stop = subscribeToRoom({
      code: "FIN123",
      api: {
        getStreamTicket: vi.fn(async () => ({ ticket: "ticket-fin" })),
      },
      onRoom: (room) => rooms.push(`${room.code}:${room.status}`),
      onStatus,
      onFatal,
      createEventSource: (url) => {
        const source = new FakeEventSource(url);
        sources.push(source);
        return source as unknown as EventSource;
      },
    });

    await vi.waitFor(() => expect(sources).toHaveLength(1));
    sources[0]!.emitOpen();
    sources[0]!.emitEvent("snapshot", {
      code: "FIN123",
      revision: 5,
      status: "finished",
    } as ArenaRoomDto);

    expect(rooms).toEqual(["FIN123:finished"]);
    expect(sources[0]?.closed).toBe(true);
    // Subsequent browser error callbacks after server close must not trigger reconnecting/fatal
    sources[0]!.emitError(false);
    sources[0]!.emitError(true);
    expect(onStatus).not.toHaveBeenCalledWith("reconnecting");
    expect(onFatal).not.toHaveBeenCalled();
    stop();
  });
});

describe("mini app renderer & localized logs", () => {
  it("formats structured battle logs in Spanish and English", () => {
    const tEs = createTranslator("es");
    const tEn = createTranslator("en");

    const moveLog = {
      revision: 2,
      at: "2026-01-01T00:00:00.000Z",
      turn: 1,
      telegramId: null,
      action: "round" as const,
      message: "Pikachu used Thunderbolt!",
      event: {
        kind: "move_used" as const,
        trainerId: 1,
        pokemonName: "Pikachu",
        moveId: "thunderbolt",
        moveName: "Thunderbolt",
        moveType: "electric" as const,
        category: "special" as const,
      },
    };
    expect(formatLogEntryText(moveLog, tEs)).toBe("Pikachu uso Thunderbolt!");
    expect(formatLogEntryText(moveLog, tEn)).toBe("Pikachu used Thunderbolt!");

    const startedLog = {
      revision: 1,
      at: "2026-01-01T00:00:00.000Z",
      turn: 1,
      telegramId: null,
      action: "system" as const,
      message: "Battle started (3v3): ash (Pikachu) vs gary (Eevee).",
      eventKey: "battle_started" as const,
      params: {
        format: "3v3",
        trainerA: "ash",
        pokemonA: "Pikachu",
        trainerB: "gary",
        pokemonB: "Eevee",
      },
    };
    expect(formatLogEntryText(startedLog, tEs)).toContain("Combate iniciado (3v3)");
  });

  it("renders lobby copy-code button, combat ability/stats/animations, and finished rematch button", () => {
    const t = createTranslator("es");
    const baseState: AppState = {
      view: "room",
      profile: {
        user: {
          id: 1,
          telegramId: "1",
          username: "ash",
          createdAt: "2026-01-01T00:00:00.000Z",
          wins: 1,
          losses: 0,
          dailyStreak: 1,
          buddyPokemonId: null,
          pokeballs: 10,
          greatballs: 2,
          ultraballs: 0,
          masterballs: 0,
        },
        party: [],
        botUsername: "pokeshowdown_bot",
      },
      room: {
        code: "ABC234",
        mode: "pvp",
        format: "3v3",
        status: "open",
        revision: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        creatorTelegramId: "1",
        participants: [
          {
            telegramId: "1",
            username: "ash",
            joinedAt: "2026-01-01T00:00:00.000Z",
            pokemonIds: [],
            hasPicked: false,
            consecutiveMisses: 0,
            team: [],
          },
        ],
        spectatorCount: 0,
        chatId: null,
        battle: null,
        turn: null,
        log: [],
        result: null,
        rematchCode: null,
      },
      selectedFormat: "3v3",
      draftTeamIds: [],
      error: null,
      retryable: false,
      notice: null,
      busy: false,
      streamStatus: "live",
      confirmLeave: false,
      copiedCode: true,
      quickMatchQueuedFormat: null,
      roundAnimation: null,
    };

    const lobbyHtml = renderScreen(baseState, t);
    expect(lobbyHtml).toContain('data-command="copy-code"');
    expect(lobbyHtml).toContain("Copiado!");

    const mon = {
      id: 11,
      name: "Pikachu",
      types: ["electric"],
      primaryType: "electric",
      ability: "static",
      level: 50,
      currentHp: 110,
      maxHp: 140,
      attack: 75,
      defense: 60,
      specialAttack: 90,
      specialDefense: 65,
      speed: 110,
      moves: [],
      status: null,
      sleepTurns: 0,
      stages: { attack: 0, defense: 0, specialAttack: 0, specialDefense: 0, speed: 0 },
      isProtected: false,
      protectStreak: 0,
      isShiny: false,
      timesCaught: 6,
    };

    const battleHtml = renderScreen(
      {
        ...baseState,
        roundAnimation: {
          revision: 2,
          damagedTrainerIds: ["2"],
          critTrainerIds: ["2"],
          healedTrainerIds: [],
          buffTrainerIds: [],
          floatByTrainerId: { "2": "-30 HP" },
          prevHpPercentByTrainerId: { "1": 100, "2": 100 },
        },
        room: {
          ...baseState.room!,
          status: "finished",
          result: { winnerTelegramId: "1", reason: "knockout" },
          battle: {
            battleId: "ABC234",
            format: "3v3",
            turnCount: 2,
            isFinished: true,
            winnerTelegramId: "1",
            lastRoundEvents: [],
            trainerA: { telegramId: "1", name: "ash", activeIndex: 0, pokemon: mon, team: [mon] },
            trainerB: { telegramId: "2", name: "gary", activeIndex: 0, pokemon: mon, team: [mon] },
          },
        },
      },
      t,
    );

    expect(battleHtml).toContain("Hab.: static");
    expect(battleHtml).toContain("ATQ 75");
    expect(battleHtml).toContain("hit-shake hit-crit");
    expect(battleHtml).toContain("-30 HP");
    expect(battleHtml).toContain('data-command="rematch"');

    // Spectator view hides rematch/forfeit and shows spectator badge
    const spectatorHtml = renderScreen(
      {
        ...baseState,
        profile: {
          ...baseState.profile!,
          user: { ...baseState.profile!.user, telegramId: "99", username: "brock" },
        },
        room: {
          ...baseState.room!,
          spectatorCount: 1,
          status: "battle",
          turn: {
            phase: "action",
            pendingReadyTelegramIds: [],
            requiredSwitchTelegramIds: [],
            deadline: null,
          },
          battle: {
            battleId: "ABC234",
            format: "3v3",
            turnCount: 1,
            isFinished: false,
            winnerTelegramId: null,
            lastRoundEvents: [],
            trainerA: { telegramId: "1", name: "ash", activeIndex: 0, pokemon: mon, team: [mon] },
            trainerB: { telegramId: "2", name: "gary", activeIndex: 0, pokemon: mon, team: [mon] },
          },
        },
      },
      t,
    );
    expect(spectatorHtml).toContain("Modo espectador");
    expect(spectatorHtml).toContain('data-command="leave-spectate"');
    expect(spectatorHtml).not.toContain("data-move-index");
  });
});
