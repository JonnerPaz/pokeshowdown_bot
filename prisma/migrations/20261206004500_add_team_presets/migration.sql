-- CreateTable
CREATE TABLE "TeamPreset" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "format" TEXT NOT NULL DEFAULT '3v3',
    "pokemon_ids" INTEGER[],
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeamPreset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TeamPreset_user_id_updated_at_idx" ON "TeamPreset"("user_id", "updated_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "TeamPreset_user_id_name_key" ON "TeamPreset"("user_id", "name");

-- AddForeignKey
ALTER TABLE "TeamPreset" ADD CONSTRAINT "TeamPreset_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
