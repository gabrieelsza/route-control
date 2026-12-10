import 'dotenv/config';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  PILOT_ORIGIN_ADDRESS,
  PILOT_ORIGIN_LAT,
  PILOT_ORIGIN_LNG,
  PILOT_TENANT_ID,
  SABIN_FIXED_DELIVERIES,
  normalizeAddress,
} from './sabinBrasiliaEntornoData.js';

interface NeonSqlResponse {
  rows?: Array<Record<string, unknown>>;
  rowCount?: number;
  message?: string;
  code?: string;
}

function getConnectionInfo(): { connectionString: string; endpoint: string } {
  const rawUrl = process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim();
  if (!rawUrl || !rawUrl.startsWith('postgres')) {
    throw new Error('DIRECT_URL ou DATABASE_URL PostgreSQL não encontrada no ambiente.');
  }

  const parsed = new URL(rawUrl);
  // Remove pgbouncer=true para uso no endpoint HTTP direto
  parsed.searchParams.delete('pgbouncer');
  const endpoint = `https://${parsed.hostname}/sql`;
  return {
    connectionString: parsed.toString(),
    endpoint,
  };
}

async function neonQuery(
  endpoint: string,
  connectionString: string,
  query: string,
  params: unknown[] = []
): Promise<NeonSqlResponse> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Neon-Connection-String': connectionString,
    },
    body: JSON.stringify({ query, params }),
  });

  const payload = (await response.json()) as NeonSqlResponse;
  if (!response.ok) {
    throw new Error(
      `Neon SQL HTTP ${response.status}: ${payload.message ?? JSON.stringify(payload)}`
    );
  }
  return payload;
}

async function ensureFixedDeliveriesMigration(
  endpoint: string,
  connectionString: string
): Promise<boolean> {
  const migrationName = '20261210000000_add_fixed_deliveries';
  const check = await neonQuery(
    endpoint,
    connectionString,
    `SELECT "migration_name" FROM "_prisma_migrations" WHERE "migration_name" = $1 AND "rolled_back_at" IS NULL LIMIT 1`,
    [migrationName]
  );

  if ((check.rows?.length ?? 0) > 0) {
    return false;
  }

  const migrationPath = join(
    process.cwd(),
    'prisma-pg',
    'migrations',
    migrationName,
    'migration.sql'
  );
  const migrationSql = readFileSync(migrationPath, 'utf8');
  const checksum = createHash('sha256').update(migrationSql).digest('hex');

  // Executa cada statement DDL separadamente no endpoint HTTP
  await neonQuery(
    endpoint,
    connectionString,
    `CREATE TABLE IF NOT EXISTS "fixed_deliveries" (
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
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "fixed_deliveries_pkey" PRIMARY KEY ("id")
    )`
  );

  await neonQuery(
    endpoint,
    connectionString,
    `CREATE INDEX IF NOT EXISTS "fixed_deliveries_tenantId_active_idx" ON "fixed_deliveries"("tenantId", "active")`
  );

  await neonQuery(
    endpoint,
    connectionString,
    `CREATE INDEX IF NOT EXISTS "fixed_deliveries_tenantId_region_idx" ON "fixed_deliveries"("tenantId", "region")`
  );

  const fkCheck = await neonQuery(
    endpoint,
    connectionString,
    `SELECT 1 FROM pg_constraint WHERE conname = 'fixed_deliveries_tenantId_fkey' LIMIT 1`
  );
  if ((fkCheck.rows?.length ?? 0) === 0) {
    await neonQuery(
      endpoint,
      connectionString,
      `ALTER TABLE "fixed_deliveries" ADD CONSTRAINT "fixed_deliveries_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE`
    );
  }

  await neonQuery(
    endpoint,
    connectionString,
    `INSERT INTO "_prisma_migrations" ("id", "checksum", "finished_at", "migration_name", "logs", "rolled_back_at", "started_at", "applied_steps_count")
     VALUES ($1, $2, NOW(), $3, NULL, NULL, NOW(), 1)`,
    [randomUUID(), checksum, migrationName]
  );

  return true;
}

