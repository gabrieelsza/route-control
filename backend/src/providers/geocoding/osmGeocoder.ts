import { env } from '../../config/env.js';
import {
  extractBrazilianCep,
  extractStreetNumber,
} from '../../utils/normalizeAddress.js';
import type { GeocodeResult, GeocodingProvider } from './geocodingProvider.js';

const REQUEST_TIMEOUT_MS = 6000;
const NOMINATIM_MIN_INTERVAL_MS = 1050;

let lastNominatimCallAt = 0;
let nominatimQueue: Promise<void> = Promise.resolve();

interface ViaCepResponse {
  erro?: boolean;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
}

interface NominatimResultItem {
  lat: string;
  lon: string;
  display_name: string;
}

interface PhotonFeature {
  geometry?: {
    coordinates?: [number, number];
  };
  properties?: {
    name?: string;
    street?: string;
    housenumber?: string;
    city?: string;
    state?: string;
    countrycode?: string;
  };
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

async function scheduleNominatim<T>(fn: () => Promise<T>): Promise<T> {
  let release!: () => void;
  const previous = nominatimQueue;
  nominatimQueue = new Promise<void>((resolve) => {
    release = resolve;
  });

  await previous;

  try {
    const now = Date.now();
    const waitMs = Math.max(0, NOMINATIM_MIN_INTERVAL_MS - (now - lastNominatimCallAt));
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    lastNominatimCallAt = Date.now();
    return await fn();
  } finally {
    release();
  }
}

async function fetchViaCep(cep: string): Promise<ViaCepResponse | null> {
  try {
    const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as ViaCepResponse;
    if (data.erro || !data.localidade) return null;
    return data;
  } catch {
    return null;
  }
}

async function queryNominatim(query: string): Promise<{
  lat: number;
  lng: number;
  formattedAddress: string;
} | null> {
  return scheduleNominatim(async () => {
    try {
      const url = new URL('https://nominatim.openstreetmap.org/search');
      url.searchParams.set('format', 'json');
      url.searchParams.set('limit', '1');
      url.searchParams.set('countrycodes', 'br');
      url.searchParams.set('q', query);

      const res = await fetch(url.toString(), {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: {
          Accept: 'application/json',
          'User-Agent': env.NOMINATIM_USER_AGENT,
        },
      });

      if (!res.ok) return null;
      const items = (await res.json()) as NominatimResultItem[];
      const first = items[0];
      if (!first) return null;

      const lat = Number(first.lat);
      const lng = Number(first.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

      return {
        lat,
        lng,
        formattedAddress: first.display_name || query,
      };
    } catch {
      return null;
    }
  });
}

async function queryPhoton(query: string): Promise<{
  lat: number;
  lng: number;
  formattedAddress: string;
} | null> {
  try {
    const url = new URL('https://photon.komoot.io/api/');
    url.searchParams.set('q', `${query}, Brasil`);
    url.searchParams.set('limit', '1');

    const res = await fetch(url.toString(), {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        Accept: 'application/json',
        'User-Agent': env.NOMINATIM_USER_AGENT,
      },
    });

    if (!res.ok) return null;
    const data = (await res.json()) as PhotonResponse;
    const feature = data.features?.[0];
    const coords = feature?.geometry?.coordinates;
    if (!coords || coords.length < 2) return null;

    const [lng, lat] = coords;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    const props = feature.properties;
    const formattedParts = [
      props?.street ? `${props.street}${props.housenumber ? `, ${props.housenumber}` : ''}` : props?.name,
      props?.city,
      props?.state,
    ].filter(Boolean);

    return {
      lat,
      lng,
      formattedAddress: formattedParts.length > 0 ? formattedParts.join(' - ') : query,
    };
  } catch {
    return null;
  }
}

function buildReducedQuery(addressText: string): string | null {
  // Remove complementos comuns (apto, bloco, sala, loja, fundos, etc.) para fallback
  const cleaned = addressText
    .replace(/\b(ap(?:to|artamento)?|bloco|bl|sala|sl|loja|lj|andar|cj|conjunto|fundos|casa)\b[^,-]*/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/,\s*,/g, ',')
    .trim();

  if (cleaned.length >= 5 && cleaned !== addressText.trim()) {
    return cleaned;
  }

  return null;
}

export const osmGeocoder: GeocodingProvider = {
  async geocode(addressText: string): Promise<GeocodeResult | null> {
    const trimmed = addressText.trim();
    if (trimmed.length < 5) {
      return null;
    }

    const cep = extractBrazilianCep(trimmed);
    let viaCepInfo: ViaCepResponse | null = null;
    if (cep) {
      viaCepInfo = await fetchViaCep(cep);
    }

    const candidates: Array<{ query: string; provider: 'OSM' | 'VIACEP_OSM' }> = [];

    if (viaCepInfo?.logradouro) {
      const num = extractStreetNumber(trimmed);
      const streetPart = num ? `${viaCepInfo.logradouro}, ${num}` : viaCepInfo.logradouro;
      const enrichedFull = [streetPart, viaCepInfo.bairro, viaCepInfo.localidade, viaCepInfo.uf]
        .filter(Boolean)
        .join(', ');
      candidates.push({ query: enrichedFull, provider: 'VIACEP_OSM' });

      const enrichedReduced = [viaCepInfo.logradouro, viaCepInfo.localidade, viaCepInfo.uf]
        .filter(Boolean)
        .join(', ');
      if (enrichedReduced !== enrichedFull) {
        candidates.push({ query: enrichedReduced, provider: 'VIACEP_OSM' });
      }
    }

    candidates.push({ query: trimmed, provider: 'OSM' });

    const reduced = buildReducedQuery(trimmed);
    if (reduced) {
      candidates.push({ query: reduced, provider: 'OSM' });
    }

    for (const candidate of candidates) {
      const nominatimHit = await queryNominatim(candidate.query);
      if (nominatimHit) {
        return {
          ...nominatimHit,
          provider: candidate.provider,
        };
      }

      const photonHit = await queryPhoton(candidate.query);
      if (photonHit) {
        return {
          ...photonHit,
          provider: candidate.provider,
        };
      }
    }

    return null;
  },
};
