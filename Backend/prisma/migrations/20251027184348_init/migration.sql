-- AlterTable
ALTER TABLE "forecastResults" ADD COLUMN     "gas_lower_bound" DECIMAL(12,3),
ADD COLUMN     "gas_upper_bound" DECIMAL(12,3),
ADD COLUMN     "oil_lower_bound" DECIMAL(12,3),
ADD COLUMN     "oil_upper_bound" DECIMAL(12,3),
ADD COLUMN     "water_lower_bound" DECIMAL(12,3),
ADD COLUMN     "water_upper_bound" DECIMAL(12,3);
