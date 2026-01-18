-- DropIndex
DROP INDEX "forecastResults_well_id_key";

-- AlterTable
ALTER TABLE "forecastResults" ALTER COLUMN "run_timestamp" DROP DEFAULT;
