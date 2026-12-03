import {
  checkContactAbility,
  checkDefenseAbility,
  checkSwitchInAbility,
  getAttackAbilityMultiplier,
  hasSturdySurvival,
  normalizeAbility,
} from "./abilities.js";
import {
  getHeldItemDamageMultiplier,
  getHeldItemName,
  getHeldItemSpeedMultiplier,
  hasFocusSashSurvival,
  isChoiceItem,
} from "./heldItems.js";
import { createStruggleMove } from "./moveCatalog.js";
import { getTypeEffectiveness } from "./typeEffectiveness.js";
import type {
  BattleAction,
  BattleEvent,
  BattleFormat,
  BattleMove,
  BattlePokemonStats,
  BattleState,
  BattleWeather,
  RoundResolution,
  SideHazards,
  StatStageKey,
  StatStages,
  StatusCondition,
  TrainerBattleProfile,
  WeatherType,
} from "./types.js";

const MIN_STAGE = -6;
const MAX_STAGE = 6;
const BASE_CRIT_CHANCE = 0.0625;
const HIGH_CRIT_CHANCE = 0.125;
const PARALYSIS_IMMOBILIZE_CHANCE = 0.25;
const FREEZE_THAW_CHANCE = 0.2;
const CONFUSION_SELF_HIT_CHANCE = 1 / 3;
const DEFAULT_WEATHER_TURNS = 5;
const MAX_SPIKES_LAYERS = 3;

interface MutableBattleField {
  weather: BattleWeather | null;
  hazards: {
    trainerA: SideHazards;
    trainerB: SideHazards;
  };
  trainerAId: string | number;
}

function createEmptyHazards(): SideHazards {
  return { stealthRock: false, spikes: 0 };
}

function cloneHazards(hazards: BattleState["hazards"]): {
  trainerA: SideHazards;
  trainerB: SideHazards;
} {
  return {
    trainerA: hazards?.trainerA ? { ...hazards.trainerA } : createEmptyHazards(),
    trainerB: hazards?.trainerB ? { ...hazards.trainerB } : createEmptyHazards(),
  };
}

function sideHazardsFor(field: MutableBattleField, trainer: TrainerBattleProfile): SideHazards {
  return String(trainer.id) === String(field.trainerAId)
    ? field.hazards.trainerA
    : field.hazards.trainerB;
}

function rollMultiHitCount(min: number, max: number, rng: () => number): number {
  if (min >= max) return min;
  if (min === 2 && max === 5) {
    const r = rng();
    if (r < 0.35) return 2;
    if (r < 0.7) return 3;
    if (r < 0.85) return 4;
    return 5;
  }
  return min + Math.floor(rng() * (max - min + 1));
}

function isGrounded(pokemon: BattlePokemonStats): boolean {
  const types = pokemon.types.map((t) => t.toLowerCase());
  if (types.includes("flying")) return false;
  if (normalizeAbility(pokemon.ability) === "levitate") return false;
  return true;
}

function weatherDamageMultiplier(weather: WeatherType | null, moveType: string): number {
  const lowered = moveType.toLowerCase();
  if (weather === "sun") {
    if (lowered === "fire") return 1.5;
    if (lowered === "water") return 0.5;
  }
  if (weather === "rain") {
    if (lowered === "water") return 1.5;
    if (lowered === "fire") return 0.5;
  }
  return 1.0;
}

export function createEmptyStages(): StatStages {
  return {
    attack: 0,
    defense: 0,
    specialAttack: 0,
    specialDefense: 0,
    speed: 0,
  };
}

export function getStatStageMultiplier(stage: number): number {
  const clamped = Math.max(MIN_STAGE, Math.min(MAX_STAGE, Math.trunc(stage)));
  return clamped >= 0 ? (2 + clamped) / 2 : 2 / (2 - clamped);
}

export function getEffectiveStat(base: number, stage: number): number {
  return Math.max(1, Math.floor(base * getStatStageMultiplier(stage)));
}

export function getEffectiveSpeed(pokemon: BattlePokemonStats): number {
  const staged = getEffectiveStat(pokemon.speed, pokemon.stages.speed);
  const itemBoosted = Math.max(1, Math.floor(staged * getHeldItemSpeedMultiplier(pokemon)));
  return pokemon.status === "paralysis" ? Math.max(1, Math.floor(itemBoosted * 0.5)) : itemBoosted;
}

export function canInflictStatus(target: BattlePokemonStats, status: StatusCondition): boolean {
  if (target.currentHp <= 0 || target.status !== null) return false;
  const types = target.types.map((t) => t.toLowerCase());
  if (status === "burn" && types.includes("fire")) return false;
  if (status === "paralysis" && types.includes("electric")) return false;
  if (status === "poison" && (types.includes("poison") || types.includes("steel"))) return false;
  if (status === "freeze" && types.includes("ice")) return false;
  return true;
}

function cloneMove(move: BattleMove): BattleMove {
  return {
    ...move,
    ...(move.effect
      ? {
          effect: {
            ...move.effect,
            ...(move.effect.inflictStatus
              ? { inflictStatus: { ...move.effect.inflictStatus } }
              : {}),
            ...(move.effect.statChanges
              ? { statChanges: move.effect.statChanges.map((c) => ({ ...c })) }
              : {}),
          },
        }
      : {}),
  };
}

function clonePokemon(pokemon: BattlePokemonStats): BattlePokemonStats {
  return {
    ...pokemon,
    types: [...pokemon.types],
    moves: pokemon.moves.map(cloneMove),
    stages: { ...pokemon.stages },
  };
}

function cloneTrainer(trainer: TrainerBattleProfile): TrainerBattleProfile {
  return {
    ...trainer,
    team: trainer.team.map(clonePokemon),
  };
}

function applyStageChange(target: BattlePokemonStats, stat: StatStageKey, delta: number): number {
  const before = target.stages[stat];
  const after = Math.max(MIN_STAGE, Math.min(MAX_STAGE, before + delta));
  target.stages[stat] = after;
  return after - before;
}

function hasAlivePokemon(trainer: TrainerBattleProfile): boolean {
  return trainer.team.some((mon) => mon.currentHp > 0);
}

function getSelectedMove(
  pokemon: BattlePokemonStats,
  moveIndex: number,
): {
  move: BattleMove;
  isStruggle: boolean;
} {
  if (isChoiceItem(pokemon.heldItem) && !pokemon.heldItemConsumed && pokemon.lockedMoveId) {
    const locked = pokemon.moves.find((m) => m.id === pokemon.lockedMoveId && m.pp > 0);
    if (locked) {
      return { move: locked, isStruggle: false };
    }
    return { move: createStruggleMove(), isStruggle: true };
  }

  const hasAnyPp = pokemon.moves.some((m) => m.pp > 0);
  if (!hasAnyPp) {
    return { move: createStruggleMove(), isStruggle: true };
  }
  const chosen = pokemon.moves[moveIndex];
  if (!chosen || chosen.pp <= 0) {
    const fallback = pokemon.moves.find((m) => m.pp > 0);
    return fallback
      ? { move: fallback, isStruggle: false }
      : { move: createStruggleMove(), isStruggle: true };
  }
  return { move: chosen, isStruggle: false };
}

