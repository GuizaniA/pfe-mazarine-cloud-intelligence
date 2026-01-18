-- CreateEnum
CREATE TYPE "InterventionStatus" AS ENUM ('PENDING', 'APPROVED', 'COMPLETED', 'CANCELLED', 'REJECTED');

-- CreateEnum
CREATE TYPE "MeasurementSource" AS ENUM ('UPLOAD', 'MANUAL');

-- CreateEnum
CREATE TYPE "WellStatus" AS ENUM ('NEW', 'DRILLING', 'COMPLETED', 'PRODUCING', 'SHUT_IN', 'ABANDONED', 'MAINTENANCE');

-- CreateTable
CREATE TABLE "contour_points" (
    "point_id" TEXT NOT NULL,
    "field_id" TEXT NOT NULL,
    "longitude" DECIMAL(12,6) NOT NULL,
    "latitude" DECIMAL(12,6) NOT NULL,
    "z" DECIMAL(12,6) DEFAULT 0,

    CONSTRAINT "contour_points_pkey" PRIMARY KEY ("point_id")
);

-- CreateTable
CREATE TABLE "fields" (
    "field_id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "grant_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "area" DECIMAL(12,3),
    "location" VARCHAR(100),

    CONSTRAINT "fields_pkey" PRIMARY KEY ("field_id")
);

-- CreateTable
CREATE TABLE "forecastResults" (
    "forecast_id" TEXT NOT NULL,
    "well_id" TEXT NOT NULL,
    "forecast_date" TIMESTAMP(3) NOT NULL,
    "predicted_oil" DECIMAL(12,3) NOT NULL,
    "predicted_gas" DECIMAL(12,3) NOT NULL,
    "upper_bound" DECIMAL(12,3) NOT NULL,
    "lower_bound" DECIMAL(12,3) NOT NULL,
    "model_used" VARCHAR(100) NOT NULL,
    "run_timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "forecastResults_pkey" PRIMARY KEY ("forecast_id")
);

-- CreateTable
CREATE TABLE "groups" (
    "group_id" TEXT NOT NULL,
    "external_id" VARCHAR(100),
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(255),

    CONSTRAINT "groups_pkey" PRIMARY KEY ("group_id")
);

-- CreateTable
CREATE TABLE "interventions" (
    "intervention_id" TEXT NOT NULL,
    "well_id" TEXT NOT NULL,
    "scheduled_start" TIMESTAMP(3) NOT NULL,
    "scheduled_end" TIMESTAMP(3) NOT NULL,
    "cost_estimate" DECIMAL(65,30),
    "requested_by" TEXT NOT NULL,
    "processed_by" TEXT,
    "processed_at" TIMESTAMP(3),
    "status" "InterventionStatus" NOT NULL DEFAULT 'PENDING',
    "description" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "interventions_pkey" PRIMARY KEY ("intervention_id")
);

-- CreateTable
CREATE TABLE "interventionReports" (
    "report_id" TEXT NOT NULL,
    "intervention_id" TEXT NOT NULL,
    "actual_start" TIMESTAMP(3) NOT NULL,
    "actual_end" TIMESTAMP(3) NOT NULL,
    "actual_cost" DECIMAL(65,30),
    "photo_before" VARCHAR(255),
    "photo_after" VARCHAR(255),
    "summary" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "interventionReports_pkey" PRIMARY KEY ("report_id")
);

