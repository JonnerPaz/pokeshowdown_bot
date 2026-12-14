import { Router } from "express";

import type { GroupChatDataSource } from "../../../domain/datasource/groupChat.datasource.js";
import type { PokemonDataSource } from "../../../domain/datasource/pokemon.datasource.js";
import type { UserDataSource } from "../../../domain/datasource/user.datasource.js";
import type { UserEntity } from "../../../domain/entities/users.entity.js";
import type { ArenaService } from "../../../features/arena/arena.service.js";
import { serializeRoom } from "../../../features/arena/arena.serializer.js";
import { isAllowedDeveloperUsername } from "../../../features/common/stringHelper.js";
import type { TournamentService } from "../../../features/tournament/tournament.service.js";
import type { MetricsService } from "../../services/metrics.service.js";
import type { RoomAuditService } from "../../services/roomAudit.service.js";
import { sendApiError } from "../errors.js";
import type { AuthenticatedLocals } from "../middleware/auth.js";

export interface AdminRouterOptions {
  userDataSource: UserDataSource;
  pokemonDataSource: PokemonDataSource;
  groupChatDataSource: GroupChatDataSource;
  metrics: MetricsService;
  roomAudit: RoomAuditService;
  arena: ArenaService | null;
  tournamentService?: TournamentService | null | undefined;
  generateAllowedUsername?: string | null | undefined;
}

export function parseAdminIds(raw: string | undefined = process.env.ADMIN_IDS): Set<number> {
  const ids = new Set<number>();
  if (!raw) return ids;
  for (const part of raw.split(",")) {
    const parsed = Number(part.trim());
    if (Number.isInteger(parsed) && parsed > 0) {
      ids.add(parsed);
    }
  }
  return ids;
}

export function isWebAdmin(
  user: UserEntity,
  allowedUsername?: string | null,
  adminIdsRaw: string | undefined = process.env.ADMIN_IDS,
): boolean {
  if (user.telegramId !== null && parseAdminIds(adminIdsRaw).has(Number(user.telegramId))) {
    return true;
  }
  return isAllowedDeveloperUsername(user.username, allowedUsername);
}

