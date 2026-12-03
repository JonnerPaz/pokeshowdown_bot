import { BattleEngine, canInflictStatus, createEmptyStages } from "./battleEngine.js";
import { recommendHeldItem } from "./heldItems.js";
import { buildMovesetForPokemon } from "./moveCatalog.js";
import { computeCombatStats } from "./statDerivation.js";
import { getTypeEffectiveness } from "./typeEffectiveness.js";
import type {
  BattleAction,
  BattleFormat,
  BattlePokemonStats,
  BattleState,
  TrainerBattleProfile,
} from "./types.js";

export const CPU_TRAINER_TELEGRAM_ID = -1;
export const CPU_TRAINER_USERNAME = "ArenaBot";

interface CpuSpeciesTemplate {
  dexId: number;
  name: string;
  types: string[];
  ability: string;
}

const CPU_ROSTER: readonly CpuSpeciesTemplate[] = [
  { dexId: 6, name: "charizard", types: ["fire", "flying"], ability: "blaze" },
  { dexId: 9, name: "blastoise", types: ["water"], ability: "torrent" },
  { dexId: 3, name: "venusaur", types: ["grass", "poison"], ability: "overgrow" },
  { dexId: 25, name: "pikachu", types: ["electric"], ability: "static" },
  { dexId: 94, name: "gengar", types: ["ghost", "poison"], ability: "levitate" },
  { dexId: 149, name: "dragonite", types: ["dragon", "flying"], ability: "inner-focus" },
  { dexId: 143, name: "snorlax", types: ["normal"], ability: "thick-fat" },
  { dexId: 68, name: "machamp", types: ["fighting"], ability: "guts" },
  { dexId: 130, name: "gyarados", types: ["water", "flying"], ability: "intimidate" },
  { dexId: 212, name: "scizor", types: ["bug", "steel"], ability: "technician" },
  { dexId: 248, name: "tyranitar", types: ["rock", "dark"], ability: "sand-stream" },
  { dexId: 282, name: "gardevoir", types: ["psychic", "fairy"], ability: "trace" },
  { dexId: 376, name: "metagross", types: ["steel", "psychic"], ability: "clear-body" },
  { dexId: 445, name: "garchomp", types: ["dragon", "ground"], ability: "rough-skin" },
  { dexId: 448, name: "lucario", types: ["fighting", "steel"], ability: "steadfast" },
  { dexId: 131, name: "lapras", types: ["water", "ice"], ability: "water-absorb" },
  { dexId: 135, name: "jolteon", types: ["electric"], ability: "volt-absorb" },
  { dexId: 59, name: "arcanine", types: ["fire"], ability: "intimidate" },
];

