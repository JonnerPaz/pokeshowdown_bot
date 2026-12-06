import { Router } from "express";
import type { Request, RequestHandler, Response } from "express";

import { serializeRoom } from "../../../features/arena/arena.serializer.js";
import { isBattleFormat, type ArenaService } from "../../../features/arena/arena.service.js";
import { ArenaError } from "../../../features/arena/arena.types.js";
import type { RoomAuditService } from "../../services/roomAudit.service.js";
import { sendApiError } from "../errors.js";
import type { AuthenticatedLocals } from "../middleware/auth.js";
import { createWebRateLimiter } from "../middleware/rateLimit.js";
import { StreamTicketError, issueStreamTicket, verifyStreamTicket } from "../streamTicket.js";

export const ARENA_SSE_HEARTBEAT_MS = 25_000;
const MAX_STREAMS_PER_PARTICIPANT = 2;

export interface BattlesRouterOptions {
  arena: ArenaService;
  ticketKey: Buffer;
  roomAudit?: RoomAuditService | undefined;
}

export interface BattleEventsOptions {
  arena: ArenaService;
  ticketKey: Buffer;
  heartbeatMs?: number | undefined;
}

type RouteHandler = (req: Request, res: Response) => Promise<void> | void;

function route(handler: RouteHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve()
      .then(() => handler(req, res))
      .catch((error: unknown) => {
        if (error instanceof ArenaError || error instanceof StreamTicketError) {
          sendApiError(res, error.status, error.code, error.message);
          return;
        }
        next(error);
      });
  };
}

function localsOf(res: Response): AuthenticatedLocals {
  return res.locals as AuthenticatedLocals;
}

function codeOf(req: Request): string {
  return String(req.params.code ?? "");
}

function bodyOf(req: Request): Record<string, unknown> {
  const body = req.body as unknown;
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
}

export function createBattlesRouter(options: BattlesRouterOptions): Router {
  const router = Router();
  const { arena, ticketKey, roomAudit } = options;

  const createRoomLimiter = createWebRateLimiter({
    windowMs: 60_000,
    max: 15,
    onLimit: (key, req) => roomAudit?.recordRateLimitHit(key, req.originalUrl),
  });
  const ticketLimiter = createWebRateLimiter({
    windowMs: 60_000,
    max: 20,
    onLimit: (key, req) => roomAudit?.recordRateLimitHit(key, req.originalUrl),
  });
  const reactionLimiter = createWebRateLimiter({
    windowMs: 60_000,
    max: 30,
    onLimit: (key, req) => roomAudit?.recordRateLimitHit(key, req.originalUrl),
  });

  router.post(
    "/",
    createRoomLimiter,
    route((req, res) => {
      const { user, telegramId } = localsOf(res);
      const rawFormat = bodyOf(req).format;
      if (rawFormat !== undefined && !isBattleFormat(rawFormat)) {
        sendApiError(res, 400, "invalid_format", "format must be 3v3 or 6v6");
        return;
      }
      const room = arena.createRoom(user, null, rawFormat ?? "3v3");
      roomAudit?.recordRoomCreate(telegramId, user.username, room.code);
      res.status(201).json({ room: serializeRoom(room) });
    }),
  );

  // Keep static paths above /:code so they are not parsed as a room code.
  router.post(
    "/cpu",
    createRoomLimiter,
    route((req, res) => {
      const { user, telegramId } = localsOf(res);
      const rawFormat = bodyOf(req).format;
      if (rawFormat !== undefined && !isBattleFormat(rawFormat)) {
        sendApiError(res, 400, "invalid_format", "format must be 3v3 or 6v6");
        return;
      }
      const room = arena.createCpuRoom(user, rawFormat ?? "3v3");
      roomAudit?.recordRoomCreate(telegramId, user.username, room.code);
      res.status(201).json({ room: serializeRoom(room) });
    }),
  );

  router.post(
    "/quick-match",
    route((req, res) => {
      const { user } = localsOf(res);
      const rawFormat = bodyOf(req).format;
      if (rawFormat !== undefined && !isBattleFormat(rawFormat)) {
        sendApiError(res, 400, "invalid_format", "format must be 3v3 or 6v6");
        return;
      }
      const result = arena.joinQuickMatch(user, rawFormat ?? "3v3");
      if (result.status === "matched") {
        res.status(200).json({ status: "matched", room: serializeRoom(result.room) });
        return;
      }
      res.status(200).json(result);
    }),
  );

  router.get(
    "/quick-match",
    route((_req, res) => {
      const result = arena.getQuickMatchStatus(localsOf(res).telegramId);
      if (result.status === "matched") {
        res.status(200).json({ status: "matched", room: serializeRoom(result.room) });
        return;
      }
      res.status(200).json(result);
    }),
  );

  router.delete(
    "/quick-match",
    route((_req, res) => {
      arena.leaveQuickMatch(localsOf(res).telegramId);
      res.status(200).json({ status: "idle" });
    }),
  );

  router.get(
    "/current",
    route((_req, res) => {
      const room = arena.getCurrentRoom(localsOf(res).telegramId);
      res.status(200).json({ room: room ? serializeRoom(room) : null });
    }),
  );

  router.post(
    "/:code/join",
    route((req, res) => {
      const room = arena.joinRoom(codeOf(req), localsOf(res).user);
      res.status(200).json({ room: serializeRoom(room) });
    }),
  );

  router.post(
    "/:code/spectate",
    route((req, res) => {
      const room = arena.spectateRoom(codeOf(req), localsOf(res).user);
      res.status(200).json({ room: serializeRoom(room) });
    }),
  );

  router.post(
    "/:code/pokemon",
    route(async (req, res) => {
      const body = bodyOf(req);
      let pokemonIds: number[] | null = null;

      if (Array.isArray(body.pokemonIds)) {
        if (body.pokemonIds.every((id) => typeof id === "number" && Number.isInteger(id))) {
          pokemonIds = body.pokemonIds as number[];
        }
      } else if (typeof body.pokemonId === "number" && Number.isInteger(body.pokemonId)) {
        pokemonIds = [body.pokemonId];
      }

      if (!pokemonIds || pokemonIds.length === 0) {
        sendApiError(
          res,
          400,
          "invalid_pokemon",
          "pokemonIds must be a non-empty array of integers",
        );
        return;
      }

      const room = await arena.pickTeam(codeOf(req), localsOf(res).user, pokemonIds);
      res.status(200).json({ room: serializeRoom(room) });
    }),
  );

  router.post(
    "/:code/action",
    route(async (req, res) => {
      const body = bodyOf(req);
      const rawAction = body.action ?? body;
      const { room, resolved, events } = await arena.submitAction(
        codeOf(req),
        localsOf(res).user,
        rawAction,
      );
      res.status(200).json({ room: serializeRoom(room), resolved, events });
    }),
  );

  router.post(
    "/:code/leave",
    route(async (req, res) => {
      const { user, telegramId } = localsOf(res);
      const room = await arena.leaveRoom(codeOf(req), user);
      if (room && room.status === "finished") {
        roomAudit?.recordRoomAbandon(
          telegramId,
          user.username,
          room.code,
          room.finishReason ?? "leave",
        );
      }
      res.status(200).json({ room: room ? serializeRoom(room) : null });
    }),
  );

  router.post(
    "/:code/rematch",
    route((req, res) => {
      const room = arena.requestRematch(codeOf(req), localsOf(res).user);
      res.status(200).json({ room: serializeRoom(room) });
    }),
  );

  router.post(
    "/:code/ticket",
    ticketLimiter,
    route((req, res) => {
      const { telegramId } = localsOf(res);
      const room = arena.getRoomFor(codeOf(req), telegramId);
      roomAudit?.recordTicketRequest(telegramId, room.code);
      const ticket = issueStreamTicket(ticketKey, telegramId, room.code);
      res.status(200).json({ ticket });
    }),
  );

  router.post(
    "/:code/reactions",
    reactionLimiter,
    route((req, res) => {
      const body = bodyOf(req);
      const rawMessage = typeof body.message === "string" ? body.message : "";
      const reaction = arena.sendSpectatorReaction(codeOf(req), localsOf(res).user, rawMessage);
      res.status(200).json({ reaction });
    }),
  );

  router.get(
    "/:code",
    route((req, res) => {
      const room = arena.getRoomFor(codeOf(req), localsOf(res).telegramId);
      res.status(200).json({ room: serializeRoom(room) });
    }),
  );

  return router;
}