function actionPriority(trainer: TrainerBattleProfile, action: BattleAction): number {
  if (action.type === "switch") return 6;
  const active = BattleEngine.getActivePokemon(trainer);
  const { move } = getSelectedMove(active, action.moveIndex);
  return move.priority;
}

function formatEventMessage(event: BattleEvent): string {
  switch (event.kind) {
    case "switched":
      return `${event.trainerName} sent out ${event.pokemonName}!`;
    case "ability_triggered":
      return `${event.pokemonName}'s ${event.ability} ${event.detail}!`;
    case "status_blocked":
      if (event.status === "sleep") return `${event.pokemonName} is fast asleep!`;
      if (event.status === "freeze") return `${event.pokemonName} is frozen solid!`;
      return `${event.pokemonName} is paralyzed and can't move!`;
    case "status_cured":
      if (event.status === "sleep") return `${event.pokemonName} woke up!`;
      return `${event.pokemonName} thawed out!`;
    case "move_used":
      return `${event.pokemonName} used ${event.moveName}!`;
    case "missed":
      return `${event.pokemonName}'s ${event.moveName} missed!`;
    case "protected":
      return `${event.pokemonName} protected itself!`;
    case "immune":
      return `It doesn't affect ${event.targetName}...`;
    case "damage": {
      const notes: string[] = [];
      if (event.hitCount && event.hitCount > 1) notes.push(`${event.hitCount} hits`);
      if (event.isCritical) notes.push("critical hit");
      if (event.typeMultiplier >= 2) notes.push("super effective");
      else if (event.typeMultiplier > 0 && event.typeMultiplier < 1) {
        notes.push("not very effective");
      }
      if (event.sturdySaved) notes.push("endured with Sturdy");
      if (event.focusSashSaved) notes.push("hung on with Focus Sash");
      const suffix = notes.length > 0 ? ` (${notes.join(", ")})` : "";
      return `${event.targetName} took ${event.damage} damage${suffix}.`;
    }
    case "status_inflicted":
      return `${event.targetName} was afflicted with ${event.status}!`;
    case "stat_change": {
      const dir = event.stages > 0 ? "rose" : "fell";
      const amount = Math.abs(event.stages) >= 2 ? " sharply" : "";
      return `${event.targetName}'s ${event.stat}${amount} ${dir}!`;
    }
    case "heal":
      return `${event.pokemonName} restored ${event.amount} HP!`;
    case "recoil":
      return `${event.pokemonName} took ${event.damage} recoil damage!`;
    case "status_damage":
      return `${event.pokemonName} took ${event.damage} damage from ${event.status}!`;
    case "fainted":
      return `${event.pokemonName} fainted!`;
    case "weather_changed":
      return `The weather changed to ${event.weather}!`;
    case "weather_ended":
      return `The ${event.weather} subsided.`;
    case "weather_damage":
      return `${event.pokemonName} is buffeted by the ${event.weather} (${event.damage} damage)!`;
    case "hazard_set":
      return event.hazard === "stealth-rock"
        ? "Pointed stones float around the opposing team!"
        : `Spikes were scattered around the opposing team (layer ${event.layers ?? 1})!`;
    case "hazard_damage":
      return `${event.pokemonName} took ${event.damage} damage from ${event.hazard === "stealth-rock" ? "Stealth Rock" : "Spikes"}!`;
    case "hazard_cleared":
      return `${event.pokemonName} blew away the entry hazards!`;
    case "item_triggered":
      return `${event.pokemonName}'s ${getHeldItemName(event.item)} ${event.detail}!`;
    case "flinched":
      return `${event.pokemonName} flinched and couldn't move!`;
    case "confusion_inflicted":
      return `${event.targetName} became confused!`;
    case "confusion_hit":
      return `${event.pokemonName} hurt itself in its confusion (${event.damage} damage)!`;
    case "confusion_cured":
      return `${event.pokemonName} snapped out of confusion!`;
  }
}

export class BattleEngine {
  public static getActivePokemon(trainer: TrainerBattleProfile): BattlePokemonStats {
    const mon = trainer.team[trainer.activeIndex] ?? trainer.team[0];
    if (!mon) {
      throw new Error(`Trainer ${trainer.name} has an empty battle team`);
    }
    return mon;
  }

  public static getAvailableSwitchIndices(trainer: TrainerBattleProfile): number[] {
    const indices: number[] = [];
    trainer.team.forEach((mon, idx) => {
      if (idx !== trainer.activeIndex && mon.currentHp > 0) {
        indices.push(idx);
      }
    });
    return indices;
  }

  public static getDefaultAction(trainer: TrainerBattleProfile): BattleAction {
    const active = BattleEngine.getActivePokemon(trainer);
    const validMoveIdx = active.moves.findIndex((m) => m.pp > 0);
    return { type: "move", moveIndex: validMoveIdx >= 0 ? validMoveIdx : 0 };
  }

