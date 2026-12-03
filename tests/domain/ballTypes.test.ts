import { describe, expect, it } from "vitest";
import {
  BALL_CONFIGS,
  calculateCatchProbability,
  getBallUserField,
  getUserBallCount,
  rollCatchAttempt,
  rollFlee,
} from "../../src/domain/items/ballTypes.js";
import { UserEntity } from "../../src/domain/entities/users.entity.js";

describe("ballTypes domain logic", () => {
  it("defines standard configurations for all 4 ball tiers", () => {
    expect(BALL_CONFIGS.pokeball.multiplier).toBe(1.0);
    expect(BALL_CONFIGS.greatball.multiplier).toBe(1.5);
    expect(BALL_CONFIGS.ultraball.multiplier).toBe(2.0);
    expect(BALL_CONFIGS.masterball.multiplier).toBe(Infinity);
  });

  describe("calculateCatchProbability", () => {
    it("guarantees 100% catch rate for Master Ball regardless of base capture rate", () => {
      expect(calculateCatchProbability(3, "masterball")).toBe(1.0);
      expect(calculateCatchProbability(255, "masterball")).toBe(1.0);
    });

    it("matches exact catch probabilities for legendary, rare, mid, and common anchor tiers", () => {
      // Legendary (3)
      expect(calculateCatchProbability(3, "pokeball")).toBeCloseTo(0.15, 4);
      expect(calculateCatchProbability(3, "greatball")).toBeCloseTo(0.225, 4);
      expect(calculateCatchProbability(3, "ultraball")).toBeCloseTo(0.35, 4);

      // Rare / Starter evo (45)
      expect(calculateCatchProbability(45, "pokeball")).toBeCloseTo(0.42, 4);
      expect(calculateCatchProbability(45, "greatball")).toBeCloseTo(0.63, 4);
      expect(calculateCatchProbability(45, "ultraball")).toBeCloseTo(0.84, 4);

      // Mid (120)
      expect(calculateCatchProbability(120, "pokeball")).toBeCloseTo(0.65, 4);
      expect(calculateCatchProbability(120, "greatball")).toBeCloseTo(0.756, 4);
      expect(calculateCatchProbability(120, "ultraball")).toBeCloseTo(0.9, 4);

      // Common (255)
      expect(calculateCatchProbability(255, "pokeball")).toBeCloseTo(0.8, 4);
      expect(calculateCatchProbability(255, "greatball")).toBeCloseTo(0.9, 4);
      expect(calculateCatchProbability(255, "ultraball")).toBe(1.0);
    });

    it("interpolates smoothly between anchor tiers and clamps out-of-range rates", () => {
      const poke75 = calculateCatchProbability(75, "pokeball");
      const great75 = calculateCatchProbability(75, "greatball");
      const ultra75 = calculateCatchProbability(75, "ultraball");

      expect(poke75).toBeGreaterThan(0.42);
      expect(poke75).toBeLessThan(0.65);
      expect(great75).toBeGreaterThan(poke75);
      expect(ultra75).toBeGreaterThan(great75);

      expect(calculateCatchProbability(1, "pokeball")).toBeCloseTo(0.15, 4);
      expect(calculateCatchProbability(300, "ultraball")).toBe(1.0);
    });
  });

  describe("rollCatchAttempt", () => {
    it("always catches with a Master Ball", () => {
      const result = rollCatchAttempt(3, "masterball", () => 0.999);
      expect(result.caught).toBe(true);
      expect(result.probability).toBe(1.0);
    });

    it("catches when roll is below catch probability", () => {
      // capture_rate 100 interpolates between 45 (0.42) and 120 (0.65) -> ~0.589
      const successfulRoll = rollCatchAttempt(100, "pokeball", () => 0.2);
      expect(successfulRoll.caught).toBe(true);
    });

    it("fails when roll is above catch probability", () => {
      const failedRoll = rollCatchAttempt(100, "pokeball", () => 0.8);
      expect(failedRoll.caught).toBe(false);
    });
  });

  describe("rollFlee", () => {
    it("flees when roll is below fleeRate", () => {
      expect(rollFlee(0.3, () => 0.1)).toBe(true);
    });

    it("stays when roll is above fleeRate", () => {
      expect(rollFlee(0.3, () => 0.5)).toBe(false);
    });
  });

  describe("user inventory helpers", () => {
    const user = new UserEntity({
      id: 1,
      telegramId: 12345,
      username: "ash",
      createdAt: new Date(),
      updatedAt: new Date(),
      pokemons: [],
      pokeballs: 15,
      greatballs: 4,
      ultraballs: 2,
      masterballs: 1,
    });

    it("retrieves the correct ball count for each tier", () => {
      expect(getUserBallCount(user, "pokeball")).toBe(15);
      expect(getUserBallCount(user, "greatball")).toBe(4);
      expect(getUserBallCount(user, "ultraball")).toBe(2);
      expect(getUserBallCount(user, "masterball")).toBe(1);
    });

    it("maps ball types to user entity fields", () => {
      expect(getBallUserField("pokeball")).toBe("pokeballs");
      expect(getBallUserField("greatball")).toBe("greatballs");
      expect(getBallUserField("ultraball")).toBe("ultraballs");
      expect(getBallUserField("masterball")).toBe("masterballs");
    });
  });
});
