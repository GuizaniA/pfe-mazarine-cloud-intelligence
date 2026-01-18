/*
  Warnings:

  - A unique constraint covering the columns `[well_id]` on the table `forecastResults` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "forecastResults_well_id_key" ON "forecastResults"("well_id");
