import { afterEach, describe, expect, it, vi } from "vitest";

import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import { GroupEncounterService } from "../../../src/features/pokemon/groupEncounter.service.js";
import { SETTINGS_MENU_TIMEOUT_MS } from "../../../src/features/settings/settings.service.js";
import { createMockPokemon, createTestBot } from "../../harness/testHarness.js";

interface InlineButton {
  text?: string;
  callback_data?: string;
}

function getInlineButtons(replyMarkup: unknown): InlineButton[] {
  const markup = replyMarkup as { inline_keyboard?: InlineButton[][] } | undefined;
  return markup?.inline_keyboard?.flat() ?? [];
}

describe("Group Settings Panel (/settings, /configuracion) & Enforcement", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("rejects /settings in private chats and opens tabbed panel in groups", async () => {
    const { dispatchCommand, dispatchCallback, client } = await createTestBot();

    await dispatchCommand("/settings", { fromId: 101, username: "ash" });
    expect(client.getSentMessages()[0]?.text).toContain("only apply to group chats");

    client.clear();
    const groupId = -100501;
    await dispatchCommand("/settings", {
      fromId: 101,
      username: "ash",
      chatId: groupId,
      isGroup: true,
    });

    const msg = client.getSentMessages()[0];
    expect(msg?.text).toContain("Group Settings");
    expect(msg?.text).toContain("Tab: Spawns");

    const buttons = getInlineButtons(msg?.reply_markup);
    expect(buttons.some((b) => b.callback_data === "settings:tab:progression")).toBe(true);
    expect(buttons.some((b) => b.callback_data === "settings:tab:community")).toBe(true);
    expect(buttons.some((b) => b.callback_data === "settings:tab:general")).toBe(true);
    expect(buttons.some((b) => b.callback_data === "settings:close")).toBe(true);

    // Switch to Progression tab -> shows default shinyCap 10 & evolveCap 3
    await dispatchCallback("settings:tab:progression", {
      fromId: 101,
      chatId: groupId,
      isGroup: true,
      messageId: 1000,
    });
    const progEdit = client.getEditedMessages().at(-1);
    expect(progEdit?.text).toContain("Shiny cost (/shiny): *10*");
    expect(progEdit?.text).toContain("Evolution cost (/evolve): *3*");
  });

  it("blocks non-admins from changing settings while allowing group admins to persist and reset", async () => {
    const { dispatchCallback, client, groupChatDataSource } = await createTestBot();
    const groupId = -100502;
    const adminId = 201;
    const memberId = 202;

    client.setChatMemberStatus(groupId, adminId, "administrator");
    client.setChatMemberStatus(groupId, memberId, "member");

    // Member tries to change shinyCap -> rejected
    await dispatchCallback("settings:set:shinyCap:20", {
      fromId: memberId,
      chatId: groupId,
      isGroup: true,
      messageId: 1000,
    });
    expect(client.getAnsweredCallbacks().at(-1)?.show_alert).toBe(true);
    const unchanged = await groupChatDataSource.findGroupByChatId(BigInt(groupId));
    expect(unchanged).toBeNull();

    // Admin updates shinyCap to 15 and language to es
    await dispatchCallback("settings:set:shinyCap:15", {
      fromId: adminId,
      chatId: groupId,
      isGroup: true,
      messageId: 1000,
    });
    await dispatchCallback("settings:set:lang:es", {
      fromId: adminId,
      chatId: groupId,
      isGroup: true,
      messageId: 1000,
    });

    const saved = await groupChatDataSource.findGroupByChatId(BigInt(groupId));
    expect(saved?.shinyCap).toBe(15);
    expect(saved?.language).toBe("es");
    expect(client.getEditedMessages().at(-1)?.text).toContain("Configuración del Grupo");

    // Admin resets defaults
    await dispatchCallback("settings:reset", {
      fromId: adminId,
      chatId: groupId,
      isGroup: true,
      messageId: 1000,
    });
    const reset = await groupChatDataSource.findGroupByChatId(BigInt(groupId));
    expect(reset?.shinyCap).toBe(10);
    expect(reset?.evolveCap).toBe(3);
    expect(reset?.language).toBe("auto");
  });

  it("enforces group shinyCap, evolveCap, language, and feature toggles across commands", async () => {
    const { dispatchCommand, client, userDataSource, groupChatDataSource } = await createTestBot({
      webAppUrl: "https://arena.example.com",
    });
    const groupId = -100503;
    const userId = 301;

    userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: BigInt(userId),
        username: "trainer_cfg",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [
          createMockPokemon("charmander", "fire", { id: 11, timesCaught: 4, isShiny: false }),
          createMockPokemon("eevee", "normal", { id: 12, timesCaught: 5, isShiny: false }),
        ],
      }),
    );

    await groupChatDataSource.updateGroupSettings(BigInt(groupId), {
      shinyCap: 5,
      evolveCap: 5,
      tradesEnabled: false,
      battlesEnabled: false,
      tournamentsEnabled: false,
      language: "es",
    });

    // /evolve charmander fails because group evolveCap is 5 (has 4)
    await dispatchCommand("/evolve charmander", {
      fromId: userId,
      username: "trainer_cfg",
      chatId: groupId,
      isGroup: true,
    });
    expect(client.getSentMessages().at(-1)?.text).toContain("4/5 catches");

    // /shiny eevee succeeds because group shinyCap was lowered to 5 (has 5)
    client.clear();
    await dispatchCommand("/shiny eevee", {
      fromId: userId,
      username: "trainer_cfg",
      chatId: groupId,
      isGroup: true,
    });
    const refreshed = await userDataSource.findUserByTelegramId(userId);
    expect(refreshed?.pokemons.find((p) => p.id === 12)?.isShiny).toBe(true);

    // /trade, /battle, /tournament are blocked by group toggles
    client.clear();
    await dispatchCommand("/trade", { fromId: userId, chatId: groupId, isGroup: true });
    expect(client.getSentMessages().at(-1)?.text).toContain("Trading is disabled");

    client.clear();
    await dispatchCommand("/battle", { fromId: userId, chatId: groupId, isGroup: true });
    expect(client.getSentMessages().at(-1)?.text).toContain("Arena battles are disabled");

    client.clear();
    await dispatchCommand("/tournament", { fromId: userId, chatId: groupId, isGroup: true });
    expect(client.getSentMessages().at(-1)?.text).toContain("Tournaments are disabled");

    // /start in group respects group language = es
    client.clear();
    await dispatchCommand("/start", { fromId: userId, chatId: groupId, isGroup: true });
    expect(client.getSentMessages().at(-1)?.text).toContain("está listo en este grupo");
  });

  it("stops message-triggered spawns when messageSpawnsEnabled is false and auto-deletes idle settings menu", async () => {
    vi.useFakeTimers();
    const groupEncounterService = new GroupEncounterService({
      spawnMessageMin: 1,
      spawnMessageMax: 1,
      spawnCooldownMs: 0,
    });
    const { dispatchCommand, dispatchText, client, groupChatDataSource } = await createTestBot({
      groupEncounterService,
    });
    const groupId = -100504;

    await groupChatDataSource.updateGroupSettings(BigInt(groupId), {
      messageSpawnsEnabled: false,
    });

    await dispatchText("hello group!", { fromId: 401, chatId: groupId, isGroup: true });
    expect(groupEncounterService.activeEncounterCount).toBe(0);

    // Open /settings and let it expire silently
    client.clear();
    await dispatchCommand("/settings", { fromId: 401, chatId: groupId, isGroup: true });
    await vi.advanceTimersByTimeAsync(SETTINGS_MENU_TIMEOUT_MS);
    expect(client.getCalls("deleteMessage")).toHaveLength(1);
  });
});
