/*
  Warnings:

  - Added the required column `calendar_day` to the `measurements` table without a default value. This is not possible if the table is not empty.
  - Added the required column `hours_present` to the `productionRecords` table without a default value. This is not possible if the table is not empty.
  - Added the required column `is_complete` to the `productionRecords` table without a default value. This is not possible if the table is not empty.
  - Added the required column `oil_volume_bbl` to the `productionRecords` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "measurements" ADD COLUMN     "calendar_day" DATE NOT NULL;

-- AlterTable
ALTER TABLE "productionRecords" ADD COLUMN     "hours_present" INTEGER NOT NULL,
ADD COLUMN     "is_complete" BOOLEAN NOT NULL,
ADD COLUMN     "last_calculated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "oil_volume_bbl" DECIMAL(12,3) NOT NULL;

-- CreateIndex
CREATE INDEX "measurements_well_id_calendar_day_idx" ON "measurements"("well_id", "calendar_day");
