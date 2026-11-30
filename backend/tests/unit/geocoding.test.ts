import { execSync } from 'node:child_process';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../../src/config/prisma.js';
import type { GeocodingProvider } from '../../src/providers/geocoding/geocodingProvider.js';
import { geocodingService } from '../../src/providers/geocoding/geocodingService.js';
import {
  extractBrazilianCep,
  extractStreetNumber,
  normalizeAddress,
} from '../../src/utils/normalizeAddress.js';

describe('Unit — Normalização e Serviço de Geocodificação com Cache', () => {
  beforeAll(() => {
    execSync('npx prisma migrate deploy', {
      env: { ...process.env, DATABASE_URL: 'file:./test.db' },
      stdio: 'pipe',
    });
  });

  beforeEach(async () => {
    await prisma.geocodeCache.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('normaliza endereços removendo acentos, caixa alta e espaços duplicados', () => {
    expect(normalizeAddress('  Av.   São João,  450 —  São Paulo  ')).toBe(
      'av. sao joao, 450 — sao paulo'
    );
  });

  it('extrai CEP brasileiro e número predial corretamente', () => {
    expect(extractBrazilianCep('Av. Paulista, 1000 - CEP 01310-100, São Paulo')).toBe('01310100');
    expect(extractBrazilianCep('Rua Augusta 500 01304000 SP')).toBe('01304000');
    expect(extractBrazilianCep('Rua Sem Cep, 42')).toBeNull();

    expect(extractStreetNumber('Rua Augusta, 2150 - São Paulo')).toBe('2150');
    expect(extractStreetNumber('Rua das Flores, nº 88 - Centro')).toBe('88');
  });

  it('reaproveita geocode_cache em chamadas repetidas sem chamar provedor externo novamente', async () => {
    const fakeProvider: GeocodingProvider = {
      geocode: vi.fn().mockResolvedValue({
        formattedAddress: 'Av. Paulista, 1578 - São Paulo, SP',
        lat: -23.561414,
        lng: -46.655881,
        provider: 'OSM',
      }),
    };

    const first = await geocodingService.geocode('Av. Paulista, 1578 - São Paulo', {
      providerOverride: fakeProvider,
    });
    expect(first).not.toBeNull();
    expect(first?.fromCache).toBe(false);
    expect(first?.lat).toBeCloseTo(-23.561414, 5);
    expect(fakeProvider.geocode).toHaveBeenCalledTimes(1);

    // Segunda chamada com variação de acento/espaço deve bater no cache
    const second = await geocodingService.geocode('  av.  paulista, 1578 - sao paulo  ', {
      providerOverride: fakeProvider,
    });
    expect(second).not.toBeNull();
    expect(second?.fromCache).toBe(true);
    expect(second?.lat).toBeCloseTo(-23.561414, 5);
    expect(fakeProvider.geocode).toHaveBeenCalledTimes(1);

    const cacheEntries = await prisma.geocodeCache.findMany();
    expect(cacheEntries).toHaveLength(1);
    expect(cacheEntries[0].addressNormalized).toBe('av. paulista, 1578 - sao paulo');
  });

  it('retorna null para endereço não localizado sem poluir geocode_cache', async () => {
    const result = await geocodingService.geocode('Endereco Invalido XXX');
    expect(result).toBeNull();

    const cacheCount = await prisma.geocodeCache.count();
    expect(cacheCount).toBe(0);
  });
});
