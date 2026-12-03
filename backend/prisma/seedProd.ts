import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function normalizeAddress(address: string): string {
  return address
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getYesterdayDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function generateStrongPassword(): string {
  return `Cr!${randomBytes(9).toString('base64url')}9`;
}

/**
 * Bootstrap seguro e idempotente para produção (Neon PostgreSQL).
 * - Nunca executa deleteMany em dados já existentes.
 * - Garante os 2 acessos iniciais solicitados:
 *   1) Acesso 1 (MANAGER): empresa piloto "Messias Entregas — Brasília DF" com os dados Brasília/Sabin.
 *   2) Acesso 2 (SUPER_ADMIN): acesso administrativo geral para cadastrar novas empresas e usuários.
 * - Só popula as rotas/entregas de demonstração do Messias se a empresa ainda estiver vazia (0 rotas e 0 entregas).
 */
async function main(): Promise<void> {
  const adminEmail = (process.env.PROD_ADMIN_EMAIL?.trim() || 'admin@controle-rotas.app').toLowerCase();
  const adminName = process.env.PROD_ADMIN_NAME?.trim() || 'Administrador Geral';
  const pilotEmail = (process.env.PROD_PILOT_EMAIL?.trim() || 'messias@controle-rotas.app').toLowerCase();
  const driverCarlosEmail = 'carlos@messias.controle-rotas.app';
  const driverJoaoEmail = 'joao@messias.controle-rotas.app';

  const generatedCredentials: Array<{ label: string; email: string; password: string; role: string }> = [];

  // 1. Acesso 2 — SUPER_ADMIN (criar novas empresas e gestores)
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
      label: 'Acesso 2 — Seu acesso (Administrador Geral / Criar empresas e usuários)',
      email: adminEmail,
      password: rawPassword,
      role: 'SUPER_ADMIN',
    });
  } else {
    console.log(`[seedProd] SUPER_ADMIN já existente (${adminEmail}) — preservado sem alterações.`);
  }

  // 2. Empresa-Piloto: Messias Entregas — Brasília DF
  const pilotOrigin =
    'Av. Recanto das Emas, Quadra 201, Lote 12 - Recanto das Emas, Brasília - DF, 72610-125';
  const pilotOriginLat = -15.904;
  const pilotOriginLng = -48.0738;

  const pilotTenant = await prisma.tenant.upsert({
    where: { id: 'tenant-messias-piloto' },
    update: {},
    create: {
      id: 'tenant-messias-piloto',
      name: 'Messias Entregas — Brasília DF',
      document: '12.345.678/0001-90',
      status: 'ACTIVE',
      defaultOriginAddress: pilotOrigin,
      defaultOriginLat: pilotOriginLat,
      defaultOriginLng: pilotOriginLng,
      defaultProductNotes: 'Malote térmico lacrado — manter na vertical',
    },
  });

  // 3. Acesso 1 — Gestor da Empresa Messias Entregas (dados já presentes)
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
      label: 'Acesso 1 — Gestor Messias Entregas (com dados Brasília/Sabin)',
      email: pilotEmail,
      password: rawPassword,
      role: 'MANAGER',
    });
  } else {
    console.log(`[seedProd] Gestor piloto já existente (${pilotEmail}) — preservado sem alterações.`);
  }

  // 4. Motoristas vinculados às rotas do Messias (necessários para integridade das rotas de demonstração)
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

  // 5. Só popula entregas e rotas do Messias se o tenant estiver completamente vazio
  const [existingRoutesCount, existingDeliveriesCount] = await Promise.all([
    prisma.route.count({ where: { tenantId: pilotTenant.id } }),
    prisma.delivery.count({ where: { tenantId: pilotTenant.id } }),
  ]);

  if (existingRoutesCount > 0 || existingDeliveriesCount > 0) {
    console.log(
      `[seedProd] Empresa "${pilotTenant.name}" já possui dados (${existingRoutesCount} rotas, ${existingDeliveriesCount} entregas) — nenhum dado foi sobrescrito.`
    );
  } else {
    const today = getTodayDateString();
    const yesterday = getYesterdayDateString();

    const publishedRoute = await prisma.route.create({
      data: {
        id: 'route-sabin-bsb-01',
        tenantId: pilotTenant.id,
        driverId: driverCarlos.id,
        title: 'Rota Sabin Brasília — Saída Recanto das Emas (7 Unidades)',
        routeDate: today,
        status: 'PUBLISHED',
        originAddress: pilotOrigin,
        originLat: pilotOriginLat,
        originLng: pilotOriginLng,
        returnToBase: false,
        isStandard: true,
        notes:
          'Retirar malote extra na bancada 02 antes da saída. Priorizar entregas de Taguatinga e Águas Claras antes das 11h30.',
        estimatedDistanceMeters: 48700,
        estimatedDurationSeconds: 5520,
        baselineDistanceMeters: 57200,
        estimatedSavingsMeters: 8500,
        publishedAt: new Date(),
      },
    });

    const liveStartedAt = new Date(Date.now() - 25 * 60_000);
    const liveLastPingAt = new Date(Date.now() - 35_000);
    const liveRoute = await prisma.route.create({
      data: {
        id: 'route-sabin-bsb-live',
        tenantId: pilotTenant.id,
        driverId: driverJoao.id,
        title: 'Rota Expressa DF — Eixo Sul / Lago Sul (Ao Vivo)',
        routeDate: today,
        status: 'IN_PROGRESS',
        originAddress: pilotOrigin,
        originLat: pilotOriginLat,
        originLng: pilotOriginLng,
        returnToBase: false,
        isStandard: false,
        notes: 'Entrega expressa em unidades hospitalares — confirmar nome do recebedor.',
        trackingConsentStatus: 'GRANTED',
        trackingConsentUpdatedAt: liveStartedAt,
        lastLocationLat: -15.8392,
        lastLocationLng: -47.9295,
        lastLocationAccuracyMeters: 11,
        lastLocationHeading: 52,
        lastLocationSpeedMps: 11.4,
        lastLocationAt: liveLastPingAt,
        estimatedDistanceMeters: 31800,
        estimatedDurationSeconds: 3600,
        baselineDistanceMeters: 35900,
        estimatedSavingsMeters: 4100,
        publishedAt: new Date(Date.now() - 40 * 60_000),
        startedAt: liveStartedAt,
      },
    });

    const draftRoute = await prisma.route.create({
      data: {
        id: 'route-sabin-bsb-draft',
        tenantId: pilotTenant.id,
        driverId: driverCarlos.id,
        title: 'Rota Tarde — Sabin Lago Sul e Matriz SAAN (Rascunho)',
        routeDate: today,
        status: 'DRAFT',
        originAddress: pilotOrigin,
        originLat: pilotOriginLat,
        originLng: pilotOriginLng,
        returnToBase: true,
        notes: 'Confirmar janela de recebimento do almoxarifado SAAN (até 17h30).',
        estimatedDistanceMeters: 52400,
        estimatedDurationSeconds: 5880,
        baselineDistanceMeters: 56100,
        estimatedSavingsMeters: 3700,
      },
    });

    const completedRoute = await prisma.route.create({
      data: {
        id: 'route-sabin-bsb-hist-01',
        tenantId: pilotTenant.id,
        driverId: driverJoao.id,
        title: 'Rota Sabin — Asa Sul / Asa Norte (Concluída)',
        routeDate: yesterday,
        status: 'COMPLETED',
        originAddress: pilotOrigin,
        originLat: pilotOriginLat,
        originLng: pilotOriginLng,
        returnToBase: false,
        isStandard: true,
        notes: 'Circuito padrão de ontem concluído com 1 ocorrência de setor fechado em Águas Claras.',
        estimatedDistanceMeters: 43200,
        estimatedDurationSeconds: 4920,
        baselineDistanceMeters: 48600,
        estimatedSavingsMeters: 5400,
        publishedAt: new Date(Date.now() - 86400000),
        startedAt: new Date(Date.now() - 82800000),
        completedAt: new Date(Date.now() - 75600000),
      },
    });

    const deliveriesSeed = [
      {
        id: 'del-sabin-01',
        recipientName: 'Sabin — Taguatinga Sul (Pistão Sul)',
        recipientPhone: '(61) 3329-8000',
        addressText: 'QSA 02, Lote 17 - Taguatinga Sul, Brasília - DF, 72015-020',
        lat: -15.8373,
        lng: -48.0547,
        orderCode: 'SAB-1001',
        isStandard: true,
        productNotes: 'Malote térmico lacrado — manter na vertical',
        notes: 'Entregar na recepção técnica.',
        status: 'IN_ROUTE',
        currentRouteId: publishedRoute.id,
      },
      {
        id: 'del-sabin-02',
        recipientName: 'Sabin — Águas Claras Shopping',
        recipientPhone: '(61) 3329-8000',
        addressText: 'Av. das Araucárias, 1835/2005 - Águas Claras, Brasília - DF, 71936-250',
        lat: -15.8414,
        lng: -48.0233,
        orderCode: 'SAB-1002',
        isStandard: true,
        productNotes: null,
        notes: 'Acesso pela doca lateral do shopping. Procurar supervisora Ana.',
        status: 'IN_ROUTE',
        currentRouteId: publishedRoute.id,
      },
      {
        id: 'del-sabin-03',
        recipientName: 'Sabin — Sudoeste (Espaço 105)',
        recipientPhone: '(61) 3329-8000',
        addressText: 'CLSW 105, Bloco A, Loja 02 - Sudoeste, Brasília - DF, 70670-511',
        lat: -15.8067,
        lng: -47.9333,
        orderCode: 'SAB-1003',
        isStandard: true,
        productNotes: 'Caixa térmica lacrada — manter em temperatura ambiente controlada.',
        notes: 'Confirmar recebimento no balcão central.',
        status: 'IN_ROUTE',
        currentRouteId: publishedRoute.id,
      },
      {
        id: 'del-sabin-04',
        recipientName: 'Sabin — Asa Sul (Centro Clínico Sul)',
        recipientPhone: '(61) 3329-8000',
        addressText: 'SHLS 716, Conjunto L, Bloco 2, Térreo - Asa Sul, Brasília - DF, 70390-700',
        lat: -15.8265,
        lng: -47.9283,
        orderCode: 'SAB-1004',
        notes: 'Bloco 2 térreo — protocolo assinado na triagem.',
        status: 'IN_ROUTE',
        currentRouteId: publishedRoute.id,
      },
      {
        id: 'del-sabin-05',
        recipientName: 'Sabin — Asa Norte (Brasília Shopping)',
        recipientPhone: '(61) 3329-8000',
        addressText: 'SCN Quadra 5, Bloco A, Torre Sul, Sala 101 - Asa Norte, Brasília - DF, 70715-900',
        lat: -15.7866,
        lng: -47.8893,
        orderCode: 'SAB-1005',
        notes: 'Torre Sul, 1º andar — identificação na portaria empresarial.',
        status: 'IN_ROUTE',
        currentRouteId: publishedRoute.id,
      },
      {
        id: 'del-sabin-06',
        recipientName: 'Sabin — Asa Norte (Ed. Carlton Center 516)',
        recipientPhone: '(61) 3329-8000',
        addressText: 'SEPN 516, Bloco E, Térreo, Loja 74 - Asa Norte, Brasília - DF, 70770-525',
        lat: -15.739,
        lng: -47.8985,
        orderCode: 'SAB-1006',
        notes: 'Entrega de kits de coleta — balcão de apoio administrativo.',
        status: 'IN_ROUTE',
        currentRouteId: publishedRoute.id,
      },
      {
        id: 'del-sabin-07',
        recipientName: 'Sabin — Lago Norte (Shopping Iguatemi)',
        recipientPhone: '(61) 3329-8000',
        addressText: 'SHIN CA 4, Bloco A, 1º Piso, Sala 101 - Lago Norte, Brasília - DF, 71503-504',
        lat: -15.7325,
        lng: -47.8897,
        orderCode: 'SAB-1007',
        notes: 'Última parada do circuito Sabin — retirar malote de retorno.',
        status: 'IN_ROUTE',
        currentRouteId: publishedRoute.id,
      },
      {
        id: 'del-sabin-08',
        recipientName: 'Sabin — Lago Sul (Dom Bosco)',
        recipientPhone: '(61) 3329-8000',
        addressText: 'SMDB Conjunto 12, Bloco B, Lojas 01 a 06 - Lago Sul, Brasília - DF, 71680-120',
        lat: -15.8618,
        lng: -47.8347,
        orderCode: 'SAB-1008',
        notes: 'Comércio do OBA — entrega programada para o turno da tarde.',
        status: 'PENDING',
        currentRouteId: draftRoute.id,
      },
      {
        id: 'del-sabin-09',
        recipientName: 'Sabin — Matriz Administrativa (SAAN)',
        recipientPhone: '(61) 3329-8000',
        addressText: 'SAAN Quadra 3, Lotes 165 e 245, Zona Industrial - Brasília - DF, 70632-300',
        lat: -15.7641,
        lng: -47.9347,
        orderCode: 'SAB-1009',
        notes: 'Almoxarifado central — recebimento até 17h30.',
        status: 'PENDING',
        currentRouteId: draftRoute.id,
      },
      {
        id: 'del-sabin-10',
        recipientName: 'Sabin — Asa Sul (Centro Executivo 914)',
        recipientPhone: '(61) 3329-8000',
        addressText: 'SEPS 714/914 Sul, Sala 59, Térreo - Asa Sul, Brasília - DF, 70390-145',
        lat: -15.8223,
        lng: -47.9251,
        orderCode: 'SAB-0991',
        notes: null,
        status: 'COMPLETED',
        currentRouteId: null,
      },
      {
        id: 'del-sabin-11',
        recipientName: 'Sabin — Asa Norte (Plaza Norte 110/111)',
        recipientPhone: '(61) 3329-8000',
        addressText: 'SHCN EQ 110/111, Bloco A, Loja 18 - Asa Norte, Brasília - DF, 70753-400',
        lat: -15.7545,
        lng: -47.8878,
        orderCode: 'SAB-0992',
        notes: null,
        status: 'COMPLETED',
        currentRouteId: null,
      },
      {
        id: 'del-sabin-12',
        recipientName: 'Sabin — Águas Claras (Felicittá Shopping)',
        recipientPhone: '(61) 3329-8000',
        addressText: 'Rua 36 Norte, Lote 5, Lojas 21 e 22 - Águas Claras, Brasília - DF, 71919-180',
        lat: -15.8342,
        lng: -48.0188,
        orderCode: 'SAB-0993',
        notes: 'Tentar entrega antes das 16h30 na recepção de apoio.',
        status: 'FAILED',
        currentRouteId: null,
      },
      {
        id: 'del-sabin-13',
        recipientName: 'Sabin — Taguatinga Norte (Ed. Prime)',
        recipientPhone: '(61) 3329-8000',
        addressText: 'Setor C Norte, Área Especial, Lotes 01 a 12 - Taguatinga Norte, Brasília - DF, 72115-700',
        lat: -15.8148,
        lng: -48.0628,
        orderCode: 'SAB-1010',
        notes: 'Próximo ao Hospital Anchieta — 2 caixas de papelaria.',
        status: 'PENDING',
        currentRouteId: null,
      },
      {
        id: 'del-sabin-14',
        recipientName: 'Sabin — Asa Norte (708/709 Norte)',
        recipientPhone: '(61) 3329-8000',
        addressText: 'SCRN EQ 708/709, Bloco D, Loja 11 - Asa Norte, Brasília - DF, 70740-780',
        lat: -15.7634,
        lng: -47.8939,
        orderCode: 'SAB-1011',
        notes: 'Conferir guia de remessa na entrega.',
        status: 'PENDING',
        currentRouteId: null,
      },
      {
        id: 'del-sabin-15',
        recipientName: 'Sabin — Lago Sul (Hospital Daher)',
        recipientPhone: '(61) 3329-8000',
        addressText: 'SHIS QI 7, Área Especial F - Lago Sul, Brasília - DF, 71615-660',
        lat: -15.8477,
        lng: -47.8824,
        orderCode: 'SAB-1012',
        isStandard: false,
        productNotes: null,
        notes: 'Unidade intra-hospitalar — entrada de fornecedores.',
        status: 'PENDING',
        currentRouteId: null,
      },
      {
        id: 'del-sabin-live-01',
        recipientName: 'Sabin — ParkShopping / Guará',
        recipientPhone: '(61) 3329-8000',
        addressText: 'SAI/SO Área 6580 - Guará, Brasília - DF, 71219-900',
        lat: -15.8336,
        lng: -47.9554,
        orderCode: 'SAB-LIVE-01',
        isStandard: true,
        productNotes: 'Malote térmico lacrado — manter na vertical',
        notes: 'Entrega expressa concluída na triagem.',
        status: 'COMPLETED',
        currentRouteId: liveRoute.id,
      },
      {
        id: 'del-sabin-live-02',
        recipientName: 'Sabin — Lago Sul (Hospital Brasília)',
        recipientPhone: '(61) 3329-8000',
        addressText: 'SHIS QI 15, Conjunto G - Lago Sul, Brasília - DF, 71635-610',
        lat: -15.8435,
        lng: -47.8682,
        orderCode: 'SAB-LIVE-02',
        isStandard: true,
        productNotes: null,
        notes: 'Entregar no setor de recebimento clínico.',
        status: 'IN_ROUTE',
        currentRouteId: liveRoute.id,
      },
    ];

    for (const d of deliveriesSeed) {
      const normalized = normalizeAddress(d.addressText);
      await prisma.delivery.create({
        data: {
          id: d.id,
          tenantId: pilotTenant.id,
          recipientName: d.recipientName,
          recipientPhone: d.recipientPhone,
          addressText: d.addressText,
          addressNormalized: normalized,
          lat: d.lat,
          lng: d.lng,
          orderCode: d.orderCode,
          isStandard: 'isStandard' in d ? Boolean(d.isStandard) : false,
          productNotes: 'productNotes' in d ? (d.productNotes ?? null) : null,
          notes: d.notes,
          status: d.status,
          currentRouteId: d.currentRouteId,
        },
      });

      await prisma.geocodeCache.upsert({
        where: { addressNormalized: normalized },
        update: { formattedAddress: d.addressText, lat: d.lat, lng: d.lng, provider: 'OSM' },
        create: {
          addressNormalized: normalized,
          formattedAddress: d.addressText,
          lat: d.lat,
          lng: d.lng,
          provider: 'OSM',
        },
      });
    }

    await prisma.geocodeCache.upsert({
      where: { addressNormalized: normalizeAddress(pilotOrigin) },
      update: { formattedAddress: pilotOrigin, lat: pilotOriginLat, lng: pilotOriginLng, provider: 'OSM' },
      create: {
        addressNormalized: normalizeAddress(pilotOrigin),
        formattedAddress: pilotOrigin,
        lat: pilotOriginLat,
        lng: pilotOriginLng,
        provider: 'OSM',
      },
    });

    const publishedStops = [
      'del-sabin-01',
      'del-sabin-02',
      'del-sabin-03',
      'del-sabin-04',
      'del-sabin-05',
      'del-sabin-06',
      'del-sabin-07',
    ];
    for (let i = 0; i < publishedStops.length; i++) {
      await prisma.routeStop.create({
        data: {
          id: `stop-sabin-pub-0${i + 1}`,
          tenantId: pilotTenant.id,
          routeId: publishedRoute.id,
          deliveryId: publishedStops[i],
          sequenceOrder: i + 1,
          status: 'PENDING',
        },
      });
    }

    await prisma.routeStop.create({
      data: {
        id: 'stop-sabin-live-01',
        tenantId: pilotTenant.id,
        routeId: liveRoute.id,
        deliveryId: 'del-sabin-live-01',
        sequenceOrder: 1,
        status: 'COMPLETED',
        completedByDriverId: driverJoao.id,
        executedAt: new Date(Date.now() - 8 * 60_000),
        receiverName: 'Fernanda (Triagem ParkShopping)',
        executionNotes: 'Malote entregue e conferido.',
      },
    });

    await prisma.routeStop.create({
      data: {
        id: 'stop-sabin-live-02',
        tenantId: pilotTenant.id,
        routeId: liveRoute.id,
        deliveryId: 'del-sabin-live-02',
        sequenceOrder: 2,
        status: 'PENDING',
      },
    });

    await prisma.deliveryStatusLog.create({
      data: {
        id: 'log-sabin-live-01',
        tenantId: pilotTenant.id,
        deliveryId: 'del-sabin-live-01',
        routeId: liveRoute.id,
        routeStopId: 'stop-sabin-live-01',
        changedByUserId: driverJoao.id,
        previousStatus: 'PENDING',
        newStatus: 'COMPLETED',
        notes: 'Recebedor: Fernanda (Triagem ParkShopping). Malote entregue e conferido.',
        createdAt: new Date(Date.now() - 8 * 60_000),
      },
    });

    const liveTrailPoints = [
      { lat: -15.885, lng: -48.042, offsetSec: 900 },
      { lat: -15.858, lng: -48.005, offsetSec: 660 },
      { lat: -15.834, lng: -47.956, offsetSec: 480 },
      { lat: -15.837, lng: -47.941, offsetSec: 180 },
      { lat: -15.8392, lng: -47.9295, offsetSec: 35 },
    ];

    for (let i = 0; i < liveTrailPoints.length; i++) {
      const pt = liveTrailPoints[i];
      await prisma.routeLocationPing.create({
        data: {
          id: `ping-sabin-live-0${i + 1}`,
          tenantId: pilotTenant.id,
          routeId: liveRoute.id,
          driverId: driverJoao.id,
          lat: pt.lat,
          lng: pt.lng,
          accuracyMeters: 11,
          heading: 52,
          speedMps: 11.4,
          recordedAt: new Date(Date.now() - pt.offsetSec * 1000),
        },
      });
    }

    const draftStops = ['del-sabin-08', 'del-sabin-09'];
    for (let i = 0; i < draftStops.length; i++) {
      await prisma.routeStop.create({
        data: {
          id: `stop-sabin-draft-0${i + 1}`,
          tenantId: pilotTenant.id,
          routeId: draftRoute.id,
          deliveryId: draftStops[i],
          sequenceOrder: i + 1,
          status: 'PENDING',
        },
      });
    }

    const historicStops = [
      {
        id: 'stop-sabin-hist-01',
        deliveryId: 'del-sabin-10',
        order: 1,
        status: 'COMPLETED',
        receiverName: 'Patrícia (Recepção 914 Sul)',
        failureReason: null,
        executionNotes: 'Entregue sem intercorrências.',
      },
      {
        id: 'stop-sabin-hist-02',
        deliveryId: 'del-sabin-11',
        order: 2,
        status: 'COMPLETED',
        receiverName: 'Ricardo (Coordenação 110 Norte)',
        failureReason: null,
        executionNotes: null,
      },
      {
        id: 'stop-sabin-hist-03',
        deliveryId: 'del-sabin-12',
        order: 3,
        status: 'FAILED',
        receiverName: null,
        failureReason: 'ESTABLISHMENT_CLOSED',
        executionNotes: 'Setor de recebimento encerrado às 16h35.',
      },
    ];

    for (const s of historicStops) {
      await prisma.routeStop.create({
        data: {
          id: s.id,
          tenantId: pilotTenant.id,
          routeId: completedRoute.id,
          deliveryId: s.deliveryId,
          sequenceOrder: s.order,
          status: s.status,
          completedByDriverId: driverJoao.id,
          executedAt: new Date(Date.now() - 80000000),
          receiverName: s.receiverName,
          failureReason: s.failureReason,
          executionNotes: s.executionNotes,
        },
      });
    }

    await prisma.deliveryStatusLog.create({
      data: {
        id: 'log-sabin-hist-03',
        tenantId: pilotTenant.id,
        deliveryId: 'del-sabin-12',
        routeId: completedRoute.id,
        routeStopId: 'stop-sabin-hist-03',
        changedByUserId: driverJoao.id,
        previousStatus: 'IN_ROUTE',
        newStatus: 'FAILED',
        reason: 'ESTABLISHMENT_CLOSED',
        notes: 'Setor de recebimento encerrado às 16h35.',
      },
    });

    console.log(
      `[seedProd] Cenário piloto "${pilotTenant.name}" populado (${deliveriesSeed.length} entregas, 4 rotas).`
    );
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
