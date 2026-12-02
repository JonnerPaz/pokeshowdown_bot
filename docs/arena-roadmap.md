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

## 3. Engine Depth & Stat Fidelity

- **Persist base stats at catch/evolution time:** Store PokeAPI base stats in
  PostgreSQL when catching or evolving so outlier species (such as _Blissey_ or
  _Shuckle_) use exact stats while still keeping **zero PokeAPI calls** during
  battles (with `deriveBaseStats` as fallback).
- **Additional Showdown mechanics:**
  - Held items (_Leftovers_, _Focus Sash_, _Life Orb_, _Choice Scarf/Band/Specs_).
  - Weather and entry hazards (_Stealth Rock_, _Spikes_, _Rain_, _Sun_).
  - Flinching, confusion, multi-hit moves, and per-species move customization.

## 4. Match History & Client Test Coverage

- **Battle history (`BattleMatch`):** Add a Prisma model to persist completed
  matches (opponent, format, teams, winner, finish reason, timestamp) and expose
  a history view in the Mini App.
- **Expanded client test suite:** Add unit tests covering `render.ts`, `i18n.ts`,
  `dom.ts`, `api.ts`, and `main.ts` state transitions in addition to `sse.ts`.
