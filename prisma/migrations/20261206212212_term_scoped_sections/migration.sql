-- AlterTable
ALTER TABLE "Meeting" ADD COLUMN     "date" TEXT;

-- AlterTable
ALTER TABLE "Section" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "attrCodes" TEXT,
ADD COLUMN     "attributes" TEXT,
ADD COLUMN     "gradeMode" TEXT,
ADD COLUMN     "term" TEXT NOT NULL DEFAULT '';

-- DropIndex
DROP INDEX "Section_crn_key";

-- CreateIndex
CREATE UNIQUE INDEX "Section_crn_term_key" ON "Section"("crn", "term");
