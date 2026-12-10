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

export interface SabinFixedDeliverySeed {
  id: string;
  region: string;
  recipientName: string;
  addressText: string;
  lat: number | null;
  lng: number | null;
  orderCode: string;
  notes?: string | null;
}

/**
 * Relação completa das 97 unidades do Laboratório Sabin (90 DF + 7 Entorno de Goiás)
 * cadastradas como Entregas Fixas Reutilizáveis no perfil do Messias (RN-020).
 * Observação: endereços em conferência contínua com o localizador oficial Sabin/Google Maps.
 */
export const SABIN_FIXED_DELIVERIES: SabinFixedDeliverySeed[] = [
  // ===========================================================================
  // DISTRITO FEDERAL — ASA SUL (12)
  // ===========================================================================
  {
    id: 'fixed-sabin-as-01',
    region: 'Asa Sul',
    recipientName: 'Sabin — Centro Clínico Sul',
    addressText: 'SHLS 716, Conjunto L, Bloco 2 - Asa Sul, Brasília - DF',
    lat: -15.8265,
    lng: -47.9283,
    orderCode: 'SAB-AS-01',
  },
  {
    id: 'fixed-sabin-as-02',
    region: 'Asa Sul',
    recipientName: 'Sabin — Centro Clínico / Torre I',
    addressText: 'SHLS 716, Torre I - Asa Sul, Brasília - DF',
    lat: -15.8262,
    lng: -47.9277,
    orderCode: 'SAB-AS-02',
  },
  {
    id: 'fixed-sabin-as-03',
    region: 'Asa Sul',
    recipientName: 'Sabin — Centro Clínico Advance',
    addressText: 'SGAS 715/915, Lote 69 - Asa Sul, Brasília - DF',
    lat: -15.8256,
    lng: -47.9248,
    orderCode: 'SAB-AS-03',
  },
  {
    id: 'fixed-sabin-as-04',
    region: 'Asa Sul',
    recipientName: 'Sabin — Medical Center',
    addressText: 'SHLS 716, Edifício Medical Center - Asa Sul, Brasília - DF',
    lat: -15.8271,
    lng: -47.9296,
    orderCode: 'SAB-AS-04',
  },
  {
    id: 'fixed-sabin-as-05',
    region: 'Asa Sul',
    recipientName: 'Sabin — 914 Sul / Centro Executivo',
    addressText: 'SEPS 714/914 Sul - Asa Sul, Brasília - DF',
    lat: -15.8223,
    lng: -47.9251,
    orderCode: 'SAB-AS-05',
  },
  {
    id: 'fixed-sabin-as-06',
    region: 'Asa Sul',
    recipientName: 'Sabin — L2 Sul / Centro Médico',
    addressText: 'SGAS 613/614, Conjunto E - Asa Sul, Brasília - DF',
    lat: -15.8245,
    lng: -47.9098,
    orderCode: 'SAB-AS-06',
  },
  {
    id: 'fixed-sabin-as-07',
    region: 'Asa Sul',
    recipientName: 'Sabin — Hospital Alvorada',
    addressText: 'SEPS EQ 710/910, Conjunto B - Asa Sul, Brasília - DF',
    lat: -15.8162,
    lng: -47.9169,
    orderCode: 'SAB-AS-07',
  },
  {
    id: 'fixed-sabin-as-08',
    region: 'Asa Sul',
    recipientName: 'Sabin — Via Brasil',
    addressText: 'SEPS 710/910, Conjunto D - Asa Sul, Brasília - DF',
    lat: -15.8168,
    lng: -47.9165,
    orderCode: 'SAB-AS-08',
  },
  {
    id: 'fixed-sabin-as-09',
    region: 'Asa Sul',
    recipientName: 'Sabin — Júlio Adnet',
    addressText: 'SEPS 709/909 - Asa Sul, Brasília - DF',
    lat: -15.8141,
    lng: -47.9143,
    orderCode: 'SAB-AS-09',
  },
  {
    id: 'fixed-sabin-as-10',
    region: 'Asa Sul',
    recipientName: 'Sabin — Assefaz',
    addressText: 'SCRS 506, Bloco A - Asa Sul, Brasília - DF',
    lat: -15.8068,
    lng: -47.9016,
    orderCode: 'SAB-AS-10',
  },
  {
    id: 'fixed-sabin-as-11',
    region: 'Asa Sul',
    recipientName: 'Sabin — Venâncio Shopping',
    addressText: 'SCS Quadra 08, Bloco B-50 - Asa Sul, Brasília - DF',
    lat: -15.7966,
    lng: -47.8891,
    orderCode: 'SAB-AS-11',
  },
  {
    id: 'fixed-sabin-as-12',
    region: 'Asa Sul',
    recipientName: 'Sabin — Setor Bancário Sul',
    addressText: 'SBS Quadra 01, Bloco C - Asa Sul, Brasília - DF',
    lat: -15.7952,
    lng: -47.8805,
    orderCode: 'SAB-AS-12',
  },

  // ===========================================================================
  // DISTRITO FEDERAL — ASA NORTE (12)
  // ===========================================================================
  {
    id: 'fixed-sabin-an-01',
    region: 'Asa Norte',
    recipientName: 'Sabin — 110 Norte',
    addressText: 'SHCN EQ 110/111, Bloco A, Loja 18 - Asa Norte, Brasília - DF',
    lat: -15.7545,
    lng: -47.8878,
    orderCode: 'SAB-AN-01',
  },
  {
    id: 'fixed-sabin-an-02',
    region: 'Asa Norte',
    recipientName: 'Sabin — 516 Norte',
    addressText: 'SEPN 516, Bloco E, Loja 74 - Asa Norte, Brasília - DF',
    lat: -15.739,
    lng: -47.8985,
    orderCode: 'SAB-AN-02',
  },
  {
    id: 'fixed-sabin-an-03',
    region: 'Asa Norte',
    recipientName: 'Sabin — 708 Norte',
    addressText: 'SCRN 708/709, Bloco D, Loja 11 - Asa Norte, Brasília - DF',
    lat: -15.7634,
    lng: -47.8939,
    orderCode: 'SAB-AN-03',
  },
  {
    id: 'fixed-sabin-an-04',
    region: 'Asa Norte',
    recipientName: 'Sabin — 710 Norte',
    addressText: 'SCRN 710/711, Bloco A, Loja 64 - Asa Norte, Brasília - DF',
    lat: -15.7582,
    lng: -47.8962,
    orderCode: 'SAB-AN-04',
  },
  {
    id: 'fixed-sabin-an-05',
    region: 'Asa Norte',
    recipientName: 'Sabin — Brasília Shopping',
    addressText: 'SCN Quadra 05, Bloco A, Sala 101 - Asa Norte, Brasília - DF',
    lat: -15.7866,
    lng: -47.8893,
    orderCode: 'SAB-AN-05',
  },
  {
    id: 'fixed-sabin-an-06',
    region: 'Asa Norte',
    recipientName: 'Sabin — Edifício Crispim',
    addressText: 'SMHN Quadra 02, Bloco C - Asa Norte, Brasília - DF',
    lat: -15.7864,
    lng: -47.8832,
    orderCode: 'SAB-AN-06',
  },
  {
    id: 'fixed-sabin-an-07',
    region: 'Asa Norte',
    recipientName: 'Sabin — Edifício de Clínicas',
    addressText: 'SMHN Quadra 02, Bloco A - Asa Norte, Brasília - DF',
    lat: -15.7861,
    lng: -47.8825,
    orderCode: 'SAB-AN-07',
  },
  {
    id: 'fixed-sabin-an-08',
    region: 'Asa Norte',
    recipientName: 'Sabin — Cléo Octávio',
    addressText: 'SMHN Quadra 02, Bloco B - Asa Norte, Brasília - DF',
    lat: -15.7863,
    lng: -47.8829,
    orderCode: 'SAB-AN-08',
  },
  {
    id: 'fixed-sabin-an-09',
    region: 'Asa Norte',
    recipientName: 'Sabin — Edifício Life',
    addressText: 'SGAN 608, Via L3 - Asa Norte, Brasília - DF',
    lat: -15.7647,
    lng: -47.8758,
    orderCode: 'SAB-AN-09',
  },
  {
    id: 'fixed-sabin-an-10',
    region: 'Asa Norte',
    recipientName: 'Sabin — Conjunto Nacional',
    addressText: 'Conjunto Nacional, Ala Norte, 3º andar - Asa Norte, Brasília - DF',
    lat: -15.7916,
    lng: -47.8828,
    orderCode: 'SAB-AN-10',
  },
  {
    id: 'fixed-sabin-an-11',
    region: 'Asa Norte',
    recipientName: 'Sabin — Golden Office',
    addressText: 'SGAN 915, Bloco A - Asa Norte, Brasília - DF',
    lat: -15.7445,
    lng: -47.9038,
    orderCode: 'SAB-AN-11',
  },
  {
    id: 'fixed-sabin-an-12',
    region: 'Asa Norte',
    recipientName: 'Sabin — Vega',
    addressText: 'SCN Quadra 01, Bloco D - Asa Norte, Brasília - DF',
    lat: -15.7891,
    lng: -47.8837,
    orderCode: 'SAB-AN-12',
  },

  // ===========================================================================
  // DISTRITO FEDERAL — LAGO SUL (5)
  // ===========================================================================
  {
    id: 'fixed-sabin-ls-01',
    region: 'Lago Sul',
    recipientName: 'Sabin — Dom Bosco',
    addressText: 'SMDB Conjunto 12, Bloco B - Lago Sul, Brasília - DF',
    lat: -15.8618,
    lng: -47.8347,
    orderCode: 'SAB-LS-01',
  },
  {
    id: 'fixed-sabin-ls-02',
    region: 'Lago Sul',
    recipientName: 'Sabin — QI 13',
    addressText: 'SHIS QI 13, Bloco E - Lago Sul, Brasília - DF',
    lat: -15.8398,
    lng: -47.8726,
    orderCode: 'SAB-LS-02',
  },
  {
    id: 'fixed-sabin-ls-03',
    region: 'Lago Sul',
    recipientName: 'Sabin — Gilberto Salomão',
    addressText: 'SHIS QI 05, Centro Comercial Gilberto Salomão - Lago Sul, Brasília - DF',
    lat: -15.8473,
    lng: -47.8919,
    orderCode: 'SAB-LS-03',
  },
  {
    id: 'fixed-sabin-ls-04',
    region: 'Lago Sul',
    recipientName: 'Sabin — Hospital Daher',
    addressText: 'SHIS QI 07, Hospital Daher - Lago Sul, Brasília - DF',
    lat: -15.8477,
    lng: -47.8824,
    orderCode: 'SAB-LS-04',
  },
  {
    id: 'fixed-sabin-ls-05',
    region: 'Lago Sul',
    recipientName: 'Sabin — Edifício Onze',
    addressText: 'SHIS QI 11, Bloco K - Lago Sul, Brasília - DF',
    lat: -15.8424,
    lng: -47.8778,
    orderCode: 'SAB-LS-05',
  },

  // ===========================================================================
  // DISTRITO FEDERAL — LAGO NORTE (3)
  // ===========================================================================
  {
    id: 'fixed-sabin-ln-01',
    region: 'Lago Norte',
    recipientName: 'Sabin — Iguatemi Shopping',
    addressText: 'SHIN CA 04, Bloco A - Lago Norte, Brasília - DF',
    lat: -15.7325,
    lng: -47.8897,
    orderCode: 'SAB-LN-01',
  },
  {
    id: 'fixed-sabin-ln-02',
    region: 'Lago Norte',
    recipientName: 'Sabin — Shopping Deck Norte',
    addressText: 'SHIN CA 01, Bloco A, Shopping Deck Norte - Lago Norte, Brasília - DF',
    lat: -15.7285,
    lng: -47.8879,
    orderCode: 'SAB-LN-02',
  },
  {
    id: 'fixed-sabin-ln-03',
    region: 'Lago Norte',
    recipientName: 'Sabin — Lago Norte',
    addressText: 'SHIN EPPN, Lote 02 - Lago Norte, Brasília - DF',
    lat: -15.7351,
    lng: -47.8794,
    orderCode: 'SAB-LN-03',
  },

  // ===========================================================================
  // DISTRITO FEDERAL — GUARÁ / SIA (5)
  // ===========================================================================
  {
    id: 'fixed-sabin-gua-01',
    region: 'Guará / SIA',
    recipientName: 'Sabin — Guará I',
    addressText: 'QE 11, Lote 01 - Guará I, Brasília - DF',
    lat: -15.8184,
    lng: -47.9812,
    orderCode: 'SAB-GUA-01',
  },
  {
    id: 'fixed-sabin-gua-02',
    region: 'Guará / SIA',
    recipientName: 'Sabin — Guará II',
    addressText: 'QE 40, Conjunto H - Guará II, Brasília - DF',
    lat: -15.8397,
    lng: -47.9774,
    orderCode: 'SAB-GUA-02',
  },
  {
    id: 'fixed-sabin-gua-03',
    region: 'Guará / SIA',
    recipientName: 'Sabin — Edifício Real Mix',
    addressText: 'SRIA QI 25, Edifício Real Mix - Guará II, Brasília - DF',
    lat: -15.8315,
    lng: -47.9778,
    orderCode: 'SAB-GUA-03',
  },
  {
    id: 'fixed-sabin-gua-04',
    region: 'Guará / SIA',
    recipientName: 'Sabin — Park Sul',
    addressText: 'ST SGCV, Lote 15 - Park Sul, Brasília - DF',
    lat: -15.8294,
    lng: -47.9518,
    orderCode: 'SAB-GUA-04',
  },
  {
    id: 'fixed-sabin-gua-05',
    region: 'Guará / SIA',
    recipientName: 'Sabin — SIA II',
    addressText: 'SIA Trecho 03, Lotes 635 e 695 - SIA, Brasília - DF',
    lat: -15.8034,
    lng: -47.9548,
    orderCode: 'SAB-GUA-05',
  },

  // ===========================================================================
  // DISTRITO FEDERAL — GAMA (4)
  // ===========================================================================
  {
    id: 'fixed-sabin-gam-01',
    region: 'Gama',
    recipientName: 'Sabin — Gama Central',
    addressText: 'Setor Hoteleiro, Lote 04 - Gama, Brasília - DF',
    lat: -16.0172,
    lng: -48.0652,
    orderCode: 'SAB-GAM-01',
  },
  {
    id: 'fixed-sabin-gam-02',
    region: 'Gama',
    recipientName: 'Sabin — Gama Leste',
    addressText: 'Setor Leste, Quadra 15 - Gama, Brasília - DF',
    lat: -16.0128,
    lng: -48.0558,
    orderCode: 'SAB-GAM-02',
  },
  {
    id: 'fixed-sabin-gam-03',
    region: 'Gama',
    recipientName: 'Sabin — Gama Sul',
    addressText: 'Setor Sul, Quadra I, Conjunto G, Lote 19 - Gama, Brasília - DF',
    lat: -16.0205,
    lng: -48.0664,
    orderCode: 'SAB-GAM-03',
  },
  {
    id: 'fixed-sabin-gam-04',
    region: 'Gama',
    recipientName: 'Sabin — Shopping Flex Gama',
    addressText: 'Setor Central, Áreas Especiais 01/04, Shopping Flex Gama - Gama, Brasília - DF',
    lat: -16.0138,
    lng: -48.0628,
    orderCode: 'SAB-GAM-04',
  },

  // ===========================================================================
  // DISTRITO FEDERAL — SAMAMBAIA (3)
  // ===========================================================================
  {
    id: 'fixed-sabin-sam-01',
    region: 'Samambaia',
    recipientName: 'Sabin — Samambaia Norte',
    addressText: 'QN 212, Conjunto D, Lote 01 - Samambaia Norte, Brasília - DF',
    lat: -15.8698,
    lng: -48.0812,
    orderCode: 'SAB-SAM-01',
  },
  {
    id: 'fixed-sabin-sam-02',
    region: 'Samambaia',
    recipientName: 'Sabin — HRSAM',
    addressText: 'QS 614, Conjunto B, Lote 02 - Samambaia Norte, Brasília - DF',
    lat: -15.8742,
    lng: -48.1056,
    orderCode: 'SAB-SAM-02',
  },
  {
    id: 'fixed-sabin-sam-03',
    region: 'Samambaia',
    recipientName: 'Sabin — Samambaia Sul',
    addressText: 'QS 116, Conjunto 06 - Samambaia Sul, Brasília - DF',
    lat: -15.8842,
    lng: -48.0934,
    orderCode: 'SAB-SAM-03',
  },

  // ===========================================================================
  // DISTRITO FEDERAL — TAGUATINGA (7)
  // ===========================================================================
  {
    id: 'fixed-sabin-tag-01',
    region: 'Taguatinga',
    recipientName: 'Sabin — Edifício Prime (Unidade 1)',
    addressText:
      'Área Especial Setor C Norte, Lotes 01 a 12, Loja 10, Edifício Prime - Taguatinga Norte, Brasília - DF',
    lat: -15.8148,
    lng: -48.0628,
    orderCode: 'SAB-TAG-01',
  },
  {
    id: 'fixed-sabin-tag-02',
    region: 'Taguatinga',
    recipientName: 'Sabin — Edifício Prime (Unidade 2)',
    addressText:
      'Área Especial Setor C Norte, Lotes 01 a 12, Loja 18, Edifício Prime - Taguatinga Norte, Brasília - DF',
    lat: -15.8149,
    lng: -48.0626,
    orderCode: 'SAB-TAG-02',
  },
  {
    id: 'fixed-sabin-tag-03',
    region: 'Taguatinga',
    recipientName: 'Sabin — Centro de Excelência Anchieta',
    addressText:
      'Área Especial 8/10, Setor C Norte, Lojas 12 e 13 - Taguatinga Norte, Brasília - DF',
    lat: -15.8162,
    lng: -48.0637,
    orderCode: 'SAB-TAG-03',
  },
  {
    id: 'fixed-sabin-tag-04',
    region: 'Taguatinga',
    recipientName: 'Sabin — Taguatinga Norte',
    addressText: 'QNA 30, Lote 10 - Taguatinga Norte, Brasília - DF',
    lat: -15.8254,
    lng: -48.0598,
    orderCode: 'SAB-TAG-04',
  },
  {
    id: 'fixed-sabin-tag-05',
    region: 'Taguatinga',
    recipientName: 'Sabin — Pistão Sul',
    addressText: 'CSE 06, Loja 01 - Taguatinga Sul, Brasília - DF',
    lat: -15.8442,
    lng: -48.0504,
    orderCode: 'SAB-TAG-05',
  },
  {
    id: 'fixed-sabin-tag-06',
    region: 'Taguatinga',
    recipientName: 'Sabin — Pátio Capital',
    addressText: 'QS 03, Loja 22, Pátio Capital - Taguatinga Sul, Brasília - DF',
    lat: -15.8484,
    lng: -48.0442,
    orderCode: 'SAB-TAG-06',
  },
  {
    id: 'fixed-sabin-tag-07',
    region: 'Taguatinga',
    recipientName: 'Sabin — Taguatinga Sul',
    addressText: 'QSA 02, Lote 17 - Taguatinga Sul, Brasília - DF',
    lat: -15.8373,
    lng: -48.0547,
    orderCode: 'SAB-TAG-07',
  },

  // ===========================================================================
  // DISTRITO FEDERAL — ÁGUAS CLARAS (4)
  // ===========================================================================
  {
    id: 'fixed-sabin-ac-01',
    region: 'Águas Claras',
    recipientName: 'Sabin — Águas Claras',
    addressText: 'Rua Pitangueiras com Rua Alecrim - Águas Claras, Brasília - DF',
    lat: -15.8396,
    lng: -48.0278,
    orderCode: 'SAB-AC-01',
  },
  {
    id: 'fixed-sabin-ac-02',
    region: 'Águas Claras',
    recipientName: 'Sabin — Felicittá Shopping',
    addressText: 'Rua 36 Norte, Lote 05, Felicittá Shopping - Águas Claras, Brasília - DF',
    lat: -15.8342,
    lng: -48.0188,
    orderCode: 'SAB-AC-02',
  },
  {
    id: 'fixed-sabin-ac-03',
    region: 'Águas Claras',
    recipientName: 'Sabin — Shopping Metrópole',
    addressText: 'Avenida das Araucárias, Lote 1525, Shopping Metrópole - Águas Claras, Brasília - DF',
    lat: -15.8384,
    lng: -48.0252,
    orderCode: 'SAB-AC-03',
  },
  {
    id: 'fixed-sabin-ac-04',
    region: 'Águas Claras',
    recipientName: 'Sabin — Jacarandá',
    addressText: 'Avenida Jacarandá, 43 - Águas Claras, Brasília - DF',
    lat: -15.8447,
    lng: -48.0324,
    orderCode: 'SAB-AC-04',
  },

  // ===========================================================================
  // DISTRITO FEDERAL — CEILÂNDIA (6)
  // ===========================================================================
  {
    id: 'fixed-sabin-cei-01',
    region: 'Ceilândia',
    recipientName: 'Sabin — Ceilândia Centro',
    addressText: 'QNM 18, Conjunto B - Ceilândia, Brasília - DF',
    lat: -15.8198,
    lng: -48.1045,
    orderCode: 'SAB-CEI-01',
  },
  {
    id: 'fixed-sabin-cei-02',
    region: 'Ceilândia',
    recipientName: 'Sabin — Ceilândia HSF',
    addressText: 'QNN 20, Conjunto O - Ceilândia, Brasília - DF',
    lat: -15.8191,
    lng: -48.1014,
    orderCode: 'SAB-CEI-02',
  },
  {
    id: 'fixed-sabin-cei-03',
    region: 'Ceilândia',
    recipientName: 'Sabin — Ceilândia JK',
    addressText: 'QNL 30, Conjunto A - Ceilândia, Brasília - DF',
    lat: -15.8245,
    lng: -48.0884,
    orderCode: 'SAB-CEI-03',
  },
  {
    id: 'fixed-sabin-cei-04',
    region: 'Ceilândia',
    recipientName: 'Sabin — Ceilândia Mall',
    addressText: 'QNN 31, Área Especial A, Ceilândia Mall - Ceilândia Norte, Brasília - DF',
    lat: -15.8124,
    lng: -48.1062,
    orderCode: 'SAB-CEI-04',
  },
  {
    id: 'fixed-sabin-cei-05',
    region: 'Ceilândia',
    recipientName: 'Sabin — Ceilândia Norte',
    addressText: 'QNN 23, Conjunto A - Ceilândia Norte, Brasília - DF',
    lat: -15.8165,
    lng: -48.1088,
    orderCode: 'SAB-CEI-05',
  },
  {
    id: 'fixed-sabin-cei-06',
    region: 'Ceilândia',
    recipientName: 'Sabin — HRC',
    addressText: 'QNM 17, Conjunto H - Ceilândia, Brasília - DF',
    lat: -15.8208,
    lng: -48.1032,
    orderCode: 'SAB-CEI-06',
  },

  // ===========================================================================
  // DISTRITO FEDERAL — OUTRAS REGIÕES ADMINISTRATIVAS
  // ===========================================================================
  {
    id: 'fixed-sabin-stm-01',
    region: 'Santa Maria',
    recipientName: 'Sabin — Santa Maria',
    addressText: 'CL 116, Lote D - Santa Maria, Brasília - DF',
    lat: -16.0176,
    lng: -48.0102,
    orderCode: 'SAB-STM-01',
  },
  {
    id: 'fixed-sabin-rec-01',
    region: 'Recanto das Emas',
    recipientName: 'Sabin — Recanto das Emas',
    addressText: 'Quadra 104, Centro Empresarial - Recanto das Emas, Brasília - DF',
    lat: -15.9082,
    lng: -48.0615,
    orderCode: 'SAB-REC-01',
  },
  {
    id: 'fixed-sabin-rf1-01',
    region: 'Riacho Fundo I',
    recipientName: 'Sabin — Riacho Fundo I',
    addressText: 'CLN 07, Bloco B - Riacho Fundo I, Brasília - DF',
    lat: -15.8824,
    lng: -48.0158,
    orderCode: 'SAB-RF1-01',
  },
  {
    id: 'fixed-sabin-vp-01',
    region: 'Vicente Pires',
    recipientName: 'Sabin — Vicente Pires',
    addressText: 'Rua 4A, Chácara 109 - Vicente Pires, Brasília - DF',
    lat: -15.8035,
    lng: -48.0268,
    orderCode: 'SAB-VP-01',
  },
  {
    id: 'fixed-sabin-vp-02',
    region: 'Vicente Pires',
    recipientName: 'Sabin — Vicente Pires II',
    addressText: 'Rua 12, Chácara 312 - Vicente Pires, Brasília - DF',
    lat: -15.8058,
    lng: -48.0412,
    orderCode: 'SAB-VP-02',
  },
  {
    id: 'fixed-sabin-brz-01',
    region: 'Brazlândia',
    recipientName: 'Sabin — Brazlândia',
    addressText: 'Quadra 01, Lote 24 - Brazlândia, Brasília - DF',
    lat: -15.6708,
    lng: -48.1984,
    orderCode: 'SAB-BRZ-01',
  },
  {
    id: 'fixed-sabin-nbd-01',
    region: 'Núcleo Bandeirante',
    recipientName: 'Sabin — Núcleo Bandeirante',
    addressText: 'Travessa Dom Bosco, Bloco 785 - Núcleo Bandeirante, Brasília - DF',
    lat: -15.8706,
    lng: -47.9688,
    orderCode: 'SAB-NBD-01',
  },

  // ===========================================================================
  // DISTRITO FEDERAL — SUDOESTE (4)
  // ===========================================================================
  {
    id: 'fixed-sabin-sw-01',
    region: 'Sudoeste',
    recipientName: 'Sabin — Sudoeste 104',
    addressText: 'CLSW 104, Bloco B - Sudoeste, Brasília - DF',
    lat: -15.8049,
    lng: -47.9325,
    orderCode: 'SAB-SW-01',
  },
  {
    id: 'fixed-sabin-sw-02',
    region: 'Sudoeste',
    recipientName: 'Sabin — Sudoeste 105',
    addressText: 'CLSW 105, Bloco A - Sudoeste, Brasília - DF',
    lat: -15.8067,
    lng: -47.9333,
    orderCode: 'SAB-SW-02',
  },
  {
    id: 'fixed-sabin-sw-03',
    region: 'Sudoeste',
    recipientName: 'Sabin — Sudoeste JK',
    addressText: 'QMSW 05, Lote 10 - Sudoeste, Brasília - DF',
    lat: -15.7962,
    lng: -47.9265,
    orderCode: 'SAB-SW-03',
  },
  {
    id: 'fixed-sabin-sw-04',
    region: 'Sudoeste',
    recipientName: 'Sabin — Centro Clínico Sudoeste',
    addressText: 'Centro Clínico Sudoeste, Bloco 03, Sala 115 - Sudoeste, Brasília - DF',
    lat: -15.8012,
    lng: -47.9278,
    orderCode: 'SAB-SW-04',
  },

  // ===========================================================================
  // DISTRITO FEDERAL — CRUZEIRO (2)
  // ===========================================================================
  {
    id: 'fixed-sabin-crz-01',
    region: 'Cruzeiro',
    recipientName: 'Sabin — Cruzeiro Center',
    addressText: 'SRES, Cruzeiro Center, Bloco A - Cruzeiro, Brasília - DF',
    lat: -15.7924,
    lng: -47.9362,
    orderCode: 'SAB-CRZ-01',
  },
  {
    id: 'fixed-sabin-crz-02',
    region: 'Cruzeiro',
    recipientName: 'Sabin — Terraço Shopping',
    addressText: 'Terraço Shopping, Torre A, 1º andar - Cruzeiro / Octogonal, Brasília - DF',
    lat: -15.8027,
    lng: -47.9404,
    orderCode: 'SAB-CRZ-02',
  },

  // ===========================================================================
  // DISTRITO FEDERAL — NOROESTE (3)
  // ===========================================================================
  {
    id: 'fixed-sabin-nrw-01',
    region: 'Noroeste',
    recipientName: 'Sabin — Amaze',
    addressText: 'SHCNW CRNW 503, Bloco A - Noroeste, Brasília - DF',
    lat: -15.7574,
    lng: -47.9082,
    orderCode: 'SAB-NRW-01',
  },
  {
    id: 'fixed-sabin-nrw-02',
    region: 'Noroeste',
    recipientName: 'Sabin — Noroeste',
    addressText: 'SHCNW CL 10/11, Bloco F - Noroeste, Brasília - DF',
    lat: -15.7478,
    lng: -47.9126,
    orderCode: 'SAB-NRW-02',
  },
  {
    id: 'fixed-sabin-nrw-03',
    region: 'Noroeste',
    recipientName: 'Sabin — Parque Mall',
    addressText: 'Parque Mall, Quadras 06/07 - Setor Noroeste, Brasília - DF',
    lat: -15.7496,
    lng: -47.9112,
    orderCode: 'SAB-NRW-03',
  },

  // ===========================================================================
  // DISTRITO FEDERAL — JARDIM BOTÂNICO / MANGUEIRAL (4)
  // ===========================================================================
  {
    id: 'fixed-sabin-jb-01',
    region: 'Jardim Botânico / Mangueiral',
    recipientName: 'Sabin — Jardim Botânico',
    addressText: 'Quadra 01, Etapa 01, Rua 01 - Jardim Botânico, Brasília - DF',
    lat: -15.8742,
    lng: -47.8015,
    orderCode: 'SAB-JB-01',
  },
  {
    id: 'fixed-sabin-jb-02',
    region: 'Jardim Botânico / Mangueiral',
    recipientName: 'Sabin — Solar de Brasília',
    addressText: 'Quadra 02, Comércio Local, Solar de Brasília - Jardim Botânico, Brasília - DF',
    lat: -15.8768,
    lng: -47.7982,
    orderCode: 'SAB-JB-02',
  },
  {
    id: 'fixed-sabin-jb-03',
    region: 'Jardim Botânico / Mangueiral',
    recipientName: 'Sabin — Botanic Mall',
    addressText: 'Quadra 02, Lote 128, Botanic Mall - Jardim Botânico, Brasília - DF',
    lat: -15.8781,
    lng: -47.7956,
    orderCode: 'SAB-JB-03',
  },
  {
    id: 'fixed-sabin-jb-04',
    region: 'Jardim Botânico / Mangueiral',
    recipientName: 'Sabin — Jardins Mangueiral',
    addressText: 'SHMA Comércio Local 01 - Jardins Mangueiral, Brasília - DF',
    lat: -15.8994,
    lng: -47.8062,
    orderCode: 'SAB-JB-04',
  },

  // ===========================================================================
  // DISTRITO FEDERAL — SÃO SEBASTIÃO, PARANOÁ, SOBRADINHO & ARNIQUEIRA
  // ===========================================================================
  {
    id: 'fixed-sabin-ssb-01',
    region: 'São Sebastião',
    recipientName: 'Sabin — São Sebastião',
    addressText: 'Avenida Comercial, 1801 - São Sebastião, Brasília - DF',
    lat: -15.9016,
    lng: -47.7752,
    orderCode: 'SAB-SSB-01',
  },
  {
    id: 'fixed-sabin-par-01',
    region: 'Paranoá',
    recipientName: 'Sabin — Paranoá',
    addressText: 'Avenida Central, Quadra 23 - Paranoá, Brasília - DF',
    lat: -15.7746,
    lng: -47.7798,
    orderCode: 'SAB-PAR-01',
  },
  {
    id: 'fixed-sabin-sob-01',
    region: 'Colorado / Sobradinho',
    recipientName: 'Sabin — Sobradinho Edifício Rebeca',
    addressText: 'Quadra 01, AR 01, Edifício Rebeca - Sobradinho II, Brasília - DF',
    lat: -15.6392,
    lng: -47.8214,
    orderCode: 'SAB-SOB-01',
  },
  {
    id: 'fixed-sabin-sob-02',
    region: 'Colorado / Sobradinho',
    recipientName: 'Sabin — Sobradinho Central',
    addressText: 'Quadra Central, Bloco 05 - Sobradinho, Brasília - DF',
    lat: -15.6508,
    lng: -47.7896,
    orderCode: 'SAB-SOB-02',
  },
  {
    id: 'fixed-sabin-sob-03',
    region: 'Colorado / Sobradinho',
    recipientName: 'Sabin — Grande Colorado',
    addressText: 'Setor Habitacional Grande Colorado, Quadra 01 - Sobradinho, Brasília - DF',
    lat: -15.6672,
    lng: -47.8354,
    orderCode: 'SAB-SOB-03',
  },
  {
    id: 'fixed-sabin-sob-04',
    region: 'Colorado / Sobradinho',
    recipientName: 'Sabin — Sobradinho I',
    addressText: 'Setor Central, Quadra 06 - Sobradinho, Brasília - DF',
    lat: -15.6518,
    lng: -47.7924,
    orderCode: 'SAB-SOB-04',
  },
  {
    id: 'fixed-sabin-sob-05',
    region: 'Colorado / Sobradinho',
    recipientName: 'Sabin — Sobradinho II',
    addressText: 'Avenida Central, Conjunto 03 - Sobradinho II, Brasília - DF',
    lat: -15.6416,
    lng: -47.8245,
    orderCode: 'SAB-SOB-05',
  },
  {
    id: 'fixed-sabin-sob-06',
    region: 'Colorado / Sobradinho',
    recipientName: 'Sabin — Sobradinho Quadra 9',
    addressText: 'Quadra 09, Comércio Local - Sobradinho, Brasília - DF',
    lat: -15.6524,
    lng: -47.7908,
    orderCode: 'SAB-SOB-06',
  },
  {
    id: 'fixed-sabin-arn-01',
    region: 'Arniqueira',
    recipientName: 'Sabin — Arniqueira',
    addressText: 'SHA Conjunto 04, Chácara 59A - Arniqueira, Brasília - DF',
    lat: -15.8602,
    lng: -48.0182,
    orderCode: 'SAB-ARN-01',
  },

  // ===========================================================================
  // ENTORNO DE GOIÁS (7)
  // ===========================================================================
  {
    id: 'fixed-sabin-luz-01',
    region: 'Luziânia (GO)',
    recipientName: 'Sabin — Luziânia Centro',
    addressText: 'Praça da Matriz, 88, Edifício Tamboril - Centro, Luziânia - GO',
    lat: -16.2528,
    lng: -47.9502,
    orderCode: 'SAB-LUZ-01',
  },
  {
    id: 'fixed-sabin-luz-02',
    region: 'Luziânia (GO)',
    recipientName: 'Sabin — Luziânia II',
    addressText: 'Rua Eliane Laquis, Quadra 07, Lote 06 - Centro, Luziânia - GO',
    lat: -16.2554,
    lng: -47.9465,
    orderCode: 'SAB-LUZ-02',
  },
  {
    id: 'fixed-sabin-ing-01',
    region: 'Jardim Ingá (GO)',
    recipientName: 'Sabin — Jardim Ingá',
    addressText: 'Rua Brasília, Quadra 58, Lote 21 - Jardim Ingá, Luziânia - GO',
    lat: -16.1436,
    lng: -47.9571,
    orderCode: 'SAB-ING-01',
  },
  {
    id: 'fixed-sabin-ngm-01',
    region: 'Novo Gama (GO)',
    recipientName: 'Sabin — Pedregal',
    addressText: 'Parque Estrela Dalva VI, Quadra 482, Lote 10 - Novo Gama - GO',
    lat: -16.0642,
    lng: -48.0378,
    orderCode: 'SAB-NGM-01',
  },
  {
    id: 'fixed-sabin-coc-01',
    region: 'Cidade Ocidental (GO)',
    recipientName: 'Sabin — Cidade Ocidental',
    addressText: 'Superquadra 12, Quadra 11, Lote 28 - Cidade Ocidental - GO',
    lat: -16.0772,
    lng: -47.9254,
    orderCode: 'SAB-COC-01',
  },
  {
    id: 'fixed-sabin-alg-01',
    region: 'Águas Lindas de Goiás (GO)',
    recipientName: 'Sabin — Unidade Águas Lindas',
    addressText: 'Endereço a confirmar - Águas Lindas de Goiás - GO',
    lat: null,
    lng: null,
    orderCode: 'SAB-ALG-01',
    notes: 'Endereço pendente de confirmação com o localizador oficial do Sabin/Google Maps.',
  },
  {
    id: 'fixed-sabin-sad-01',
    region: 'Santo Antônio do Descoberto (GO)',
    recipientName: 'Sabin — Santo Antônio do Descoberto',
    addressText: 'Quadra 61, Lote 10, Centro - Santo Antônio do Descoberto - GO',
    lat: -15.9428,
    lng: -48.2602,
    orderCode: 'SAB-SAD-01',
  },
];

