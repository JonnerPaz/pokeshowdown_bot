import { describe, expect, it } from "vitest";

import {
  createTranslator,
  detectLanguage,
  translateError,
} from "../../../src/presentation/web/client/i18n.js";

describe("Mini App i18n", () => {
  it("detects Spanish for es* language codes and falls back to English", () => {
    expect(detectLanguage("es")).toBe("es");
    expect(detectLanguage("es-VE")).toBe("es");
    expect(detectLanguage("ES-MX")).toBe("es");
    expect(detectLanguage("en-US")).toBe("en");
    expect(detectLanguage(undefined)).toBe("en");
    expect(detectLanguage("fr")).toBe("en");
  });

  it("interpolates placeholders in both English and Spanish", () => {
    const tEn = createTranslator("en");
    const tEs = createTranslator("es");

    expect(tEn("matchHistoryTurns", { turns: 7 })).toBe("7 turns");
    expect(tEs("matchHistoryTurns", { turns: 7 })).toBe("7 rondas");
    expect(tEn("matchHistoryTitle")).toBe("Match History");
    expect(tEs("matchHistoryTitle")).toBe("Historial de combates");
  });

  it("maps known API error codes and falls back to unknownError for unknown codes", () => {
    const tEs = createTranslator("es");
    expect(translateError(tEs, "room_full")).toContain("dos entrenadores");
    expect(translateError(tEs, "unknown_code")).toBe("Algo salio mal. Intentalo de nuevo.");
  });
});
