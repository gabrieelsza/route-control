-- CreateTable
CREATE TABLE "route_location_pings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tenantId" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "lat" REAL NOT NULL,
    "lng" REAL NOT NULL,
    "accuracyMeters" REAL,
    "heading" REAL,
    "speedMps" REAL,
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "route_location_pings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "route_location_pings_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "routes" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "route_location_pings_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_routes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tenantId" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "routeDate" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "originAddress" TEXT NOT NULL,
    "originLat" REAL,
    "originLng" REAL,
    "returnToBase" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "trackingConsentStatus" TEXT NOT NULL DEFAULT 'NOT_ASKED',
    "trackingConsentUpdatedAt" DATETIME,
    "lastLocationLat" REAL,
    "lastLocationLng" REAL,
    "lastLocationAccuracyMeters" REAL,
    "lastLocationHeading" REAL,
    "lastLocationSpeedMps" REAL,
    "lastLocationAt" DATETIME,
    "estimatedDistanceMeters" INTEGER,
    "estimatedDurationSeconds" INTEGER,
    "baselineDistanceMeters" INTEGER,
    "estimatedSavingsMeters" INTEGER,
    "publishedAt" DATETIME,
    "startedAt" DATETIME,
    "completedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "routes_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "routes_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_routes" ("baselineDistanceMeters", "completedAt", "createdAt", "driverId", "estimatedDistanceMeters", "estimatedDurationSeconds", "estimatedSavingsMeters", "id", "notes", "originAddress", "originLat", "originLng", "publishedAt", "returnToBase", "routeDate", "startedAt", "status", "tenantId", "title", "updatedAt") SELECT "baselineDistanceMeters", "completedAt", "createdAt", "driverId", "estimatedDistanceMeters", "estimatedDurationSeconds", "estimatedSavingsMeters", "id", "notes", "originAddress", "originLat", "originLng", "publishedAt", "returnToBase", "routeDate", "startedAt", "status", "tenantId", "title", "updatedAt" FROM "routes";
DROP TABLE "routes";
ALTER TABLE "new_routes" RENAME TO "routes";
CREATE INDEX "routes_tenantId_routeDate_status_idx" ON "routes"("tenantId", "routeDate", "status");
CREATE INDEX "routes_tenantId_driverId_status_idx" ON "routes"("tenantId", "driverId", "status");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "route_location_pings_tenantId_routeId_recordedAt_idx" ON "route_location_pings"("tenantId", "routeId", "recordedAt");

-- CreateIndex
CREATE INDEX "route_location_pings_tenantId_driverId_recordedAt_idx" ON "route_location_pings"("tenantId", "driverId", "recordedAt");
