import { getHeldItemName } from "../../../domain/battle/heldItems.js";
import type {
  BattleEvent,
  PokemonType,
  StatStageKey,
  StatusCondition,
  WeatherType,
} from "../../../domain/battle/types.js";
import type {
  ArenaBattleDto,
  ArenaBattleTrainerDto,
  ArenaRoomDto,
} from "../../../features/arena/arena.serializer.js";
import type { Translator } from "./i18n.js";
import type { SoundCue } from "./sound.js";
import type { BattleSide, FloatTone, StageVfxCue } from "./vfx.js";

export type HapticCue = "light" | "medium" | "heavy" | "success" | "warning";

export interface TrainerDisplayOverride {
  activeIndex: number;
  currentHp: number;
  maxHp: number;
  status: StatusCondition | null;
  faintedIndices: number[];
}

export interface PlaybackStep {
  id: number;
  caption: string;
  durationMs: number;
  vfx: StageVfxCue | null;
  sfx: SoundCue | null;
  haptic: HapticCue | null;
  shakeStage: boolean;
  mine: TrainerDisplayOverride;
  rival: TrainerDisplayOverride;
  minePrevHpPct: number;
  rivalPrevHpPct: number;
}

function localizedStatusName(status: StatusCondition, t: Translator): string {
  switch (status) {
    case "burn":
      return t("statusBurn");
    case "paralysis":
      return t("statusParalysis");
    case "poison":
      return t("statusPoison");
    case "sleep":
      return t("statusSleep");
    case "freeze":
      return t("statusFreeze");
  }
}

function localizedStatName(stat: StatStageKey, t: Translator): string {
  switch (stat) {
    case "attack":
      return t("statAtk");
    case "defense":
      return t("statDef");
    case "specialAttack":
      return t("statSpa");
    case "specialDefense":
      return t("statSpd");
    case "speed":
      return t("statSpe");
  }
}

function localizedWeatherName(weather: WeatherType, t: Translator): string {
  switch (weather) {
    case "sun":
      return t("weatherSun");
    case "rain":
      return t("weatherRain");
    case "sand":
      return t("weatherSand");
    case "snow":
      return t("weatherSnow");
  }
}

