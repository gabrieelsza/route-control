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

async function main(): Promise<void> {
  const adminHash = await bcrypt.hash('Admin@123', 10);
  const managerHash = await bcrypt.hash('Messias@123', 10);
  const driverHash = await bcrypt.hash('Driver@123', 10);

  // 1. Administrador Geral da Plataforma (SUPER_ADMIN)
  await prisma.user.upsert({
    where: { email: 'admin@rotas.local' },
    update: {
      name: 'Administrador Geral',
      role: 'SUPER_ADMIN',
      active: true,
      tenantId: null,
    },
    create: {
      id: 'user-super-admin',
      name: 'Administrador Geral',
      email: 'admin@rotas.local',
      passwordHash: adminHash,
      role: 'SUPER_ADMIN',
      active: true,
      tenantId: null,
    },
  });

  // 2. Empresa-Piloto: Messias Entregas — Base no Recanto das Emas, Brasília/DF
  const pilotTenant = await prisma.tenant.upsert({
    where: { id: PILOT_TENANT_ID },
    update: {
      name: 'Messias Entregas — Brasília DF',
      document: '12.345.678/0001-90',
      status: 'ACTIVE',
      defaultOriginAddress: PILOT_ORIGIN_ADDRESS,
      defaultOriginLat: PILOT_ORIGIN_LAT,
      defaultOriginLng: PILOT_ORIGIN_LNG,
      defaultProductNotes: 'Malote térmico lacrado — manter na vertical',
    },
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

  // 3. Gestor Inicial: Messias
  const manager = await prisma.user.upsert({
    where: { email: 'messias@piloto.local' },
    update: {
      name: 'Messias Silva',
      phone: '(61) 99999-0001',
      role: 'MANAGER',
      active: true,
      tenantId: pilotTenant.id,
    },
    create: {
      id: 'user-messias-manager',
      tenantId: pilotTenant.id,
      name: 'Messias Silva',
      email: 'messias@piloto.local',
      phone: '(61) 99999-0001',
      passwordHash: managerHash,
      role: 'MANAGER',
      active: true,
    },
  });

  // 4. Dois Motoristas Ativos em Brasília/DF
  const driverCarlos = await prisma.user.upsert({
    where: { email: 'carlos@piloto.local' },
    update: {
      name: 'Carlos Henrique',
      phone: '(61) 98888-1001',
      role: 'DRIVER',
      active: true,
      vehicleInfo: 'Fiat Fiorino — JHG-1D23 (DF)',
      tenantId: pilotTenant.id,
    },
    create: {
      id: 'user-driver-carlos',
      tenantId: pilotTenant.id,
      name: 'Carlos Henrique',
      email: 'carlos@piloto.local',
      phone: '(61) 98888-1001',
      passwordHash: driverHash,
      role: 'DRIVER',
      active: true,
      vehicleInfo: 'Fiat Fiorino — JHG-1D23 (DF)',
    },
  });

  const driverJoao = await prisma.user.upsert({
    where: { email: 'joao@piloto.local' },
    update: {
      name: 'João Pedro',
      phone: '(61) 98888-1002',
      role: 'DRIVER',
      active: true,
      vehicleInfo: 'Renault Kangoo — JKP-9K88 (DF)',
      tenantId: pilotTenant.id,
    },
    create: {
      id: 'user-driver-joao',
      tenantId: pilotTenant.id,
      name: 'João Pedro',
      email: 'joao@piloto.local',
      phone: '(61) 98888-1002',
      passwordHash: driverHash,
      role: 'DRIVER',
      active: true,
      vehicleInfo: 'Renault Kangoo — JKP-9K88 (DF)',
    },
  });

  const summary = await populateMessiasSabinScenario({
    prisma,
    tenantId: pilotTenant.id,
    driverCarlosId: driverCarlos.id,
    driverJoaoId: driverJoao.id,
    cleanExistingSeed: true,
  });

  console.log('Seed Brasília/Entorno Sabin executado com sucesso:', {
    superAdmin: 'admin@rotas.local',
    tenant: pilotTenant.name,
    manager: manager.email,
    drivers: [driverCarlos.email, driverJoao.email],
    ...summary,
  });
}

main()
  .catch((err) => {
    console.error('Erro ao executar seed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
