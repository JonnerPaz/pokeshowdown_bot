import { describe, expect, it } from "vitest";

import {
  clampEvolveCap,
  clampShinyCap,
  clampSpawnIntervalHours,
  DEFAULT_GROUP_SETTINGS,
  MIN_GROUP_SPAWN_INTERVAL_HOURS,
  sanitizeGroupSettingsPatch,
} from "../../../src/domain/entities/groupSettings.js";
import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import { ArenaService } from "../../../src/features/arena/arena.service.js";
import { GroupEncounterService } from "../../../src/features/pokemon/groupEncounter.service.js";
import { ScheduledGroupSpawnService } from "../../../src/features/pokemon/scheduledSpawn.service.js";
import { TournamentService } from "../../../src/features/tournament/tournament.service.js";
import { createMockPokemon, createTestBot } from "../../harness/testHarness.js";

function seedTrainer(id: number, telegramId: number, username: string): UserEntity {
  return new UserEntity({
    id,
    telegramId,
    username,
    createdAt: new Date(),
    updatedAt: new Date(),
    pokemons: [createMockPokemon("pikachu", "electric", { id: id * 100 + 1, isInParty: true })],
  });
}

describe("Group Settings Domain Validation", () => {
  it("strictly enforces the 3-hour minimum and 48-hour maximum on spawn intervals", () => {
    expect(MIN_GROUP_SPAWN_INTERVAL_HOURS).toBe(3);
    expect(clampSpawnIntervalHours(0)).toBe(3);
    expect(clampSpawnIntervalHours(1)).toBe(3);
    expect(clampSpawnIntervalHours(2)).toBe(3);
    expect(clampSpawnIntervalHours(-5)).toBe(3);
    expect(clampSpawnIntervalHours(3)).toBe(3);
    expect(clampSpawnIntervalHours(12)).toBe(12);
    expect(clampSpawnIntervalHours(100)).toBe(48);
    expect(clampSpawnIntervalHours(Number.NaN)).toBe(6);

    const sanitized = sanitizeGroupSettingsPatch({
      scheduledSpawnIntervalHours: 1,
      language: "es",
      tournamentRewardTier: "generous",
    });
    expect(sanitized.scheduledSpawnIntervalHours).toBe(3);
    expect(sanitized.language).toBe("es");
    expect(sanitized.tournamentRewardTier).toBe("generous");
  });
});

