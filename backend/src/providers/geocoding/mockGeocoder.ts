import { normalizeAddress } from '../../utils/normalizeAddress.js';
import type { GeocodeResult, GeocodingProvider } from './geocodingProvider.js';

const INVALID_ADDRESS_PATTERN =
  /\b(invalido|invalida|inexistente|nao encontrado|nao localizado|desconhecido|sem endereco|xxx+)\b/;

function deterministicHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export const mockGeocoder: GeocodingProvider = {
  async geocode(addressText: string): Promise<GeocodeResult | null> {
    const normalized = normalizeAddress(addressText);

    if (normalized.length < 5) {
      return null;
    }

    if (!/[a-z]{3,}/.test(normalized)) {
      return null;
    }

    if (INVALID_ADDRESS_PATTERN.test(normalized)) {
      return null;
    }

    const h1 = deterministicHash(normalized);
    const h2 = deterministicHash(`${normalized}::lng`);

    // Coordenadas determinísticas na região metropolitana de São Paulo
    const lat = Number((-23.62 + (h1 % 12000) / 100000).toFixed(6));
    const lng = Number((-46.72 + (h2 % 14000) / 100000).toFixed(6));

    return {
      formattedAddress: addressText.trim(),
      lat,
      lng,
      provider: 'MOCK',
    };
  },
};
