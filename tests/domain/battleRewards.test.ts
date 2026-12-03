import { describe, expect, it } from "vitest";

import {
  calculateBattleReward,
  DAILY_CPU_REWARD_CAP,
  DAILY_PVP_REWARD_CAP,
  hasAnyBallReward,
} from "../../src/domain/battle/battleRewards.js";

describe("battleRewards", () => {
  it("grants scaled Pokeball payouts across PvP, Quick Match, and CPU formats", () => {
    const pvp3 = calculateBattleReward({
      mode: "pvp",
      format: "3v3",
      finishReason: "knockout",
      turnCount: 4,
      isDraw: false,
      isCpuWinner: false,
      winnerNewTotalWins: 1,
      mvpPokemonName: "Pikachu",
      mvpCatchBoost: 1,
      dailyRewardsUsed: 0,
      pairOnCooldown: false,
    });
    expect(pvp3.granted).toBe(true);
    expect(pvp3.balls).toEqual({ pokeballs: 2, greatballs: 1, ultraballs: 0, masterballs: 0 });
    expect(pvp3.mvpPokemonName).toBe("Pikachu");
    expect(pvp3.mvpCatchBoost).toBe(1);
    expect(pvp3.dailyCount).toBe(1);
    expect(pvp3.dailyCap).toBe(DAILY_PVP_REWARD_CAP);

    const quick6 = calculateBattleReward({
      mode: "quick",
      format: "6v6",
      finishReason: "knockout",
      turnCount: 8,
      isDraw: false,
      isCpuWinner: false,
      winnerNewTotalWins: 2,
      dailyRewardsUsed: 1,
      pairOnCooldown: false,
    });
    expect(quick6.granted).toBe(true);
    expect(quick6.balls).toEqual({ pokeballs: 4, greatballs: 2, ultraballs: 1, masterballs: 0 });

    const cpu3 = calculateBattleReward({
      mode: "cpu",
      format: "3v3",
      finishReason: "knockout",
      turnCount: 3,
      isDraw: false,
      isCpuWinner: false,
      dailyRewardsUsed: 0,
      pairOnCooldown: false,
    });
    expect(cpu3.granted).toBe(true);
    expect(cpu3.balls).toEqual({ pokeballs: 1, greatballs: 0, ultraballs: 0, masterballs: 0 });
    expect(cpu3.dailyCap).toBe(DAILY_CPU_REWARD_CAP);

    const cpu6 = calculateBattleReward({
      mode: "cpu",
      format: "6v6",
      finishReason: "knockout",
      turnCount: 6,
      isDraw: false,
      isCpuWinner: false,
      dailyRewardsUsed: 2,
      pairOnCooldown: false,
    });
    expect(cpu6.granted).toBe(true);
    expect(cpu6.balls).toEqual({ pokeballs: 2, greatballs: 1, ultraballs: 0, masterballs: 0 });
    expect(cpu6.dailyCount).toBe(3);
  });

  it("awards Ultra Ball on every 5th ranked win and Master Ball on every 25th ranked win", () => {
    const win5 = calculateBattleReward({
      mode: "pvp",
      format: "3v3",
      finishReason: "knockout",
      turnCount: 3,
      isDraw: false,
      isCpuWinner: false,
      winnerNewTotalWins: 5,
      dailyRewardsUsed: 0,
      pairOnCooldown: false,
    });
    expect(win5.milestoneWins).toBe(5);
    expect(win5.balls).toEqual({ pokeballs: 2, greatballs: 1, ultraballs: 1, masterballs: 0 });

    const win25 = calculateBattleReward({
      mode: "pvp",
      format: "3v3",
      finishReason: "knockout",
      turnCount: 4,
      isDraw: false,
      isCpuWinner: false,
      winnerNewTotalWins: 25,
      dailyRewardsUsed: 0,
      pairOnCooldown: false,
    });
    expect(win25.milestoneWins).toBe(25);
    expect(win25.balls).toEqual({ pokeballs: 2, greatballs: 1, ultraballs: 1, masterballs: 1 });
  });

  it("enforces anti-farm guards for draws, CPU wins, early forfeits, cooldowns, and daily caps", () => {
    const draw = calculateBattleReward({
      mode: "pvp",
      format: "3v3",
      finishReason: "turn_limit",
      turnCount: 100,
      isDraw: true,
      isCpuWinner: false,
      dailyRewardsUsed: 0,
      pairOnCooldown: false,
    });
    expect(draw.granted).toBe(false);
    expect(draw.skipReason).toBe("draw");
    expect(hasAnyBallReward(draw.balls)).toBe(false);

    const earlyForfeit = calculateBattleReward({
      mode: "pvp",
      format: "3v3",
      finishReason: "forfeit",
      turnCount: 1,
      isDraw: false,
      isCpuWinner: false,
      dailyRewardsUsed: 0,
      pairOnCooldown: false,
    });
    expect(earlyForfeit.granted).toBe(false);
    expect(earlyForfeit.skipReason).toBe("early_forfeit");

    const lateForfeit = calculateBattleReward({
      mode: "pvp",
      format: "3v3",
      finishReason: "forfeit",
      turnCount: 2,
      isDraw: false,
      isCpuWinner: false,
      dailyRewardsUsed: 0,
      pairOnCooldown: false,
    });
    expect(lateForfeit.granted).toBe(true);

    const pairBlocked = calculateBattleReward({
      mode: "pvp",
      format: "3v3",
      finishReason: "knockout",
      turnCount: 5,
      isDraw: false,
      isCpuWinner: false,
      dailyRewardsUsed: 1,
      pairOnCooldown: true,
    });
    expect(pairBlocked.granted).toBe(false);
    expect(pairBlocked.skipReason).toBe("pair_cooldown");

    const cpuCapped = calculateBattleReward({
      mode: "cpu",
      format: "3v3",
      finishReason: "knockout",
      turnCount: 4,
      isDraw: false,
      isCpuWinner: false,
      dailyRewardsUsed: DAILY_CPU_REWARD_CAP,
      pairOnCooldown: false,
    });
    expect(cpuCapped.granted).toBe(false);
    expect(cpuCapped.skipReason).toBe("daily_cap");
  });
});