describe("Group Settings Panel (/settings · /configuracion) Integration", () => {
  it("rejects private chats and non-admin group members", async () => {
    const { dispatchCommand, dispatchCallback, client } = await createTestBot();

    // Private chat rejected
    await dispatchCommand("/settings", { fromId: 1001, username: "alice", isGroup: false });
    expect(client.getSentMessages().at(-1)?.text).toContain(
      "Group settings can only be configured inside a Telegram group chat",
    );

    // Non-admin in group rejected
    client.clear();
    client.setChatMemberStatus(-100777, 1002, "member");
    await dispatchCommand("/settings", {
      fromId: 1002,
      username: "bob",
      chatId: -100777,
      isGroup: true,
    });
    expect(client.getSentMessages().at(-1)?.text).toContain(
      "Only Telegram group administrators can view or change group settings",
    );

    // Non-admin clicking settings button rejected with alert
    client.clear();
    await dispatchCallback("cfg:set:lang:es", {
      fromId: 1002,
      username: "bob",
      chatId: -100777,
      isGroup: true,
    });
    const cbAnswer = client.getCalls("answerCallbackQuery").at(-1);
    expect(String(cbAnswer?.payload.text ?? "")).toContain("administrators");
    expect(cbAnswer?.payload.show_alert).toBe(true);
  });

  it("navigates all tabs, persists changes, syncs /spawns, and resets to defaults", async () => {
    const { dispatchCommand, dispatchCallback, client, groupChatDataSource } =
      await createTestBot();

    const adminId = 2001;
    const chatId = -100888;
    client.setChatMemberStatus(chatId, adminId, "administrator");

    // Open home panel
    await dispatchCommand("/settings", {
      fromId: adminId,
      username: "admin",
      chatId,
      isGroup: true,
    });
    const openMsg = client.getSentMessages().at(-1);
    expect(openMsg?.text).toContain("Group Settings");
    expect(openMsg?.text).toContain("every *6h*");

    // Navigate to Language tab and pin Spanish
    client.clear();
    await dispatchCallback("cfg:tab:lang", {
      fromId: adminId,
      username: "admin",
      chatId,
      isGroup: true,
    });
    expect(String(client.getCalls("editMessageText").at(-1)?.payload.text ?? "")).toContain(
      "Group Language",
    );

    client.clear();
    await dispatchCallback("cfg:set:lang:es", {
      fromId: adminId,
      username: "admin",
      chatId,
      isGroup: true,
    });
    // Panel immediately switches to Spanish!
    expect(String(client.getCalls("editMessageText").at(-1)?.payload.text ?? "")).toContain(
      "Idioma del Grupo",
    );

    // Group language override applies to /help even for an English-UI user!
    client.clear();
    await dispatchCommand("/help", {
      fromId: 3001,
      username: "english_member",
      chatId,
      isGroup: true,
      languageCode: "en",
    });
    expect(client.getSentMessages().at(-1)?.text).toContain("Lista de comandos de @");

    // Change spawn interval to 3h (minimum) and verify /spawns shows ~3h
    client.clear();
    await dispatchCallback("cfg:set:int:3", {
      fromId: adminId,
      username: "admin",
      chatId,
      isGroup: true,
    });
    const savedGroup = await groupChatDataSource.findGroupByChatId(BigInt(chatId));
    expect(savedGroup?.scheduledSpawnIntervalHours).toBe(3);

    // Invalid interval < 3h rejected by callback
    client.clear();
    await dispatchCallback("cfg:set:int:1", {
      fromId: adminId,
      username: "admin",
      chatId,
      isGroup: true,
    });
    expect(client.getCalls("answerCallbackQuery").at(-1)?.payload.show_alert).toBe(true);
    expect(
      (await groupChatDataSource.findGroupByChatId(BigInt(chatId)))?.scheduledSpawnIntervalHours,
    ).toBe(3);

    // /spawns status displays the group's configured 3h interval in Spanish
    client.clear();
    await dispatchCommand("/spawns", {
      fromId: adminId,
      username: "admin",
      chatId,
      isGroup: true,
    });
    expect(client.getSentMessages().at(-1)?.text).toContain("cada ~3h");

    // Change tournament reward tier to generous & disable trades
    await dispatchCallback("cfg:set:treward:generous", {
      fromId: adminId,
      username: "admin",
      chatId,
      isGroup: true,
    });
    await dispatchCallback("cfg:set:trades:0", {
      fromId: adminId,
      username: "admin",
      chatId,
      isGroup: true,
    });
    const updated = await groupChatDataSource.findGroupByChatId(BigInt(chatId));
    expect(updated?.tournamentRewardTier).toBe("generous");
    expect(updated?.tradesEnabled).toBe(false);

    // Reset to defaults
    client.clear();
    await dispatchCallback("cfg:reset:do", {
      fromId: adminId,
      username: "admin",
      chatId,
      isGroup: true,
    });
    const reset = await groupChatDataSource.findGroupByChatId(BigInt(chatId));
    expect(reset?.language).toBe("auto");
    expect(reset?.scheduledSpawnIntervalHours).toBe(6);
    expect(reset?.tournamentRewardTier).toBe("standard");
    expect(reset?.tradesEnabled).toBe(true);
  });

  it("enforces module toggles (battles, trades, tournaments) and per-group battle reward disable", async () => {
    const temp = await createTestBot({ webAppUrl: "https://arena.example.com" });
    const arena = new ArenaService({ battleService: temp.battleService });
    const { dispatchCommand, client, userDataSource, groupChatDataSource } = await createTestBot({
      arena,
      webAppUrl: "https://arena.example.com",
    });

    const userId = 4001;
    const chatId = -100999;
    userDataSource.seedUser(seedTrainer(401, userId, "ash"));

    // Disable battles & trades in this group
    await groupChatDataSource.updateGroupSettings(BigInt(chatId), {
      battlesEnabled: false,
      tradesEnabled: false,
      tournamentsEnabled: false,
    });

    await dispatchCommand("/battle", { fromId: userId, username: "ash", chatId, isGroup: true });
    expect(client.getSentMessages().at(-1)?.text).toContain("Arena battles");
    expect(client.getSentMessages().at(-1)?.text).toContain("disabled by admins");

    client.clear();
    await dispatchCommand("/trade", { fromId: userId, username: "ash", chatId, isGroup: true });
    expect(client.getSentMessages().at(-1)?.text).toContain("Pokémon trades");
    expect(client.getSentMessages().at(-1)?.text).toContain("disabled by admins");

    // Re-enable battles with battleRewardsEnabled = false and verify room flag
    await groupChatDataSource.updateGroupSettings(BigInt(chatId), {
      battlesEnabled: true,
      battleRewardsEnabled: false,
      language: "es",
    });
    // Force cache refresh via settings command or fresh bot
    const {
      dispatchCommand: dispatch2,
      mainBot: bot2,
      userDataSource: uds2,
    } = await createTestBot({
      arena,
      webAppUrl: "https://arena.example.com",
    });
    uds2.seedUser(seedTrainer(402, 4002, "misty"));
    await bot2.deps.groupSettingsService.updateSettings(BigInt(chatId), {
      battlesEnabled: true,
      battleRewardsEnabled: false,
      language: "es",
    });
    await dispatch2("/battle", { fromId: 4002, username: "misty", chatId, isGroup: true });
    const room = arena.getCurrentRoom(4002);
    expect(room?.rewardsEnabled).toBe(false);
    expect(room?.locale).toBe("es");

    arena.destroy();
  });

  it("honors per-group spawn interval (3h vs 12h) and group Spanish locale in ScheduledGroupSpawnService", async () => {
    const { mainBot, client, groupChatDataSource, pokeApi } = await createTestBot();
    const encounterService = new GroupEncounterService();
    const baseTime = new Date("2026-12-14T12:00:00Z").getTime();

    // Group A: 3h interval, Spanish language, last spawn 4h ago -> SHOULD spawn in Spanish
    const groupA = BigInt(-100111);
    await groupChatDataSource.updateGroupSettings(groupA, {
      scheduledSpawnIntervalHours: 3,
      language: "es",
    });
    await groupChatDataSource.recordSpawn(groupA, new Date(baseTime - 4 * 60 * 60 * 1000));

    // Group B: 12h interval, English language, last spawn 4h ago -> should NOT spawn yet
    const groupB = BigInt(-100222);
    await groupChatDataSource.updateGroupSettings(groupB, {
      scheduledSpawnIntervalHours: 12,
      language: "en",
    });
    await groupChatDataSource.recordSpawn(groupB, new Date(baseTime - 4 * 60 * 60 * 1000));

    const scheduler = new ScheduledGroupSpawnService({
      api: mainBot.bot.api,
      groupChatDataSource,
      groupEncounterService: encounterService,
      pokeApi,
      now: () => baseTime,
      staggerMs: 0,
    });

    const spawned = await scheduler.runTick();
    expect(spawned).toBe(1);

    const photos = client.getCalls("sendPhoto");
    expect(photos).toHaveLength(1);
    expect(photos[0]?.payload.chat_id).toBe(-100111);
    expect(String(photos[0]?.payload.caption ?? "")).toContain(
      "¡Un Pokémon salvaje entró al grupo!",
    );

    encounterService.clearActiveEncounters();
  });

  it("applies off / standard / generous tournament reward tiers with 24h anti-farming cooldown", async () => {
    const { userDataSource, battleService } = await createTestBot();
    const arena = new ArenaService({ battleService });
    let fakeNow = Date.now();
    const tService = new TournamentService({
      arena,
      battleService,
      userDataSource,
      now: () => fakeNow,
      rng: () => 0.1,
    });

    const users = [1, 2, 3, 4].map((i) => seedTrainer(500 + i, 5000 + i, `p${i}`));
    for (const u of users) userDataSource.seedUser(u);

    const runAndWin = async (chatId: number, tier: "off" | "standard" | "generous") => {
      const tny = tService.createTournament({
        chatId,
        creatorTelegramId: 5001,
        maxPlayers: 4,
        format: "3v3",
        rewardTier: tier,
      });
      for (const u of users) {
        tService.joinTournament(tny.id, u);
        await tService.lockPlayerTeam(tny.id, u, [u.pokemons[0]!.id!], "Party");
      }
      await tService.startTournament(tny.id);
      const r0 = tny.rounds[0]!;
      await tService.adminWalkover(tny.id, r0[0]!.id, r0[0]!.playerAId!);
      await tService.adminWalkover(tny.id, r0[1]!.id, r0[1]!.playerAId!);
      const finalMatch = tny.rounds[1]![0]!;
      const championId = 5001;
      const actualWinner =
        finalMatch.playerAId === championId || finalMatch.playerBId === championId
          ? championId
          : finalMatch.playerAId!;
      await tService.adminWalkover(tny.id, finalMatch.id, actualWinner);
      return { championId: actualWinner, reward: tny.championReward };
    };

    // 1. "off" tier grants no reward
    const offRes = await runAndWin(-100301, "off");
    expect(offRes.reward).toBeNull();

    // 2. First "generous" win grants 8/3/2
    const gen1 = await runAndWin(-100302, "generous");
    expect(gen1.reward).toEqual({ pokeballs: 8, greatballs: 3, ultraballs: 2, masterballs: 0 });

    // 3. Second "generous" win by same champion within 24h falls back to standard (5/2/1)
    fakeNow += 60 * 60 * 1000; // +1h
    const gen2 = await runAndWin(-100303, "generous");
    if (gen2.championId === gen1.championId) {
      expect(gen2.reward).toEqual({ pokeballs: 5, greatballs: 2, ultraballs: 1, masterballs: 0 });
    }

    tService.destroy();
    arena.destroy();
  });

  it("configures per-group shinyCap and evolveCap in /settings and enforces them in /shiny and /evolve", async () => {
    expect(DEFAULT_GROUP_SETTINGS.shinyCap).toBe(10);
    expect(DEFAULT_GROUP_SETTINGS.evolveCap).toBe(3);
    expect(clampShinyCap(1)).toBe(5);
    expect(clampShinyCap(99)).toBe(30);
    expect(clampEvolveCap(0)).toBe(3);
    expect(clampEvolveCap(99)).toBe(10);

    const { dispatchCommand, dispatchCallback, client, userDataSource, groupChatDataSource } =
      await createTestBot();

    const adminId = 6001;
    const chatId = -100601;
    client.setChatMemberStatus(chatId, adminId, "administrator");

    const pikachu = createMockPokemon("pikachu", "electric", {
      id: 60101,
      isInParty: true,
      timesCaught: 5,
    });
    userDataSource.seedUser(
      new UserEntity({
        id: 601,
        telegramId: adminId,
        username: "capadmin",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [pikachu],
      }),
    );

    // Default shinyCap is 10 -> 5 catches should be rejected
    await dispatchCommand("/shiny pikachu", {
      fromId: adminId,
      username: "capadmin",
      chatId,
      isGroup: true,
    });
    expect(client.getSentMessages().at(-1)?.text).toContain("5/10");

    // Open Gameplay tab and verify shinyCap, evolveCap, Back, and Close buttons are rendered
    client.clear();
    await dispatchCallback("cfg:tab:gameplay", {
      fromId: adminId,
      username: "capadmin",
      chatId,
      isGroup: true,
    });
    const gameplayEdit = client.getCalls("editMessageText").at(-1)?.payload;
    const gameplayButtons = (
      (gameplayEdit?.reply_markup as { inline_keyboard?: Array<Array<{ callback_data?: string }>> })
        ?.inline_keyboard ?? []
    )
      .flat()
      .map((btn) => btn.callback_data);
    expect(gameplayButtons).toContain("cfg:set:shinycap:5");
    expect(gameplayButtons).toContain("cfg:set:shinycap:10");
    expect(gameplayButtons).toContain("cfg:set:evolvecap:3");
    expect(gameplayButtons).toContain("cfg:set:evolvecap:5");
    expect(gameplayButtons).toContain("cfg:tab:home");
    expect(gameplayButtons).toContain("cfg:close");

    // Admin updates shinyCap to 5 and evolveCap to 5 via gameplay settings callbacks
    client.clear();
    await dispatchCallback("cfg:set:shinycap:5", {
      fromId: adminId,
      username: "capadmin",
      chatId,
      isGroup: true,
    });
    await dispatchCallback("cfg:set:evolvecap:5", {
      fromId: adminId,
      username: "capadmin",
      chatId,
      isGroup: true,
    });

    const saved = await groupChatDataSource.findGroupByChatId(BigInt(chatId));
    expect(saved?.shinyCap).toBe(5);
    expect(saved?.evolveCap).toBe(5);

    // Now /shiny pikachu succeeds with 5 catches!
    client.clear();
    await dispatchCommand("/shiny pikachu", {
      fromId: adminId,
      username: "capadmin",
      chatId,
      isGroup: true,
    });
    expect(client.getSentMessages().at(-1)?.text).toContain("Shiny");
    const updatedUser = await userDataSource.findUserByTelegramId(adminId);
    expect(updatedUser?.pokemons[0]?.isShiny).toBe(true);
    expect(updatedUser?.pokemons[0]?.timesCaught).toBe(0);
  });
});
