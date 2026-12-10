import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import {
  PILOT_TENANT_ID,
  populateMessiasSabinScenario,
} from './sabinBrasiliaEntornoData.js';

const prisma = new PrismaClient();

/**
 * Script seguro e idempotente (somente upserts, zero deleteMany) para sincronizar
 * todas as 55 unidades do Laboratório Sabin (Brasília/DF + cidades do Entorno)
 * no perfil do Messias (tenant-messias-piloto) no banco ativo (SQLite ou PostgreSQL).
 */
async function main(): Promise<void> {
  const tenant = await prisma.tenant.findFirst({
    where: {
      OR: [{ id: PILOT_TENANT_ID }, { name: { contains: 'Messias' } }],
    },
  });

  if (!tenant) {
    throw new Error('Perfil/empresa do Messias não encontrado no banco de dados.');
  }

  const drivers = await prisma.user.findMany({
    where: { tenantId: tenant.id, role: 'DRIVER', active: true },
    orderBy: { createdAt: 'asc' },
  });

  if (drivers.length === 0) {
    throw new Error(`Nenhum motorista ativo encontrado na empresa "${tenant.name}".`);
  }

  const driverCarlos = drivers[0];
  const driverJoao = drivers[1] ?? drivers[0];

  const summary = await populateMessiasSabinScenario({
    prisma,
    tenantId: tenant.id,
    driverCarlosId: driverCarlos.id,
    driverJoaoId: driverJoao.id,
    cleanExistingSeed: false,
  });

  console.log(`[syncMessiasSabin] Cenário Sabin Brasília + Entorno aplicado em "${tenant.name}":`, {
    tenantId: tenant.id,
    drivers: [driverCarlos.name, driverJoao.name],
    ...summary,
  });
}

main()
  .catch((err) => {
    console.error('[syncMessiasSabin] Erro:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
