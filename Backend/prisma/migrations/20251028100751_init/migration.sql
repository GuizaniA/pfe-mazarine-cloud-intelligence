/*
  Warnings:

  - You are about to drop the column `oil_lower_bound` on the `forecastResults` table. All the data in the column will be lost.
  - You are about to drop the column `oil_upper_bound` on the `forecastResults` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "forecastResults" DROP COLUMN "oil_lower_bound",
DROP COLUMN "oil_upper_bound";
