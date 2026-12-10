import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import {
  PILOT_ORIGIN_ADDRESS,
  PILOT_ORIGIN_LAT,
  PILOT_ORIGIN_LNG,
  PILOT_TENANT_ID,
  populateMessiasSabinScenario,
} from './sabinBrasiliaEntornoData.js';

const prisma = new PrismaClient();

function generateStrongPassword(): string {
  return `Cr!${randomBytes(9).toString('base64url')}9`;
}

/**
 * Bootstrap seguro e idempotente para produção (Neon PostgreSQL).
 * - Nunca executa deleteMany em dados já existentes.
 * - Garante os 2 acessos iniciais (SUPER_ADMIN e MANAGER Messias).
 * - Popula todas as 55 unidades Sabin (Brasília/DF + Entorno) quando a empresa ainda estiver vazia.
 */
async function main(): Promise<void> {
  const adminEmail = (process.env.PROD_ADMIN_EMAIL?.trim() || 'admin@controle-rotas.app').toLowerCase();
  const adminName = process.env.PROD_ADMIN_NAME?.trim() || 'Administrador Geral';
  const pilotEmail = (process.env.PROD_PILOT_EMAIL?.trim() || 'messias@controle-rotas.app').toLowerCase();
  const driverCarlosEmail = 'carlos@messias.controle-rotas.app';
  const driverJoaoEmail = 'joao@messias.controle-rotas.app';

  const generatedCredentials: Array<{ label: string; email: string; password: string; role: string }> = [];

  // 1. SUPER_ADMIN
  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existingAdmin) {
    const rawPassword = process.env.PROD_ADMIN_PASSWORD?.trim() || generateStrongPassword();
    const passwordHash = await bcrypt.hash(rawPassword, 10);
    await prisma.user.create({
      data: {
        id: 'user-super-admin',
        name: adminName,
        email: adminEmail,
        passwordHash,
        role: 'SUPER_ADMIN',
        active: true,
        tenantId: null,
      },
    });
    generatedCredentials.push({
      label: 'Acesso 2 — Administrador Geral',
      email: adminEmail,
      password: rawPassword,
      role: 'SUPER_ADMIN',
    });
  } else {
    console.log(`[seedProd] SUPER_ADMIN já existente (${adminEmail}) — preservado sem alterações.`);
  }

  // 2. Empresa-Piloto Messias Entregas
  const pilotTenant = await prisma.tenant.upsert({
    where: { id: PILOT_TENANT_ID },
    update: {},
    create: {
      id: PILOT_TENANT_ID,
      name: 'Messias Entregas — Brasília DF',
      document: '12.345.678/0001-90',
      status: 'ACTIVE',
      defaultOriginAddress: PILOT_ORIGIN_ADDRESS,
      defaultOriginLat: PILOT_ORIGIN_LAT,
      defaultOriginLng: PILOT_ORIGIN_LNG,
      defaultProductNotes: 'Malote térmico lacrado — manter na vertical',
    },
  });

  // 3. Gestor Messias
  const existingManager = await prisma.user.findUnique({ where: { email: pilotEmail } });
  if (!existingManager) {
    const rawPassword = process.env.PROD_PILOT_PASSWORD?.trim() || generateStrongPassword();
    const passwordHash = await bcrypt.hash(rawPassword, 10);
    await prisma.user.create({
      data: {
        id: 'user-messias-manager',
        tenantId: pilotTenant.id,
        name: 'Messias Silva',
        email: pilotEmail,
        phone: '(61) 99999-0001',
        passwordHash,
        role: 'MANAGER',
        active: true,
      },
    });
    generatedCredentials.push({
      label: 'Acesso 1 — Gestor Messias Entregas (Brasília/Entorno Sabin)',
      email: pilotEmail,
      password: rawPassword,
      role: 'MANAGER',
    });
  } else {
    console.log(`[seedProd] Gestor piloto já existente (${pilotEmail}) — preservado sem alterações.`);
  }

  // 4. Motoristas do Messias
  let driverCarlos = await prisma.user.findUnique({ where: { email: driverCarlosEmail } });
  if (!driverCarlos) {
    const rawPassword = process.env.PROD_DRIVER_PASSWORD?.trim() || generateStrongPassword();
    driverCarlos = await prisma.user.create({
      data: {
        id: 'user-driver-carlos',
        tenantId: pilotTenant.id,
        name: 'Carlos Henrique',
        email: driverCarlosEmail,
        phone: '(61) 98888-1001',
        passwordHash: await bcrypt.hash(rawPassword, 10),
        role: 'DRIVER',
        active: true,
        vehicleInfo: 'Fiat Fiorino — JHG-1D23 (DF)',
      },
    });
    generatedCredentials.push({
      label: 'Motorista do cenário Messias (Carlos Henrique)',
      email: driverCarlosEmail,
      password: rawPassword,
      role: 'DRIVER',
    });
  }

  let driverJoao = await prisma.user.findUnique({ where: { email: driverJoaoEmail } });
  if (!driverJoao) {
    const rawPassword = process.env.PROD_DRIVER_PASSWORD?.trim() || generateStrongPassword();
    driverJoao = await prisma.user.create({
      data: {
        id: 'user-driver-joao',
        tenantId: pilotTenant.id,
        name: 'João Pedro',
        email: driverJoaoEmail,
        phone: '(61) 98888-1002',
        passwordHash: await bcrypt.hash(rawPassword, 10),
        role: 'DRIVER',
        active: true,
        vehicleInfo: 'Renault Kangoo — JKP-9K88 (DF)',
      },
    });
    generatedCredentials.push({
      label: 'Motorista do cenário Messias (João Pedro)',
      email: driverJoaoEmail,
      password: rawPassword,
      role: 'DRIVER',
    });
  }

  // 5. Só popula entregas e rotas se o tenant estiver completamente vazio
  const [existingRoutesCount, existingDeliveriesCount] = await Promise.all([
    prisma.route.count({ where: { tenantId: pilotTenant.id } }),
    prisma.delivery.count({ where: { tenantId: pilotTenant.id } }),
  ]);

  if (existingRoutesCount > 0 || existingDeliveriesCount > 0) {
    console.log(
      `[seedProd] Empresa "${pilotTenant.name}" já possui dados (${existingRoutesCount} rotas, ${existingDeliveriesCount} entregas) — nenhum dado foi sobrescrito.`
    );
  } else {
    const summary = await populateMessiasSabinScenario({
      prisma,
      tenantId: pilotTenant.id,
      driverCarlosId: driverCarlos.id,
      driverJoaoId: driverJoao.id,
      cleanExistingSeed: false,
    });
    console.log(`[seedProd] Cenário piloto "${pilotTenant.name}" populado:`, summary);
  }

  if (generatedCredentials.length > 0) {
    console.log('\n=== CREDENCIAIS CRIADAS NESTE BOOTSTRAP (SALVE EM LOCAL SEGURO) ===');
    for (const c of generatedCredentials) {
      console.log(`- ${c.label}`);
      console.log(`  Perfil: ${c.role} | E-mail: ${c.email} | Senha: ${c.password}`);
    }
    console.log('===================================================================\n');
  } else {
    console.log('[seedProd] Nenhum novo usuário criado (todos já existiam).');
  }
}

main()
  .catch((err) => {
    console.error('Erro ao executar seedProd:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
