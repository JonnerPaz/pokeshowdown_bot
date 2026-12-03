import type { BattleMove, BattlePokemonStats, HeldItemId } from "./types.js";

export interface HeldItemMeta {
  id: HeldItemId;
  name: string;
  shortLabel: string;
}

export const HELD_ITEM_CATALOG: Record<HeldItemId, HeldItemMeta> = {
  leftovers: { id: "leftovers", name: "Leftovers", shortLabel: "Leftovers" },
  "focus-sash": { id: "focus-sash", name: "Focus Sash", shortLabel: "Focus Sash" },
  "life-orb": { id: "life-orb", name: "Life Orb", shortLabel: "Life Orb" },
  "choice-band": { id: "choice-band", name: "Choice Band", shortLabel: "Choice Band" },
  "choice-specs": { id: "choice-specs", name: "Choice Specs", shortLabel: "Choice Specs" },
  "choice-scarf": { id: "choice-scarf", name: "Choice Scarf", shortLabel: "Choice Scarf" },
  "rocky-helmet": { id: "rocky-helmet", name: "Rocky Helmet", shortLabel: "Rocky Helmet" },
};

export function getHeldItemName(item: HeldItemId | null | undefined): string {
  if (!item) return "";
  return HELD_ITEM_CATALOG[item]?.name ?? item;
}

export function isChoiceItem(item: HeldItemId | null | undefined): boolean {
  return item === "choice-band" || item === "choice-specs" || item === "choice-scarf";
}

/**
 * Deterministically assigns a role-appropriate competitive held item based on
 * the Pokemon's combat stats so battles immediately feature tactical item play.
 */
export function recommendHeldItem(stats: {
  maxHp: number;
  attack: number;
  defense: number;
  specialAttack: number;
  specialDefense: number;
  speed: number;
}): HeldItemId {
  const bulk = stats.defense + stats.specialDefense;
  const offense = Math.max(stats.attack, stats.specialAttack);

  if (
    stats.defense >= stats.attack &&
    stats.defense >= stats.specialAttack &&
    stats.defense >= 95
  ) {
    return "rocky-helmet";
  }
  if (bulk >= offense * 1.95 || stats.maxHp >= 175) {
    return "leftovers";
  }
  if (stats.speed <= 75 && offense >= 100) {
    return "choice-scarf";
  }
  if (stats.defense <= 68 && stats.specialDefense <= 68) {
    return "focus-sash";
  }
  if (stats.attack >= stats.specialAttack + 22) {
    return "choice-band";
  }
  if (stats.specialAttack >= stats.attack + 22) {
    return "choice-specs";
  }
  return "life-orb";
}

export function getHeldItemSpeedMultiplier(pokemon: BattlePokemonStats): number {
  if (pokemon.heldItemConsumed) return 1.0;
  return pokemon.heldItem === "choice-scarf" ? 1.5 : 1.0;
}

export function getHeldItemDamageMultiplier(
  attacker: BattlePokemonStats,
  move: BattleMove,
): { multiplier: number; lifeOrbRecoil: boolean } {
  if (attacker.heldItemConsumed || !attacker.heldItem || move.category === "status") {
    return { multiplier: 1.0, lifeOrbRecoil: false };
  }
  if (attacker.heldItem === "life-orb") {
    return { multiplier: 1.3, lifeOrbRecoil: true };
  }
  if (attacker.heldItem === "choice-band" && move.category === "physical") {
    return { multiplier: 1.5, lifeOrbRecoil: false };
  }
  if (attacker.heldItem === "choice-specs" && move.category === "special") {
    return { multiplier: 1.5, lifeOrbRecoil: false };
  }
  return { multiplier: 1.0, lifeOrbRecoil: false };
}

export function hasFocusSashSurvival(
  defender: BattlePokemonStats,
  incomingDamage: number,
): boolean {
  return (
    !defender.heldItemConsumed &&
    defender.heldItem === "focus-sash" &&
    defender.currentHp === defender.maxHp &&
    incomingDamage >= defender.currentHp &&
    defender.maxHp > 1
  );
}