-- CreateTable
CREATE TABLE "measurements" (
    "measurement_id" TEXT NOT NULL,
    "well_id" TEXT NOT NULL,
    "user_id" TEXT,
    "stage_id" TEXT NOT NULL,
    "upload_id" TEXT,
    "source" "MeasurementSource" NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "pressure" DECIMAL(12,3) NOT NULL,
    "temperature" DECIMAL(12,3) NOT NULL,
    "oil_flow" DECIMAL(12,3) NOT NULL,
    "water_flow" DECIMAL(12,3) NOT NULL,
    "gas_flow_raw" DECIMAL(12,3),
    "gas_rate_Sm3" DECIMAL(12,3) NOT NULL,
    "gas_rate_SCF" DECIMAL(12,3),
    "ambient_temp_f" DECIMAL(12,3),
    "pressure_psig" DECIMAL(12,3),
    "temp_f" DECIMAL(12,3),
    "oil_rate" DECIMAL(12,3),
    "water_rate" DECIMAL(12,3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "measurements_pkey" PRIMARY KEY ("measurement_id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "notification_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "event_type" VARCHAR(50) NOT NULL,
    "event_timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_read" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("notification_id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "permission_id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(100) NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("permission_id")
);

-- CreateTable
CREATE TABLE "productionRecords" (
    "record_id" TEXT NOT NULL,
    "well_id" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "oil_volume" DECIMAL(12,3) NOT NULL,
    "gas_volume" DECIMAL(12,3) NOT NULL,
    "water_volume" DECIMAL(12,3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "productionRecords_pkey" PRIMARY KEY ("record_id")
);

-- CreateTable
CREATE TABLE "roles" (
    "role_id" TEXT NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "description" VARCHAR(255) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("role_id")
);

-- CreateTable
CREATE TABLE "separatorStages" (
    "stage_id" TEXT NOT NULL,
    "well_id" TEXT,
    "name" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "description" TEXT,

    CONSTRAINT "separatorStages_pkey" PRIMARY KEY ("stage_id")
);

-- CreateTable
CREATE TABLE "uploadRecords" (
    "upload_id" TEXT NOT NULL,
    "user_id" TEXT,
    "file_name" VARCHAR(255) NOT NULL,
    "s3_key" VARCHAR(255) NOT NULL,
    "upload_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "checksum" VARCHAR(64) NOT NULL,

    CONSTRAINT "uploadRecords_pkey" PRIMARY KEY ("upload_id")
);

-- CreateTable
CREATE TABLE "users" (
    "user_id" TEXT NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "first_name" VARCHAR(50),
    "last_name" VARCHAR(50),
    "phone" VARCHAR(50),
    "password_hash" VARCHAR(255),
    "sso_provider_id" TEXT,
    "job_title" VARCHAR(100),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "field_id" TEXT,
    "token_version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "wells" (
    "well_id" TEXT NOT NULL,
    "field_id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "longitude" DECIMAL(9,6) NOT NULL,
    "latitude" DECIMAL(9,6) NOT NULL,
    "status" "WellStatus" NOT NULL DEFAULT 'NEW',
    "drilled_at" TIMESTAMP(3),
    "reservoir" VARCHAR(100),

    CONSTRAINT "wells_pkey" PRIMARY KEY ("well_id")
);

-- CreateTable
CREATE TABLE "_GroupToUser" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_GroupToUser_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_GroupToRole" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_GroupToRole_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_PermissionToRole" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_PermissionToRole_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_RoleToUser" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_RoleToUser_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "contour_points_field_id_idx" ON "contour_points"("field_id");

-- CreateIndex
CREATE INDEX "contour_points_longitude_latitude_idx" ON "contour_points"("longitude", "latitude");

-- CreateIndex
CREATE INDEX "forecastResults_well_id_forecast_date_idx" ON "forecastResults"("well_id", "forecast_date");

-- CreateIndex
CREATE UNIQUE INDEX "groups_external_id_key" ON "groups"("external_id");

-- CreateIndex
CREATE UNIQUE INDEX "groups_name_key" ON "groups"("name");

-- CreateIndex
CREATE INDEX "interventions_well_id_idx" ON "interventions"("well_id");

-- CreateIndex
CREATE UNIQUE INDEX "interventionReports_intervention_id_key" ON "interventionReports"("intervention_id");

-- CreateIndex
CREATE INDEX "measurements_well_id_timestamp_upload_id_stage_id_idx" ON "measurements"("well_id", "timestamp", "upload_id", "stage_id");

-- CreateIndex
CREATE UNIQUE INDEX "measurements_upload_id_well_id_stage_id_timestamp_key" ON "measurements"("upload_id", "well_id", "stage_id", "timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_name_key" ON "permissions"("name");

-- CreateIndex
CREATE INDEX "productionRecords_well_id_timestamp_idx" ON "productionRecords"("well_id", "timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "productionRecords_well_id_timestamp_key" ON "productionRecords"("well_id", "timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "separatorStages_well_id_key" ON "separatorStages"("well_id");

-- CreateIndex
CREATE UNIQUE INDEX "separatorStages_name_key" ON "separatorStages"("name");

-- CreateIndex
CREATE UNIQUE INDEX "separatorStages_sequence_key" ON "separatorStages"("sequence");

-- CreateIndex
CREATE UNIQUE INDEX "uploadRecords_checksum_key" ON "uploadRecords"("checksum");

-- CreateIndex
CREATE INDEX "uploadRecords_user_id_idx" ON "uploadRecords"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_sso_provider_id_key" ON "users"("sso_provider_id");

-- CreateIndex
CREATE INDEX "wells_field_id_idx" ON "wells"("field_id");

-- CreateIndex
CREATE INDEX "wells_status_idx" ON "wells"("status");

-- CreateIndex
CREATE INDEX "wells_longitude_latitude_idx" ON "wells"("longitude", "latitude");

-- CreateIndex
CREATE INDEX "_GroupToUser_B_index" ON "_GroupToUser"("B");

-- CreateIndex
CREATE INDEX "_GroupToRole_B_index" ON "_GroupToRole"("B");

-- CreateIndex
CREATE INDEX "_PermissionToRole_B_index" ON "_PermissionToRole"("B");

-- CreateIndex
CREATE INDEX "_RoleToUser_B_index" ON "_RoleToUser"("B");

-- AddForeignKey
ALTER TABLE "contour_points" ADD CONSTRAINT "contour_points_field_id_fkey" FOREIGN KEY ("field_id") REFERENCES "fields"("field_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "forecastResults" ADD CONSTRAINT "forecastResults_well_id_fkey" FOREIGN KEY ("well_id") REFERENCES "wells"("well_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interventions" ADD CONSTRAINT "interventions_well_id_fkey" FOREIGN KEY ("well_id") REFERENCES "wells"("well_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interventions" ADD CONSTRAINT "interventions_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interventions" ADD CONSTRAINT "interventions_processed_by_fkey" FOREIGN KEY ("processed_by") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interventionReports" ADD CONSTRAINT "interventionReports_intervention_id_fkey" FOREIGN KEY ("intervention_id") REFERENCES "interventions"("intervention_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "measurements" ADD CONSTRAINT "measurements_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "separatorStages"("stage_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "measurements" ADD CONSTRAINT "measurements_well_id_fkey" FOREIGN KEY ("well_id") REFERENCES "wells"("well_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "measurements" ADD CONSTRAINT "measurements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "measurements" ADD CONSTRAINT "measurements_upload_id_fkey" FOREIGN KEY ("upload_id") REFERENCES "uploadRecords"("upload_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "productionRecords" ADD CONSTRAINT "productionRecords_well_id_fkey" FOREIGN KEY ("well_id") REFERENCES "wells"("well_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "separatorStages" ADD CONSTRAINT "separatorStages_well_id_fkey" FOREIGN KEY ("well_id") REFERENCES "wells"("well_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "uploadRecords" ADD CONSTRAINT "uploadRecords_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_field_id_fkey" FOREIGN KEY ("field_id") REFERENCES "fields"("field_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wells" ADD CONSTRAINT "wells_field_id_fkey" FOREIGN KEY ("field_id") REFERENCES "fields"("field_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_GroupToUser" ADD CONSTRAINT "_GroupToUser_A_fkey" FOREIGN KEY ("A") REFERENCES "groups"("group_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_GroupToUser" ADD CONSTRAINT "_GroupToUser_B_fkey" FOREIGN KEY ("B") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_GroupToRole" ADD CONSTRAINT "_GroupToRole_A_fkey" FOREIGN KEY ("A") REFERENCES "groups"("group_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_GroupToRole" ADD CONSTRAINT "_GroupToRole_B_fkey" FOREIGN KEY ("B") REFERENCES "roles"("role_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PermissionToRole" ADD CONSTRAINT "_PermissionToRole_A_fkey" FOREIGN KEY ("A") REFERENCES "permissions"("permission_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PermissionToRole" ADD CONSTRAINT "_PermissionToRole_B_fkey" FOREIGN KEY ("B") REFERENCES "roles"("role_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_RoleToUser" ADD CONSTRAINT "_RoleToUser_A_fkey" FOREIGN KEY ("A") REFERENCES "roles"("role_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_RoleToUser" ADD CONSTRAINT "_RoleToUser_B_fkey" FOREIGN KEY ("B") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;