async function main(): Promise<void> {
  const cleanDemo = process.argv.includes('--clean-demo');
  const { endpoint, connectionString } = getConnectionInfo();

  console.log(`[syncNeonHttp] Conectando via HTTPS em ${endpoint}...`);
  const appliedMigration = await ensureFixedDeliveriesMigration(endpoint, connectionString);
  console.log(
    appliedMigration
      ? '[syncNeonHttp] Migração 20261210000000_add_fixed_deliveries aplicada no Neon.'
      : '[syncNeonHttp] Migração 20261210000000_add_fixed_deliveries já estava aplicada no Neon.'
  );

  const tenantRes = await neonQuery(
    endpoint,
    connectionString,
    `SELECT "id", "name" FROM "tenants" WHERE "id" = $1 OR "name" ILIKE '%Messias%' ORDER BY CASE WHEN "id" = $1 THEN 0 ELSE 1 END LIMIT 1`,
    [PILOT_TENANT_ID]
  );

  const tenant = tenantRes.rows?.[0] as { id: string; name: string } | undefined;
  if (!tenant) {
    throw new Error('Empresa/perfil do Messias não encontrada no Neon PostgreSQL.');
  }

  if (cleanDemo) {
    console.log(`[syncNeonHttp] Limpando rotas e entregas de teste de "${tenant.name}" (${tenant.id})...`);
    await neonQuery(endpoint, connectionString, `DELETE FROM "route_location_pings" WHERE "tenantId" = $1`, [tenant.id]);
    await neonQuery(endpoint, connectionString, `DELETE FROM "delivery_status_logs" WHERE "tenantId" = $1`, [tenant.id]);
    await neonQuery(endpoint, connectionString, `DELETE FROM "route_stops" WHERE "tenantId" = $1`, [tenant.id]);
    await neonQuery(endpoint, connectionString, `DELETE FROM "deliveries" WHERE "tenantId" = $1`, [tenant.id]);
    await neonQuery(endpoint, connectionString, `DELETE FROM "routes" WHERE "tenantId" = $1`, [tenant.id]);
  }

  // Upsert origem base no cache de geocodificação
  await neonQuery(
    endpoint,
    connectionString,
    `INSERT INTO "geocode_cache" ("id", "addressNormalized", "formattedAddress", "lat", "lng", "provider", "createdAt", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, 'OSM', NOW(), NOW())
     ON CONFLICT ("addressNormalized") DO UPDATE SET
       "formattedAddress" = EXCLUDED."formattedAddress",
       "lat" = EXCLUDED."lat",
       "lng" = EXCLUDED."lng",
       "updatedAt" = NOW()`,
    [
      'geo-messias-base',
      normalizeAddress(PILOT_ORIGIN_ADDRESS),
      PILOT_ORIGIN_ADDRESS,
      PILOT_ORIGIN_LAT,
      PILOT_ORIGIN_LNG,
    ]
  );

  let geocodedCount = 0;
  let pendingAddressCount = 0;

  for (const unit of SABIN_FIXED_DELIVERIES) {
    const normalized = normalizeAddress(unit.addressText);

    await neonQuery(
      endpoint,
      connectionString,
      `INSERT INTO "fixed_deliveries"
        ("id", "tenantId", "recipientName", "region", "recipientPhone", "addressText", "addressNormalized", "lat", "lng", "orderCode", "isStandard", "productNotes", "notes", "active", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, NULL, $5, $6, $7, $8, $9, true, NULL, $10, true, NOW(), NOW())
       ON CONFLICT ("id") DO UPDATE SET
        "tenantId" = EXCLUDED."tenantId",
        "recipientName" = EXCLUDED."recipientName",
        "region" = EXCLUDED."region",
        "addressText" = EXCLUDED."addressText",
        "addressNormalized" = EXCLUDED."addressNormalized",
        "lat" = EXCLUDED."lat",
        "lng" = EXCLUDED."lng",
        "orderCode" = EXCLUDED."orderCode",
        "isStandard" = EXCLUDED."isStandard",
        "notes" = EXCLUDED."notes",
        "active" = true,
        "updatedAt" = NOW()`,
      [
        unit.id,
        tenant.id,
        unit.recipientName,
        unit.region,
        unit.addressText,
        normalized,
        unit.lat,
        unit.lng,
        unit.orderCode,
        unit.notes ?? null,
      ]
    );

    if (unit.lat !== null && unit.lng !== null) {
      geocodedCount += 1;
      await neonQuery(
        endpoint,
        connectionString,
        `INSERT INTO "geocode_cache" ("id", "addressNormalized", "formattedAddress", "lat", "lng", "provider", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, 'OSM', NOW(), NOW())
         ON CONFLICT ("addressNormalized") DO UPDATE SET
          "formattedAddress" = EXCLUDED."formattedAddress",
          "lat" = EXCLUDED."lat",
          "lng" = EXCLUDED."lng",
          "updatedAt" = NOW()`,
        [`geo-${unit.id}`, normalized, unit.addressText, unit.lat, unit.lng]
      );
    } else {
      pendingAddressCount += 1;
    }
  }

  const verify = await neonQuery(
    endpoint,
    connectionString,
    `SELECT
      (SELECT COUNT(*)::int FROM "fixed_deliveries" WHERE "tenantId" = $1 AND "active" = true) AS fixed_count,
      (SELECT COUNT(*)::int FROM "deliveries" WHERE "tenantId" = $1) AS deliveries_count,
      (SELECT COUNT(*)::int FROM "routes" WHERE "tenantId" = $1) AS routes_count,
      (SELECT COUNT(*)::int FROM "users" WHERE "tenantId" = $1) AS users_count`,
    [tenant.id]
  );

  console.log('[syncNeonHttp] Sincronização concluída com sucesso no Neon PostgreSQL:', {
    tenantId: tenant.id,
    tenantName: tenant.name,
    geocodedCount,
    pendingAddressCount,
    cleanedDemoOperations: cleanDemo,
    databaseTotals: verify.rows?.[0],
  });
}

main().catch((err) => {
  console.error('[syncNeonHttp] Erro:', err);
  process.exit(1);
});
