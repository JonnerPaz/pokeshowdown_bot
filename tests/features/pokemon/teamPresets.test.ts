import { beforeEach, describe, expect, it } from "vitest";
import {
  createMockPokemon,
  createTestBot,
  type TestBotContext,
} from "../../harness/testHarness.js";
import { UserEntity } from "../../../src/domain/entities/users.entity.js";
import { parseTeamCommand } from "../../../src/features/pokemon/teamPreset.service.js";

describe("Team Presets Unit Tests", () => {
  it("parses /team subcommands cleanly", () => {
    expect(parseTeamCommand("/team")).toEqual({ action: "list" });
    expect(parseTeamCommand("/equipo")).toEqual({ action: "list" });
    expect(parseTeamCommand("/team save Alpha 3v3")).toEqual({
      action: "save",
      name: "Alpha",
      format: "3v3",
    });
    expect(parseTeamCommand("/team guardar Mega Squad 6v6")).toEqual({
      action: "save",
      name: "Mega Squad",
      format: "6v6",
    });
    expect(parseTeamCommand("/team load 1")).toEqual({ action: "load", target: "1" });
    expect(parseTeamCommand("/team rename Alpha -> Beta")).toEqual({
      action: "rename",
      target: "Alpha",
      newName: "Beta",
    });
    expect(parseTeamCommand("/team delete Alpha")).toEqual({ action: "delete", target: "Alpha" });
    expect(parseTeamCommand("/team save")).toMatchObject({ action: "error" });
  });
});

describe("Team Presets Bot Commands Integration", () => {
  let botCtx: TestBotContext;

  beforeEach(async () => {
    botCtx = await createTestBot();
  });

  it("saves, enforces 3-preset limit, loads into party, renames, and deletes presets", async () => {
    const p1 = createMockPokemon("pikachu", "electric", { id: 1, isInParty: true });
    const p2 = createMockPokemon("charizard", "fire", { id: 2, isInParty: true });
    const p3 = createMockPokemon("blastoise", "water", { id: 3, isInParty: true });
    const p4 = createMockPokemon("gengar", "ghost", { id: 4, isInParty: false });

    botCtx.userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: 101,
        username: "red",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [p1, p2, p3, p4],
      }),
    );

    await botCtx.dispatchCommand("/team save Alpha 3v3", { fromId: 101, username: "red" });
    await botCtx.dispatchCommand("/team save Beta", { fromId: 101, username: "red" });
    await botCtx.dispatchCommand("/team save Gamma", { fromId: 101, username: "red" });

    // 4th preset is rejected (max 3)
    await botCtx.dispatchCommand("/team save Delta", { fromId: 101, username: "red" });
    expect(botCtx.client.getSentMessages().at(-1)?.text).toContain("3/3 presets");

    // Rename Beta -> Omega
    await botCtx.dispatchCommand("/team rename Beta Omega", { fromId: 101, username: "red" });
    const presetsAfterRename = await botCtx.teamPresetDataSource.findByUserId(1);
    expect(presetsAfterRename.some((p) => p.name === "Omega")).toBe(true);

    // Move p1..p3 to box and p4 to party, then load Alpha
    p1.isInParty = false;
    p2.isInParty = false;
    p3.isInParty = false;
    p4.isInParty = true;

    await botCtx.dispatchCommand("/team load Alpha", { fromId: 101, username: "red" });
    const refreshed = await botCtx.userDataSource.findUserByTelegramId(101);
    expect(refreshed?.party.map((p) => p.id)).toEqual([1, 2, 3]);
    expect(refreshed?.box.map((p) => p.id)).toEqual([4]);

    // Delete Gamma
    await botCtx.dispatchCommand("/team delete Gamma", { fromId: 101, username: "red" });
    const remaining = await botCtx.teamPresetDataSource.findByUserId(1);
    expect(remaining.length).toBe(2);
  });

  it("handles inline preset load/delete callbacks and blocks hijackers", async () => {
    const p1 = createMockPokemon("pikachu", "electric", { id: 1, isInParty: false });
    const p2 = createMockPokemon("eevee", "normal", { id: 2, isInParty: true });

    botCtx.userDataSource.seedUser(
      new UserEntity({
        id: 1,
        telegramId: 101,
        username: "misty",
        createdAt: new Date(),
        updatedAt: new Date(),
        pokemons: [p1, p2],
      }),
    );

    const saved = await botCtx.teamPresetDataSource.savePreset({
      userId: 1,
      name: "Volt",
      format: "3v3",
      pokemonIds: [1],
    });

    // Hijacker blocked
    await botCtx.dispatchCallback(`pkmn:team:del:${saved.id}:101`, {
      fromId: 999,
      username: "stranger",
      messageId: 1,
    });
    expect((await botCtx.teamPresetDataSource.findByUserId(1)).length).toBe(1);

    // Owner loads Volt
    await botCtx.dispatchCallback(`pkmn:team:load:${saved.id}:101`, {
      fromId: 101,
      username: "misty",
      messageId: 1,
    });
    const refreshed = await botCtx.userDataSource.findUserByTelegramId(101);
    expect(refreshed?.party.map((p) => p.id)).toEqual([1]);

    // Owner deletes Volt
    await botCtx.dispatchCallback(`pkmn:team:del:${saved.id}:101`, {
      fromId: 101,
      username: "misty",
      messageId: 1,
    });
    expect((await botCtx.teamPresetDataSource.findByUserId(1)).length).toBe(0);
  });
});
