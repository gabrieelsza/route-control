import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import {
  PILOT_TENANT_ID,
  populateMessiasSabinFixedDeliveries,
} from './sabinBrasiliaEntornoData.js';

const prisma = new PrismaClient();

/**
 * Script idempotente para sincronizar todas as 97 unidades fixas do Laboratório Sabin
 * (DF + Entorno) no perfil do Messias (tenant-messias-piloto) no banco ativo (SQLite ou PostgreSQL).
 *
 * Por padrão preserva rotas/entregas existentes (somente upserts em `fixed_deliveries`).
 * Passe `--clean-demo` para limpar rotas/entregas de teste do perfil do Messias antes de popular.
 */
async function main(): Promise<void> {
  const cleanDemoOperations = process.argv.includes('--clean-demo');

  const tenant = await prisma.tenant.findFirst({
    where: {
      OR: [{ id: PILOT_TENANT_ID }, { name: { contains: 'Messias' } }],
    },
  });

  if (!tenant) {
    throw new Error('Perfil/empresa do Messias não encontrado no banco de dados.');
  }

  const summary = await populateMessiasSabinFixedDeliveries({
    prisma,
    tenantId: tenant.id,
    cleanDemoOperations,
  });

  console.log(`[syncMessiasSabin] 97 Entregas Fixas Sabin aplicadas em "${tenant.name}":`, {
    tenantId: tenant.id,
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
