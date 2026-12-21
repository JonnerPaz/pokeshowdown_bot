-- Add configurable per-group settings columns to GroupChat (preserves existing rows and RLS)
ALTER TABLE "GroupChat"
  ADD COLUMN "message_spawns_enabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "spawn_frequency" TEXT NOT NULL DEFAULT 'normal',
  ADD COLUMN "encounter_timeout_sec" INTEGER NOT NULL DEFAULT 120,
  ADD COLUMN "shiny_cap" INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN "evolve_cap" INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN "trades_enabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "battles_enabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "tournaments_enabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "language" TEXT NOT NULL DEFAULT 'auto';
