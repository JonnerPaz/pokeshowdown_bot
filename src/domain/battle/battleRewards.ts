import type { BattleFormat } from "./types.js";

export type BattleRewardMode = "pvp" | "quick" | "cpu";

export type BattleRewardFinishReason = "knockout" | "forfeit" | "abandoned" | "turn_limit";

export type BattleRewardSkipReason =
  "draw" | "cpu_winner" | "early_forfeit" | "daily_cap" | "pair_cooldown";

export interface BallRewardDelta {
  pokeballs: number;
  greatballs: number;
  ultraballs: number;
  masterballs: number;
}

export interface BattleRewardGrant {
  granted: boolean;
  skipReason?: BattleRewardSkipReason | undefined;
  balls: BallRewardDelta;
  milestoneWins?: number | undefined;
  mvpPokemonName?: string | undefined;
  mvpCatchBoost: number;
  dailyCount: number;
  dailyCap: number;
}

export interface CalculateBattleRewardInput {
  mode: BattleRewardMode;
  format: BattleFormat;
  finishReason: BattleRewardFinishReason;
  turnCount: number;
  isDraw: boolean;
  isCpuWinner: boolean;
  /** Winner's total ranked wins AFTER recording this battle (used for milestones). */
  winnerNewTotalWins?: number | undefined;
  /** Name of the MVP Pokemon that received +1 timesCaught (PvP/Quick only). */
  mvpPokemonName?: string | undefined;
  mvpCatchBoost?: number | undefined;
  /** Number of rewards already granted to this winner today in the matching bucket. */
  dailyRewardsUsed: number;
  /** Whether the winner recently received a PvP reward against this exact opponent. */
  pairOnCooldown: boolean;
}

export const MIN_ROUNDS_FOR_FORFEIT_REWARD = 2;
export const DAILY_PVP_REWARD_CAP = 5;
export const DAILY_CPU_REWARD_CAP = 3;
export const PVP_PAIR_COOLDOWN_MS = 10 * 60_000;
export const WIN_MILESTONE_ULTRA_INTERVAL = 5;
export const WIN_MILESTONE_MASTER_INTERVAL = 25;

export function emptyBallReward(): BallRewardDelta {
  return { pokeballs: 0, greatballs: 0, ultraballs: 0, masterballs: 0 };
}

export function hasAnyBallReward(balls: BallRewardDelta): boolean {
  return (
    balls.pokeballs > 0 || balls.greatballs > 0 || balls.ultraballs > 0 || balls.masterballs > 0
  );
}

export function dailyCapForMode(mode: BattleRewardMode): number {
  return mode === "cpu" ? DAILY_CPU_REWARD_CAP : DAILY_PVP_REWARD_CAP;
}

export function rewardBucketForMode(mode: BattleRewardMode): "pvp" | "cpu" {
  return mode === "cpu" ? "cpu" : "pvp";
}

function baseBallsForMatch(mode: BattleRewardMode, format: BattleFormat): BallRewardDelta {
  if (mode === "cpu") {
    return format === "6v6"
      ? { pokeballs: 2, greatballs: 1, ultraballs: 0, masterballs: 0 }
      : { pokeballs: 1, greatballs: 0, ultraballs: 0, masterballs: 0 };
  }

  const quickBonus = mode === "quick" ? 1 : 0;
  if (format === "6v6") {
    return {
      pokeballs: 3 + quickBonus,
      greatballs: 2,
      ultraballs: 1,
      masterballs: 0,
    };
  }
  return {
    pokeballs: 2 + quickBonus,
    greatballs: 1,
    ultraballs: 0,
    masterballs: 0,
  };
}

function skippedGrant(
  skipReason: BattleRewardSkipReason,
  dailyRewardsUsed: number,
  dailyCap: number,
  mvpPokemonName?: string,
  mvpCatchBoost = 0,
): BattleRewardGrant {
  return {
    granted: false,
    skipReason,
    balls: emptyBallReward(),
    ...(mvpPokemonName ? { mvpPokemonName } : {}),
    mvpCatchBoost,
    dailyCount: dailyRewardsUsed,
    dailyCap,
  };
}

/**
 * Pure domain policy calculating Pokeball rewards, cumulative win milestones,
 * and anti-farming guards for a finished Arena battle.
 */
export function calculateBattleReward(input: CalculateBattleRewardInput): BattleRewardGrant {
  const dailyCap = dailyCapForMode(input.mode);
  const mvpBoost = input.mvpCatchBoost ?? 0;

  if (input.isDraw) {
    return skippedGrant("draw", input.dailyRewardsUsed, dailyCap);
  }
  if (input.isCpuWinner) {
    return skippedGrant("cpu_winner", input.dailyRewardsUsed, dailyCap);
  }
  if (input.finishReason === "forfeit" && input.turnCount < MIN_ROUNDS_FOR_FORFEIT_REWARD) {
    return skippedGrant(
      "early_forfeit",
      input.dailyRewardsUsed,
      dailyCap,
      input.mvpPokemonName,
      mvpBoost,
    );
  }
  if (input.mode !== "cpu" && input.pairOnCooldown) {
    return skippedGrant(
      "pair_cooldown",
      input.dailyRewardsUsed,
      dailyCap,
      input.mvpPokemonName,
      mvpBoost,
    );
  }
  if (input.dailyRewardsUsed >= dailyCap) {
    return skippedGrant(
      "daily_cap",
      input.dailyRewardsUsed,
      dailyCap,
      input.mvpPokemonName,
      mvpBoost,
    );
  }

  const balls = baseBallsForMatch(input.mode, input.format);
  let milestoneWins: number | undefined;

  if (
    input.mode !== "cpu" &&
    input.winnerNewTotalWins !== undefined &&
    input.winnerNewTotalWins > 0
  ) {
    if (input.winnerNewTotalWins % WIN_MILESTONE_ULTRA_INTERVAL === 0) {
      balls.ultraballs += 1;
      milestoneWins = input.winnerNewTotalWins;
    }
    if (input.winnerNewTotalWins % WIN_MILESTONE_MASTER_INTERVAL === 0) {
      balls.masterballs += 1;
      milestoneWins = input.winnerNewTotalWins;
    }
  }

  return {
    granted: true,
    balls,
    ...(milestoneWins !== undefined ? { milestoneWins } : {}),
    ...(input.mvpPokemonName ? { mvpPokemonName: input.mvpPokemonName } : {}),
    mvpCatchBoost: mvpBoost,
    dailyCount: input.dailyRewardsUsed + 1,
    dailyCap,
  };
}
