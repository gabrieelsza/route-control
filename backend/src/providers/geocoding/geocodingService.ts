import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { normalizeAddress } from '../../utils/normalizeAddress.js';
import type {
  GeocodeProviderName,
  GeocodeResult,
  GeocodingProvider,
} from './geocodingProvider.js';
import { googleGeocoder } from './googleGeocoder.js';
import { mockGeocoder } from './mockGeocoder.js';
import { osmGeocoder } from './osmGeocoder.js';

const CACHE_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 dias (TRD §6)

function resolveActiveProvider(): GeocodingProvider {
  switch (env.GEOCODING_PROVIDER) {
    case 'mock':
      return mockGeocoder;
    case 'google':
      return googleGeocoder;
    case 'osm':
    default:
      return osmGeocoder;
  }
}

export const geocodingService = {
  async geocode(
    addressText: string,
    options?: { providerOverride?: GeocodingProvider; bypassCache?: boolean }
  ): Promise<GeocodeResult | null> {
    const normalized = normalizeAddress(addressText);
    if (normalized.length < 5) {
      return null;
    }

    if (!options?.bypassCache) {
      const cached = await prisma.geocodeCache.findUnique({
        where: { addressNormalized: normalized },
      });

      if (cached) {
        const ageMs = Date.now() - cached.updatedAt.getTime();
        if (ageMs <= CACHE_TTL_MS) {
          return {
            formattedAddress: cached.formattedAddress,
            lat: cached.lat,
            lng: cached.lng,
            provider: cached.provider as GeocodeProviderName,
            fromCache: true,
          };
        }
      }
    }

    const provider = options?.providerOverride ?? resolveActiveProvider();
    const resolved = await provider.geocode(addressText);
    if (!resolved) {
      return null;
    }

    // Armazena apenas endereço normalizado/formatado e coordenadas — zero PII (RNF-002)
    await prisma.geocodeCache.upsert({
      where: { addressNormalized: normalized },
      update: {
        formattedAddress: resolved.formattedAddress,
        lat: resolved.lat,
        lng: resolved.lng,
        provider: resolved.provider,
      },
      create: {
        addressNormalized: normalized,
        formattedAddress: resolved.formattedAddress,
        lat: resolved.lat,
        lng: resolved.lng,
        provider: resolved.provider,
      },
    });

    return {
      ...resolved,
      fromCache: false,
    };
  },
};
