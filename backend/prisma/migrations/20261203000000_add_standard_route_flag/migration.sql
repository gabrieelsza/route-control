-- AlterTable
ALTER TABLE "routes" ADD COLUMN "isStandard" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "routes_tenantId_isStandard_idx" ON "routes"("tenantId", "isStandard");
