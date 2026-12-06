import { Router } from "express";
import type { BattleMatchDataSource } from "../../../domain/datasource/battleMatch.datasource.js";
import type { TeamPresetDataSource } from "../../../domain/datasource/teamPreset.datasource.js";
import { MAX_PKMN_PARTY } from "../../../domain/data/constants.js";
import {
  MAX_PRESET_NAME_LENGTH,
  MAX_TEAM_PRESETS,
} from "../../../domain/entities/teamPreset.entity.js";
import { sendApiError } from "../errors.js";
import type { AuthenticatedLocals } from "../middleware/auth.js";
import {
  serializeBattleMatchForUser,
  serializeProfile,
  serializeTeamPreset,
} from "../serialize.js";

export interface MeRouterOptions {
  botUsername?: string | undefined;
  battleMatchDataSource?: BattleMatchDataSource | undefined;
  teamPresetDataSource?: TeamPresetDataSource | undefined;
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

  router.get("/me/presets", async (_req, res, next) => {
    try {
      const { user } = res.locals as AuthenticatedLocals;
      if (!options.teamPresetDataSource || user.id === null) {
        res.status(200).json({ presets: [] });
        return;
      }

      const presets = await options.teamPresetDataSource.findByUserId(user.id);
      res.status(200).json({ presets: presets.map(serializeTeamPreset) });
    } catch (error) {
      next(error);
    }
  });

  router.post("/me/presets", async (req, res, next) => {
    try {
      const { user } = res.locals as AuthenticatedLocals;
      if (!options.teamPresetDataSource || user.id === null) {
        sendApiError(res, 503, "presets_unavailable", "Team presets are unavailable.");
        return;
      }

      const body = (req.body ?? {}) as {
        name?: unknown;
        format?: unknown;
        pokemonIds?: unknown;
      };
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name || name.length > MAX_PRESET_NAME_LENGTH) {
        sendApiError(
          res,
          400,
          "invalid_name",
          `Preset name must be 1–${MAX_PRESET_NAME_LENGTH} characters.`,
        );
        return;
      }

      const format = body.format === "6v6" ? "6v6" : "3v3";
      const rawIds = Array.isArray(body.pokemonIds) ? body.pokemonIds : [];
      const ownedIds = new Set(
        user.pokemons.map((p) => p.id).filter((id): id is number => id !== null),
      );
      const pokemonIds = Array.from(
        new Set(
          rawIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && ownedIds.has(id)),
        ),
      ).slice(0, MAX_PKMN_PARTY);

      if (pokemonIds.length === 0) {
        sendApiError(res, 400, "invalid_team", "Select at least 1 owned Pokémon for the preset.");
        return;
      }

      const existing = await options.teamPresetDataSource.findByUserId(user.id);
      const isUpdate = existing.some((p) => p.name.toLowerCase() === name.toLowerCase());
      if (!isUpdate && existing.length >= MAX_TEAM_PRESETS) {
        sendApiError(
          res,
          400,
          "preset_limit",
          `You can save at most ${MAX_TEAM_PRESETS} team presets.`,
        );
        return;
      }

      const saved = await options.teamPresetDataSource.savePreset({
        userId: user.id,
        name: existing.find((p) => p.name.toLowerCase() === name.toLowerCase())?.name ?? name,
        format,
        pokemonIds,
      });
      res.status(200).json({ preset: serializeTeamPreset(saved) });
    } catch (error) {
      next(error);
    }
  });

  router.delete("/me/presets/:id", async (req, res, next) => {
    try {
      const { user } = res.locals as AuthenticatedLocals;
      if (!options.teamPresetDataSource || user.id === null) {
        sendApiError(res, 503, "presets_unavailable", "Team presets are unavailable.");
        return;
      }

      const presetId = Number(req.params.id);
      if (!Number.isInteger(presetId) || presetId <= 0) {
        sendApiError(res, 400, "invalid_id", "Invalid preset id.");
        return;
      }

      const deleted = await options.teamPresetDataSource.deletePreset(presetId, user.id);
      if (!deleted) {
        sendApiError(res, 404, "not_found", "Team preset not found.");
        return;
      }
      res.status(200).json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
