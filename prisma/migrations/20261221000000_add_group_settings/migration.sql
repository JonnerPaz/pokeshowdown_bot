-- Add per-group progression cap settings (shiny_cap default 10, evolve_cap default 3)
ALTER TABLE "GroupChat"
  ADD COLUMN IF NOT EXISTS "shiny_cap" INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS "evolve_cap" INTEGER NOT NULL DEFAULT 3;
