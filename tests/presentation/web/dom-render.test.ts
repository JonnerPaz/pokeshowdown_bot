import { describe, expect, it } from "vitest";

import { createTranslator } from "../../../src/presentation/web/client/i18n.js";
import {
  escapeHtml,
  initialOf,
  stripBattleMarkdown,
  typeChips,
} from "../../../src/presentation/web/client/dom.js";
import { renderScreen } from "../../../src/presentation/web/client/render.js";
import type { AppState } from "../../../src/presentation/web/client/types.js";

function makeBaseState(overrides: Partial<AppState> = {}): AppState {
  return {
    view: "home",
    profile: {
      user: {
        id: 1,
        telegramId: "101",
        username: "ash",
        createdAt: "2026-01-01T00:00:00.000Z",
        wins: 5,
        losses: 2,
        dailyStreak: 3,
        buddyPokemonId: null,
        pokeballs: 10,
        greatballs: 2,
        ultraballs: 1,
        masterballs: 0,
      },
      party: [
        {
          id: 11,
          name: "pikachu",
          types: ["electric"],
          ability: "static",
          isShiny: true,
          timesCaught: 4,
          isInParty: true,
          sprites: {
            frontDefault: "https://example.com/pika.png",
            backDefault: "https://example.com/pika-b.png",
            frontShiny: "https://example.com/pika-s.png",
            backShiny: "https://example.com/pika-sb.png",
          },
        },
      ],
      botUsername: "pokeshowdown_bot",
    },
    room: null,
    selectedFormat: "3v3",
    draftTeamIds: [],
    error: null,
    retryable: false,
    notice: null,
    busy: false,
    streamStatus: "off",
    confirmLeave: false,
    copiedCode: false,
    quickMatchQueuedFormat: null,
    battleTab: "fight",
    logOpen: false,
    statsInspectSide: null,
    soundMuted: false,
    playback: null,
    historyOpen: false,
    historyLoading: false,
    historyError: null,
    historyMatches: null,
    presets: [],
    reactions: [],
    reactionsHidden: false,
    ...overrides,
  };
}

describe("Mini App dom & renderScreen", () => {
  it("escapes HTML/XSS in dom helpers and strips battle markdown", () => {
    expect(escapeHtml(`<script>alert("x")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;",
    );
    expect(initialOf("ash")).toBe("A");
    expect(initialOf("")).toBe("?");
    expect(stripBattleMarkdown("*Pikachu* used *Thunderbolt*!")).toBe("Pikachu used Thunderbolt!");
    expect(typeChips(["electric", "steel"])).toContain('data-type="electric"');
  });

  it("renders home screen with collapsed and expanded Match History (escaping opponent names)", () => {
    const t = createTranslator("es");

    const collapsedHtml = renderScreen(makeBaseState(), t);
    expect(collapsedHtml).toContain('data-command="toggle-history"');
    expect(collapsedHtml).toContain("Historial de combates");

    const emptyHtml = renderScreen(makeBaseState({ historyOpen: true, historyMatches: [] }), t);
    expect(emptyHtml).toContain("Aun no hay combates terminados.");

    const populatedHtml = renderScreen(
      makeBaseState({
        historyOpen: true,
        historyMatches: [
          {
            id: 1,
            roomCode: "ABC123",
            format: "3v3",
            isCpu: false,
            result: "win",
            opponentUsername: `<img src=x onerror=alert(1)>`,
            myTeam: [{ name: "pikachu", isShiny: true }],
            opponentTeam: [{ name: "eevee", nickname: "<b>Fluffy</b>", isShiny: false }],
            finishReason: "knockout",
            turnsPlayed: 6,
            finishedAt: "2026-12-05T12:00:00.000Z",
          },
        ],
      }),
      t,
    );
    expect(populatedHtml).toContain("VICTORIA");
    expect(populatedHtml).toContain("6 rondas");
    expect(populatedHtml).not.toContain("<img src=x");
    expect(populatedHtml).not.toContain("<b>Fluffy</b>");
    expect(populatedHtml).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });

  it("renders error screen with retry button when retryable", () => {
    const t = createTranslator("en");
    const html = renderScreen(
      makeBaseState({ view: "error", error: "Session expired", retryable: true }),
      t,
    );
    expect(html).toContain("Session expired");
    expect(html).toContain('data-command="retry"');
  });

  it("renders tournament lobby without team picker/CPU button and finished view without Rematch", () => {
    const t = createTranslator("en");
    const baseRoom = {
      code: "TNY123",
      mode: "pvp" as const,
      format: "3v3" as const,
      status: "open" as const,
      revision: 1,
      createdAt: "2026-12-14T12:00:00.000Z",
      updatedAt: "2026-12-14T12:00:00.000Z",
      creatorTelegramId: "101",
      participants: [
        {
          telegramId: "101",
          username: "ash",
          joinedAt: "2026-12-14T12:00:00.000Z",
          pokemonIds: [11],
          hasPicked: true,
          consecutiveMisses: 0,
          team: [],
        },
      ],
      spectatorCount: 0,
      chatId: "-1001",
      tournamentId: "abc12345",
      battle: null,
      turn: null,
      log: [],
      result: null,
      rematchCode: null,
    };

    const lobbyHtml = renderScreen(makeBaseState({ view: "room", room: baseRoom }), t);
    expect(lobbyHtml).toContain("Tournament Match");
    expect(lobbyHtml).not.toContain('data-command="confirm-team"');
    expect(lobbyHtml).not.toContain('data-command="switch-to-cpu"');

    const finishedHtml = renderScreen(
      makeBaseState({
        view: "room",
        room: {
          ...baseRoom,
          status: "finished",
          result: { winnerTelegramId: "101", reason: "knockout", reward: null },
        },
      }),
      t,
    );
    expect(finishedHtml).toContain("tournament bracket");
    expect(finishedHtml).not.toContain('data-command="rematch"');
  });
});