  /**
   * Initializes a new Singles BattleState (1 active vs 1 active, 3v3 or 6v6 team)
   * and fires switch-in abilities in speed order.
   */
  public static initBattle(
    battleId: string,
    trainerAInput: TrainerBattleProfile,
    trainerBInput: TrainerBattleProfile,
    format: BattleFormat = "3v3",
    rng: () => number = Math.random,
  ): BattleState {
    if (trainerAInput.team.length === 0 || trainerBInput.team.length === 0) {
      throw new Error("Both trainers must have at least one Pokemon in their team");
    }

    const prepareTeam = (team: BattlePokemonStats[]): BattlePokemonStats[] =>
      team.map((mon) => ({
        ...clonePokemon(mon),
        currentHp: mon.maxHp,
        status: null,
        sleepTurns: 0,
        stages: createEmptyStages(),
        isProtected: false,
        protectStreak: 0,
        heldItemConsumed: false,
        lockedMoveId: null,
        confusionTurns: 0,
        flinched: false,
      }));

    const trainerA: TrainerBattleProfile = {
      ...trainerAInput,
      team: prepareTeam(trainerAInput.team),
      activeIndex: Math.max(0, Math.min(trainerAInput.activeIndex, trainerAInput.team.length - 1)),
    };
    const trainerB: TrainerBattleProfile = {
      ...trainerBInput,
      team: prepareTeam(trainerBInput.team),
      activeIndex: Math.max(0, Math.min(trainerBInput.activeIndex, trainerBInput.team.length - 1)),
    };

    const field: MutableBattleField = {
      weather: null,
      hazards: {
        trainerA: createEmptyHazards(),
        trainerB: createEmptyHazards(),
      },
      trainerAId: trainerA.id,
    };

    const events: BattleEvent[] = [];
    const speedA = getEffectiveSpeed(BattleEngine.getActivePokemon(trainerA));
    const speedB = getEffectiveSpeed(BattleEngine.getActivePokemon(trainerB));
    const aFirst = speedA > speedB ? true : speedB > speedA ? false : rng() < 0.5;

    const pairs: Array<[TrainerBattleProfile, TrainerBattleProfile]> = aFirst
      ? [
          [trainerA, trainerB],
          [trainerB, trainerA],
        ]
      : [
          [trainerB, trainerA],
          [trainerA, trainerB],
        ];

    for (const [incomingTrainer, oppTrainer] of pairs) {
      BattleEngine.triggerSwitchInAbility(incomingTrainer, oppTrainer, field, events);
    }

    const logMessages = events.map(formatEventMessage);

    return {
      battleId,
      format,
      trainerA,
      trainerB,
      turnCount: 1,
      pendingSwitches: [],
      isFinished: false,
      weather: field.weather,
      hazards: field.hazards,
      lastRoundEvents: events,
      ...(logMessages.length > 0 ? { lastTurnLog: logMessages.at(-1) } : {}),
    };
  }

  /**
   * Resolves a simultaneous round where both trainers submit their chosen move or switch.
   */
  public static resolveRound(
    state: BattleState,
    actionA: BattleAction,
    actionB: BattleAction,
    rng: () => number = Math.random,
  ): RoundResolution {
    if (state.isFinished) {
      throw new Error("Battle is already finished");
    }
    if (state.pendingSwitches.length > 0) {
      throw new Error("Forced switches must be resolved before the next round");
    }

    const trainerA = cloneTrainer(state.trainerA);
    const trainerB = cloneTrainer(state.trainerB);
    const field: MutableBattleField = {
      weather: state.weather ? { ...state.weather } : null,
      hazards: cloneHazards(state.hazards),
      trainerAId: trainerA.id,
    };
    const events: BattleEvent[] = [];

    // Clear per-turn Protect shield & flinch flags before the round begins.
    const activeA = BattleEngine.getActivePokemon(trainerA);
    const activeB = BattleEngine.getActivePokemon(trainerB);
    activeA.isProtected = false;
    activeB.isProtected = false;
    activeA.flinched = false;
    activeB.flinched = false;

    const isProtectAction = (t: TrainerBattleProfile, a: BattleAction): boolean => {
      if (a.type !== "move") return false;
      const { move } = getSelectedMove(BattleEngine.getActivePokemon(t), a.moveIndex);
      return Boolean(move.effect?.protect);
    };
    if (!isProtectAction(trainerA, actionA)) activeA.protectStreak = 0;
    if (!isProtectAction(trainerB, actionB)) activeB.protectStreak = 0;

    // Order actions: Switch > Priority > Effective Speed > rng tie-break.
    const prioA = actionPriority(trainerA, actionA);
    const prioB = actionPriority(trainerB, actionB);
    let aFirst: boolean;
    if (prioA !== prioB) {
      aFirst = prioA > prioB;
    } else {
      const speedA = getEffectiveSpeed(activeA);
      const speedB = getEffectiveSpeed(activeB);
      aFirst = speedA !== speedB ? speedA > speedB : rng() < 0.5;
    }

    const ordered: Array<{
      actor: TrainerBattleProfile;
      opponent: TrainerBattleProfile;
      action: BattleAction;
    }> = aFirst
      ? [
          { actor: trainerA, opponent: trainerB, action: actionA },
          { actor: trainerB, opponent: trainerA, action: actionB },
        ]
      : [
          { actor: trainerB, opponent: trainerA, action: actionB },
          { actor: trainerA, opponent: trainerB, action: actionA },
        ];

    for (const step of ordered) {
      if (!hasAlivePokemon(trainerA) || !hasAlivePokemon(trainerB)) break;
      const actorMon = BattleEngine.getActivePokemon(step.actor);
      if (actorMon.currentHp <= 0) continue;

      if (step.action.type === "switch") {
        BattleEngine.performSwitch(
          step.actor,
          step.opponent,
          step.action.targetIndex,
          field,
          events,
        );
      } else {
        BattleEngine.performMove(
          step.actor,
          step.opponent,
          step.action.moveIndex,
          field,
          rng,
          events,
        );
      }
    }

    // End-of-turn residual effects (weather chip + decay, Leftovers, burn/poison) in speed order.
    if (hasAlivePokemon(trainerA) && hasAlivePokemon(trainerB)) {
      const endA = BattleEngine.getActivePokemon(trainerA);
      const endB = BattleEngine.getActivePokemon(trainerB);
      const endOrder: TrainerBattleProfile[] =
        getEffectiveSpeed(endA) >= getEffectiveSpeed(endB)
          ? [trainerA, trainerB]
          : [trainerB, trainerA];

      // 1. Weather tick & Sandstorm chip
      if (field.weather) {
        if (field.weather.type === "sand") {
          for (const trainer of endOrder) {
            const mon = BattleEngine.getActivePokemon(trainer);
            if (mon.currentHp <= 0) continue;
            const types = mon.types.map((t) => t.toLowerCase());
            if (types.includes("rock") || types.includes("ground") || types.includes("steel")) {
              continue;
            }
            const chip = Math.max(1, Math.floor(mon.maxHp / 16));
            mon.currentHp = Math.max(0, mon.currentHp - chip);
            events.push({
              kind: "weather_damage",
              trainerId: trainer.id,
              pokemonName: mon.name,
              weather: "sand",
              damage: chip,
              remainingHp: mon.currentHp,
              maxHp: mon.maxHp,
            });
            if (mon.currentHp <= 0) {
              events.push({ kind: "fainted", trainerId: trainer.id, pokemonName: mon.name });
            }
          }
        }
        field.weather.turnsLeft -= 1;
        if (field.weather.turnsLeft <= 0) {
          const endedType = field.weather.type;
          field.weather = null;
          events.push({ kind: "weather_ended", weather: endedType });
        }
      }

      // 2. Leftovers end-of-turn healing
      if (hasAlivePokemon(trainerA) && hasAlivePokemon(trainerB)) {
        for (const trainer of endOrder) {
          const mon = BattleEngine.getActivePokemon(trainer);
          if (
            mon.currentHp > 0 &&
            mon.currentHp < mon.maxHp &&
            !mon.heldItemConsumed &&
            mon.heldItem === "leftovers"
          ) {
            const heal = Math.max(1, Math.floor(mon.maxHp / 16));
            const before = mon.currentHp;
            mon.currentHp = Math.min(mon.maxHp, mon.currentHp + heal);
            const actual = mon.currentHp - before;
            if (actual > 0) {
              events.push({
                kind: "item_triggered",
                trainerId: trainer.id,
                pokemonName: mon.name,
                item: "leftovers",
                detail: "restored a little HP",
              });
              events.push({
                kind: "heal",
                trainerId: trainer.id,
                pokemonName: mon.name,
                amount: actual,
                remainingHp: mon.currentHp,
                maxHp: mon.maxHp,
              });
            }
          }
        }
      }

      // 3. Burn & poison chip
      if (hasAlivePokemon(trainerA) && hasAlivePokemon(trainerB)) {
        for (const trainer of endOrder) {
          const mon = BattleEngine.getActivePokemon(trainer);
          if (mon.currentHp <= 0) continue;
          if (mon.status === "burn" || mon.status === "poison") {
            const divisor = mon.status === "burn" ? 16 : 8;
            const chip = Math.max(1, Math.floor(mon.maxHp / divisor));
            mon.currentHp = Math.max(0, mon.currentHp - chip);
            events.push({
              kind: "status_damage",
              trainerId: trainer.id,
              pokemonName: mon.name,
              status: mon.status,
              damage: chip,
              remainingHp: mon.currentHp,
              maxHp: mon.maxHp,
            });
            if (mon.currentHp <= 0) {
              events.push({ kind: "fainted", trainerId: trainer.id, pokemonName: mon.name });
            }
          }
        }
      }
    }

    return BattleEngine.finalizeResolution(state, trainerA, trainerB, field, events, true);
  }