export function formatBattleEventCaption(event: BattleEvent, t: Translator): string {
  switch (event.kind) {
    case "switched":
      return t("logSwitched", { trainer: event.trainerName, pokemon: event.pokemonName });
    case "ability_triggered":
      return t("logAbilityTriggered", {
        pokemon: event.pokemonName,
        ability: event.ability,
        detail: event.detail,
      });
    case "status_blocked":
      if (event.status === "sleep") {
        return t("logStatusBlockedSleep", { pokemon: event.pokemonName });
      }
      if (event.status === "freeze") {
        return t("logStatusBlockedFreeze", { pokemon: event.pokemonName });
      }
      return t("logStatusBlockedPar", { pokemon: event.pokemonName });
    case "status_cured":
      if (event.status === "sleep") {
        return t("logStatusCuredSleep", { pokemon: event.pokemonName });
      }
      return t("logStatusCuredFreeze", { pokemon: event.pokemonName });
    case "move_used":
      return t("logMoveUsed", { pokemon: event.pokemonName, move: event.moveName });
    case "missed":
      return t("logMissed", { pokemon: event.pokemonName, move: event.moveName });
    case "protected":
      return t("logProtected", { pokemon: event.pokemonName });
    case "immune":
      return t("logImmune", { target: event.targetName });
    case "damage": {
      const notes: string[] = [];
      if (event.hitCount && event.hitCount > 1) {
        notes.push(t("logHitsNote", { hits: event.hitCount }));
      }
      if (event.isCritical) notes.push(t("logCritNote"));
      if (event.typeMultiplier >= 2) notes.push(t("logSuperEffNote"));
      else if (event.typeMultiplier > 0 && event.typeMultiplier < 1) {
        notes.push(t("logNotVeryEffNote"));
      }
      if (event.sturdySaved) notes.push(t("logSturdyNote"));
      if (event.focusSashSaved) notes.push(t("logFocusSashNote"));
      return t("logDamage", {
        target: event.targetName,
        damage: event.damage,
        notes: notes.length > 0 ? ` (${notes.join(", ")})` : "",
      });
    }
    case "status_inflicted":
      return t("logStatusInflicted", {
        target: event.targetName,
        status: localizedStatusName(event.status, t),
      });
    case "stat_change": {
      const stat = localizedStatName(event.stat, t);
      if (event.stages >= 2) return t("logStatRoseSharply", { target: event.targetName, stat });
      if (event.stages > 0) return t("logStatRose", { target: event.targetName, stat });
      if (event.stages <= -2) return t("logStatFellSharply", { target: event.targetName, stat });
      return t("logStatFell", { target: event.targetName, stat });
    }
    case "heal":
      return t("logHeal", { pokemon: event.pokemonName, amount: event.amount });
    case "recoil":
      return t("logRecoil", { pokemon: event.pokemonName, damage: event.damage });
    case "status_damage":
      return t("logStatusDamage", {
        pokemon: event.pokemonName,
        damage: event.damage,
        status: localizedStatusName(event.status, t),
      });
    case "fainted":
      return t("logFainted", { pokemon: event.pokemonName });
    case "weather_changed":
      return t("logWeatherChanged", { weather: localizedWeatherName(event.weather, t) });
    case "weather_ended":
      return t("logWeatherEnded", { weather: localizedWeatherName(event.weather, t) });
    case "weather_damage":
      return t("logWeatherDamage", {
        pokemon: event.pokemonName,
        damage: event.damage,
        weather: localizedWeatherName(event.weather, t),
      });
    case "hazard_set":
      return event.hazard === "stealth-rock"
        ? t("logHazardStealthRock")
        : t("logHazardSpikes", { layers: event.layers ?? 1 });
    case "hazard_damage":
      return t("logHazardDamage", {
        pokemon: event.pokemonName,
        damage: event.damage,
        hazard: event.hazard === "stealth-rock" ? "Stealth Rock" : "Spikes",
      });
    case "hazard_cleared":
      return t("logHazardCleared", { pokemon: event.pokemonName });
    case "item_triggered":
      return t("logItemTriggered", {
        pokemon: event.pokemonName,
        item: getHeldItemName(event.item),
        detail: event.detail,
      });
    case "flinched":
      return t("logFlinched", { pokemon: event.pokemonName });
    case "confusion_inflicted":
      return t("logConfusionInflicted", { target: event.targetName });
    case "confusion_hit":
      return t("logConfusionHit", { pokemon: event.pokemonName, damage: event.damage });
    case "confusion_cured":
      return t("logConfusionCured", { pokemon: event.pokemonName });
  }
}

function hpPercent(currentHp: number, maxHp: number): number {
  if (maxHp <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((currentHp / maxHp) * 100)));
}

function snapshotTrainer(trainer: ArenaBattleTrainerDto): TrainerDisplayOverride {
  const faintedIndices: number[] = [];
  for (let i = 0; i < trainer.team.length; i++) {
    const member = trainer.team[i];
    if (member && member.currentHp <= 0) faintedIndices.push(i);
  }
  return {
    activeIndex: trainer.activeIndex,
    currentHp: trainer.pokemon.currentHp,
    maxHp: trainer.pokemon.maxHp,
    status: trainer.pokemon.status,
    faintedIndices,
  };
}

function cloneOverride(state: TrainerDisplayOverride): TrainerDisplayOverride {
  return {
    activeIndex: state.activeIndex,
    currentHp: state.currentHp,
    maxHp: state.maxHp,
    status: state.status,
    faintedIndices: [...state.faintedIndices],
  };
}

function resolveSides(
  battle: ArenaBattleDto,
  myTelegramId: string | null,
): { mine: ArenaBattleTrainerDto; rival: ArenaBattleTrainerDto } {
  if (myTelegramId && battle.trainerB.telegramId === myTelegramId) {
    return { mine: battle.trainerB, rival: battle.trainerA };
  }
  return { mine: battle.trainerA, rival: battle.trainerB };
}

function oppositeSide(side: BattleSide): BattleSide {
  return side === "mine" ? "rival" : "mine";
}

function lookupMemberHp(
  previousTrainer: ArenaBattleTrainerDto | null,
  nextTrainer: ArenaBattleTrainerDto,
  index: number,
): { currentHp: number; maxHp: number; status: StatusCondition | null } {
  const prevMon = previousTrainer?.team[index];
  if (prevMon) {
    return { currentHp: prevMon.currentHp, maxHp: prevMon.maxHp, status: prevMon.status };
  }
  const nextMon = nextTrainer.team[index] ?? nextTrainer.pokemon;
  return { currentHp: nextMon.currentHp, maxHp: nextMon.maxHp, status: nextMon.status };
}