export function createAdminRouter(options: AdminRouterOptions): Router {
  const router = Router();

  router.use((_req, res, next) => {
    const { user } = res.locals as AuthenticatedLocals;
    if (!isWebAdmin(user, options.generateAllowedUsername)) {
      sendApiError(res, 403, "forbidden", "Administrator access required.");
      return;
    }
    next();
  });

  router.get("/overview", async (_req, res, next) => {
    try {
      const [usersCount, pokemonsCount, groupStats] = await Promise.all([
        options.userDataSource.countUsers(),
        options.pokemonDataSource.countPokemons(),
        options.groupChatDataSource.getGroupStats(),
      ]);

      const rooms = options.arena ? options.arena.listRooms().map(serializeRoom) : [];
      const activeRooms = rooms.filter((room) => room.status !== "finished");
      const activeTournaments = options.tournamentService
        ? options.tournamentService.listActiveTournaments().map((t) => ({
            id: t.id,
            chatId: String(t.chatId),
            chatTitle: t.chatTitle,
            format: t.format,
            maxPlayers: t.maxPlayers,
            playersCount: t.players.length,
            lockedCount: t.players.filter((p) => p.team !== null).length,
            status: t.status,
          }))
        : [];

      res.status(200).json({
        totals: {
          users: usersCount,
          pokemons: pokemonsCount,
          groups: groupStats,
        },
        metrics: options.metrics.getSnapshot(),
        rooms: activeRooms,
        tournaments: activeTournaments,
        audit: {
          summary: options.roomAudit.getSummary(),
          events: options.roomAudit.getRecentEvents(50),
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/rooms/:code/close", (req, res) => {
    if (!options.arena) {
      sendApiError(res, 503, "arena_unavailable", "Arena is not active on this server.");
      return;
    }

    const code = String(req.params.code ?? "")
      .trim()
      .toUpperCase();
    const closed = options.arena.forceCloseRoom(code);
    if (!closed) {
      sendApiError(res, 404, "room_not_found", "Room not found.");
      return;
    }

    const { user, telegramId } = res.locals as AuthenticatedLocals;
    options.roomAudit.recordAdminForceClose(telegramId, user.username, closed.code);
    res.status(200).json({ room: serializeRoom(closed) });
  });

  return router;
}

export function renderAdminDashboardHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>ShowdownBot Admin Panel</title>
  <script src="https://telegram.org/js/telegram-web-app.js"></script>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 16px; background: #0f172a; color: #f8fafc; }
    h1, h2 { margin: 0 0 12px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 20px; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 10px; padding: 12px; }
    .label { font-size: 12px; color: #94a3b8; }
    .value { font-size: 22px; font-weight: 700; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
    th, td { text-align: left; padding: 8px; border-bottom: 1px solid #334155; }
    button { background: #ef4444; color: #fff; border: 0; border-radius: 6px; padding: 6px 10px; cursor: pointer; }
    .muted { color: #94a3b8; font-size: 13px; }
  </style>
</head>
<body>
  <h1>ShowdownBot Admin Panel</h1>
  <p id="status" class="muted">Loading overview...</p>
  <div id="totals" class="grid"></div>
  <section class="card" style="margin-bottom:16px">
    <h2>Active Arena Rooms</h2>
    <div id="rooms"></div>
  </section>
  <section class="card">
    <h2>Room Abuse Audit Log</h2>
    <div id="audit"></div>
  </section>
  <script>
    const initData = window.Telegram?.WebApp?.initData || "";
    function esc(v) {
      return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
    async function load() {
      const res = await fetch("/api/admin/overview", { headers: { "X-Telegram-Init-Data": initData } });
      if (!res.ok) {
        document.getElementById("status").textContent = "Unauthorized or unavailable (" + res.status + ")";
        return;
      }
      const data = await res.json();
      document.getElementById("status").textContent = "Updated " + new Date().toLocaleTimeString();
      document.getElementById("totals").innerHTML = [
        ["Users", data.totals.users],
        ["Pokémon", data.totals.pokemons],
        ["Groups", data.totals.groups.total + " (" + data.totals.groups.enabled + " active)"],
        ["Active Rooms", data.rooms.length],
        ["Active Tournaments", (data.tournaments || []).length],
        ["Audit Warns (1h)", data.audit.summary.warnEventsLastHour],
      ].map(([l, v]) => "<div class='card'><div class='label'>" + l + "</div><div class='value'>" + v + "</div></div>").join("");

      const roomsEl = document.getElementById("rooms");
      if (data.rooms.length === 0) {
        roomsEl.innerHTML = "<p class='muted'>No active rooms.</p>";
      } else {
        roomsEl.innerHTML = "<table><tr><th>Code</th><th>Format</th><th>Status</th><th>Spectators</th><th>Action</th></tr>" +
          data.rooms.map((r) => "<tr><td>" + esc(r.code) + "</td><td>" + esc(r.format) + "</td><td>" + esc(r.status) + "</td><td>" + esc(r.spectatorCount) + "</td><td><button onclick=\\"closeRoom('" + esc(r.code) + "')\\">Force Close</button></td></tr>").join("") + "</table>";
      }

      const auditEl = document.getElementById("audit");
      if (data.audit.events.length === 0) {
        auditEl.innerHTML = "<p class='muted'>No audit events recorded.</p>";
      } else {
        auditEl.innerHTML = "<table><tr><th>Time</th><th>Type</th><th>Actor</th><th>Detail</th></tr>" +
          data.audit.events.map((e) => "<tr><td>" + esc(e.createdAt) + "</td><td>" + esc(e.type) + "</td><td>" + esc(e.actorKey) + "</td><td>" + esc(e.detail) + "</td></tr>").join("") + "</table>";
      }
    }
    async function closeRoom(code) {
      await fetch("/api/admin/rooms/" + encodeURIComponent(code) + "/close", {
        method: "POST",
        headers: { "X-Telegram-Init-Data": initData },
      });
      load();
    }
    load();
  </script>
</body>
</html>`;
}