function officialArtworkUrl(dexId: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${dexId}.png`;
}

/**
 * Generates a balanced CPU team strictly from local data (zero PokeAPI calls),
 * matching the requested team size and scaling to the player's average catches.
 */
export function buildCpuTeam(
  format: BattleFormat,
  teamSize: number,
  averageTimesCaught: number,
  rng: () => number = Math.random,
): BattlePokemonStats[] {
  const cap = format === "6v6" ? 6 : 3;
  const count = Math.max(1, Math.min(cap, teamSize));
  const scaledCatches = Math.max(1, Math.round(averageTimesCaught));

  const pool = [...CPU_ROSTER];
  const chosen: CpuSpeciesTemplate[] = [];
  while (chosen.length < count && pool.length > 0) {
    const idx = Math.floor(rng() * pool.length);
    const [picked] = pool.splice(idx, 1);
    if (picked) chosen.push(picked);
  }

  return chosen.map((species, index) => {
    const stats = computeCombatStats(species.name, species.types, scaledCatches);
    const displayName = species.name.charAt(0).toUpperCase() + species.name.slice(1);
    return {
      id: -(index + 1),
      name: displayName,
      types: [...species.types],
      primaryType: species.types[0] ?? "normal",
      ability: species.ability,
      level: stats.level,
      currentHp: stats.maxHp,
      maxHp: stats.maxHp,
      attack: stats.attack,
      defense: stats.defense,
      specialAttack: stats.specialAttack,
      specialDefense: stats.specialDefense,
      speed: stats.speed,
      moves: buildMovesetForPokemon(species.types, stats, species.name),
      status: null,
      sleepTurns: 0,
      stages: createEmptyStages(),
      isProtected: false,
      protectStreak: 0,
      isShiny: false,
      timesCaught: scaledCatches,
      spriteUrl: officialArtworkUrl(species.dexId),
      heldItem: recommendHeldItem(stats),
      heldItemConsumed: false,
      lockedMoveId: null,
      confusionTurns: 0,
      flinched: false,
    };
  });
}

function matchupScore(candidate: BattlePokemonStats, rival: BattlePokemonStats): number {
  const offensive = Math.max(
    ...candidate.types.map((t) => getTypeEffectiveness(t, rival.types)),
    1,
  );
  const defensiveThreat = Math.max(
    ...rival.types.map((t) => getTypeEffectiveness(t, candidate.types)),
    0.5,
  );
  const hpRatio = candidate.maxHp > 0 ? candidate.currentHp / candidate.maxHp : 0;
  return offensive * 2 - defensiveThreat + hpRatio;
}

/** Picks the strongest healthy bench Pokemon against the opponent's active Pokemon. */
export function chooseCpuSwitchIndex(
  cpuTrainer: TrainerBattleProfile,
  opponentActive: BattlePokemonStats,
): number | null {
  const available = BattleEngine.getAvailableSwitchIndices(cpuTrainer);
  if (available.length === 0) return null;

  let bestIndex = available[0]!;
  let bestScore = -Infinity;
  for (const idx of available) {
    const candidate = cpuTrainer.team[idx];
    if (!candidate) continue;
    const score = matchupScore(candidate, opponentActive);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = idx;
    }
  }
  return bestIndex;
}

/**
 * Evaluates moves and switching options for the CPU trainer in a simultaneous round.
 */
export function chooseCpuAction(
  state: BattleState,
  cpuTrainerId: string | number,
  rng: () => number = Math.random,
): BattleAction {
  const isA = String(state.trainerA.id) === String(cpuTrainerId);
  const cpuTrainer = isA ? state.trainerA : state.trainerB;
  const rivalTrainer = isA ? state.trainerB : state.trainerA;
  const active = BattleEngine.getActivePokemon(cpuTrainer);
  const rival = BattleEngine.getActivePokemon(rivalTrainer);

  // Forced switch phase
  if (state.pendingSwitches.some((id) => String(id) === String(cpuTrainerId))) {
    const switchIdx = chooseCpuSwitchIndex(cpuTrainer, rival);
    if (switchIdx !== null) return { type: "switch", targetIndex: switchIdx };
  }

  // Consider a tactical switch if active Pokemon faces a bad matchup and a better counter exists
  const currentThreat = Math.max(...rival.types.map((t) => getTypeEffectiveness(t, active.types)));
  if (currentThreat >= 2 && active.currentHp > active.maxHp * 0.35 && rng() < 0.35) {
    const bestBench = chooseCpuSwitchIndex(cpuTrainer, rival);
    if (bestBench !== null) {
      const benchMon = cpuTrainer.team[bestBench]!;
      if (matchupScore(benchMon, rival) > matchupScore(active, rival) + 1.0) {
        return { type: "switch", targetIndex: bestBench };
      }
    }
  }

  // Score each move with remaining PP
  let bestMoveIndex = 0;
  let bestScore = -Infinity;

  active.moves.forEach((move, idx) => {
    if (move.pp <= 0) return;

    let score = 0;
    if (move.category !== "status") {
      const eff = getTypeEffectiveness(move.type, rival.types);
      const stab = active.types.includes(move.type) ? 1.5 : 1.0;
      const acc = (move.accuracy ?? 100) / 100;
      score = move.power * eff * stab * acc;
      if (move.priority > 0 && rival.currentHp <= rival.maxHp * 0.3 && eff > 0) {
        score += 45;
      }
    } else if (move.effect?.protect) {
      score = active.protectStreak === 0 && active.currentHp < active.maxHp * 0.4 ? 55 : 5;
    } else if (move.effect?.healRatio) {
      score = active.currentHp < active.maxHp * 0.45 ? 110 : 10;
    } else if (move.effect?.inflictStatus) {
      score = canInflictStatus(rival, move.effect.inflictStatus.status) ? 85 : 0;
    } else if (move.effect?.statChanges?.some((c) => c.target === "self" && c.stages > 0)) {
      const hpHealthy = active.currentHp > active.maxHp * 0.6;
      const alreadyBoosted = active.stages.attack >= 2 || active.stages.specialAttack >= 2;
      score = hpHealthy && !alreadyBoosted ? 80 : 15;
    }

    // Small deterministic-friendly jitter so equal moves vary naturally
    const jitter = rng() * 6;
    if (score + jitter > bestScore) {
      bestScore = score + jitter;
      bestMoveIndex = idx;
    }
  });

  return { type: "move", moveIndex: bestMoveIndex };
}
