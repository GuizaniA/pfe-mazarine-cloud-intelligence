-- AlterTable
ALTER TABLE "interventions" ADD COLUMN     "affects_production" BOOLEAN DEFAULT false,
ADD COLUMN     "planned_well_status" "WellStatus",
ADD COLUMN     "type" VARCHAR(50);