  /**
   * Resolves mandatory switches for trainers whose active Pokemon fainted.
   */
  public static resolveForcedSwitches(
    state: BattleState,
    switches: Array<{ trainerId: string | number; targetIndex: number }>,
    rng: () => number = Math.random,
  ): RoundResolution {
    if (state.isFinished) {
      throw new Error("Battle is already finished");
    }

    const trainerA = cloneTrainer(state.trainerA);
    const trainerB = cloneTrainer(state.trainerB);
    const field: MutableBattleField = {
      weather: state.weather ? { ...state.weather } : null,
      hazards: cloneHazards(state.hazards),
      trainerAId: trainerA.id,
    };
    const events: BattleEvent[] = [];

    const incomingOrder: Array<{
      actor: TrainerBattleProfile;
      opponent: TrainerBattleProfile;
      targetIndex: number;
    }> = [];

    for (const sw of switches) {
      const isA = String(sw.trainerId) === String(trainerA.id);
      const actor = isA ? trainerA : trainerB;
      const opponent = isA ? trainerB : trainerA;
      const target = actor.team[sw.targetIndex];
      if (!target || target.currentHp <= 0 || sw.targetIndex === actor.activeIndex) {
        throw new Error(`Invalid switch target index ${sw.targetIndex} for ${actor.name}`);
      }
      incomingOrder.push({ actor, opponent, targetIndex: sw.targetIndex });
    }

    // Perform the switches first and apply entry hazards to each incoming Pokemon.
    for (const item of incomingOrder) {
      const outgoing = BattleEngine.getActivePokemon(item.actor);
      outgoing.stages = createEmptyStages();
      outgoing.isProtected = false;
      outgoing.protectStreak = 0;
      outgoing.lockedMoveId = null;
      outgoing.confusionTurns = 0;
      outgoing.flinched = false;
      item.actor.activeIndex = item.targetIndex;
      const incoming = BattleEngine.getActivePokemon(item.actor);
      events.push({
        kind: "switched",
        trainerId: item.actor.id,
        trainerName: item.actor.name,
        pokemonName: incoming.name,
        activeIndex: item.targetIndex,
      });
      BattleEngine.applyEntryHazards(item.actor, field, events);
    }

    // Fire switch-in abilities in speed order.
    incomingOrder.sort((a, b) => {
      const sA = getEffectiveSpeed(BattleEngine.getActivePokemon(a.actor));
      const sB = getEffectiveSpeed(BattleEngine.getActivePokemon(b.actor));
      if (sA !== sB) return sB - sA;
      return rng() < 0.5 ? -1 : 1;
    });
    for (const item of incomingOrder) {
      BattleEngine.triggerSwitchInAbility(item.actor, item.opponent, field, events);
    }

    return BattleEngine.finalizeResolution(state, trainerA, trainerB, field, events, false);
  }

  private static finalizeResolution(
    prevState: BattleState,
    trainerA: TrainerBattleProfile,
    trainerB: TrainerBattleProfile,
    field: MutableBattleField,
    events: BattleEvent[],
    incrementTurn: boolean,
  ): RoundResolution {
    const aliveA = hasAlivePokemon(trainerA);
    const aliveB = hasAlivePokemon(trainerB);

    let isFinished = false;
    let winnerTrainerId: string | number | undefined;
    if (!aliveA && !aliveB) {
      isFinished = true;
      winnerTrainerId = undefined;
    } else if (!aliveA) {
      isFinished = true;
      winnerTrainerId = trainerB.id;
    } else if (!aliveB) {
      isFinished = true;
      winnerTrainerId = trainerA.id;
    }

    const pendingSwitches: Array<string | number> = [];
    if (!isFinished) {
      if (BattleEngine.getActivePokemon(trainerA).currentHp <= 0) {
        pendingSwitches.push(trainerA.id);
      }
      if (BattleEngine.getActivePokemon(trainerB).currentHp <= 0) {
        pendingSwitches.push(trainerB.id);
      }
    }

    const logMessages = events.map(formatEventMessage);
    const nextState: BattleState = {
      ...prevState,
      trainerA,
      trainerB,
      turnCount: incrementTurn ? prevState.turnCount + 1 : prevState.turnCount,
      pendingSwitches,
      isFinished,
      winnerTrainerId,
      weather: field.weather,
      hazards: field.hazards,
      lastRoundEvents: events,
      lastTurnLog: logMessages.at(-1) ?? prevState.lastTurnLog,
    };

    return { state: nextState, events, logMessages };
  }

