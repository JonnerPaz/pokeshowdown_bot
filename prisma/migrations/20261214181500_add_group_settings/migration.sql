-- AlterTable
ALTER TABLE "GroupChat"
    ADD COLUMN "language" TEXT NOT NULL DEFAULT 'auto',
    ADD COLUMN "scheduled_spawn_interval_hours" INTEGER NOT NULL DEFAULT 6,
    ADD COLUMN "message_spawns_enabled" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "message_spawn_rate" TEXT NOT NULL DEFAULT 'normal',
    ADD COLUMN "encounter_timeout_minutes" INTEGER NOT NULL DEFAULT 2,
    ADD COLUMN "tournament_reward_tier" TEXT NOT NULL DEFAULT 'standard',
    ADD COLUMN "battle_rewards_enabled" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "tournaments_enabled" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "default_tournament_format" TEXT NOT NULL DEFAULT '3v3',
    ADD COLUMN "battles_enabled" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "trades_enabled" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "announce_battle_results" BOOLEAN NOT NULL DEFAULT true;
