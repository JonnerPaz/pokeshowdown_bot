-- CreateTable
CREATE TABLE "GroupChat" (
    "id" SERIAL NOT NULL,
    "chat_id" BIGINT NOT NULL,
    "title" TEXT,
    "scheduled_spawns_enabled" BOOLEAN NOT NULL DEFAULT true,
    "last_spawn_at" TIMESTAMP(6),
    "last_message_at" TIMESTAMP(6),
    "consecutive_missed" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupChat_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GroupChat_chat_id_key" ON "GroupChat"("chat_id");
