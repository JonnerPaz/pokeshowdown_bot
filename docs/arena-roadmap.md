# Battle Arena Roadmap

This document tracks the remaining work for the Battle Arena (`src/features/arena/`,
`src/domain/battle/`, and `src/presentation/web/`) after the `BattleEngine v2`
milestone (Singles `3v3`/`6v6`, simultaneous rounds, switching, and zero PokeAPI
calls during battles).

## 1. Visual Polish, Localized Logs, and Mobile UX (Completed)

- **Localized battle logs (EN/ES):** Render round events and system/timeout
  messages in the player's language on the client instead of relying solely on
  English server strings.
- **Tactical combat cards & animations:**
  - Display each active Pokémon's ability and combat stats (`ATK`, `DEF`, `SpA`,
    `SpD`, `SPE`) directly on the fighter card.
  - Animate HP bar transitions, hit shake / critical-hit flashes, buff pulses,
    and floating damage/heal indicators from `lastRoundEvents`.
- **Room & mobile quality of life:**
  - **Copy code** button in the lobby alongside **Share invite**.
  - **Rematch** (`POST /api/battles/:code/rematch`) on the finished screen so both
    trainers can enter a fresh room together in one tap.
  - Native `Telegram.WebApp.BackButton` integration.
  - Automatic room resync (`visibilitychange` and `online`) when returning from
    background on mobile.

## 2. Solo & Matchmaking Modes (Completed)

- **Practice vs CPU (AI Trainer):** Allow solo trainers to open the Arena and
  fight an AI opponent that evaluates type effectiveness, status moves, and
  switches without needing a second human player online.
- **Quick Match:** Automated matchmaking queue for trainers looking for a `3v3`
  or `6v6` match at the same time.
- **Spectator Mode:** Allow additional group members opening a `startapp` link for
  an already-full room to watch the live SSE stream in read-only mode.

## 3. Engine Depth & Stat Fidelity (Completed)

- **Species stat fidelity (zero PokeAPI calls):** Curated canonical base stats
  (`SPECIES_BASE_STATS` in `src/domain/battle/statDerivation.ts`) for ~45
  iconic and outlier species (such as _Blissey_, _Shuckle_, _Snorlax_,
  _Alakazam_, _Gengar_, _Tyranitar_, _Garchomp_), with optional persisted base
  stat hook and deterministic `deriveBaseStats` fallback.
- **Additional Showdown mechanics:**
  - Held items (`src/domain/battle/heldItems.ts`: _Leftovers_, _Focus Sash_,
    _Life Orb_, _Choice Band/Specs/Scarf_, _Rocky Helmet_) with role-based
    assignment and Choice-lock enforcement.
  - Weather (_Sun_, _Rain_, _Sandstorm_, _Snow_ via moves and switch-in
    abilities) and entry hazards (_Stealth Rock_, _Spikes_, _Rapid Spin_ clear).
  - Flinching, confusion, weighted 2–5 multi-hit moves, and per-species
    signature moves (`SPECIES_SIGNATURE_MOVE`).
  - Full Mini App stage HUD badges (weather pill, hazard chips, held item,
    confusion badge) and localized EN/ES playback captions.

## 4. Match History & Client Test Coverage (Completed)

- **Battle history (`BattleMatch`):** Add a Prisma model to persist completed
  matches (opponent, format, teams, winner, finish reason, timestamp) and expose
  a history view in the Mini App.
- **Expanded client test suite:** Add unit tests covering `render.ts`, `i18n.ts`,
  `dom.ts`, `api.ts`, and `main.ts` state transitions in addition to `sse.ts`.

## 5. CI/CD, Coverage & Developer Experience (Completed)

- **Strict CI pipeline (`.github/workflows/ci.yml`):** Run full `pnpm run build`
  (server `esbuild` + web `vite`), `pnpm exec prisma validate`, dependency audit
  (`pnpm audit --audit-level=high`), and optional Docker image build verification.
- **Test coverage reporting:** Enable `vitest --coverage` (`@vitest/coverage-v8`)
  and report coverage thresholds on PRs.
- **Production migration DX:** Provide an ergonomic, zero-devDependencies migration
  runner or documented SQL preflight for bare-metal servers without `prisma` CLI.

## 6. Trainer Shop (Completed)

- **Pokéball & Item Shop (`/shop` / `/tienda`):** Added `SHOP` command and
  extensible catalog (`src/features/inventory/shop.config.ts`) with configurable
  ball conversion rates (`5 Pokéballs → 1 Great Ball`, `5 Great Balls → 1 Ultra Ball`,
  `20 Ultra Balls → 1 Master Ball`), inline purchase buttons, and atomic
  `exchangeBalls` persistence.

## 8. PC Box Filters & Batch Release (Completed)

- **Filtered `/box` search:** Filter stored Pokémon by type, shiny status, and
  partial name/nickname—combinable via command arguments (e.g. `/box fire shiny`)
  and interactive toggle buttons inside the `/box` carousel.
