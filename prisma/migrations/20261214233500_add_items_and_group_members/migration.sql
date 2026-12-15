-- AlterTable
ALTER TABLE "User"
    ADD COLUMN "rare_candies" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "incenses" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "GroupMember" (
    "id" SERIAL NOT NULL,
    "chat_id" BIGINT NOT NULL,
    "telegram_id" BIGINT NOT NULL,
    "last_seen_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupMember_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GroupMember_chat_id_telegram_id_key" ON "GroupMember"("chat_id", "telegram_id");

-- CreateIndex
CREATE INDEX "GroupMember_chat_id_last_seen_at_idx" ON "GroupMember"("chat_id", "last_seen_at");
