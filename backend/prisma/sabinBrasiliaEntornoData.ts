import type { PrismaClient } from '@prisma/client';

export const PILOT_TENANT_ID = 'tenant-messias-piloto';
export const PILOT_ORIGIN_ADDRESS =
  'Av. Recanto das Emas, Quadra 201, Lote 12 - Recanto das Emas, Brasília - DF, 72610-125';
export const PILOT_ORIGIN_LAT = -15.904;
export const PILOT_ORIGIN_LNG = -48.0738;

export function normalizeAddress(address: string): string {
  return address
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getYesterdayDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

interface SabinUnitSeed {
  id: string;
  recipientName: string;
  addressText: string;
  lat: number;
  lng: number;
  orderCode: string;
  volumeLabel: string;
  productNotes: string | null;
  notes: string;
  stopStatus: 'COMPLETED' | 'PENDING' | 'FAILED';
  receiverName?: string;
  failureReason?:
    | 'RECIPIENT_ABSENT'
    | 'ADDRESS_NOT_FOUND'
    | 'REFUSED'
    | 'ESTABLISHMENT_CLOSED'
    | 'OTHER';
  executionNotes?: string;
  executedOffsetMin?: number;
}

interface SabinRouteSeed {
  id: string;
  title: string;
  driverKey: 'carlos' | 'joao';
  status: 'IN_PROGRESS' | 'PUBLISHED' | 'COMPLETED';
  isStandard: boolean;
  returnToBase: boolean;
  notes: string;
  estimatedDistanceMeters: number;
  estimatedDurationSeconds: number;
  baselineDistanceMeters: number;
  estimatedSavingsMeters: number;
  liveGps?: {
    lat: number;
    lng: number;
    trail: Array<{ lat: number; lng: number; offsetSec: number }>;
  };
  stops: SabinUnitSeed[];
}

export function buildSabinTodayRoutes(): SabinRouteSeed[] {
  return [
    // =========================================================================
    // ROTA 1 — BASEADA NA 1ª MENSAGEM DO PRINT (Asa Sul / Centros Médicos)
    // Via Brasil (2 X 78), Centro Executivo (96), Advance (84),
    // Medical Center (60), Centro Clínico Sul (84) + L2 Sul 614 + DF Star
    // =========================================================================
    {
      id: 'route-sabin-asa-sul-centros',
      title: 'Rota Sabin Asa Sul — Centros Médicos (Manhã)',
      driverKey: 'carlos',
      status: 'IN_PROGRESS',
      isStandard: true,
      returnToBase: false,
      notes:
        'Lote prioritário dos centros médicos da Asa Sul (Via Brasil 2x78, Centro Executivo 96, Advance 84, Medical Center 60 e Centro Clínico Sul 84).',
      estimatedDistanceMeters: 36400,
      estimatedDurationSeconds: 4320,
      baselineDistanceMeters: 42100,
      estimatedSavingsMeters: 5700,
      liveGps: {
        lat: -15.8261,
        lng: -47.9265,
        trail: [
          { lat: -15.882, lng: -48.035, offsetSec: 1200 },
          { lat: -15.845, lng: -47.968, offsetSec: 840 },
          { lat: -15.8172, lng: -47.917, offsetSec: 540 },
          { lat: -15.8228, lng: -47.9252, offsetSec: 240 },
          { lat: -15.8261, lng: -47.9265, offsetSec: 30 },
        ],
      },
      stops: [
        {
          id: 'sabin-via-brasil',
          recipientName: 'Sabin — Via Brasil (Asa Sul)',
          addressText:
            'SGAS 710/910, Conjunto D, Centro Clínico Via Brasil - Asa Sul, Brasília - DF, 70390-108',
          lat: -15.8168,
          lng: -47.9165,
          orderCode: 'SAB-VB-2X78',
          volumeLabel: '2 X 78',
          productNotes: 'Carga: 2 X 78 (156 kits de coleta e malotes térmicos lacrados)',
          notes: 'Entregar na doca técnica do Centro Clínico Via Brasil com conferência dupla.',
          stopStatus: 'COMPLETED',
          receiverName: 'Camila (Recepção Técnica Via Brasil)',
          executionNotes: 'Entregues 2 lotes de 78 unidades conferidos.',
          executedOffsetMin: 42,
        },
        {
          id: 'sabin-centro-executivo',
          recipientName: 'Sabin — Centro Executivo (914 Sul)',
          addressText:
            'SEPS 714/914 Sul, Conjunto D, Sala 59, Térreo - Asa Sul, Brasília - DF, 70390-145',
          lat: -15.8223,
          lng: -47.9251,
          orderCode: 'SAB-CE-096',
          volumeLabel: '96',
          productNotes: 'Carga: 96 kits de coleta laboratorial — manter na vertical',
          notes: 'Acesso térreo pela entrada principal do Centro Executivo Sabin.',
          stopStatus: 'COMPLETED',
          receiverName: 'Patrícia (Coordenação 914 Sul)',
          executionNotes: '96 unidades recebidas e protocoladas.',
          executedOffsetMin: 28,
        },
        {
          id: 'sabin-advance',
          recipientName: 'Sabin — Centro Clínico Advance (915 Sul)',
          addressText:
            'SGAS 915, Lotes 69A e 70A, Centro Clínico Advance - Asa Sul, Brasília - DF, 70390-150',
          lat: -15.8256,
          lng: -47.9248,
          orderCode: 'SAB-ADV-084',
          volumeLabel: '84',
          productNotes: 'Carga: 84 kits laboratoriais + insumos de triagem',
          notes: 'Procurar supervisão de coleta no térreo do Advance.',
          stopStatus: 'COMPLETED',
          receiverName: 'Lucas (Apoio Advance)',
          executionNotes: '84 unidades entregues sem avarias.',
          executedOffsetMin: 14,
        },
        {
          id: 'sabin-medical-center',
          recipientName: 'Sabin — Medical Center (716 Sul)',
          addressText:
            'SHLS 716, Conjunto N, Bloco A, Térreo, Ed. Medical Center - Asa Sul, Brasília - DF, 70390-700',
          lat: -15.8271,
          lng: -47.9296,
          orderCode: 'SAB-MC-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits de coleta + caixas de insumos clínicos',
          notes: 'Estacionar na vaga de carga/descarga lateral do Medical Center.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-centro-clinico-sul',
          recipientName: 'Sabin — Centro Clínico Sul (716 Sul)',
          addressText:
            'SHLS 716, Conjunto L, Bloco 2, Térreo - Asa Sul, Brasília - DF, 70390-907',
          lat: -15.8265,
          lng: -47.9283,
          orderCode: 'SAB-CCS-084',
          volumeLabel: '84',
          productNotes: 'Carga: 84 kits de coleta + malote térmico de amostras',
          notes: 'Bloco 2 térreo — protocolo assinado na triagem central.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-l2-sul-614',
          recipientName: 'Sabin — L2 Sul (Centro Médico 614 Sul)',
          addressText:
            'SGAS 614, Conjunto E, Lote 95, Bloco A, Sala 11 - Asa Sul, Brasília - DF, 70200-903',
          lat: -15.8245,
          lng: -47.9098,
          orderCode: 'SAB-614-048',
          volumeLabel: '48',
          productNotes: 'Carga: 48 kits de coleta e envelopes de laudo',
          notes: 'Entregar na sala 11 do Bloco A.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-df-star',
          recipientName: 'Sabin — Hospital DF Star (914 Sul)',
          addressText: 'SGAS 914, Conjunto H, Hospital DF Star - Asa Sul, Brasília - DF, 70390-140',
          lat: -15.8235,
          lng: -47.9228,
          orderCode: 'SAB-DFS-036',
          volumeLabel: '36',
          productNotes: 'Carga: 36 kits hospitalares urgentes',
          notes: 'Entrada de fornecedores pelo subsolo do hospital.',
          stopStatus: 'FAILED',
          failureReason: 'ESTABLISHMENT_CLOSED',
          executionNotes: 'Doca hospitalar em higienização programada; reabrirá às 14h00.',
          executedOffsetMin: 20,
        },
      ],
    },

    // =========================================================================
    // ROTA 2 — BASEADA NA 2ª MENSAGEM DO PRINT (Santa Maria & Entorno Sul)
    // Santa Maria (60), Pedregal (60), Ingá (60), Luziânia (48), Luziânia (96)
    // + Valparaíso de Goiás + Cidade Ocidental
    // =========================================================================
    {
      id: 'route-sabin-entorno-sul',
      title: 'Rota Sabin Santa Maria & Entorno Sul (BR-040)',
      driverKey: 'joao',
      status: 'IN_PROGRESS',
      isStandard: true,
      returnToBase: false,
      notes:
        'Circuito Entorno Sul pela BR-040: Santa Maria (60), Pedregal (60), Jardim Ingá (60), Luziânia Centro (48 e 96), Valparaíso e Cidade Ocidental.',
      estimatedDistanceMeters: 84600,
      estimatedDurationSeconds: 7920,
      baselineDistanceMeters: 96400,
      estimatedSavingsMeters: 11800,
      liveGps: {
        lat: -16.112,
        lng: -47.972,
        trail: [
          { lat: -15.932, lng: -48.045, offsetSec: 1500 },
          { lat: -16.0178, lng: -48.0105, offsetSec: 1080 },
          { lat: -16.0645, lng: -48.0372, offsetSec: 660 },
          { lat: -16.0698, lng: -47.9818, offsetSec: 300 },
          { lat: -16.112, lng: -47.972, offsetSec: 40 },
        ],
      },
      stops: [
        {
          id: 'sabin-santa-maria',
          recipientName: 'Sabin — Santa Maria (Av. Alagados)',
          addressText:
            'Av. Alagados, CL 116, Lote B, Loja 01 - Santa Maria, Brasília - DF, 72546-100',
          lat: -16.0176,
          lng: -48.0102,
          orderCode: 'SAB-STM-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits de coleta + insumos de vacinação',
          notes: 'Recepção da unidade na Av. Alagados — confirmar assinatura na guia.',
          stopStatus: 'COMPLETED',
          receiverName: 'Renata (Gerência Santa Maria)',
          executionNotes: '60 unidades conferidas e entregues.',
          executedOffsetMin: 55,
        },
        {
          id: 'sabin-pedregal',
          recipientName: 'Sabin — Pedregal (Novo Gama - GO)',
          addressText:
            'Quadra 482, Lote 10 - Parque Estrela Dalva VI (Pedregal), Novo Gama - GO, 72860-482',
          lat: -16.0642,
          lng: -48.0378,
          orderCode: 'SAB-PDG-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits de coleta laboratorial',
          notes: 'Acesso pela avenida comercial do Pedregal.',
          stopStatus: 'COMPLETED',
          receiverName: 'Marcos (Recepção Pedregal)',
          executionNotes: '60 unidades entregues no balcão técnico.',
          executedOffsetMin: 36,
        },
        {
          id: 'sabin-valparaiso',
          recipientName: 'Sabin — Valparaíso de Goiás (Etapa A)',
          addressText:
            'Quadra 10, Lote 09, Térreo - Valparaíso I (Etapa A), Valparaíso de Goiás - GO, 72876-010',
          lat: -16.0694,
          lng: -47.9815,
          orderCode: 'SAB-VLP-072',
          volumeLabel: '72',
          productNotes: 'Carga: 72 kits de coleta + caixas térmicas',
          notes: 'Próximo à entrada principal da Etapa A.',
          stopStatus: 'COMPLETED',
          receiverName: 'Juliana (Triagem Valparaíso)',
          executionNotes: 'Entrega concluída com conferência de lote.',
          executedOffsetMin: 18,
        },
        {
          id: 'sabin-cidade-ocidental',
          recipientName: 'Sabin — Cidade Ocidental (Centro)',
          addressText:
            'SQ 12, Quadra 01, Lote 05, Loja 02 - Centro, Cidade Ocidental - GO, 72880-120',
          lat: -16.0772,
          lng: -47.9254,
          orderCode: 'SAB-COC-036',
          volumeLabel: '36',
          productNotes: 'Carga: 36 kits de coleta móvel',
          notes: 'Ponto de apoio comercial no centro de Cidade Ocidental.',
          stopStatus: 'FAILED',
          failureReason: 'RECIPIENT_ABSENT',
          executionNotes: 'Equipe de atendimento móvel em coleta domiciliar; retornar às 15h.',
          executedOffsetMin: 12,
        },
        {
          id: 'sabin-jardim-inga',
          recipientName: 'Sabin — Jardim Ingá (Luziânia - GO)',
          addressText:
            'Rua Brasília, Quadra 58, Lote 21, Loja 01 - Jardim do Ingá, Luziânia - GO, 72850-020',
          lat: -16.1436,
          lng: -47.9571,
          orderCode: 'SAB-ING-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits laboratoriais + insumos de rotina',
          notes: 'Entregar na loja 01 (Rua Brasília, acesso direto pela BR-040).',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-luziania-matriz',
          recipientName: 'Sabin — Luziânia Centro (Praça da Matriz)',
          addressText:
            'Praça da Matriz, nº 88, Ed. Tamboril, Térreo - Centro, Luziânia - GO, 72800-283',
          lat: -16.2528,
          lng: -47.9502,
          orderCode: 'SAB-LUZ1-048',
          volumeLabel: '48',
          productNotes: 'Carga: 48 kits de coleta + material administrativo',
          notes: 'Edifício Tamboril térreo — entregar para coordenação local.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-luziania-eliane-laquis',
          recipientName: 'Sabin — Luziânia (Rua Eliane Laquis)',
          addressText:
            'Rua Eliane Laquis, nº 101, Quadra 07, Lote 06 - Centro, Luziânia - GO, 72800-650',
          lat: -16.2554,
          lng: -47.9465,
          orderCode: 'SAB-LUZ2-096',
          volumeLabel: '96',
          productNotes: 'Carga: 96 kits de coleta (lote reforçado semanal)',
          notes: 'Segunda unidade de Luziânia — conferir caixas lacradas na descarga.',
          stopStatus: 'PENDING',
        },
      ],
    },

    // =========================================================================
    // ROTA 3 — EIXO OESTE DF (Recanto, Riacho Fundo, Gama, Samambaia,
    //          Taguatinga, Águas Claras e Vicente Pires)
    // =========================================================================
    {
      id: 'route-sabin-eixo-oeste',
      title: 'Rota Sabin Eixo Oeste — Taguatinga / Águas Claras / Gama',
      driverKey: 'carlos',
      status: 'IN_PROGRESS',
      isStandard: true,
      returnToBase: false,
      notes:
        'Atendimento às unidades do Recanto, Riacho Fundo, Gama, Samambaia, Taguatinga, Águas Claras e Vicente Pires.',
      estimatedDistanceMeters: 62800,
      estimatedDurationSeconds: 6780,
      baselineDistanceMeters: 71500,
      estimatedSavingsMeters: 8700,
      stops: [
        {
          id: 'sabin-recanto-das-emas',
          recipientName: 'Sabin — Recanto das Emas (Qd 104)',
          addressText:
            'Quadra 104, Lotes 08 a 11, Loja 01 - Recanto das Emas, Brasília - DF, 72600-400',
          lat: -15.9082,
          lng: -48.0615,
          orderCode: 'SAB-REC-048',
          volumeLabel: '48',
          productNotes: 'Carga: 48 kits de coleta + etiquetas térmicas',
          notes: 'Primeira parada próxima à base operacional.',
          stopStatus: 'COMPLETED',
          receiverName: 'Beatriz (Recepção Recanto)',
          executionNotes: 'Entregue na abertura da unidade.',
          executedOffsetMin: 110,
        },
        {
          id: 'sabin-riacho-fundo',
          recipientName: 'Sabin — Riacho Fundo I (CLN 07)',
          addressText:
            'CLN 07, Bloco B, Lote 02, Lojas 01 e 02 - Riacho Fundo I, Brasília - DF, 71805-542',
          lat: -15.8824,
          lng: -48.0158,
          orderCode: 'SAB-RF1-036',
          volumeLabel: '36',
          productNotes: 'Carga: 36 kits laboratoriais padrão',
          notes: 'Comércio local CLN 07 — estacionamento frontal.',
          stopStatus: 'COMPLETED',
          receiverName: 'Diego (Apoio Riacho Fundo)',
          executionNotes: 'Recebido sem pendências.',
          executedOffsetMin: 95,
        },
        {
          id: 'sabin-gama-shopping',
          recipientName: 'Sabin — Gama Shopping (Setor Central)',
          addressText:
            'Área Especial 1 a 4, Lojas 2D e 2E, Gama Shopping - Setor Central, Gama - DF, 72405-610',
          lat: -16.0138,
          lng: -48.0628,
          orderCode: 'SAB-GAM1-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits de coleta + malote refrigerado',
          notes: 'Acesso pela entrada de serviço do Gama Shopping.',
          stopStatus: 'COMPLETED',
          receiverName: 'Tatiane (Coordenação Gama)',
          executionNotes: '60 kits conferidos.',
          executedOffsetMin: 76,
        },
        {
          id: 'sabin-gama-sul',
          recipientName: 'Sabin — Gama Sul (Ed. Sabin)',
          addressText:
            'Setor Sul, Quadra 1, Conjunto G, Lote 19, Loja 01, Ed. Sabin - Gama, Brasília - DF, 72410-107',
          lat: -16.0205,
          lng: -48.0664,
          orderCode: 'SAB-GAM2-048',
          volumeLabel: '48',
          productNotes: 'Carga: 48 kits de coleta + insumos de enfermagem',
          notes: 'Prédio próprio Ed. Sabin no Setor Sul do Gama.',
          stopStatus: 'COMPLETED',
          receiverName: 'Sérgio (Recepção Gama Sul)',
          executionNotes: 'Protocolo assinado.',
          executedOffsetMin: 64,
        },
        {
          id: 'sabin-samambaia-sul',
          recipientName: 'Sabin — Samambaia Sul (QS 116)',
          addressText:
            'QS 116, Conjunto 06, Lote 06, Loja 01 - Samambaia Sul, Brasília - DF, 72302-506',
          lat: -15.8842,
          lng: -48.0934,
          orderCode: 'SAB-SMS-048',
          volumeLabel: '48',
          productNotes: 'Carga: 48 kits de coleta',
          notes: 'Entregar na triagem da loja térrea.',
          stopStatus: 'COMPLETED',
          receiverName: 'Vanessa (Triagem Samambaia)',
          executionNotes: 'Entregue conforme romaneio.',
          executedOffsetMin: 48,
        },
        {
          id: 'sabin-samambaia-norte',
          recipientName: 'Sabin — Samambaia Norte (QN 212)',
          addressText:
            'QN 212, Conjunto D, Lote 01, Loja 01 - Samambaia Norte, Brasília - DF, 72316-504',
          lat: -15.8698,
          lng: -48.0812,
          orderCode: 'SAB-SMN-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits de coleta + caixas de coleta infantil',
          notes: 'Próximo à via principal de Samambaia Norte.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-taguatinga-sul',
          recipientName: 'Sabin — Taguatinga Sul (Pistão Sul)',
          addressText: 'QSA 02, Lote 17 - Taguatinga Sul, Brasília - DF, 72015-020',
          lat: -15.8373,
          lng: -48.0547,
          orderCode: 'SAB-TAGS-072',
          volumeLabel: '72',
          productNotes: 'Carga: 72 kits de coleta + malote térmico padrão',
          notes: 'Entregar na recepção técnica — acesso pelo Pistão Sul.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-taguatinga-norte',
          recipientName: 'Sabin — Taguatinga Norte (Ed. Prime)',
          addressText:
            'Setor C Norte, Área Especial, Lotes 01 a 12, Ed. Prime - Taguatinga Norte, Brasília - DF, 72115-700',
          lat: -15.8148,
          lng: -48.0628,
          orderCode: 'SAB-TAGN-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits laboratoriais + papelaria técnica',
          notes: 'Próximo ao Hospital Anchieta.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-aguas-claras-shopping',
          recipientName: 'Sabin — Águas Claras Shopping',
          addressText:
            'Av. das Araucárias, 1835/2005 - Águas Claras, Brasília - DF, 71936-250',
          lat: -15.8414,
          lng: -48.0233,
          orderCode: 'SAB-ACS-084',
          volumeLabel: '84',
          productNotes: null, // Sigilo operacional (RN-004)
          notes: 'Acesso pela doca lateral do shopping. Procurar supervisora Ana.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-aguas-claras-felicitta',
          recipientName: 'Sabin — Águas Claras (Felicittá Shopping)',
          addressText:
            'Rua 36 Norte, Lote 5, Lojas 21 e 22 - Águas Claras, Brasília - DF, 71919-180',
          lat: -15.8342,
          lng: -48.0188,
          orderCode: 'SAB-ACF-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits de coleta + insumos de vacinas',
          notes: 'Recepção de apoio no piso comercial do Felicittá.',
          stopStatus: 'FAILED',
          failureReason: 'REFUSED',
          executionNotes: 'Divergência na guia de lote (aguardando confirmação do almoxarifado).',
          executedOffsetMin: 25,
        },
        {
          id: 'sabin-vicente-pires',
          recipientName: 'Sabin — Vicente Pires (Rua 4-A)',
          addressText:
            'Rua 04-A, Chácara 108, Lote 08 - Vicente Pires, Brasília - DF, 72006-238',
          lat: -15.8035,
          lng: -48.0268,
          orderCode: 'SAB-VP-048',
          volumeLabel: '48',
          productNotes: 'Carga: 48 kits de coleta',
          notes: 'Acesso pela Rua 4-A sentido Estrutural.',
          stopStatus: 'PENDING',
        },
      ],
    },

    // =========================================================================
    // ROTA 4 — CEILÂNDIA, BRAZLÂNDIA & ENTORNO OESTE (Águas Lindas / Santo Antônio)
    // =========================================================================
    {
      id: 'route-sabin-entorno-oeste',
      title: 'Rota Sabin Ceilândia, Brazlândia & Entorno Oeste',
      driverKey: 'joao',
      status: 'IN_PROGRESS',
      isStandard: true,
      returnToBase: false,
      notes:
        'Rota regional oeste atendendo Ceilândia Mall, Ceilândia HSF, Águas Lindas de Goiás, Santo Antônio do Descoberto e Brazlândia.',
      estimatedDistanceMeters: 92400,
      estimatedDurationSeconds: 8640,
      baselineDistanceMeters: 103200,
      estimatedSavingsMeters: 10800,
      stops: [
        {
          id: 'sabin-ceilandia-mall',
          recipientName: 'Sabin — Ceilândia Mall (QNN 31)',
          addressText:
            'QNN 31, Área Especial A, 46, Ed. Ceilândia Mall - Ceilândia Norte, Brasília - DF, 72225-310',
          lat: -15.8124,
          lng: -48.1062,
          orderCode: 'SAB-CEI1-072',
          volumeLabel: '72',
          productNotes: 'Carga: 72 kits de coleta + insumos de triagem',
          notes: 'Entregar no balcão técnico do Ceilândia Mall.',
          stopStatus: 'COMPLETED',
          receiverName: 'Fernanda (Supervisão Ceilândia)',
          executionNotes: '72 unidades entregues.',
          executedOffsetMin: 82,
        },
        {
          id: 'sabin-ceilandia-hsf',
          recipientName: 'Sabin — Ceilândia HSF (QNM 20)',
          addressText:
            'QNM 20, Conjunto O, Lote 43 - Ceilândia Norte, Brasília - DF, 72210-215',
          lat: -15.8191,
          lng: -48.1014,
          orderCode: 'SAB-CEI2-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits de coleta + malote hospitalar',
          notes: 'Próximo ao Hospital São Francisco.',
          stopStatus: 'COMPLETED',
          receiverName: 'Rodrigo (Apoio HSF)',
          executionNotes: 'Entregue e conferido.',
          executedOffsetMin: 61,
        },
        {
          id: 'sabin-aguas-lindas',
          recipientName: 'Sabin — Águas Lindas de Goiás',
          addressText:
            'Quadra 06, Lote 17, Loja 01 - Jardim Brasília, Águas Lindas de Goiás - GO, 72915-000',
          lat: -15.7548,
          lng: -48.2824,
          orderCode: 'SAB-ALG-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits de coleta regional Entorno Oeste',
          notes: 'Avenida principal do Jardim Brasília (BR-070).',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-santo-antonio-descoberto',
          recipientName: 'Sabin — Santo Antônio do Descoberto (GO)',
          addressText:
            'Av. Goiás, Quadra 12, Lote 04, Loja 01 - Centro, Santo Antônio do Descoberto - GO, 72900-140',
          lat: -15.9428,
          lng: -48.2602,
          orderCode: 'SAB-SAD-036',
          volumeLabel: '36',
          productNotes: 'Carga: 36 kits de coleta móvel',
          notes: 'Unidade parceira no centro comercial de Santo Antônio.',
          stopStatus: 'FAILED',
          failureReason: 'ADDRESS_NOT_FOUND',
          executionNotes: 'Numeração da fachada alterada após reforma; aguardando contato local.',
          executedOffsetMin: 35,
        },
        {
          id: 'sabin-brazlandia',
          recipientName: 'Sabin — Brazlândia (Setor Norte)',
          addressText:
            'Quadra 1 Norte, Lote 24, Loja 01 - Setor Norte, Brazlândia - DF, 72705-010',
          lat: -15.6708,
          lng: -48.1984,
          orderCode: 'SAB-BRZ-048',
          volumeLabel: '48',
          productNotes: 'Carga: 48 kits de coleta + insumos semanais',
          notes: 'Entregar até 17h no setor comercial norte.',
          stopStatus: 'PENDING',
        },
      ],
    },

    // =========================================================================
    // ROTA 5 — GUARÁ, SUDOESTE, CRUZEIRO, NOROESTE & ASA NORTE CENTRO (Concluída hoje)
    // =========================================================================
    {
      id: 'route-sabin-centro-guara-noroeste',
      title: 'Rota Sabin Guará, Sudoeste, Matriz SAAN & Noroeste (1º Turno)',
      driverKey: 'carlos',
      status: 'COMPLETED',
      isStandard: true,
      returnToBase: false,
      notes:
        'Circuito do 1º turno abrangendo Núcleo Bandeirante, Guará, Sudoeste, Cruzeiro, Octogonal, Matriz SAAN, Noroeste e Brasília Shopping.',
      estimatedDistanceMeters: 54100,
      estimatedDurationSeconds: 5820,
      baselineDistanceMeters: 61800,
      estimatedSavingsMeters: 7700,
      stops: [
        {
          id: 'sabin-nucleo-bandeirante',
          recipientName: 'Sabin — Núcleo Bandeirante',
          addressText:
            'Travessa Dom Bosco, Bloco 785, Lotes 04 e 05, Loja 01 - Núcleo Bandeirante, Brasília - DF, 71710-011',
          lat: -15.8706,
          lng: -47.9688,
          orderCode: 'SAB-NBD-036',
          volumeLabel: '36',
          productNotes: 'Carga: 36 kits de coleta',
          notes: 'Acesso pela 3ª Avenida do Núcleo Bandeirante.',
          stopStatus: 'COMPLETED',
          receiverName: 'Cláudia (Núcleo Bandeirante)',
          executionNotes: 'Entregue no 1º turno.',
          executedOffsetMin: 210,
        },
        {
          id: 'sabin-parkshopping',
          recipientName: 'Sabin — ParkShopping / Guará',
          addressText: 'SAI/SO Área 6580, ParkShopping - Guará, Brasília - DF, 71219-900',
          lat: -15.8336,
          lng: -47.9554,
          orderCode: 'SAB-PKS-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits de coleta + malote térmico',
          notes: 'Entrada de abastecimento do ParkShopping.',
          stopStatus: 'COMPLETED',
          receiverName: 'Fernanda (Triagem ParkShopping)',
          executionNotes: 'Malote entregue e conferido.',
          executedOffsetMin: 195,
        },
        {
          id: 'sabin-guara-1',
          recipientName: 'Sabin — Guará I (QE 11)',
          addressText:
            'QE 11, Área Especial L, Lojas 21, 23 e 25 - Guará I, Brasília - DF, 71020-721',
          lat: -15.8184,
          lng: -47.9812,
          orderCode: 'SAB-GUA1-048',
          volumeLabel: '48',
          productNotes: 'Carga: 48 kits de coleta',
          notes: 'Próximo à Administração do Guará.',
          stopStatus: 'COMPLETED',
          receiverName: 'Aline (Guará I)',
          executionNotes: 'Entregue com sucesso.',
          executedOffsetMin: 180,
        },
        {
          id: 'sabin-guara-2',
          recipientName: 'Sabin — Guará II (Ed. Real Mix QI 25)',
          addressText:
            'QI 25, Bloco A, Loja 11, Ed. Real Mix - Guará II, Brasília - DF, 71060-263',
          lat: -15.8315,
          lng: -47.9778,
          orderCode: 'SAB-GUA2-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits laboratoriais',
          notes: 'Comércio local QI 25 — loja térrea.',
          stopStatus: 'COMPLETED',
          receiverName: 'Rafael (Guará II)',
          executionNotes: 'Conferido na recepção.',
          executedOffsetMin: 168,
        },
        {
          id: 'sabin-sudoeste-105',
          recipientName: 'Sabin — Sudoeste (Espaço 105)',
          addressText: 'CLSW 105, Bloco A, Loja 02 - Sudoeste, Brasília - DF, 70670-511',
          lat: -15.8067,
          lng: -47.9333,
          orderCode: 'SAB-SW-072',
          volumeLabel: '72',
          productNotes: 'Carga: 72 kits + caixa térmica controlada',
          notes: 'Confirmar recebimento no balcão central.',
          stopStatus: 'COMPLETED',
          receiverName: 'Larissa (Sudoeste 105)',
          executionNotes: 'Tudo certo.',
          executedOffsetMin: 155,
        },
        {
          id: 'sabin-cruzeiro-center',
          recipientName: 'Sabin — Cruzeiro Center',
          addressText:
            'SRES Cruzeiro Center, Bloco A, Lojas 54 a 90 - Cruzeiro Velho, Brasília - DF, 70640-515',
          lat: -15.7924,
          lng: -47.9362,
          orderCode: 'SAB-CRZ-048',
          volumeLabel: '48',
          productNotes: 'Carga: 48 kits de coleta',
          notes: 'Entregar na ala médica do Cruzeiro Center.',
          stopStatus: 'COMPLETED',
          receiverName: 'André (Cruzeiro)',
          executionNotes: 'Entregue.',
          executedOffsetMin: 142,
        },
        {
          id: 'sabin-octogonal',
          recipientName: 'Sabin — Octogonal (AOS Área Especial)',
          addressText:
            'SHCAOS, Área Especial 28, Lote 5, Salas 119/120 - Octogonal, Brasília - DF, 70660-090',
          lat: -15.8021,
          lng: -47.9438,
          orderCode: 'SAB-OCT-036',
          volumeLabel: '36',
          productNotes: 'Carga: 36 kits de coleta',
          notes: 'Salas 119 e 120 — prédio comercial do Octogonal.',
          stopStatus: 'FAILED',
          failureReason: 'OTHER',
          executionNotes: 'Elevador de carga em manutenção; reagendar entrega para turno da tarde.',
          executedOffsetMin: 130,
        },
        {
          id: 'sabin-matriz-saan',
          recipientName: 'Sabin — Matriz Administrativa (SAAN)',
          addressText:
            'SAAN Quadra 3, Lotes 165 e 245, Zona Industrial - Brasília - DF, 70632-300',
          lat: -15.7641,
          lng: -47.9347,
          orderCode: 'SAB-SAAN-120',
          volumeLabel: '120',
          productNotes: 'Carga: 120 volumes de abastecimento central e retorno de malotes',
          notes: 'Almoxarifado central SAAN — doca 03.',
          stopStatus: 'COMPLETED',
          receiverName: 'Gustavo (Almoxarifado SAAN)',
          executionNotes: '120 volumes conferidos na doca 03.',
          executedOffsetMin: 112,
        },
        {
          id: 'sabin-noroeste',
          recipientName: 'Sabin — Noroeste (Parque Mall CLNW 6/7)',
          addressText:
            'CLNW 6/7, Ed. Parque Mall, Loja 05 - Setor Noroeste, Brasília - DF, 70686-005',
          lat: -15.7496,
          lng: -47.9112,
          orderCode: 'SAB-NRW-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits de coleta + insumos vacinais',
          notes: 'Unidade digital no térreo do Parque Mall.',
          stopStatus: 'COMPLETED',
          receiverName: 'Mariana (Noroeste)',
          executionNotes: 'Entrega concluída.',
          executedOffsetMin: 98,
        },
        {
          id: 'sabin-brasilia-shopping',
          recipientName: 'Sabin — Asa Norte (Brasília Shopping)',
          addressText:
            'SCN Quadra 5, Bloco A, Torre Sul, Sala 101 - Asa Norte, Brasília - DF, 70715-900',
          lat: -15.7866,
          lng: -47.8893,
          orderCode: 'SAB-BSH-072',
          volumeLabel: '72',
          productNotes: 'Carga: 72 kits de coleta + malote executivo',
          notes: 'Torre Sul, 1º andar — identificação na portaria empresarial.',
          stopStatus: 'COMPLETED',
          receiverName: 'Priscila (Torre Sul)',
          executionNotes: 'Protocolo concluído.',
          executedOffsetMin: 85,
        },
      ],
    },

    // =========================================================================
    // ROTA 6 — ASA NORTE, LAGOS & ENTORNO NORTE / LESTE (Liberada — Tarde)
    // =========================================================================
    {
      id: 'route-sabin-norte-lagos-entorno',
      title: 'Rota Sabin Asa Norte, Lagos & Entorno Norte/Leste (Tarde)',
      driverKey: 'joao',
      status: 'PUBLISHED',
      isStandard: true,
      returnToBase: false,
      notes:
        'Saída às 13h30 cobrindo Asa Norte, Lago Sul, Lago Norte, Jardim Botânico, São Sebastião, Paranoá, Sobradinho, Planaltina DF/GO e Formosa GO.',
      estimatedDistanceMeters: 148500,
      estimatedDurationSeconds: 12600,
      baselineDistanceMeters: 169200,
      estimatedSavingsMeters: 20700,
      stops: [
        {
          id: 'sabin-asa-norte-708',
          recipientName: 'Sabin — Asa Norte (708/709 Norte)',
          addressText: 'SCRN EQ 708/709, Bloco D, Loja 11 - Asa Norte, Brasília - DF, 70740-780',
          lat: -15.7634,
          lng: -47.8939,
          orderCode: 'SAB-708N-048',
          volumeLabel: '48',
          productNotes: 'Carga: 48 kits de coleta',
          notes: 'Conferir guia de remessa na entrega.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-asa-norte-710',
          recipientName: 'Sabin — Asa Norte (710/711 Norte)',
          addressText:
            'SCRN 710/711, Bloco A, Entrada 52, Loja 64 - Asa Norte, Brasília - DF, 70750-610',
          lat: -15.7582,
          lng: -47.8962,
          orderCode: 'SAB-710N-048',
          volumeLabel: '48',
          productNotes: 'Carga: 48 kits de coleta laboratorial',
          notes: 'Entrada 52 voltada para a W3 Norte.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-plaza-norte',
          recipientName: 'Sabin — Asa Norte (Plaza Norte 110/111)',
          addressText:
            'SHCN EQ 110/111, Bloco A, Loja 18, Plaza Norte - Asa Norte, Brasília - DF, 70753-400',
          lat: -15.7545,
          lng: -47.8878,
          orderCode: 'SAB-110N-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits de coleta + insumos',
          notes: 'Loja 18 no térreo do Plaza Norte.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-carlton-516',
          recipientName: 'Sabin — Asa Norte (Ed. Carlton Center 516)',
          addressText: 'SEPN 516, Bloco E, Térreo, Loja 74 - Asa Norte, Brasília - DF, 70770-525',
          lat: -15.739,
          lng: -47.8985,
          orderCode: 'SAB-516N-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits de coleta — balcão de apoio administrativo',
          notes: 'Térreo Bloco E do Ed. Carlton Center.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-lago-norte-iguatemi',
          recipientName: 'Sabin — Lago Norte (Shopping Iguatemi)',
          addressText:
            'SHIN CA 4, Bloco A, 1º Piso, Sala 101 - Lago Norte, Brasília - DF, 71503-504',
          lat: -15.7325,
          lng: -47.8897,
          orderCode: 'SAB-LGN-072',
          volumeLabel: '72',
          productNotes: 'Carga: 72 kits de coleta + malote de retorno',
          notes: 'Acesso pela entrada lateral do Shopping Iguatemi.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-lago-sul-hospital-daher',
          recipientName: 'Sabin — Lago Sul (Hospital Daher)',
          addressText: 'SHIS QI 7, Área Especial F - Lago Sul, Brasília - DF, 71615-660',
          lat: -15.8477,
          lng: -47.8824,
          orderCode: 'SAB-DAH-048',
          volumeLabel: '48',
          productNotes: null, // Sigilo operacional
          notes: 'Unidade intra-hospitalar — entrada de fornecedores.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-lago-sul-hospital-brasilia',
          recipientName: 'Sabin — Lago Sul (Hospital Brasília)',
          addressText: 'SHIS QI 15, Conjunto G - Lago Sul, Brasília - DF, 71635-610',
          lat: -15.8435,
          lng: -47.8682,
          orderCode: 'SAB-HBSB-084',
          volumeLabel: '84',
          productNotes: 'Carga: 84 kits hospitalares + malote térmico',
          notes: 'Entregar no setor de recebimento clínico.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-lago-sul-dom-bosco',
          recipientName: 'Sabin — Lago Sul (Dom Bosco SMDB 12)',
          addressText:
            'SMDB Conjunto 12, Bloco B, Lojas 01 a 06 - Lago Sul, Brasília - DF, 71680-120',
          lat: -15.8618,
          lng: -47.8347,
          orderCode: 'SAB-DB-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits de coleta + insumos de vacinação',
          notes: 'Comércio do OBA — entrega turno da tarde.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-jardim-botanico',
          recipientName: 'Sabin — Jardim Botânico (Solar de Brasília)',
          addressText:
            'Condomínio Solar de Brasília, Qd 02, CL, Bloco B, Lojas 01/02 - Jardim Botânico, Brasília - DF, 71680-349',
          lat: -15.8768,
          lng: -47.7982,
          orderCode: 'SAB-JB-048',
          volumeLabel: '48',
          productNotes: 'Carga: 48 kits de coleta',
          notes: 'Comércio na entrada do Solar de Brasília.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-sao-sebastiao',
          recipientName: 'Sabin — São Sebastião (Av. Comercial)',
          addressText:
            'Av. Comercial, Lote 1801, Lojas 01 e 02 - Centro, São Sebastião - DF, 71691-082',
          lat: -15.9016,
          lng: -47.7752,
          orderCode: 'SAB-SSB-048',
          volumeLabel: '48',
          productNotes: 'Carga: 48 kits de coleta + etiquetas',
          notes: 'Centro comercial de São Sebastião.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-paranoa',
          recipientName: 'Sabin — Paranoá (Quadra 23)',
          addressText: 'Quadra 23, Conjunto 17, Lote 22 - Paranoá, Brasília - DF, 71572-315',
          lat: -15.7746,
          lng: -47.7798,
          orderCode: 'SAB-PAR-036',
          volumeLabel: '36',
          productNotes: 'Carga: 36 kits laboratoriais',
          notes: 'Entregar na recepção técnica da unidade.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-sobradinho',
          recipientName: 'Sabin — Sobradinho (Quadra 9)',
          addressText:
            'Quadra 9, Comércio Local 4, Lojas 1 e 2 - Sobradinho, Brasília - DF, 73006-090',
          lat: -15.6524,
          lng: -47.7908,
          orderCode: 'SAB-SOB-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits de coleta + insumos',
          notes: 'Comércio local da Quadra 9 de Sobradinho.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-planaltina-df',
          recipientName: 'Sabin — Planaltina DF (Setor Central)',
          addressText:
            'Setor Comercial Central, Quadra 2, Bloco C, Lojas 02/03, Ed. Agenor Teixeira - Planaltina, Brasília - DF, 73310-203',
          lat: -15.6194,
          lng: -47.6542,
          orderCode: 'SAB-PLDF-048',
          volumeLabel: '48',
          productNotes: 'Carga: 48 kits de coleta',
          notes: 'Ed. Agenor Teixeira no centro de Planaltina DF.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-planaltina-go',
          recipientName: 'Sabin — Planaltina de Goiás (Setor Norte)',
          addressText:
            'Quadra QA 5, Lote 01 - Setor Norte, Planaltina de Goiás - GO, 73751-205',
          lat: -15.4552,
          lng: -47.6118,
          orderCode: 'SAB-PLGO-048',
          volumeLabel: '48',
          productNotes: 'Carga: 48 kits de coleta regional Entorno Norte',
          notes: 'Ponto de atendimento Setor Norte — Planaltina de Goiás.',
          stopStatus: 'PENDING',
        },
        {
          id: 'sabin-formosa-go',
          recipientName: 'Sabin — Formosa (Centro - GO)',
          addressText: 'Rua Ângelo Chaves, nº 70 - Centro, Formosa - GO, 73801-290',
          lat: -15.5378,
          lng: -47.3342,
          orderCode: 'SAB-FRM-060',
          volumeLabel: '60',
          productNotes: 'Carga: 60 kits laboratoriais — fechamento circuito Entorno Norte',
          notes: 'Unidade central de Formosa (GO) — entregar até 18h.',
          stopStatus: 'PENDING',
        },
      ],
    },
  ];
}

export interface PopulateMessiasSabinOptions {
  prisma: PrismaClient;
  tenantId: string;
  driverCarlosId: string;
  driverJoaoId: string;
  cleanExistingSeed?: boolean;
}

/**
 * Popula de forma idempotente todas as 55 unidades do Laboratório Sabin em Brasília/DF
 * e cidades do Entorno no perfil do Messias, preservando outros tenants e usuários.
 */
export async function populateMessiasSabinScenario({
  prisma,
  tenantId,
  driverCarlosId,
  driverJoaoId,
  cleanExistingSeed = false,
}: PopulateMessiasSabinOptions): Promise<{
  routesCount: number;
  deliveriesCount: number;
  completedCount: number;
  pendingCount: number;
  failedCount: number;
}> {
  const today = getTodayDateString();
  const yesterday = getYesterdayDateString();
  const todayRoutes = buildSabinTodayRoutes();

  if (cleanExistingSeed) {
    await prisma.routeLocationPing.deleteMany({ where: { tenantId } });
    await prisma.deliveryStatusLog.deleteMany({ where: { tenantId } });
    await prisma.routeStop.deleteMany({ where: { tenantId } });
    await prisma.delivery.deleteMany({ where: { tenantId } });
    await prisma.route.deleteMany({ where: { tenantId } });
  }

  // Garante origem base no cache de geocodificação
  await prisma.geocodeCache.upsert({
    where: { addressNormalized: normalizeAddress(PILOT_ORIGIN_ADDRESS) },
    update: {
      formattedAddress: PILOT_ORIGIN_ADDRESS,
      lat: PILOT_ORIGIN_LAT,
      lng: PILOT_ORIGIN_LNG,
      provider: 'OSM',
    },
    create: {
      addressNormalized: normalizeAddress(PILOT_ORIGIN_ADDRESS),
      formattedAddress: PILOT_ORIGIN_ADDRESS,
      lat: PILOT_ORIGIN_LAT,
      lng: PILOT_ORIGIN_LNG,
      provider: 'OSM',
    },
  });

  let totalDeliveries = 0;
  let completedCount = 0;
  let pendingCount = 0;
  let failedCount = 0;

  for (const r of todayRoutes) {
    const driverId = r.driverKey === 'carlos' ? driverCarlosId : driverJoaoId;
    const now = Date.now();
    const publishedAt = new Date(now - 240 * 60_000);
    const startedAt = r.status === 'PUBLISHED' ? null : new Date(now - 220 * 60_000);
    const completedAt = r.status === 'COMPLETED' ? new Date(now - 75 * 60_000) : null;

    const lastPingAt = r.liveGps ? new Date(now - 35_000) : null;

    await prisma.route.upsert({
      where: { id: r.id },
      update: {
        driverId,
        title: r.title,
        routeDate: today,
        status: r.status,
        originAddress: PILOT_ORIGIN_ADDRESS,
        originLat: PILOT_ORIGIN_LAT,
        originLng: PILOT_ORIGIN_LNG,
        returnToBase: r.returnToBase,
        isStandard: r.isStandard,
        notes: r.notes,
        trackingConsentStatus: r.liveGps ? 'GRANTED' : 'NOT_ASKED',
        trackingConsentUpdatedAt: r.liveGps ? startedAt : null,
        lastLocationLat: r.liveGps?.lat ?? null,
        lastLocationLng: r.liveGps?.lng ?? null,
        lastLocationAccuracyMeters: r.liveGps ? 10 : null,
        lastLocationHeading: r.liveGps ? 48 : null,
        lastLocationSpeedMps: r.liveGps ? 12.2 : null,
        lastLocationAt: lastPingAt,
        estimatedDistanceMeters: r.estimatedDistanceMeters,
        estimatedDurationSeconds: r.estimatedDurationSeconds,
        baselineDistanceMeters: r.baselineDistanceMeters,
        estimatedSavingsMeters: r.estimatedSavingsMeters,
        publishedAt,
        startedAt,
        completedAt,
      },
      create: {
        id: r.id,
        tenantId,
        driverId,
        title: r.title,
        routeDate: today,
        status: r.status,
        originAddress: PILOT_ORIGIN_ADDRESS,
        originLat: PILOT_ORIGIN_LAT,
        originLng: PILOT_ORIGIN_LNG,
        returnToBase: r.returnToBase,
        isStandard: r.isStandard,
        notes: r.notes,
        trackingConsentStatus: r.liveGps ? 'GRANTED' : 'NOT_ASKED',
        trackingConsentUpdatedAt: r.liveGps ? startedAt : null,
        lastLocationLat: r.liveGps?.lat ?? null,
        lastLocationLng: r.liveGps?.lng ?? null,
        lastLocationAccuracyMeters: r.liveGps ? 10 : null,
        lastLocationHeading: r.liveGps ? 48 : null,
        lastLocationSpeedMps: r.liveGps ? 12.2 : null,
        lastLocationAt: lastPingAt,
        estimatedDistanceMeters: r.estimatedDistanceMeters,
        estimatedDurationSeconds: r.estimatedDurationSeconds,
        baselineDistanceMeters: r.baselineDistanceMeters,
        estimatedSavingsMeters: r.estimatedSavingsMeters,
        publishedAt,
        startedAt,
        completedAt,
      },
    });

    if (r.liveGps) {
      for (let i = 0; i < r.liveGps.trail.length; i++) {
        const pt = r.liveGps.trail[i];
        const pingId = `ping-${r.id}-${String(i + 1).padStart(2, '0')}`;
        await prisma.routeLocationPing.upsert({
          where: { id: pingId },
          update: {
            lat: pt.lat,
            lng: pt.lng,
            recordedAt: new Date(now - pt.offsetSec * 1000),
          },
          create: {
            id: pingId,
            tenantId,
            routeId: r.id,
            driverId,
            lat: pt.lat,
            lng: pt.lng,
            accuracyMeters: 10,
            heading: 48,
            speedMps: 12.2,
            recordedAt: new Date(now - pt.offsetSec * 1000),
          },
        });
      }
    }

    for (let i = 0; i < r.stops.length; i++) {
      const unit = r.stops[i];
      totalDeliveries += 1;

      if (unit.stopStatus === 'COMPLETED') completedCount += 1;
      else if (unit.stopStatus === 'FAILED') failedCount += 1;
      else pendingCount += 1;

      const deliveryId = `del-${unit.id}`;
      const stopId = `stop-${unit.id}`;
      const normalized = normalizeAddress(unit.addressText);

      const deliveryStatus =
        unit.stopStatus === 'COMPLETED'
          ? 'COMPLETED'
          : unit.stopStatus === 'FAILED'
            ? 'FAILED'
            : 'IN_ROUTE';

      const currentRouteId =
        r.status === 'COMPLETED' && unit.stopStatus === 'FAILED'
          ? null
          : r.status === 'COMPLETED'
            ? null
            : r.id;

      await prisma.delivery.upsert({
        where: { id: deliveryId },
        update: {
          recipientName: unit.recipientName,
          recipientPhone: '(61) 3329-8000',
          addressText: unit.addressText,
          addressNormalized: normalized,
          lat: unit.lat,
          lng: unit.lng,
          orderCode: unit.orderCode,
          isStandard: true,
          productNotes: unit.productNotes,
          notes: unit.notes,
          status: deliveryStatus,
          currentRouteId,
        },
        create: {
          id: deliveryId,
          tenantId,
          recipientName: unit.recipientName,
          recipientPhone: '(61) 3329-8000',
          addressText: unit.addressText,
          addressNormalized: normalized,
          lat: unit.lat,
          lng: unit.lng,
          orderCode: unit.orderCode,
          isStandard: true,
          productNotes: unit.productNotes,
          notes: unit.notes,
          status: deliveryStatus,
          currentRouteId,
        },
      });

      await prisma.geocodeCache.upsert({
        where: { addressNormalized: normalized },
        update: {
          formattedAddress: unit.addressText,
          lat: unit.lat,
          lng: unit.lng,
          provider: 'OSM',
        },
        create: {
          addressNormalized: normalized,
          formattedAddress: unit.addressText,
          lat: unit.lat,
          lng: unit.lng,
          provider: 'OSM',
        },
      });

      const executedAt =
        unit.stopStatus !== 'PENDING'
          ? new Date(now - (unit.executedOffsetMin ?? 30) * 60_000)
          : null;

      await prisma.routeStop.upsert({
        where: { id: stopId },
        update: {
          routeId: r.id,
          deliveryId,
          sequenceOrder: i + 1,
          status: unit.stopStatus,
          completedByDriverId: unit.stopStatus === 'COMPLETED' ? driverId : null,
          executedAt,
          receiverName: unit.receiverName ?? null,
          failureReason: unit.failureReason ?? null,
          executionNotes: unit.executionNotes ?? null,
        },
        create: {
          id: stopId,
          tenantId,
          routeId: r.id,
          deliveryId,
          sequenceOrder: i + 1,
          status: unit.stopStatus,
          completedByDriverId: unit.stopStatus === 'COMPLETED' ? driverId : null,
          executedAt,
          receiverName: unit.receiverName ?? null,
          failureReason: unit.failureReason ?? null,
          executionNotes: unit.executionNotes ?? null,
        },
      });

      if (unit.stopStatus !== 'PENDING') {
        const logId = `log-${unit.id}`;
        await prisma.deliveryStatusLog.upsert({
          where: { id: logId },
          update: {
            newStatus: unit.stopStatus,
            reason: unit.failureReason ?? null,
            notes: unit.executionNotes ?? null,
          },
          create: {
            id: logId,
            tenantId,
            deliveryId,
            routeId: r.id,
            routeStopId: stopId,
            changedByUserId: driverId,
            previousStatus: 'PENDING',
            newStatus: unit.stopStatus,
            reason: unit.failureReason ?? null,
            notes: unit.executionNotes ?? null,
            createdAt: executedAt ?? new Date(),
          },
        });
      }
    }
  }

  // Mantém também 1 rota histórica encerrada de ontem para consulta no Histórico
  const histRouteId = 'route-sabin-hist-ontem';
  await prisma.route.upsert({
    where: { id: histRouteId },
    update: {
      routeDate: yesterday,
      status: 'COMPLETED',
    },
    create: {
      id: histRouteId,
      tenantId,
      driverId: driverJoaoId,
      title: 'Rota Sabin — Asa Sul / Entorno Sul (Encerrada Ontem)',
      routeDate: yesterday,
      status: 'COMPLETED',
      originAddress: PILOT_ORIGIN_ADDRESS,
      originLat: PILOT_ORIGIN_LAT,
      originLng: PILOT_ORIGIN_LNG,
      returnToBase: false,
      isStandard: true,
      notes: 'Circuito de ontem concluído sem pendências críticas.',
      estimatedDistanceMeters: 74200,
      estimatedDurationSeconds: 6900,
      baselineDistanceMeters: 83400,
      estimatedSavingsMeters: 9200,
      publishedAt: new Date(Date.now() - 86_400_000),
      startedAt: new Date(Date.now() - 82_800_000),
      completedAt: new Date(Date.now() - 75_600_000),
    },
  });

  const histDelId = 'del-sabin-hist-ontem-01';
  const histAddr = 'SGAS 710/910, Conjunto D, Centro Clínico Via Brasil - Asa Sul, Brasília - DF, 70390-108';
  await prisma.delivery.upsert({
    where: { id: histDelId },
    update: { status: 'COMPLETED', currentRouteId: null },
    create: {
      id: histDelId,
      tenantId,
      recipientName: 'Sabin — Via Brasil (Remessa Anterior)',
      recipientPhone: '(61) 3329-8000',
      addressText: histAddr,
      addressNormalized: normalizeAddress(histAddr),
      lat: -15.8168,
      lng: -47.9165,
      orderCode: 'SAB-ONT-078',
      isStandard: true,
      productNotes: 'Carga: 78 kits de coleta — remessa anterior concluída',
      notes: 'Recebido na recepção técnica.',
      status: 'COMPLETED',
      currentRouteId: null,
    },
  });

  await prisma.routeStop.upsert({
    where: { id: 'stop-sabin-hist-ontem-01' },
    update: { status: 'COMPLETED' },
    create: {
      id: 'stop-sabin-hist-ontem-01',
      tenantId,
      routeId: histRouteId,
      deliveryId: histDelId,
      sequenceOrder: 1,
      status: 'COMPLETED',
      completedByDriverId: driverJoaoId,
      executedAt: new Date(Date.now() - 78_000_000),
      receiverName: 'Camila (Recepção Técnica Via Brasil)',
      executionNotes: 'Entregue sem intercorrências.',
    },
  });

  return {
    routesCount: todayRoutes.length,
    deliveriesCount: totalDeliveries,
    completedCount,
    pendingCount,
    failedCount,
  };
}