- **Batch release:** Filter-based bulk release flow (`/release batch [filters]`
  or directly from `/box`) showing a preview of affected Pokémon and total
  Pokéball rewards, with 2-step confirmation, atomic `deletePokemonsBatch`
  persistence, and strict safety guards (never release the last Pokémon, protect
  the active buddy, and require explicit confirmation before releasing shinies).

## 9. Battle Team Presets (Completed)

- **Persisted presets (`TeamPreset` in Prisma):** Allow each trainer to save up
  to **3 team presets** (name, format `3v3`/`6v6`, ordered `pokemonIds`).
- **Bot & Mini App management:** Added `/team` (`/equipo`) commands to save,
  load, rename, and delete presets with atomic `applyPartyPreset` party updates,
  `/api/me/presets` endpoints, and a quick preset picker/save bar in the Mini
  App Arena lobby.

## 10. Spectator Reactions in Live Battles (Completed)

- **Open spectator chat/reactions over SSE:** Added
  `POST /api/battles/:code/reactions` allowing active spectators to send any
  emoji or short message (1–60 chars, HTML-escaped on render) with a 3-second
  per-spectator cooldown, broadcast as ephemeral `reaction` SSE events without
  mutating `BattleEngine` state or writing to DB.
- **Spectator HUD:** Added a spectator reaction bar (quick emoji buttons + free
  text input), animated floating reaction bubbles on the battle stage, and a
  show/hide toggle.

## 11. Group Tournaments — Bracket 4 / 8 (Completed)

- **Group-scoped admin governance:**
  - Only **Telegram group administrators** can create or cancel a tournament in
    that group; **Start Early** is restricted strictly to the creating group
    admin.
  - Strictly **1 active tournament per group (`chatId`)**.
- **Tournament rules & lifecycle (4 or 8 players, `3v3`/`6v6`):**
  - **5-minute registration window:** Players join/leave via inline buttons;
    the starting admin can launch early once 4+ teams are locked, or the bracket
    auto-starts (adjusting 8-player lobbies with 4–7 ready players to a 4-player
    bracket) or cancels if fewer than 4 lock in.
  - **Private team declaration & lock:** Participants lock their active party,
    a saved Phase 9 preset, or a custom DM selection (`tny:dm:pick`); teams stay
    frozen across all rounds and cannot be changed in the Mini App lobby.
  - **Dual notifications (group + DM):** Players receive both group and DM
    notifications when their match is ready or when advancing and waiting up
    next.
  - **Bracket execution, rewards & visibility:** Randomized seeding, automatic
    `in_battle` tracking & round advancement from linked Arena rooms, 3-minute
    check-in walkover / admin override, configurable champion rewards
    (`src/features/tournament/tournament.rewards.ts`), tournament-aware Mini App
    UI, and active tournament visibility in the Admin Web Panel.

## 12. Real PostgreSQL Integration Tests (Completed)

- **Dedicated Postgres suite (`tests/integration/postgres/`):** Added real
  PostgreSQL integration tests (`postgres.integration.test.ts`) covering
  atomic concurrent ball operations (`decrementBall`, `exchangeBalls`,
  `claimDaily`), transactional Pokémon creation/trading/batch release/presets,
  `BattleMatch` history, and `GroupChat` statistics.
- **Local & CI workflow:** Added `vitest.pg.config.ts`, `pnpm run test:pg`, and
  a `postgres-integration` job running `postgres:18` in `.github/workflows/ci.yml`.

## 13. Web API Rate Limiting, Room Abuse Audit & Admin Web Panel (Completed)

- **Global web rate limiting & room abuse audit:**
  - Added sliding-window `createWebRateLimiter` (`429` + `Retry-After`) globally
    on `/api` and with stricter quotas on room creation, SSE tickets, and
    spectator reactions.
  - Added `RoomAuditService` to track room creation bursts, ticket storms,
    abandonments, rate-limit hits, and admin force-closes.
- **Admin Web Panel (evolution of `/adminstats`):**
  - Added `/admin` dashboard and `/api/admin/overview` +
    `/api/admin/rooms/:code/close` routes gated by `X-Telegram-Init-Data` and
    `ADMIN_IDS` / `GENERATE_ALLOWED_USERNAME`.

## 14. Full Bot Localization (Completed)

- **Full bot message localization (EN/ES):**
  - Added typed `t(source, key, vars)` and `resolveLocale(source)` in
    `src/features/common/i18n.ts` with modular EN/ES catalogs under
    `src/features/common/i18n/` (`core`, `economy`, `battle`, `pokemon`, `admin`)
    and compile-time `Record<MessageKey, string>` parity.
  - Auto-detects locale from Spanish-only command aliases (derived from
    `commands.ts`, e.g. `/tienda`, `/caja`, `/torneo`, `/ayuda`) and
    `ctx.from?.language_code`, falling back to English.
  - Localized all 12 bot feature areas (commands, inline keyboards, conversations,
    callbacks, errors, and admin commands), with per-admin group locale and
    per-player DM locale in group tournaments, plus per-trainer catch alerts on
    group encounters.
  - Extended `tests/harness/testHarness.ts` with `languageCode` and added
    `tests/features/common/i18n.test.ts` verifying key/placeholder parity and
    multi-feature Spanish flows.
