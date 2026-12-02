import {
  checkContactAbility,
  checkDefenseAbility,
  checkSwitchInAbility,
  getAttackAbilityMultiplier,
  hasSturdySurvival,
} from "./abilities.js";
import { createStruggleMove } from "./moveCatalog.js";
import { getTypeEffectiveness } from "./typeEffectiveness.js";
import type {
  BattleAction,
  BattleEvent,
  BattleFormat,
  BattleMove,
  BattlePokemonStats,
  BattleState,
  RoundResolution,
  StatStageKey,
  StatStages,
  StatusCondition,
  TrainerBattleProfile,
} from "./types.js";

const MIN_STAGE = -6;
const MAX_STAGE = 6;
const BASE_CRIT_CHANCE = 0.0625;
const HIGH_CRIT_CHANCE = 0.125;
const PARALYSIS_IMMOBILIZE_CHANCE = 0.25;
const FREEZE_THAW_CHANCE = 0.2;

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
  return pokemon.status === "paralysis" ? Math.max(1, Math.floor(staged * 0.5)) : staged;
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
      if (event.isCritical) notes.push("critical hit");
      if (event.typeMultiplier >= 2) notes.push("super effective");
      else if (event.typeMultiplier > 0 && event.typeMultiplier < 1) {
        notes.push("not very effective");
      }
      if (event.sturdySaved) notes.push("endured with Sturdy");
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
      BattleEngine.triggerSwitchInAbility(incomingTrainer, oppTrainer, events);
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
    const events: BattleEvent[] = [];

    // Clear per-turn Protect shield before the round begins.
    const activeA = BattleEngine.getActivePokemon(trainerA);
    const activeB = BattleEngine.getActivePokemon(trainerB);
    activeA.isProtected = false;
    activeB.isProtected = false;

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
        BattleEngine.performSwitch(step.actor, step.opponent, step.action.targetIndex, events);
      } else {
        BattleEngine.performMove(step.actor, step.opponent, step.action.moveIndex, rng, events);
      }
    }

    // End-of-turn residual status damage (burn & poison) in speed order.
    if (hasAlivePokemon(trainerA) && hasAlivePokemon(trainerB)) {
      const endA = BattleEngine.getActivePokemon(trainerA);
      const endB = BattleEngine.getActivePokemon(trainerB);
      const endOrder: TrainerBattleProfile[] =
        getEffectiveSpeed(endA) >= getEffectiveSpeed(endB)
          ? [trainerA, trainerB]
          : [trainerB, trainerA];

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

    return BattleEngine.finalizeResolution(state, trainerA, trainerB, events, true);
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

    // Perform the switches first so switch-in abilities target the new opposing active Pokemon.
    for (const item of incomingOrder) {
      const outgoing = BattleEngine.getActivePokemon(item.actor);
      outgoing.stages = createEmptyStages();
      outgoing.isProtected = false;
      outgoing.protectStreak = 0;
      item.actor.activeIndex = item.targetIndex;
      const incoming = BattleEngine.getActivePokemon(item.actor);
      events.push({
        kind: "switched",
        trainerId: item.actor.id,
        trainerName: item.actor.name,
        pokemonName: incoming.name,
        activeIndex: item.targetIndex,
      });
    }

    // Fire switch-in abilities in speed order.
    incomingOrder.sort((a, b) => {
      const sA = getEffectiveSpeed(BattleEngine.getActivePokemon(a.actor));
      const sB = getEffectiveSpeed(BattleEngine.getActivePokemon(b.actor));
      if (sA !== sB) return sB - sA;
      return rng() < 0.5 ? -1 : 1;
    });
    for (const item of incomingOrder) {
      BattleEngine.triggerSwitchInAbility(item.actor, item.opponent, events);
    }

    return BattleEngine.finalizeResolution(state, trainerA, trainerB, events, false);
  }

  private static finalizeResolution(
    prevState: BattleState,
    trainerA: TrainerBattleProfile,
    trainerB: TrainerBattleProfile,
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
      lastRoundEvents: events,
      lastTurnLog: logMessages.at(-1) ?? prevState.lastTurnLog,
    };

    return { state: nextState, events, logMessages };
  }

  private static performSwitch(
    actor: TrainerBattleProfile,
    opponent: TrainerBattleProfile,
    targetIndex: number,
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

    actor.activeIndex = targetIndex;
    const incoming = BattleEngine.getActivePokemon(actor);
    events.push({
      kind: "switched",
      trainerId: actor.id,
      trainerName: actor.name,
      pokemonName: incoming.name,
      activeIndex: targetIndex,
    });

    if (BattleEngine.getActivePokemon(opponent).currentHp > 0) {
      BattleEngine.triggerSwitchInAbility(actor, opponent, events);
    }
  }

  private static triggerSwitchInAbility(
    incomingTrainer: TrainerBattleProfile,
    opponentTrainer: TrainerBattleProfile,
    events: BattleEvent[],
  ): void {
    const incoming = BattleEngine.getActivePokemon(incomingTrainer);
    const opponent = BattleEngine.getActivePokemon(opponentTrainer);
    if (incoming.currentHp <= 0 || opponent.currentHp <= 0) return;

    const abilityRes = checkSwitchInAbility(incoming);
    if (!abilityRes || !abilityRes.opponentStatChange) return;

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

  private static performMove(
    actorTrainer: TrainerBattleProfile,
    defenderTrainer: TrainerBattleProfile,
    moveIndex: number,
    rng: () => number,
    events: BattleEvent[],
  ): void {
    const attacker = BattleEngine.getActivePokemon(actorTrainer);
    const defender = BattleEngine.getActivePokemon(defenderTrainer);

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

    // 2. Resolve move & deduct PP.
    const { move, isStruggle } = getSelectedMove(attacker, moveIndex);
    if (!isStruggle) {
      move.pp = Math.max(0, move.pp - 1);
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

    // 3. Self-targeted Protect.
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

    // 4. Self-only status moves (heal or self stat boosts without hitting opponent).
    const targetsOpponent =
      move.category !== "status" ||
      Boolean(move.effect?.inflictStatus) ||
      Boolean(move.effect?.statChanges?.some((c) => c.target === "opponent"));

    if (!targetsOpponent) {
      BattleEngine.applyMoveEffects(actorTrainer, defenderTrainer, move, 0, rng, events);
      return;
    }

    if (defender.currentHp <= 0) return;

    // 5. Opponent Protect check.
    if (defender.isProtected) {
      events.push({
        kind: "protected",
        trainerId: defenderTrainer.id,
        pokemonName: defender.name,
      });
      return;
    }

    // 6. Accuracy check.
    if (move.accuracy !== null && rng() * 100 >= move.accuracy) {
      events.push({
        kind: "missed",
        trainerId: actorTrainer.id,
        pokemonName: attacker.name,
        moveName: move.name,
      });
      return;
    }

    // 7. Defense ability immunity / absorption check (Levitate, Water Absorb, etc.).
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

    // 8. Pure status move targeting opponent (Will-O-Wisp, Thunder Wave, Toxic, Hypnosis).
    if (move.category === "status") {
      // Type immunities for status moves (e.g. Thunder Wave vs Ground).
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
      BattleEngine.applyMoveEffects(actorTrainer, defenderTrainer, move, 0, rng, events);
      return;
    }

    // 9. Offensive damage calculation.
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

    const critChance = move.effect?.highCrit ? HIGH_CRIT_CHANCE : BASE_CRIT_CHANCE;
    const isCritical = rng() < critChance;
    const critMultiplier = isCritical ? 1.5 : 1.0;

    const atkStage =
      move.category === "special" ? attacker.stages.specialAttack : attacker.stages.attack;
    const defStage =
      move.category === "special" ? defender.stages.specialDefense : defender.stages.defense;

    // Critical hits ignore negative offensive stages and positive defensive stages.
    const effectiveAtkStage = isCritical && atkStage < 0 ? 0 : atkStage;
    const effectiveDefStage = isCritical && defStage > 0 ? 0 : defStage;

    const attackStat = getEffectiveStat(
      move.category === "special" ? attacker.specialAttack : attacker.attack,
      effectiveAtkStage,
    );
    const defenseStat = getEffectiveStat(
      move.category === "special" ? defender.specialDefense : defender.defense,
      effectiveDefStage,
    );

    const attackAbility = getAttackAbilityMultiplier(attacker, move);
    const hasStab =
      !isStruggle && attacker.types.map((t) => t.toLowerCase()).includes(move.type.toLowerCase());
    const stabMultiplier = hasStab ? (attackAbility.stabOverride ?? 1.5) : 1.0;

    const burnMultiplier =
      move.category === "physical" &&
      attacker.status === "burn" &&
      !attackAbility.ignoresBurnPenalty
        ? 0.5
        : 1.0;

    const defenseAbilityMult = defAbility?.damageMultiplier ?? 1.0;
    const variance = 0.85 + rng() * 0.15;

    const rawDamage =
      ((((2 * attacker.level) / 5 + 2) * move.power * (attackStat / Math.max(1, defenseStat))) /
        50 +
        2) *
      stabMultiplier *
      typeMultiplier *
      critMultiplier *
      burnMultiplier *
      attackAbility.multiplier *
      defenseAbilityMult *
      variance;

    let finalDamage = Math.max(1, Math.floor(rawDamage));
    let sturdySaved = false;

    if (hasSturdySurvival(defender, finalDamage)) {
      finalDamage = defender.currentHp - 1;
      sturdySaved = true;
    }

    defender.currentHp = Math.max(0, defender.currentHp - finalDamage);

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
      damage: finalDamage,
      remainingHp: defender.currentHp,
      maxHp: defender.maxHp,
      typeMultiplier,
      isCritical,
      ...(sturdySaved ? { sturdySaved: true } : {}),
    });

    // 10. Secondary move effects (drain, recoil, status, stat stages).
    BattleEngine.applyMoveEffects(actorTrainer, defenderTrainer, move, finalDamage, rng, events);

    // 11. Contact defensive abilities (Static, Flame Body, Poison Point).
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

    // 12. Faint checks.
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
    rng: () => number,
    events: BattleEvent[],
  ): void {
    const effect = move.effect;
    if (!effect) return;

    const attacker = BattleEngine.getActivePokemon(actorTrainer);
    const defender = BattleEngine.getActivePokemon(defenderTrainer);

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
      if (canInflictStatus(defender, status) && (chance >= 1 || rng() < chance)) {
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
