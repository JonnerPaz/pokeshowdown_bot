import { prisma } from "../../data/postgres/index.js";
import { BattleMatchDataSource } from "../../domain/datasource/battleMatch.datasource.js";
import { BattleMatchEntity } from "../../domain/entities/battleMatch.entity.js";

export class BattleMatchDataSourceImpl implements BattleMatchDataSource {
  public async recordMatch(match: BattleMatchEntity): Promise<BattleMatchEntity> {
    const record = await prisma.battleMatch.create({
      data: {
        roomCode: match.roomCode,
        format: match.format,
        isCpu: match.isCpu,
        player1TelegramId: match.player1TelegramId,
        player1Username: match.player1Username,
        player1Team: match.player1Team.map((m) => ({
          name: m.name,
          nickname: m.nickname ?? null,
          isShiny: m.isShiny,
        })),
        player2TelegramId: match.player2TelegramId,
        player2Username: match.player2Username,
        player2Team: match.player2Team.map((m) => ({
          name: m.name,
          nickname: m.nickname ?? null,
          isShiny: m.isShiny,
        })),
        winnerTelegramId: match.winnerTelegramId,
        winnerSide: match.winnerSide,
        finishReason: match.finishReason,
        turnsPlayed: match.turnsPlayed,
        finishedAt: match.finishedAt,
      },
    });
    return BattleMatchEntity.fromObject(record);
  }

  public async findRecentByTelegramId(
    telegramId: number | bigint,
    limit: number = 20,
  ): Promise<BattleMatchEntity[]> {
    const id = BigInt(telegramId);
    const records = await prisma.battleMatch.findMany({
      where: {
        OR: [{ player1TelegramId: id }, { player2TelegramId: id }],
      },
      orderBy: { finishedAt: "desc" },
      take: Math.max(1, Math.min(50, limit)),
    });
    return records.map((record) => BattleMatchEntity.fromObject(record));
  }
}