  private static performSwitch(
    actor: TrainerBattleProfile,
    opponent: TrainerBattleProfile,
    targetIndex: number,
    field: MutableBattleField,
    events: BattleEvent[],
  ): void {
    const target = actor.team[targetIndex];
    if (!target || target.currentHp <= 0 || targetIndex === actor.activeIndex) {
      throw new Error(`Invalid switch target index ${targetIndex} for ${actor.name}`);
    }

    const outgoing = BattleEngine.getActivePokemon(actor);
    outgoing.stages = createEmptyStages();
    outgoing.isProtected = false;
    outgoing.protectStreak = 0;
    outgoing.lockedMoveId = null;
    outgoing.confusionTurns = 0;
    outgoing.flinched = false;

    actor.activeIndex = targetIndex;
    const incoming = BattleEngine.getActivePokemon(actor);
    events.push({
      kind: "switched",
      trainerId: actor.id,
      trainerName: actor.name,
      pokemonName: incoming.name,
      activeIndex: targetIndex,
    });

    BattleEngine.applyEntryHazards(actor, field, events);

    if (incoming.currentHp > 0 && BattleEngine.getActivePokemon(opponent).currentHp > 0) {
      BattleEngine.triggerSwitchInAbility(actor, opponent, field, events);
    }
  }

  private static applyEntryHazards(
    incomingTrainer: TrainerBattleProfile,
    field: MutableBattleField,
    events: BattleEvent[],
  ): void {
    const incoming = BattleEngine.getActivePokemon(incomingTrainer);
    if (incoming.currentHp <= 0) return;

    const sideHazards = sideHazardsFor(field, incomingTrainer);
    if (sideHazards.stealthRock) {
      const mult = getTypeEffectiveness("rock", incoming.types);
      const damage = Math.max(1, Math.floor((incoming.maxHp / 8) * mult));
      incoming.currentHp = Math.max(0, incoming.currentHp - damage);
      events.push({
        kind: "hazard_damage",
        trainerId: incomingTrainer.id,
        pokemonName: incoming.name,
        hazard: "stealth-rock",
        damage,
        remainingHp: incoming.currentHp,
        maxHp: incoming.maxHp,
      });
      if (incoming.currentHp <= 0) {
        events.push({ kind: "fainted", trainerId: incomingTrainer.id, pokemonName: incoming.name });
        return;
      }
    }

    if (sideHazards.spikes > 0 && isGrounded(incoming)) {
      const divisor = sideHazards.spikes === 1 ? 8 : sideHazards.spikes === 2 ? 6 : 4;
      const damage = Math.max(1, Math.floor(incoming.maxHp / divisor));
      incoming.currentHp = Math.max(0, incoming.currentHp - damage);
      events.push({
        kind: "hazard_damage",
        trainerId: incomingTrainer.id,
        pokemonName: incoming.name,
        hazard: "spikes",
        damage,
        remainingHp: incoming.currentHp,
        maxHp: incoming.maxHp,
      });
      if (incoming.currentHp <= 0) {
        events.push({ kind: "fainted", trainerId: incomingTrainer.id, pokemonName: incoming.name });
      }
    }
  }

  private static triggerSwitchInAbility(
    incomingTrainer: TrainerBattleProfile,
    opponentTrainer: TrainerBattleProfile,
    field: MutableBattleField,
    events: BattleEvent[],
  ): void {
    const incoming = BattleEngine.getActivePokemon(incomingTrainer);
    const opponent = BattleEngine.getActivePokemon(opponentTrainer);
    if (incoming.currentHp <= 0 || opponent.currentHp <= 0) return;

    const abilityRes = checkSwitchInAbility(incoming);
    if (!abilityRes) return;

    if (abilityRes.opponentStatChange) {
      const applied = applyStageChange(
        opponent,
        abilityRes.opponentStatChange.stat,
        abilityRes.opponentStatChange.stages,
      );
      if (applied !== 0) {
        events.push({
          kind: "ability_triggered",
          trainerId: incomingTrainer.id,
          pokemonName: incoming.name,
          ability: abilityRes.ability,
          detail: abilityRes.detail ?? "",
        });
        events.push({
          kind: "stat_change",
          targetTrainerId: opponentTrainer.id,
          targetName: opponent.name,
          stat: abilityRes.opponentStatChange.stat,
          stages: applied,
        });
      }
    }

    if (abilityRes.setWeather && field.weather?.type !== abilityRes.setWeather) {
      field.weather = { type: abilityRes.setWeather, turnsLeft: DEFAULT_WEATHER_TURNS };
      events.push({
        kind: "ability_triggered",
        trainerId: incomingTrainer.id,
        pokemonName: incoming.name,
        ability: abilityRes.ability,
        detail: abilityRes.detail ?? "",
      });
      events.push({
        kind: "weather_changed",
        weather: abilityRes.setWeather,
        turns: DEFAULT_WEATHER_TURNS,
        sourceName: incoming.name,
      });
    }
  }

