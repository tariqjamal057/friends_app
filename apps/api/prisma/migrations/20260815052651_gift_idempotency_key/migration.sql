/*
  Warnings:

  - A unique constraint covering the columns `[idempotencyKey]` on the table `gifts` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `idempotencyKey` to the `gifts` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "gifts" ADD COLUMN     "idempotencyKey" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "gifts_idempotencyKey_key" ON "gifts"("idempotencyKey");