export interface PopulateMessiasSabinOptions {
  prisma: PrismaClient;
  tenantId: string;
  cleanDemoOperations?: boolean;
}

/**
 * Sincroniza de forma idempotente todas as 97 unidades fixas do Laboratório Sabin (DF + Entorno)
 * na tabela `fixed_deliveries` do perfil do Messias.
 * Quando `cleanDemoOperations` é true, limpa rotas/entregas de teste apenas deste tenant,
 * preservando usuários, motoristas e quaisquer outros tenants.
 */
export async function populateMessiasSabinFixedDeliveries({
  prisma,
  tenantId,
  cleanDemoOperations = false,
}: PopulateMessiasSabinOptions): Promise<{
  fixedDeliveriesCount: number;
  geocodedCount: number;
  pendingAddressCount: number;
  regionsCount: number;
  cleanedDemoOperations: boolean;
}> {
  if (cleanDemoOperations) {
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

  let geocodedCount = 0;
  let pendingAddressCount = 0;
  const regions = new Set<string>();

  for (const unit of SABIN_FIXED_DELIVERIES) {
    regions.add(unit.region);
    const normalized = normalizeAddress(unit.addressText);

    if (unit.lat !== null && unit.lng !== null) {
      geocodedCount += 1;
    } else {
      pendingAddressCount += 1;
    }

    await prisma.fixedDelivery.upsert({
      where: { id: unit.id },
      update: {
        tenantId,
        recipientName: unit.recipientName,
        region: unit.region,
        addressText: unit.addressText,
        addressNormalized: normalized,
        lat: unit.lat,
        lng: unit.lng,
        orderCode: unit.orderCode,
        isStandard: true,
        notes: unit.notes ?? null,
        active: true,
      },
      create: {
        id: unit.id,
        tenantId,
        recipientName: unit.recipientName,
        region: unit.region,
        recipientPhone: null,
        addressText: unit.addressText,
        addressNormalized: normalized,
        lat: unit.lat,
        lng: unit.lng,
        orderCode: unit.orderCode,
        isStandard: true,
        productNotes: null,
        notes: unit.notes ?? null,
        active: true,
      },
    });

    if (unit.lat !== null && unit.lng !== null) {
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
    }
  }

  return {
    fixedDeliveriesCount: SABIN_FIXED_DELIVERIES.length,
    geocodedCount,
    pendingAddressCount,
    regionsCount: regions.size,
    cleanedDemoOperations: cleanDemoOperations,
  };
}