  private static performMove(
    actorTrainer: TrainerBattleProfile,
    defenderTrainer: TrainerBattleProfile,
    moveIndex: number,
    field: MutableBattleField,
    rng: () => number,
    events: BattleEvent[],
  ): void {
    const attacker = BattleEngine.getActivePokemon(actorTrainer);
    const defender = BattleEngine.getActivePokemon(defenderTrainer);

    // 0. Flinch check (blocks slower Pokemon after a flinching hit earlier this turn).
    if (attacker.flinched) {
      attacker.flinched = false;
      events.push({
        kind: "flinched",
        trainerId: actorTrainer.id,
        pokemonName: attacker.name,
      });
      return;
    }

    // 1. Pre-action status checks (sleep, freeze, paralysis).
    if (attacker.status === "sleep") {
      attacker.sleepTurns = Math.max(0, attacker.sleepTurns - 1);
      if (attacker.sleepTurns > 0) {
        events.push({
          kind: "status_blocked",
          trainerId: actorTrainer.id,
          pokemonName: attacker.name,
          status: "sleep",
        });
        return;
      }
      attacker.status = null;
      events.push({
        kind: "status_cured",
        trainerId: actorTrainer.id,
        pokemonName: attacker.name,
        status: "sleep",
      });
    } else if (attacker.status === "freeze") {
      if (rng() >= FREEZE_THAW_CHANCE) {
        events.push({
          kind: "status_blocked",
          trainerId: actorTrainer.id,
          pokemonName: attacker.name,
          status: "freeze",
        });
        return;
      }
      attacker.status = null;
      events.push({
        kind: "status_cured",
        trainerId: actorTrainer.id,
        pokemonName: attacker.name,
        status: "freeze",
      });
    } else if (attacker.status === "paralysis" && rng() < PARALYSIS_IMMOBILIZE_CHANCE) {
      events.push({
        kind: "status_blocked",
        trainerId: actorTrainer.id,
        pokemonName: attacker.name,
        status: "paralysis",
      });
      return;
    }

    // 1b. Confusion check (1-4 active turns, 33% self-hit chance).
    if ((attacker.confusionTurns ?? 0) > 0) {
      attacker.confusionTurns = Math.max(0, (attacker.confusionTurns ?? 0) - 1);
      if (attacker.confusionTurns === 0) {
        events.push({
          kind: "confusion_cured",
          trainerId: actorTrainer.id,
          pokemonName: attacker.name,
        });
      } else if (rng() < CONFUSION_SELF_HIT_CHANCE) {
        const atk = getEffectiveStat(attacker.attack, attacker.stages.attack);
        const def = getEffectiveStat(attacker.defense, attacker.stages.defense);
        const selfDamage = Math.max(
          1,
          Math.floor((((2 * attacker.level) / 5 + 2) * 40 * (atk / Math.max(1, def))) / 50 + 2),
        );
        attacker.currentHp = Math.max(0, attacker.currentHp - selfDamage);
        events.push({
          kind: "confusion_hit",
          trainerId: actorTrainer.id,
          pokemonName: attacker.name,
          damage: selfDamage,
          remainingHp: attacker.currentHp,
          maxHp: attacker.maxHp,
        });
        if (attacker.currentHp <= 0) {
          events.push({ kind: "fainted", trainerId: actorTrainer.id, pokemonName: attacker.name });
        }
        return;
      }
    }

    // 2. Resolve move, apply Choice lock, & deduct PP.
    const { move, isStruggle } = getSelectedMove(attacker, moveIndex);
    if (!isStruggle) {
      move.pp = Math.max(0, move.pp - 1);
      if (isChoiceItem(attacker.heldItem) && !attacker.heldItemConsumed && !attacker.lockedMoveId) {
        attacker.lockedMoveId = move.id;
      }
    }

    events.push({
      kind: "move_used",
      trainerId: actorTrainer.id,
      pokemonName: attacker.name,
      moveId: move.id,
      moveName: move.name,
      moveType: move.type,
      category: move.category,
    });

    // 3. Field moves: Weather & Entry Hazards.
    if (move.effect?.setWeather) {
      field.weather = { type: move.effect.setWeather, turnsLeft: DEFAULT_WEATHER_TURNS };
      events.push({
        kind: "weather_changed",
        weather: move.effect.setWeather,
        turns: DEFAULT_WEATHER_TURNS,
        sourceName: attacker.name,
      });
      return;
    }

    if (move.effect?.setHazard) {
      const oppHazards = sideHazardsFor(field, defenderTrainer);
      if (move.effect.setHazard === "stealth-rock") {
        if (!oppHazards.stealthRock) {
          oppHazards.stealthRock = true;
          events.push({
            kind: "hazard_set",
            targetTrainerId: defenderTrainer.id,
            hazard: "stealth-rock",
          });
        } else {
          events.push({
            kind: "missed",
            trainerId: actorTrainer.id,
            pokemonName: attacker.name,
            moveName: move.name,
          });
        }
      } else if (oppHazards.spikes < MAX_SPIKES_LAYERS) {
        oppHazards.spikes += 1;
        events.push({
          kind: "hazard_set",
          targetTrainerId: defenderTrainer.id,
          hazard: "spikes",
          layers: oppHazards.spikes,
        });
      } else {
        events.push({
          kind: "missed",
          trainerId: actorTrainer.id,
          pokemonName: attacker.name,
          moveName: move.name,
        });
      }
      return;
    }

    // 4. Self-targeted Protect.
    if (move.effect?.protect) {
      const successRate = 1 / 2 ** attacker.protectStreak;
      if (rng() < successRate) {
        attacker.isProtected = true;
        attacker.protectStreak += 1;
        events.push({
          kind: "protected",
          trainerId: actorTrainer.id,
          pokemonName: attacker.name,
        });
      } else {
        attacker.protectStreak = 0;
        events.push({
          kind: "missed",
          trainerId: actorTrainer.id,
          pokemonName: attacker.name,
          moveName: move.name,
        });
      }
      return;
    }

    // 5. Self-only status moves (heal or self stat boosts without hitting opponent).
    const targetsOpponent =
      move.category !== "status" ||
      Boolean(move.effect?.inflictStatus) ||
      Boolean(move.effect?.confuseChance) ||
      Boolean(move.effect?.statChanges?.some((c) => c.target === "opponent"));

    if (!targetsOpponent) {
      BattleEngine.applyMoveEffects(actorTrainer, defenderTrainer, move, 0, field, rng, events);
      return;
    }

    if (defender.currentHp <= 0) return;

    // 6. Opponent Protect check.
    if (defender.isProtected) {
      events.push({
        kind: "protected",
        trainerId: defenderTrainer.id,
        pokemonName: defender.name,
      });
      return;
    }

    // 7. Accuracy check.
    if (move.accuracy !== null && rng() * 100 >= move.accuracy) {
      events.push({
        kind: "missed",
        trainerId: actorTrainer.id,
        pokemonName: attacker.name,
        moveName: move.name,
      });
      return;
    }

    // 8. Defense ability immunity / absorption check (Levitate, Water Absorb, etc.).
    const defAbility = checkDefenseAbility(defender, move);
    if (defAbility?.immune) {
      events.push({
        kind: "ability_triggered",
        trainerId: defenderTrainer.id,
        pokemonName: defender.name,
        ability: defender.ability,
        detail: defAbility.detail ?? "negated the move",
      });
      if (defAbility.healRatio) {
        const heal = Math.max(1, Math.floor(defender.maxHp * defAbility.healRatio));
        const before = defender.currentHp;
        defender.currentHp = Math.min(defender.maxHp, defender.currentHp + heal);
        const actual = defender.currentHp - before;
        if (actual > 0) {
          events.push({
            kind: "heal",
            trainerId: defenderTrainer.id,
            pokemonName: defender.name,
            amount: actual,
            remainingHp: defender.currentHp,
            maxHp: defender.maxHp,
          });
        }
      }
      if (defAbility.selfAttackBoost) {
        const applied = applyStageChange(defender, "attack", defAbility.selfAttackBoost);
        if (applied !== 0) {
          events.push({
            kind: "stat_change",
            targetTrainerId: defenderTrainer.id,
            targetName: defender.name,
            stat: "attack",
            stages: applied,
          });
        }
      }
      return;
    }

    // 9. Pure status move targeting opponent (Will-O-Wisp, Thunder Wave, Toxic, Hypnosis, Confuse Ray).
    if (move.category === "status") {
      if (
        move.type === "electric" &&
        defender.types.map((t) => t.toLowerCase()).includes("ground")
      ) {
        events.push({
          kind: "immune",
          trainerId: defenderTrainer.id,
          targetName: defender.name,
          moveType: move.type,
        });
        return;
      }
      BattleEngine.applyMoveEffects(actorTrainer, defenderTrainer, move, 0, field, rng, events);
      return;
    }

    // 10. Offensive damage calculation (supports single-hit and multi-hit moves).
    const typeMultiplier = isStruggle ? 1.0 : getTypeEffectiveness(move.type, defender.types);
    if (typeMultiplier === 0) {
      events.push({
        kind: "immune",
        trainerId: defenderTrainer.id,
        targetName: defender.name,
        moveType: move.type,
      });
      return;
    }

    const attackAbility = getAttackAbilityMultiplier(attacker, move);
    const heldItemAttack = getHeldItemDamageMultiplier(attacker, move);
    const hasStab =
      !isStruggle && attacker.types.map((t) => t.toLowerCase()).includes(move.type.toLowerCase());
    const stabMultiplier = hasStab ? (attackAbility.stabOverride ?? 1.5) : 1.0;
    const weatherMult = isStruggle
      ? 1.0
      : weatherDamageMultiplier(field.weather?.type ?? null, move.type);

    const burnMultiplier =
      move.category === "physical" &&
      attacker.status === "burn" &&
      !attackAbility.ignoresBurnPenalty
        ? 0.5
        : 1.0;

    const defenseAbilityMult = defAbility?.damageMultiplier ?? 1.0;
    const defTypes = defender.types.map((t) => t.toLowerCase());
    const weatherDefBoost =
      (field.weather?.type === "sand" &&
        move.category === "special" &&
        defTypes.includes("rock")) ||
      (field.weather?.type === "snow" && move.category === "physical" && defTypes.includes("ice"))
        ? 1.5
        : 1.0;

    const plannedHits = move.effect?.multiHit
      ? rollMultiHitCount(move.effect.multiHit.min, move.effect.multiHit.max, rng)
      : 1;

    let totalDamage = 0;
    let hitsLanded = 0;
    let anyCritical = false;
    let sturdySaved = false;
    let focusSashSaved = false;

    for (let hit = 0; hit < plannedHits && defender.currentHp > 0; hit++) {
      const critChance = move.effect?.highCrit ? HIGH_CRIT_CHANCE : BASE_CRIT_CHANCE;
      const isCritical = rng() < critChance;
      const critMultiplier = isCritical ? 1.5 : 1.0;
      if (isCritical) anyCritical = true;

      const atkStage =
        move.category === "special" ? attacker.stages.specialAttack : attacker.stages.attack;
      const defStage =
        move.category === "special" ? defender.stages.specialDefense : defender.stages.defense;

      const effectiveAtkStage = isCritical && atkStage < 0 ? 0 : atkStage;
      const effectiveDefStage = isCritical && defStage > 0 ? 0 : defStage;

      const attackStat = getEffectiveStat(
        move.category === "special" ? attacker.specialAttack : attacker.attack,
        effectiveAtkStage,
      );
      const defenseStat = Math.max(
        1,
        Math.floor(
          getEffectiveStat(
            move.category === "special" ? defender.specialDefense : defender.defense,
            effectiveDefStage,
          ) * weatherDefBoost,
        ),
      );

      const variance = 0.85 + rng() * 0.15;
      const rawDamage =
        ((((2 * attacker.level) / 5 + 2) * move.power * (attackStat / Math.max(1, defenseStat))) /
          50 +
          2) *
        stabMultiplier *
        typeMultiplier *
        weatherMult *
        critMultiplier *
        burnMultiplier *
        attackAbility.multiplier *
        heldItemAttack.multiplier *
        defenseAbilityMult *
        variance;

      let hitDamage = Math.max(1, Math.floor(rawDamage));
      if (hasSturdySurvival(defender, hitDamage)) {
        hitDamage = defender.currentHp - 1;
        sturdySaved = true;
      } else if (hasFocusSashSurvival(defender, hitDamage)) {
        hitDamage = defender.currentHp - 1;
        defender.heldItemConsumed = true;
        focusSashSaved = true;
      }

      defender.currentHp = Math.max(0, defender.currentHp - hitDamage);
      totalDamage += hitDamage;
      hitsLanded += 1;
    }

    // Fire moves thaw a frozen defender.
    if (defender.status === "freeze" && move.type === "fire" && defender.currentHp > 0) {
      defender.status = null;
      events.push({
        kind: "status_cured",
        trainerId: defenderTrainer.id,
        pokemonName: defender.name,
        status: "freeze",
      });
    }

    events.push({
      kind: "damage",
      attackerTrainerId: actorTrainer.id,
      targetTrainerId: defenderTrainer.id,
      targetName: defender.name,
      damage: totalDamage,
      remainingHp: defender.currentHp,
      maxHp: defender.maxHp,
      typeMultiplier,
      isCritical: anyCritical,
      ...(sturdySaved ? { sturdySaved: true } : {}),
      ...(focusSashSaved ? { focusSashSaved: true } : {}),
      ...(hitsLanded > 1 ? { hitCount: hitsLanded } : {}),
    });

    if (focusSashSaved) {
      events.push({
        kind: "item_triggered",
        trainerId: defenderTrainer.id,
        pokemonName: defender.name,
        item: "focus-sash",
        detail: "hung on with 1 HP",
      });
    }

    // 11. Secondary move effects (drain, recoil, status, confusion, flinch, hazards clear, stages).
    BattleEngine.applyMoveEffects(
      actorTrainer,
      defenderTrainer,
      move,
      totalDamage,
      field,
      rng,
      events,
    );

    // 12. Life Orb recoil & Rocky Helmet contact chip.
    if (heldItemAttack.lifeOrbRecoil && totalDamage > 0 && attacker.currentHp > 0) {
      const orbRecoil = Math.max(1, Math.floor(attacker.maxHp / 10));
      attacker.currentHp = Math.max(0, attacker.currentHp - orbRecoil);
      events.push({
        kind: "item_triggered",
        trainerId: actorTrainer.id,
        pokemonName: attacker.name,
        item: "life-orb",
        detail: "boosted the move at the cost of HP",
      });
      events.push({
        kind: "recoil",
        trainerId: actorTrainer.id,
        pokemonName: attacker.name,
        damage: orbRecoil,
        remainingHp: attacker.currentHp,
        maxHp: attacker.maxHp,
      });
    }

    if (
      move.category === "physical" &&
      !defender.heldItemConsumed &&
      defender.heldItem === "rocky-helmet" &&
      attacker.currentHp > 0
    ) {
      const helmetDamage = Math.max(1, Math.floor(attacker.maxHp / 6));
      attacker.currentHp = Math.max(0, attacker.currentHp - helmetDamage);
      events.push({
        kind: "item_triggered",
        trainerId: defenderTrainer.id,
        pokemonName: defender.name,
        item: "rocky-helmet",
        detail: `hurt ${attacker.name} on contact`,
      });
      events.push({
        kind: "recoil",
        trainerId: actorTrainer.id,
        pokemonName: attacker.name,
        damage: helmetDamage,
        remainingHp: attacker.currentHp,
        maxHp: attacker.maxHp,
      });
    }

    // 13. Contact defensive abilities (Static, Flame Body, Poison Point).
    if (attacker.currentHp > 0) {
      const contact = checkContactAbility(defender, move);
      if (
        contact?.inflictStatus &&
        canInflictStatus(attacker, contact.inflictStatus) &&
        rng() < contact.chance
      ) {
        attacker.status = contact.inflictStatus;
        events.push({
          kind: "ability_triggered",
          trainerId: defenderTrainer.id,
          pokemonName: defender.name,
          ability: contact.ability,
          detail: `inflicted ${contact.inflictStatus}`,
        });
        events.push({
          kind: "status_inflicted",
          targetTrainerId: actorTrainer.id,
          targetName: attacker.name,
          status: contact.inflictStatus,
        });
      }
    }

    // 14. Faint checks.
    if (defender.currentHp <= 0) {
      events.push({ kind: "fainted", trainerId: defenderTrainer.id, pokemonName: defender.name });
    }
    if (attacker.currentHp <= 0) {
      events.push({ kind: "fainted", trainerId: actorTrainer.id, pokemonName: attacker.name });
    }
  }

