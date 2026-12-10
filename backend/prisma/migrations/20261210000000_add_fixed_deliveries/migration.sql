-- CreateTable
CREATE TABLE "fixed_deliveries" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tenantId" TEXT NOT NULL,
    "recipientName" TEXT NOT NULL,
    "region" TEXT,
    "recipientPhone" TEXT,
    "addressText" TEXT NOT NULL,
    "addressNormalized" TEXT NOT NULL,
    "lat" REAL,
    "lng" REAL,
    "orderCode" TEXT,
    "isStandard" BOOLEAN NOT NULL DEFAULT true,
    "productNotes" TEXT,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "fixed_deliveries_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "fixed_deliveries_tenantId_active_idx" ON "fixed_deliveries"("tenantId", "active");

-- CreateIndex
CREATE INDEX "fixed_deliveries_tenantId_region_idx" ON "fixed_deliveries"("tenantId", "region");
