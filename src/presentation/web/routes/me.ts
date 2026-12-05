import { Router } from "express";
import type { BattleMatchDataSource } from "../../../domain/datasource/battleMatch.datasource.js";
import type { AuthenticatedLocals } from "../middleware/auth.js";
import { serializeBattleMatchForUser, serializeProfile } from "../serialize.js";

export interface MeRouterOptions {
  botUsername?: string | undefined;
  battleMatchDataSource?: BattleMatchDataSource | undefined;
}

export function createMeRouter(options: MeRouterOptions = {}): Router {
  const router = Router();

  router.get("/me", (_req, res) => {
    const { user } = res.locals as AuthenticatedLocals;
    res.status(200).json(serializeProfile(user, options.botUsername ?? null));
  });

  router.get("/me/matches", async (req, res, next) => {
    try {
      const { telegramId } = res.locals as AuthenticatedLocals;
      const rawLimit = Number(req.query.limit ?? 20);
      const limit = Number.isFinite(rawLimit)
        ? Math.max(1, Math.min(50, Math.floor(rawLimit)))
        : 20;

      if (!options.battleMatchDataSource) {
        res.status(200).json({ matches: [] });
        return;
      }

      const matches = await options.battleMatchDataSource.findRecentByTelegramId(telegramId, limit);
      res.status(200).json({
        matches: matches.map((match) => serializeBattleMatchForUser(match, telegramId)),
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
