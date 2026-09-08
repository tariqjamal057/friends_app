-- AlterTable
ALTER TABLE "creator_profiles" ADD COLUMN     "age" INTEGER,
ADD COLUMN     "gender" TEXT,
ADD COLUMN     "idDocumentUploadedAt" TIMESTAMP(3),
ADD COLUMN     "idDocumentUrl" TEXT,
ADD COLUMN     "sexuality" TEXT,
ADD COLUMN     "weightKg" INTEGER,
ADD COLUMN     "whatsapp" TEXT;