  private static applyMoveEffects(
    actorTrainer: TrainerBattleProfile,
    defenderTrainer: TrainerBattleProfile,
    move: BattleMove,
    damageDealt: number,
    field: MutableBattleField,
    rng: () => number,
    events: BattleEvent[],
  ): void {
    const effect = move.effect;
    if (!effect) return;

    const attacker = BattleEngine.getActivePokemon(actorTrainer);
    const defender = BattleEngine.getActivePokemon(defenderTrainer);

    if (effect.clearOwnHazards && attacker.currentHp > 0) {
      const ownHazards = sideHazardsFor(field, actorTrainer);
      if (ownHazards.stealthRock || ownHazards.spikes > 0) {
        ownHazards.stealthRock = false;
        ownHazards.spikes = 0;
        events.push({
          kind: "hazard_cleared",
          trainerId: actorTrainer.id,
          pokemonName: attacker.name,
        });
      }
    }

    if (effect.healRatio && attacker.currentHp > 0) {
      const heal = Math.max(1, Math.floor(attacker.maxHp * effect.healRatio));
      const before = attacker.currentHp;
      attacker.currentHp = Math.min(attacker.maxHp, attacker.currentHp + heal);
      const actual = attacker.currentHp - before;
      if (actual > 0) {
        events.push({
          kind: "heal",
          trainerId: actorTrainer.id,
          pokemonName: attacker.name,
          amount: actual,
          remainingHp: attacker.currentHp,
          maxHp: attacker.maxHp,
        });
      }
    }

    if (effect.drainRatio && damageDealt > 0 && attacker.currentHp > 0) {
      const drain = Math.max(1, Math.floor(damageDealt * effect.drainRatio));
      const before = attacker.currentHp;
      attacker.currentHp = Math.min(attacker.maxHp, attacker.currentHp + drain);
      const actual = attacker.currentHp - before;
      if (actual > 0) {
        events.push({
          kind: "heal",
          trainerId: actorTrainer.id,
          pokemonName: attacker.name,
          amount: actual,
          remainingHp: attacker.currentHp,
          maxHp: attacker.maxHp,
        });
      }
    }

    if (effect.recoilRatio && damageDealt > 0 && attacker.currentHp > 0) {
      const recoil = Math.max(1, Math.floor(damageDealt * effect.recoilRatio));
      attacker.currentHp = Math.max(0, attacker.currentHp - recoil);
      events.push({
        kind: "recoil",
        trainerId: actorTrainer.id,
        pokemonName: attacker.name,
        damage: recoil,
        remainingHp: attacker.currentHp,
        maxHp: attacker.maxHp,
      });
    }

    if (effect.inflictStatus && defender.currentHp > 0) {
      const { status, chance } = effect.inflictStatus;
      const sunBlocksFreeze = status === "freeze" && field.weather?.type === "sun";
      if (
        !sunBlocksFreeze &&
        canInflictStatus(defender, status) &&
        (chance >= 1 || rng() < chance)
      ) {
        defender.status = status;
        if (status === "sleep") {
          defender.sleepTurns = 1 + Math.floor(rng() * 3); // 1-3 turns
        }
        events.push({
          kind: "status_inflicted",
          targetTrainerId: defenderTrainer.id,
          targetName: defender.name,
          status,
        });
      }
    }

    if (
      effect.confuseChance &&
      defender.currentHp > 0 &&
      !(defender.confusionTurns && defender.confusionTurns > 0) &&
      (effect.confuseChance >= 1 || rng() < effect.confuseChance)
    ) {
      defender.confusionTurns = 2 + Math.floor(rng() * 3); // 2-4 turns
      events.push({
        kind: "confusion_inflicted",
        targetTrainerId: defenderTrainer.id,
        targetName: defender.name,
      });
    }

    if (effect.flinchChance && damageDealt > 0 && defender.currentHp > 0) {
      if (effect.flinchChance >= 1 || rng() < effect.flinchChance) {
        defender.flinched = true;
      }
    }

    if (effect.statChanges) {
      for (const change of effect.statChanges) {
        if (change.chance !== undefined && change.chance < 1 && rng() >= change.chance) {
          continue;
        }
        const targetTrainer = change.target === "self" ? actorTrainer : defenderTrainer;
        const targetMon = BattleEngine.getActivePokemon(targetTrainer);
        if (targetMon.currentHp <= 0) continue;

        const applied = applyStageChange(targetMon, change.stat, change.stages);
        if (applied !== 0) {
          events.push({
            kind: "stat_change",
            targetTrainerId: targetTrainer.id,
            targetName: targetMon.name,
            stat: change.stat,
            stages: applied,
          });
        }
      }
    }
  }

  /**
   * Renders a 5-block graphical HP bar representation.
   * Example: 🟩🟩🟩🟨⬜
   */
  public static renderHpBar(currentHp: number, maxHp: number, totalBlocks = 5): string {
    if (maxHp <= 0) return "⬜".repeat(totalBlocks);
    const ratio = Math.max(0, Math.min(1, currentHp / maxHp));
    const filledBlocks = Math.round(ratio * totalBlocks);
    const emptyBlocks = totalBlocks - filledBlocks;

    const blockEmoji = ratio > 0.5 ? "🟩" : ratio > 0.2 ? "🟨" : "🟥";
    return blockEmoji.repeat(filledBlocks) + "⬜".repeat(emptyBlocks);
  }
}
