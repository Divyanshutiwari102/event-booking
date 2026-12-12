/*
  Warnings:

  - Added the required column `unitPricePaise` to the `Booking` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "unitPricePaise" INTEGER NOT NULL;