export function createBattleEventsHandler(options: BattleEventsOptions): RequestHandler {
  const { arena, ticketKey } = options;
  const heartbeatMs = options.heartbeatMs ?? ARENA_SSE_HEARTBEAT_MS;
  const streamsByParticipant = new Map<string, number>();

  return route((req, res) => {
    const code = codeOf(req).trim().toUpperCase();
    const rawTicket = typeof req.query.ticket === "string" ? req.query.ticket : undefined;
    const telegramId = verifyStreamTicket(ticketKey, rawTicket, code);
    const room = arena.getRoomFor(code, telegramId);

    const streamKey = `${code}:${telegramId}`;
    const openStreams = streamsByParticipant.get(streamKey) ?? 0;
    if (openStreams >= MAX_STREAMS_PER_PARTICIPANT) {
      sendApiError(res, 429, "too_many_streams", "Too many open streams for this room");
      return;
    }

    res.status(200);
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    streamsByParticipant.set(streamKey, openStreams + 1);
    let streamClosed = false;
    let heartbeat: NodeJS.Timeout | null = null;
    let unsubscribe: (() => void) | null = null;

    const cleanup = (): void => {
      if (streamClosed) return;
      streamClosed = true;
      if (heartbeat) clearInterval(heartbeat);
      unsubscribe?.();

      const remaining = (streamsByParticipant.get(streamKey) ?? 1) - 1;
      if (remaining <= 0) streamsByParticipant.delete(streamKey);
      else streamsByParticipant.set(streamKey, remaining);
    };

    const writeEvent = (event: string, data: unknown, revision: number): void => {
      if (res.writableEnded || streamClosed) return;
      res.write(`id: ${revision}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const snapshot = serializeRoom(room);
    if (room.status === "finished") {
      writeEvent("finished", snapshot, room.revision);
      cleanup();
      res.end();
      return;
    }

    writeEvent("snapshot", snapshot, room.revision);

    unsubscribe = arena.subscribe(code, (event) => {
      if (!arena.canWatchRoom(event.room, telegramId)) {
        cleanup();
        res.end();
        return;
      }

      switch (event.type) {
        case "room":
          writeEvent("room", serializeRoom(event.room), event.room.revision);
          break;
        case "turn":
          writeEvent(
            "turn",
            {
              room: serializeRoom(event.room),
              events: event.events,
            },
            event.room.revision,
          );
          break;
        case "finished":
          writeEvent("finished", serializeRoom(event.room), event.room.revision);
          cleanup();
          res.end();
          break;
        case "reaction":
          writeEvent("reaction", event.reaction, event.room.revision);
          break;
      }
    });

    heartbeat = setInterval(() => {
      if (!res.writableEnded && !streamClosed) res.write(": ping\n\n");
    }, heartbeatMs);
    heartbeat.unref?.();

    res.on("close", cleanup);
  });
}
