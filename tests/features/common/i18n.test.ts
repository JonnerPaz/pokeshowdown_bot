import { describe, expect, it } from "vitest";

import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import { ArenaService } from "../../../src/features/arena/arena.service.js";
import {
  EN_MESSAGES,
  ES_MESSAGES,
  resolveLocale,
  SPANISH_ONLY_COMMANDS,
  t,
  type MessageKey,
} from "../../../src/features/common/i18n.js";
import {
  formatMatchReadyDm,
  formatTournamentLobby,
} from "../../../src/features/tournament/tournament.format.js";
import { TournamentService } from "../../../src/features/tournament/tournament.service.js";
import { createMockPokemon, createTestBot } from "../../harness/testHarness.js";

function extractPlaceholders(template: string): string[] {
  const matches = template.match(/\{([a-zA-Z0-9_]+)\}/g) ?? [];
  return [...new Set(matches)].sort();
}

describe("Bot Localization Engine (src/features/common/i18n.ts)", () => {
  it("resolves locales from direct tags, language_code, and Spanish-only command aliases", () => {
    expect(resolveLocale("en")).toBe("en");
    expect(resolveLocale("es")).toBe("es");
    expect(resolveLocale("es-VE")).toBe("es");
    expect(resolveLocale("es-419")).toBe("es");
    expect(resolveLocale("fr")).toBe("en");
    expect(resolveLocale(undefined)).toBe("en");
    expect(resolveLocale(null)).toBe("en");

    // Context with language_code
    expect(resolveLocale({ from: { language_code: "es-ES" } } as never)).toBe("es");
    expect(resolveLocale({ from: { language_code: "en-US" } } as never)).toBe("en");

    // Spanish-only command alias overrides missing/English language_code
    expect(
      resolveLocale({
        from: { language_code: "en" },
        message: { text: "/tienda great 2" },
      } as never),
    ).toBe("es");
    expect(
      resolveLocale({
        from: { language_code: "en" },
        message: { text: "/torneo@PokeShowdownBot 4 3v3" },
      } as never),
    ).toBe("es");
    expect(
      resolveLocale({
        from: { language_code: "en" },
        message: { text: "/ayuda_admin" },
      } as never),
    ).toBe("es");

    // Shared command names (like /pokedex) follow language_code
    expect(
      resolveLocale({
        from: { language_code: "en" },
        message: { text: "/pokedex pikachu" },
      } as never),
    ).toBe("en");
    expect(
      resolveLocale({
        from: { language_code: "es" },
        message: { text: "/pokedex pikachu" },
      } as never),
    ).toBe("es");

    expect(SPANISH_ONLY_COMMANDS.has("tienda")).toBe(true);
    expect(SPANISH_ONLY_COMMANDS.has("caja")).toBe(true);
    expect(SPANISH_ONLY_COMMANDS.has("torneo")).toBe(true);
    expect(SPANISH_ONLY_COMMANDS.has("pokedex")).toBe(false);
  });

  it("interpolates variables safely and keeps unknown placeholders intact", () => {
    expect(
      t("en", "inventory.shopPurchasedAlert", { rewardAmount: 2, itemName: "Great Ball" }),
    ).toBe("Purchased 2 Great Ball!");
    expect(
      t("es", "inventory.shopPurchasedAlert", { rewardAmount: 2, itemName: "Great Ball" }),
    ).toBe("¡Compraste 2 Great Ball!");
    expect(t("en", "inventory.shopPurchasedAlert", { rewardAmount: 2 })).toBe(
      "Purchased 2 {itemName}!",
    );
  });

  it("maintains 100% key and placeholder parity between EN_MESSAGES and ES_MESSAGES", () => {
    const enKeys = Object.keys(EN_MESSAGES).sort() as MessageKey[];
    const esKeys = Object.keys(ES_MESSAGES).sort() as MessageKey[];

    expect(esKeys).toEqual(enKeys);

    for (const key of enKeys) {
      expect(EN_MESSAGES[key].length, `Empty EN message for ${key}`).toBeGreaterThan(0);
      expect(ES_MESSAGES[key].length, `Empty ES message for ${key}`).toBeGreaterThan(0);
      expect(extractPlaceholders(ES_MESSAGES[key]), `Placeholder mismatch on key "${key}"`).toEqual(
        extractPlaceholders(EN_MESSAGES[key]),
      );
    }
  });
});

