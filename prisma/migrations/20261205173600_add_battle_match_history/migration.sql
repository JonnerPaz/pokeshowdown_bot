-- CreateTable
CREATE TABLE "BattleMatch" (
    "id" SERIAL NOT NULL,
    "room_code" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "is_cpu" BOOLEAN NOT NULL DEFAULT false,
    "player1_telegram_id" BIGINT NOT NULL,
    "player1_username" TEXT NOT NULL,
    "player1_team" JSON NOT NULL,
    "player2_telegram_id" BIGINT,
    "player2_username" TEXT NOT NULL,
    "player2_team" JSON NOT NULL,
    "winner_telegram_id" BIGINT,
    "winner_side" TEXT,
    "finish_reason" TEXT NOT NULL,
    "turns_played" INTEGER NOT NULL DEFAULT 0,
    "finished_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BattleMatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BattleMatch_player1_telegram_id_finished_at_idx" ON "BattleMatch"("player1_telegram_id", "finished_at" DESC);

-- CreateIndex
CREATE INDEX "BattleMatch_player2_telegram_id_finished_at_idx" ON "BattleMatch"("player2_telegram_id", "finished_at" DESC);
