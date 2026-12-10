-- CreateTable
CREATE TABLE "fixed_deliveries" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "recipientName" TEXT NOT NULL,
    "region" TEXT,
    "recipientPhone" TEXT,
    "addressText" TEXT NOT NULL,
    "addressNormalized" TEXT NOT NULL,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "orderCode" TEXT,
    "isStandard" BOOLEAN NOT NULL DEFAULT true,
    "productNotes" TEXT,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fixed_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fixed_deliveries_tenantId_active_idx" ON "fixed_deliveries"("tenantId", "active");

-- CreateIndex
CREATE INDEX "fixed_deliveries_tenantId_region_idx" ON "fixed_deliveries"("tenantId", "region");

-- AddForeignKey
ALTER TABLE "fixed_deliveries" ADD CONSTRAINT "fixed_deliveries_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