describe("Multi-Feature Spanish Localization Integration", () => {
  it("renders Spanish replies across core, economy, profile, pokedex, pokemon, battle, inline, and admin commands", async () => {
    const { dispatchCommand, dispatchInlineQuery, client, userDataSource } = await createTestBot({
      webAppUrl: "https://arena.example.com",
      generateAllowedUsername: "admin_es",
    });

    const userId = 44001;
    userDataSource.seedUser(
      new UserEntity({
        id: 401,
        telegramId: userId,
        username: "admin_es",
        pokeballs: 25,
        greatballs: 5,
        ultraballs: 1,
        masterballs: 0,
        wins: 12,
        losses: 3,
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [
          createMockPokemon("pikachu", "electric", { id: 1001, isInParty: true, timesCaught: 3 }),
          createMockPokemon("charmander", "fire", { id: 1002, isInParty: false, isShiny: true }),
        ],
      }),
    );

    // 1. /ayuda (/help in Spanish)
    await dispatchCommand("/ayuda", { fromId: userId, username: "admin_es", languageCode: "es" });
    expect(client.getSentMessages().at(-1)?.text).toContain("Lista de comandos de @");
    expect(client.getSentMessages().at(-1)?.text).toContain("Comandos en español:");

    // 2. /bag with languageCode: "es"
    client.clear();
    await dispatchCommand("/bag", { fromId: userId, username: "admin_es", languageCode: "es" });
    expect(client.getSentMessages().at(-1)?.text).toContain("Mochila de Entrenador");
    expect(client.getSentMessages().at(-1)?.text).toContain("¡Lista para reclamar!");

    // 3. /daily in Spanish
    client.clear();
    await dispatchCommand("/daily", { fromId: userId, username: "admin_es", languageCode: "es" });
    expect(client.getSentMessages().at(-1)?.text).toContain("¡Recompensa diaria reclamada!");

    // 4. /tienda (Spanish alias even without languageCode)
    client.clear();
    await dispatchCommand("/tienda", { fromId: userId, username: "admin_es" });
    expect(client.getSentMessages().at(-1)?.text).toContain("Tienda Poké");
    expect(client.getSentMessages().at(-1)?.text).toContain("Canje de Pokéballs");

    // 5. /perfil & /ranking
    client.clear();
    await dispatchCommand("/perfil", { fromId: userId, username: "admin_es", languageCode: "es" });
    expect(client.getSentMessages().at(-1)?.text).toContain("Tarjeta de Entrenador");
    expect(client.getSentMessages().at(-1)?.text).toContain("Entrenador Guay");

    client.clear();
    await dispatchCommand("/ranking", {
      fromId: userId,
      username: "admin_es",
      chatId: -100777,
      isGroup: true,
      languageCode: "es",
    });
    expect(client.getSentMessages().at(-1)?.text).toContain("Clasificación —");

    // 6. /pokedex in Spanish
    client.clear();
    await dispatchCommand("/pokedex pikachu", {
      fromId: userId,
      username: "admin_es",
      languageCode: "es",
    });
    const pokedexCalls = client.getCalls("sendPhoto");
    expect(String(pokedexCalls.at(-1)?.payload.caption ?? "")).toContain("Entrada Pokédex");
    expect(String(pokedexCalls.at(-1)?.payload.caption ?? "")).toContain("Estadísticas base:");

    // 7. /caja (/box) & /equipo (/team)
    client.clear();
    await dispatchCommand("/caja", { fromId: userId, username: "admin_es" });
    const boxPhoto = client.getCalls("sendPhoto").at(-1);
    expect(String(boxPhoto?.payload.caption ?? "")).toContain("Tu Caja de Almacenamiento PC");

    client.clear();
    await dispatchCommand("/equipo", { fromId: userId, username: "admin_es" });
    expect(client.getSentMessages().at(-1)?.text).toContain("Presets de Equipo");

    // 8. Inline query in Spanish
    client.clear();
    await dispatchInlineQuery("equipo", { fromId: userId, username: "admin_es" });
    const inlineCall = client.getCalls("answerInlineQuery").at(-1);
    const results = (inlineCall?.payload.results as Array<{ title?: string }>) ?? [];
    expect(results[0]?.title).toContain("Equipo Pokémon de admin_es");

    // 9. Admin commands in Spanish (/estadisticas_admin, /ayuda_admin)
    client.clear();
    await dispatchCommand("/estadisticas_admin", {
      fromId: userId,
      username: "admin_es",
      languageCode: "es",
    });
    expect(client.getSentMessages().at(-1)?.text).toContain("Estadísticas de Administración");

    client.clear();
    await dispatchCommand("/ayuda_admin", {
      fromId: userId,
      username: "admin_es",
      languageCode: "es",
    });
    expect(client.getSentMessages().at(-1)?.text).toContain("Comandos de Administrador (Privado)");
  });

  it("localizes /battle and tournament group/DM messages per admin and participant locale", async () => {
    const temp = await createTestBot({ webAppUrl: "https://arena.example.com" });
    const arena = new ArenaService({
      battleService: temp.battleService,
    });
    const { dispatchCommand, client, userDataSource, battleService } = await createTestBot({
      arena,
      webAppUrl: "https://arena.example.com",
    });

    const userId = 55001;
    const ash = new UserEntity({
      id: 501,
      telegramId: userId,
      username: "ash_es",
      createdAt: new Date(),
      updatedAt: new Date(),
      pokemons: [createMockPokemon("pikachu", "electric", { id: 2001, isInParty: true })],
    });
    userDataSource.seedUser(ash);

    await dispatchCommand("/batalla", { fromId: userId, username: "ash_es", languageCode: "es" });
    expect(client.getSentMessages().at(-1)?.text).toContain("abrió una sala de Battle Arena");

    // Tournament locale: group uses creator's locale ("es"), while each player DM uses player's locale
    const tService = new TournamentService({ arena, battleService });
    const tournament = tService.createTournament({
      chatId: -100555,
      chatTitle: "Liga Pokémon",
      creatorTelegramId: userId,
      maxPlayers: 4,
      format: "3v3",
      locale: "es",
    });
    tService.joinTournament(tournament.id, ash, "es");
    const misty = new UserEntity({
      id: 502,
      telegramId: 55002,
      username: "misty_en",
      createdAt: new Date(),
      updatedAt: new Date(),
      pokemons: [createMockPokemon("starmie", "water", { id: 2002, isInParty: true })],
    });
    tService.joinTournament(tournament.id, misty, "en");

    const lobbyText = formatTournamentLobby(tournament);
    expect(lobbyText).toContain("Inscripción de Torneo Grupal");

    const fakeMatch = {
      id: "m1",
      roundIndex: 0,
      matchIndex: 0,
      playerAId: userId,
      playerBId: 55002,
      winnerId: null,
      arenaRoomCode: "ABC123",
      status: "ready" as const,
      checkInDeadline: null,
      checkInTimer: null,
      finishReason: null,
    };
    tournament.rounds = [[fakeMatch]];

    expect(formatMatchReadyDm(tournament, fakeMatch, 55002, "es")).toContain(
      "¡Tu combate del torneo está listo!",
    );
    expect(formatMatchReadyDm(tournament, fakeMatch, userId, "en")).toContain(
      "Your Tournament Match is Ready!",
    );

    tService.destroy();
    arena.destroy();
  });
});
