import type { BattleMatchEntity } from "../entities/battleMatch.entity.js";

export abstract class BattleMatchDataSource {
  abstract recordMatch(match: BattleMatchEntity): Promise<BattleMatchEntity>;
  abstract findRecentByTelegramId(
    telegramId: number | bigint,
    limit?: number,
  ): Promise<BattleMatchEntity[]>;
}
