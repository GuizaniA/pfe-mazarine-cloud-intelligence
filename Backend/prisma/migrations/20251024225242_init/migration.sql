/*
  Warnings:

  - A unique constraint covering the columns `[well_id,forecast_date,run_timestamp,mode]` on the table `forecastResults` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "forecastResults_well_id_forecast_date_run_timestamp_mode_key" ON "forecastResults"("well_id", "forecast_date", "run_timestamp", "mode");
