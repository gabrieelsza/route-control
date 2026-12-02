-- AlterTable
ALTER TABLE "routes" ADD COLUMN "notes" TEXT;

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN "defaultProductNotes" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_deliveries" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tenantId" TEXT NOT NULL,
    "recipientName" TEXT NOT NULL,
    "recipientPhone" TEXT,
    "addressText" TEXT NOT NULL,
    "addressNormalized" TEXT NOT NULL,
    "lat" REAL,
    "lng" REAL,
    "orderCode" TEXT,
    "isStandard" BOOLEAN NOT NULL DEFAULT false,
    "productNotes" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "currentRouteId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "deliveries_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "deliveries_currentRouteId_fkey" FOREIGN KEY ("currentRouteId") REFERENCES "routes" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_deliveries" ("addressNormalized", "addressText", "createdAt", "currentRouteId", "id", "lat", "lng", "notes", "orderCode", "recipientName", "recipientPhone", "status", "tenantId", "updatedAt") SELECT "addressNormalized", "addressText", "createdAt", "currentRouteId", "id", "lat", "lng", "notes", "orderCode", "recipientName", "recipientPhone", "status", "tenantId", "updatedAt" FROM "deliveries";
DROP TABLE "deliveries";
ALTER TABLE "new_deliveries" RENAME TO "deliveries";
CREATE INDEX "deliveries_tenantId_status_idx" ON "deliveries"("tenantId", "status");
CREATE INDEX "deliveries_tenantId_currentRouteId_idx" ON "deliveries"("tenantId", "currentRouteId");
CREATE INDEX "deliveries_tenantId_createdAt_idx" ON "deliveries"("tenantId", "createdAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
