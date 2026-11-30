-- CreateTable
CREATE TABLE "tenants" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "document" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "defaultOriginAddress" TEXT,
    "defaultOriginLat" REAL,
    "defaultOriginLng" REAL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tenantId" TEXT,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "vehicleInfo" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "users_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "deliveries" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tenantId" TEXT NOT NULL,
    "recipientName" TEXT NOT NULL,
    "recipientPhone" TEXT,
    "addressText" TEXT NOT NULL,
    "addressNormalized" TEXT NOT NULL,
    "lat" REAL,
    "lng" REAL,
    "orderCode" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "currentRouteId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "deliveries_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "deliveries_currentRouteId_fkey" FOREIGN KEY ("currentRouteId") REFERENCES "routes" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "routes" (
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

-- CreateTable
CREATE TABLE "route_stops" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tenantId" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "deliveryId" TEXT NOT NULL,
    "sequenceOrder" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "completedByDriverId" TEXT,
    "executedAt" DATETIME,
    "receiverName" TEXT,
    "failureReason" TEXT,
    "executionNotes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "route_stops_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "route_stops_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "routes" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "route_stops_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "deliveries" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "route_stops_completedByDriverId_fkey" FOREIGN KEY ("completedByDriverId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "delivery_status_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tenantId" TEXT NOT NULL,
    "deliveryId" TEXT NOT NULL,
    "routeId" TEXT,
    "routeStopId" TEXT,
    "changedByUserId" TEXT NOT NULL,
    "previousStatus" TEXT NOT NULL,
    "newStatus" TEXT NOT NULL,
    "reason" TEXT,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "delivery_status_logs_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "delivery_status_logs_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "deliveries" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "delivery_status_logs_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "routes" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "delivery_status_logs_routeStopId_fkey" FOREIGN KEY ("routeStopId") REFERENCES "route_stops" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "delivery_status_logs_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "geocode_cache" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "addressNormalized" TEXT NOT NULL,
    "formattedAddress" TEXT NOT NULL,
    "lat" REAL NOT NULL,
    "lng" REAL NOT NULL,
    "provider" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_tenantId_role_active_idx" ON "users"("tenantId", "role", "active");

-- CreateIndex
CREATE INDEX "deliveries_tenantId_status_idx" ON "deliveries"("tenantId", "status");

-- CreateIndex
CREATE INDEX "deliveries_tenantId_currentRouteId_idx" ON "deliveries"("tenantId", "currentRouteId");

-- CreateIndex
CREATE INDEX "deliveries_tenantId_createdAt_idx" ON "deliveries"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "routes_tenantId_routeDate_status_idx" ON "routes"("tenantId", "routeDate", "status");

-- CreateIndex
CREATE INDEX "routes_tenantId_driverId_status_idx" ON "routes"("tenantId", "driverId", "status");

-- CreateIndex
CREATE INDEX "route_stops_tenantId_routeId_sequenceOrder_idx" ON "route_stops"("tenantId", "routeId", "sequenceOrder");

-- CreateIndex
CREATE INDEX "route_stops_tenantId_deliveryId_idx" ON "route_stops"("tenantId", "deliveryId");

-- CreateIndex
CREATE INDEX "delivery_status_logs_tenantId_deliveryId_createdAt_idx" ON "delivery_status_logs"("tenantId", "deliveryId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "geocode_cache_addressNormalized_key" ON "geocode_cache"("addressNormalized");
