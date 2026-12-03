import { describe, expect, it } from "vitest";

import type { BattlePokemonStats } from "../../../src/domain/battle/types.js";
import type { ArenaBattleDto, ArenaRoomDto } from "../../../src/features/arena/arena.serializer.js";
import { createTranslator } from "../../../src/presentation/web/client/i18n.js";
import {
  buildPlaybackTimeline,
  extractUnplayedEvents,
} from "../../../src/presentation/web/client/playback.js";
import { renderStageVfx } from "../../../src/presentation/web/client/vfx.js";

function makeMon(overrides: Partial<BattlePokemonStats> = {}): BattlePokemonStats {
  return {
    id: 1,
    name: "Pikachu",
    types: ["electric"],
    primaryType: "electric",
    ability: "static",
    level: 50,
    currentHp: 120,
    maxHp: 120,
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
    ...overrides,
  };
}

describe("battle playback timeline & VFX", () => {
  it("builds sequential steps with intermediate HP, VFX, SFX, and localized captions", () => {
    const tEs = createTranslator("es");
    const pikaBefore = makeMon({ id: 1, name: "Pikachu", currentHp: 120, maxHp: 120 });
    const zardBefore = makeMon({
      id: 2,
      name: "Charizard",
      types: ["fire", "flying"],
      primaryType: "fire",
      currentHp: 150,
      maxHp: 150,
    });

    const previous: ArenaBattleDto = {
      battleId: "ROOM01",
      format: "3v3",
      turnCount: 1,
      isFinished: false,
      winnerTelegramId: null,
      lastRoundEvents: [],
      trainerA: {
        telegramId: "1",
        name: "ash",
        activeIndex: 0,
        pokemon: pikaBefore,
        team: [pikaBefore],
      },
      trainerB: {
        telegramId: "2",
        name: "gary",
        activeIndex: 0,
        pokemon: zardBefore,
        team: [zardBefore],
      },
    };

    const zardAfter = { ...zardBefore, currentHp: 0 };
    const next: ArenaBattleDto = {
      ...previous,
      turnCount: 2,
      isFinished: true,
      winnerTelegramId: "1",
      trainerB: {
        telegramId: "2",
        name: "gary",
        activeIndex: 0,
        pokemon: zardAfter,
        team: [zardAfter],
      },
      lastRoundEvents: [
        {
          kind: "move_used",
          trainerId: "1",
          pokemonName: "Pikachu",
          moveId: "thunderbolt",
          moveName: "Thunderbolt",
          moveType: "electric",
          category: "special",
        },
        {
          kind: "damage",
          attackerTrainerId: "1",
          targetTrainerId: "2",
          targetName: "Charizard",
          damage: 150,
          remainingHp: 0,
          maxHp: 150,
          typeMultiplier: 2,
          isCritical: true,
        },
        {
          kind: "fainted",
          trainerId: "2",
          pokemonName: "Charizard",
        },
      ],
    };

    const steps = buildPlaybackTimeline(previous, next, "1", tEs);
    expect(steps).toHaveLength(3);

    expect(steps[0]?.caption).toBe("Pikachu uso Thunderbolt!");
    expect(steps[0]?.vfx?.kind).toBe("beam");
    expect(steps[0]?.vfx?.moveType).toBe("electric");
    expect(steps[0]?.sfx).toBe("attackSpecial");
    expect(steps[0]?.rival.currentHp).toBe(150);

    expect(steps[1]?.vfx?.kind).toBe("crit");
    expect(steps[1]?.vfx?.floatText).toBe("CRITICO! -150");
    expect(steps[1]?.sfx).toBe("hitCrit");
    expect(steps[1]?.shakeStage).toBe(true);
    expect(steps[1]?.rivalPrevHpPct).toBe(100);
    expect(steps[1]?.rival.currentHp).toBe(0);

    expect(steps[2]?.vfx?.kind).toBe("faint");
    expect(steps[2]?.sfx).toBe("faint");
    expect(steps[2]?.rival.faintedIndices).toContain(0);

    const beamSvg = renderStageVfx(steps[0]?.vfx ?? null);
    expect(beamSvg).toContain("vfx-beam");
    expect(beamSvg).toContain("#eab308");

    const critSvg = renderStageVfx(steps[1]?.vfx ?? null);
    expect(critSvg).toContain("vfx-impact is-crit");
    expect(critSvg).toContain("CRITICO! -150");
  });

  it("maps protect, stat changes, ability banners, and switches to matching VFX and SFX", () => {
    const tEn = createTranslator("en");
    const lead = makeMon({ id: 1, name: "Pikachu", currentHp: 100, maxHp: 100 });
    const bench = makeMon({
      id: 2,
      name: "Gyarados",
      types: ["water", "flying"],
      currentHp: 140,
      maxHp: 140,
    });
    const rival = makeMon({
      id: 3,
      name: "Snorlax",
      types: ["normal"],
      currentHp: 180,
      maxHp: 180,
    });

    const previous: ArenaBattleDto = {
      battleId: "ROOM02",
      format: "3v3",
      turnCount: 1,
      isFinished: false,
      winnerTelegramId: null,
      lastRoundEvents: [],
      trainerA: {
        telegramId: "1",
        name: "ash",
        activeIndex: 0,
        pokemon: lead,
        team: [lead, bench],
      },
      trainerB: { telegramId: "2", name: "gary", activeIndex: 0, pokemon: rival, team: [rival] },
    };

    const next: ArenaBattleDto = {
      ...previous,
      turnCount: 2,
      trainerA: {
        telegramId: "1",
        name: "ash",
        activeIndex: 1,
        pokemon: bench,
        team: [lead, bench],
      },
      lastRoundEvents: [
        {
          kind: "switched",
          trainerId: "1",
          trainerName: "ash",
          pokemonName: "Gyarados",
          activeIndex: 1,
        },
        {
          kind: "ability_triggered",
          trainerId: "1",
          pokemonName: "Gyarados",
          ability: "intimidate",
          detail: "cut Attack",
        },
        {
          kind: "stat_change",
          targetTrainerId: "2",
          targetName: "Snorlax",
          stat: "attack",
          stages: -1,
        },
        { kind: "protected", trainerId: "2", pokemonName: "Snorlax" },
      ],
    };

    const steps = buildPlaybackTimeline(previous, next, "1", tEn);
    expect(steps).toHaveLength(4);
    expect(steps[0]?.vfx?.kind).toBe("switch");
    expect(steps[0]?.mine.activeIndex).toBe(1);
    expect(steps[0]?.sfx).toBe("switchBall");

    expect(steps[1]?.vfx?.kind).toBe("ability");
    expect(renderStageVfx(steps[1]?.vfx ?? null)).toContain("ability-banner");

    expect(steps[2]?.vfx?.kind).toBe("stat-down");
    expect(steps[2]?.sfx).toBe("statDown");

    expect(steps[3]?.vfx?.kind).toBe("protect");
    expect(steps[3]?.sfx).toBe("protect");
    expect(renderStageVfx(steps[3]?.vfx ?? null)).toContain("vfx-protect");
  });

  it("extracts only unseen event revisions so non-resolution revisions never replay prior turns", () => {
    const moveEvent = {
      kind: "move_used" as const,
      trainerId: "1",
      pokemonName: "Pikachu",
      moveId: "thunderbolt",
      moveName: "Thunderbolt",
      moveType: "electric" as const,
      category: "special" as const,
    };
    const switchEvent = {
      kind: "switched" as const,
      trainerId: "-1",
      trainerName: "ArenaBot",
      pokemonName: "Blastoise",
      activeIndex: 1,
    };

    const roomAtRev5 = {
      revision: 5,
      log: [
        {
          revision: 3,
          at: "2026-01-01T00:00:00.000Z",
          turn: 0,
          telegramId: null,
          action: "system",
          message: "Battle started",
        },
        {
          revision: 5,
          at: "2026-01-01T00:00:01.000Z",
          turn: 1,
          telegramId: null,
          action: "round",
          message: "Pikachu used Thunderbolt!",
          event: moveEvent,
        },
      ],
    } as unknown as ArenaRoomDto;

    // First arrival at revision 5 returns the round event
    const first = extractUnplayedEvents(roomAtRev5, 3);
    expect(first.events).toEqual([moveEvent]);
    expect(first.maxRevision).toBe(5);

    // Subsequent non-resolution revision 6 (e.g. rival lock-in or `finished`) returns NO duplicate events
    const roomAtRev6NoEvents = { ...roomAtRev5, revision: 6 } as ArenaRoomDto;
    const duplicateCheck = extractUnplayedEvents(roomAtRev6NoEvents, first.maxRevision);
    expect(duplicateCheck.events).toEqual([]);
    expect(duplicateCheck.maxRevision).toBe(5);

    // Follow-up revision 7 with a CPU auto-switch returns ONLY the new switch event
    const roomAtRev7Switch = {
      ...roomAtRev5,
      revision: 7,
      log: [
        ...roomAtRev5.log,
        {
          revision: 7,
          at: "2026-01-01T00:00:02.000Z",
          turn: 1,
          telegramId: null,
          action: "switch",
          message: "ArenaBot sent out Blastoise!",
          event: switchEvent,
        },
      ],
    } as unknown as ArenaRoomDto;
    const followUp = extractUnplayedEvents(roomAtRev7Switch, duplicateCheck.maxRevision);
    expect(followUp.events).toEqual([switchEvent]);
    expect(followUp.maxRevision).toBe(7);
  });
});
