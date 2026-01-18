/*
  Warnings:

  - Added the required column `predicted_water` to the `forecastResults` table without a default value. This is not possible if the table is not empty.
  - Added the required column `status` to the `forecastResults` table without a default value. This is not possible if the table is not empty.
  - Added the required column `train_end` to the `forecastResults` table without a default value. This is not possible if the table is not empty.
  - Added the required column `train_start` to the `forecastResults` table without a default value. This is not possible if the table is not empty.
  - Made the column `planned_well_status` on table `interventions` required. This step will fail if there are existing NULL values in that column.

*/
-- CreateEnum
CREATE TYPE "ForecastMode" AS ENUM ('STUB', 'SAGEMAKER');

-- CreateEnum
CREATE TYPE "ForecastStatus" AS ENUM ('QUEUED', 'RUNNING', 'FAILED', 'COMPLETED');

-- AlterTable
ALTER TABLE "forecastResults" ADD COLUMN     "completed_at" TIMESTAMP(3),
ADD COLUMN     "error" TEXT,
ADD COLUMN     "horizon_days" INTEGER,
ADD COLUMN     "mode" "ForecastMode",
ADD COLUMN     "predicted_water" DECIMAL(12,3) NOT NULL,
ADD COLUMN     "started_at" TIMESTAMP(3),
ADD COLUMN     "status" "ForecastStatus" NOT NULL,
ADD COLUMN     "train_end" DATE NOT NULL,
ADD COLUMN     "train_start" DATE NOT NULL;

-- AlterTable
ALTER TABLE "interventions" ALTER COLUMN "planned_well_status" SET NOT NULL;

-- CreateIndex
CREATE INDEX "forecastResults_well_id_run_timestamp_idx" ON "forecastResults"("well_id", "run_timestamp");
