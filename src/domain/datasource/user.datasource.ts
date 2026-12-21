import type { UserEntity } from "../entities/users.entity.js";
import type { BallType, BallUserField } from "../items/ballTypes.js";

export type UserItemField = "rareCandies" | "incenses";
export type ShopRewardField = BallUserField | UserItemField;

export interface ExchangeBallsParams {
  costField: BallUserField;
  costAmount: number;
  rewardField: ShopRewardField;
  rewardAmount: number;
}

export interface DailyClaimParams {
  now: Date;
  cooldownMs: number;
  newStreak: number;
  rewards: {
    pokeballs: number;
    greatballs: number;
    ultraballs: number;
    masterballs: number;
  };
}

export abstract class UserDataSource {
  abstract findUserByTelegramId(telegramId: number | bigint): Promise<UserEntity | null>;
  abstract findUserByUsername(username: string): Promise<UserEntity | null>;
  abstract createUser(user: UserEntity): Promise<UserEntity>;
  abstract updateUser(user: UserEntity, data: Partial<UserEntity>): Promise<UserEntity>;
  /**
   * Atomically decrements one ball of the given type from the user's inventory
   * when the stored balance is greater than zero. Returns `null` if the user
   * had no balls of that type left in storage.
   */
  abstract decrementBall(user: UserEntity, ballType: BallType): Promise<UserEntity | null>;
  /**
   * Atomically increments one or more ball counts on the user's inventory so
   * concurrent ball throws or claims cannot lose updates.
   */
  abstract addBalls(
    telegramId: number | bigint,
    delta: {
      pokeballs?: number;
      greatballs?: number;
      ultraballs?: number;
      masterballs?: number;
    },
  ): Promise<UserEntity>;
  /**
   * Atomically claims a daily reward when `lastDailyAt` is null or past the cooldown
   * cutoff, incrementing ball counts instead of overwriting them.
   * Returns `false` if a concurrent claim already consumed the cooldown window.
   */
  abstract claimDaily(telegramId: number | bigint, params: DailyClaimParams): Promise<boolean>;
  /**
   * Atomically exchanges `costAmount` of `costField` for `rewardAmount` of
   * `rewardField` when the user has sufficient balance. Returns `null` if the
   * user does not exist or has insufficient balls.
   */
  abstract exchangeBalls(
    telegramId: number | bigint,
    params: ExchangeBallsParams,
  ): Promise<UserEntity | null>;
  /**
   * Atomically decrements one consumable item (`rareCandies` or `incenses`) when
   * the stored balance is greater than zero. Returns `null` if insufficient.
   */
  abstract consumeItem(
    telegramId: number | bigint,
    itemField: UserItemField,
  ): Promise<UserEntity | null>;
  abstract touchGroupMember(chatId: bigint, telegramId: bigint, now?: Date): Promise<void>;
  abstract getGroupLeaderboard(chatId: bigint, limit?: number): Promise<UserEntity[]>;
  abstract getLeaderboard(limit?: number): Promise<UserEntity[]>;
  abstract countUsers(): Promise<number>;
  abstract deleteUserByTelegramId(telegramId: number | bigint): Promise<void>;
}