/**
 * Extracts only battle events from `room.log` whose revision is strictly newer
 * than `afterRevision`, preventing stale `lastRoundEvents` from ever replaying
 * on non-resolution revisions (e.g. action lock-in, spectator join, or finish).
 */
export function extractUnplayedEvents(
  room: ArenaRoomDto,
  afterRevision: number,
): { events: BattleEvent[]; maxRevision: number } {
  const events: BattleEvent[] = [];
  let maxRevision = afterRevision;

  for (const entry of room.log) {
    if (entry.revision > afterRevision && entry.event) {
      events.push(entry.event);
      if (entry.revision > maxRevision) {
        maxRevision = entry.revision;
      }
    }
  }

  return { events, maxRevision };
}

/**
 * Compiles a batch of battle events into sequential choreographed beats so
 * the client animates moves, projectiles, hits, HP drain, and KOs step by step.
 */
export function buildPlaybackTimeline(
  previous: ArenaBattleDto | null,
  next: ArenaBattleDto,
  myTelegramId: string | null,
  t: Translator,
  eventsOverride?: BattleEvent[],
  initialOverrides?: { mine: TrainerDisplayOverride; rival: TrainerDisplayOverride },
): PlaybackStep[] {
  const events = eventsOverride ?? next.lastRoundEvents;
  if (events.length === 0) return [];

  const nextSides = resolveSides(next, myTelegramId);
  const prevSides =
    previous && previous.battleId === next.battleId ? resolveSides(previous, myTelegramId) : null;

  const mineState = initialOverrides
    ? cloneOverride(initialOverrides.mine)
    : snapshotTrainer(prevSides ? prevSides.mine : nextSides.mine);
  const rivalState = initialOverrides
    ? cloneOverride(initialOverrides.rival)
    : snapshotTrainer(prevSides ? prevSides.rival : nextSides.rival);
  const mineId = nextSides.mine.telegramId;

  const sideOf = (trainerId: string | number): BattleSide =>
    String(trainerId) === mineId ? "mine" : "rival";
  const stateOf = (side: BattleSide): TrainerDisplayOverride =>
    side === "mine" ? mineState : rivalState;

  const lastMoveType = new Map<BattleSide, PokemonType>();
  const steps: PlaybackStep[] = [];
  let stepId = 1;

  for (const event of events) {
    const mineBeforePct = hpPercent(mineState.currentHp, mineState.maxHp);
    const rivalBeforePct = hpPercent(rivalState.currentHp, rivalState.maxHp);
    const caption = formatBattleEventCaption(event, t);

    let vfx: StageVfxCue | null = null;
    let sfx: SoundCue | null = null;
    let haptic: HapticCue | null = null;
    let durationMs = 950;
    let shakeStage = false;

    switch (event.kind) {
      case "switched": {
        const side = sideOf(event.trainerId);
        const targetState = stateOf(side);
        const member = lookupMemberHp(
          prevSides ? (side === "mine" ? prevSides.mine : prevSides.rival) : null,
          side === "mine" ? nextSides.mine : nextSides.rival,
          event.activeIndex,
        );
        targetState.activeIndex = event.activeIndex;
        targetState.currentHp = member.currentHp;
        targetState.maxHp = member.maxHp;
        targetState.status = member.status;
        vfx = { kind: "switch", side };
        sfx = "switchBall";
        haptic = "light";
        durationMs = 1150;
        break;
      }

      case "ability_triggered": {
        const side = sideOf(event.trainerId);
        vfx = {
          kind: "ability",
          side,
          abilityName: event.ability,
          trainerName: event.pokemonName,
        };
        sfx = "statUp";
        durationMs = 1200;
        break;
      }

      case "move_used": {
        const side = sideOf(event.trainerId);
        lastMoveType.set(side, event.moveType);
        if (event.category === "physical") {
          vfx = {
            kind: "lunge",
            side,
            targetSide: oppositeSide(side),
            moveType: event.moveType,
          };
          sfx = "attackPhysical";
          durationMs = 950;
        } else if (event.category === "special") {
          vfx = {
            kind: "beam",
            side,
            targetSide: oppositeSide(side),
            moveType: event.moveType,
          };
          sfx = "attackSpecial";
          durationMs = 1050;
        } else {
          vfx = { kind: "aura", side, moveType: event.moveType };
          sfx = "attackStatus";
          durationMs = 950;
        }
        break;
      }

      case "damage": {
        const attackerSide = sideOf(event.attackerTrainerId);
        const targetSide = sideOf(event.targetTrainerId);
        const targetState = stateOf(targetSide);
        targetState.currentHp = event.remainingHp;
        targetState.maxHp = event.maxHp;

        const isSuper = event.typeMultiplier >= 2;
        const isResist = event.typeMultiplier > 0 && event.typeMultiplier < 1;
        const prefix = event.isCritical
          ? `${t("vfxCrit")} `
          : isSuper
            ? `${t("vfxSuper")} `
            : event.sturdySaved
              ? `${t("vfxSturdy")} `
              : "";
        const floatTone: FloatTone = event.isCritical ? "crit" : isSuper ? "super" : "damage";

        vfx = {
          kind: event.isCritical ? "crit" : "hit",
          side: targetSide,
          moveType: lastMoveType.get(attackerSide),
          floatText: `${prefix}-${event.damage}`,
          floatTone,
        };
        sfx = event.isCritical
          ? "hitCrit"
          : isSuper
            ? "hitSuper"
            : isResist
              ? "hitResist"
              : "hitNormal";
        haptic = event.isCritical ? "heavy" : isSuper ? "medium" : "light";
        shakeStage = event.isCritical || isSuper;
        durationMs = event.isCritical || isSuper ? 1350 : 1150;
        break;
      }

      case "protected": {
        const side = sideOf(event.trainerId);
        vfx = {
          kind: "protect",
          side,
          floatText: t("vfxProtected"),
          floatTone: "neutral",
        };
        sfx = "protect";
        durationMs = 1000;
        break;
      }

      case "missed": {
        const side = sideOf(event.trainerId);
        vfx = {
          kind: "miss",
          side: oppositeSide(side),
          floatText: t("vfxMiss"),
          floatTone: "neutral",
        };
        sfx = "miss";
        durationMs = 1000;
        break;
      }

      case "immune": {
        const side = sideOf(event.trainerId);
        vfx = {
          kind: "immune",
          side,
          floatText: t("vfxImmune"),
          floatTone: "neutral",
        };
        sfx = "miss";
        durationMs = 1000;
        break;
      }

      case "status_inflicted": {
        const side = sideOf(event.targetTrainerId);
        stateOf(side).status = event.status;
        vfx = { kind: "status", side, status: event.status };
        sfx = "statDown";
        durationMs = 1050;
        break;
      }

      case "status_blocked": {
        const side = sideOf(event.trainerId);
        vfx = { kind: "status", side, status: event.status };
        sfx = "miss";
        durationMs = 1000;
        break;
      }

      case "status_cured": {
        const side = sideOf(event.trainerId);
        stateOf(side).status = null;
        vfx = { kind: "heal", side };
        sfx = "heal";
        durationMs = 950;
        break;
      }

      case "stat_change": {
        const side = sideOf(event.targetTrainerId);
        const isUp = event.stages > 0;
        vfx = {
          kind: isUp ? "stat-up" : "stat-down",
          side,
          floatText: `${isUp ? "+" : ""}${event.stages} ${localizedStatName(event.stat, t)}`,
          floatTone: isUp ? "heal" : "damage",
        };
        sfx = isUp ? "statUp" : "statDown";
        durationMs = 1050;
        break;
      }

      case "heal": {
        const side = sideOf(event.trainerId);
        const targetState = stateOf(side);
        targetState.currentHp = event.remainingHp;
        targetState.maxHp = event.maxHp;
        vfx = {
          kind: "heal",
          side,
          floatText: `+${event.amount} HP`,
          floatTone: "heal",
        };
        sfx = "heal";
        durationMs = 1050;
        break;
      }

      case "recoil": {
        const side = sideOf(event.trainerId);
        const targetState = stateOf(side);
        targetState.currentHp = event.remainingHp;
        targetState.maxHp = event.maxHp;
        vfx = {
          kind: "hit",
          side,
          floatText: `-${event.damage}`,
          floatTone: "damage",
        };
        sfx = "hitNormal";
        durationMs = 1050;
        break;
      }

      case "status_damage": {
        const side = sideOf(event.trainerId);
        const targetState = stateOf(side);
        targetState.currentHp = event.remainingHp;
        targetState.maxHp = event.maxHp;
        vfx = {
          kind: "status",
          side,
          status: event.status,
          floatText: `-${event.damage}`,
          floatTone: "damage",
        };
        sfx = "hitResist";
        durationMs = 1050;
        break;
      }

      case "fainted": {
        const side = sideOf(event.trainerId);
        const targetState = stateOf(side);
        targetState.currentHp = 0;
        if (!targetState.faintedIndices.includes(targetState.activeIndex)) {
          targetState.faintedIndices.push(targetState.activeIndex);
        }
        vfx = { kind: "faint", side };
        sfx = "faint";
        haptic = "warning";
        durationMs = 1350;
        break;
      }

      case "weather_changed": {
        const typeMap: Record<WeatherType, PokemonType> = {
          sun: "fire",
          rain: "water",
          sand: "rock",
          snow: "ice",
        };
        vfx = { kind: "aura", side: "mine", moveType: typeMap[event.weather] };
        sfx = "statUp";
        durationMs = 1050;
        break;
      }

      case "weather_ended": {
        vfx = null;
        sfx = "tap";
        durationMs = 850;
        break;
      }

      case "weather_damage": {
        const side = sideOf(event.trainerId);
        const targetState = stateOf(side);
        targetState.currentHp = event.remainingHp;
        targetState.maxHp = event.maxHp;
        vfx = {
          kind: "hit",
          side,
          moveType: "rock",
          floatText: `-${event.damage}`,
          floatTone: "damage",
        };
        sfx = "hitResist";
        durationMs = 1000;
        break;
      }

      case "hazard_set": {
        const side = sideOf(event.targetTrainerId);
        vfx = {
          kind: "aura",
          side,
          moveType: event.hazard === "stealth-rock" ? "rock" : "ground",
        };
        sfx = "statDown";
        durationMs = 980;
        break;
      }

      case "hazard_damage": {
        const side = sideOf(event.trainerId);
        const targetState = stateOf(side);
        targetState.currentHp = event.remainingHp;
        targetState.maxHp = event.maxHp;
        vfx = {
          kind: "hit",
          side,
          moveType: event.hazard === "stealth-rock" ? "rock" : "ground",
          floatText: `-${event.damage}`,
          floatTone: "damage",
        };
        sfx = "hitNormal";
        durationMs = 1050;
        break;
      }

      case "hazard_cleared": {
        const side = sideOf(event.trainerId);
        vfx = { kind: "heal", side };
        sfx = "statUp";
        durationMs = 950;
        break;
      }

      case "item_triggered": {
        const side = sideOf(event.trainerId);
        vfx = {
          kind: "ability",
          side,
          abilityName: getHeldItemName(event.item),
          trainerName: event.pokemonName,
        };
        sfx = "tap";
        durationMs = 1000;
        break;
      }

      case "flinched": {
        const side = sideOf(event.trainerId);
        vfx = { kind: "miss", side };
        sfx = "miss";
        durationMs = 950;
        break;
      }

      case "confusion_inflicted": {
        const side = sideOf(event.targetTrainerId);
        vfx = { kind: "aura", side, moveType: "psychic" };
        sfx = "statDown";
        durationMs = 1000;
        break;
      }

      case "confusion_hit": {
        const side = sideOf(event.trainerId);
        const targetState = stateOf(side);
        targetState.currentHp = event.remainingHp;
        targetState.maxHp = event.maxHp;
        vfx = {
          kind: "hit",
          side,
          moveType: "psychic",
          floatText: `-${event.damage}`,
          floatTone: "damage",
        };
        sfx = "hitNormal";
        durationMs = 1050;
        break;
      }

      case "confusion_cured": {
        const side = sideOf(event.trainerId);
        vfx = { kind: "heal", side };
        sfx = "heal";
        durationMs = 900;
        break;
      }
    }

    steps.push({
      id: stepId++,
      caption,
      durationMs,
      vfx,
      sfx,
      haptic,
      shakeStage,
      mine: cloneOverride(mineState),
      rival: cloneOverride(rivalState),
      minePrevHpPct: mineBeforePct,
      rivalPrevHpPct: rivalBeforePct,
    });
  }

  return steps;
}
