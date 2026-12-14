import type { TournamentSize } from "./tournament.types.js";

export interface TournamentRewardConfig {
  pokeballs: number;
  greatballs: number;
  ultraballs: number;
  masterballs: number;
}

/**
 * Editable champion rewards per tournament bracket size.
 * Set all counts to 0 to disable item rewards for a bracket size.
 */
export const TOURNAMENT_REWARDS: Record<TournamentSize, TournamentRewardConfig> = {
  4: {
    pokeballs: 5,
    greatballs: 2,
    ultraballs: 1,
    masterballs: 0,
  },
  8: {
    pokeballs: 10,
    greatballs: 4,
    ultraballs: 2,
    masterballs: 0,
  },
};

export function hasTournamentReward(reward: TournamentRewardConfig | null | undefined): boolean {
  if (!reward) return false;
  return (
    reward.pokeballs > 0 || reward.greatballs > 0 || reward.ultraballs > 0 || reward.masterballs > 0
  );
}

export function formatTournamentRewardItems(reward: TournamentRewardConfig): string {
  const parts: string[] = [];
  if (reward.pokeballs > 0) parts.push(`+${reward.pokeballs} 🔴 Pokéballs`);
  if (reward.greatballs > 0) parts.push(`+${reward.greatballs} 🔵 Great Balls`);
  if (reward.ultraballs > 0) parts.push(`+${reward.ultraballs} 🟡 Ultra Balls`);
  if (reward.masterballs > 0) parts.push(`+${reward.masterballs} 🟣 Master Balls`);
  return parts.join(", ");
}
