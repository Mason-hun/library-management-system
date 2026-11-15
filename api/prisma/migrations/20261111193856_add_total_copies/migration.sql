/*
  Warnings:

  - You are about to drop the `_BookToGenre_legacy_backup` table. If the table is not empty, all the data it contains will be lost.

*/
-- AlterTable
ALTER TABLE "Book" ADD COLUMN     "totalCopies" INTEGER NOT NULL DEFAULT 5;

-- DropTable
DROP TABLE "_BookToGenre_legacy_backup";
