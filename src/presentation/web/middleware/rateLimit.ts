import type { Request, RequestHandler, Response } from "express";

import { MEMORY_PRUNE_INTERVAL } from "../../../domain/data/constants.js";
import { sendApiError } from "../errors.js";

export interface WebRateLimitOptions {
  windowMs: number;
  max: number;
  keyFn?: ((req: Request, res: Response) => string) | undefined;
  code?: string | undefined;
  message?: string | undefined;
  onLimit?: ((key: string, req: Request) => void) | undefined;
}

export function defaultRateLimitKey(req: Request, res: Response): string {
  const locals = res.locals as { telegramId?: number } | undefined;
  if (locals && typeof locals.telegramId === "number") {
    return `tg:${locals.telegramId}`;
  }
  return `ip:${req.ip || req.socket.remoteAddress || "unknown"}`;
}

export function createWebRateLimiter(options: WebRateLimitOptions): RequestHandler {
  const hits = new Map<string, number[]>();
  let opsSincePrune = 0;

  return (req, res, next) => {
    const now = Date.now();
    const key = options.keyFn ? options.keyFn(req, res) : defaultRateLimitKey(req, res);
    const existing = (hits.get(key) ?? []).filter((ts) => now - ts < options.windowMs);

    if (existing.length >= options.max) {
      const oldest = existing[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((options.windowMs - (now - oldest)) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      hits.set(key, existing);
      options.onLimit?.(key, req);
      sendApiError(
        res,
        429,
        options.code ?? "rate_limited",
        options.message ?? "Too many requests. Please slow down and try again.",
      );
      return;
    }

    existing.push(now);
    hits.set(key, existing);

    opsSincePrune += 1;
    if (opsSincePrune >= MEMORY_PRUNE_INTERVAL) {
      opsSincePrune = 0;
      for (const [entryKey, timestamps] of hits) {
        const fresh = timestamps.filter((ts) => now - ts < options.windowMs);
        if (fresh.length === 0) hits.delete(entryKey);
        else hits.set(entryKey, fresh);
      }
    }

    next();
  };
}
