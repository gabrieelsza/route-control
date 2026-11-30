import { env } from '../../config/env.js';
import type { GeocodeResult, GeocodingProvider } from './geocodingProvider.js';
import { osmGeocoder } from './osmGeocoder.js';

const REQUEST_TIMEOUT_MS = 6000;

interface GoogleGeocodeResponse {
  status: string;
  results?: Array<{
    formatted_address: string;
    geometry: {
      location: {
        lat: number;
        lng: number;
      };
    };
  }>;
}

export const googleGeocoder: GeocodingProvider = {
  async geocode(addressText: string): Promise<GeocodeResult | null> {
    const apiKey = env.GOOGLE_MAPS_API_KEY?.trim();
    if (!apiKey) {
      return osmGeocoder.geocode(addressText);
    }

    try {
      const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
      url.searchParams.set('address', addressText.trim());
      url.searchParams.set('region', 'br');
      url.searchParams.set('language', 'pt-BR');
      url.searchParams.set('key', apiKey);

      const res = await fetch(url.toString(), {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!res.ok) {
        return osmGeocoder.geocode(addressText);
      }

      const data = (await res.json()) as GoogleGeocodeResponse;

      if (data.status === 'OK' && data.results && data.results.length > 0) {
        const first = data.results[0];
        return {
          formattedAddress: first.formatted_address,
          lat: first.geometry.location.lat,
          lng: first.geometry.location.lng,
          provider: 'GOOGLE',
        };
      }

      if (data.status === 'ZERO_RESULTS') {
        return null;
      }

      // OVER_QUERY_LIMIT, REQUEST_DENIED, UNKNOWN_ERROR → fallback automático para OSM (TRD §6)
      return osmGeocoder.geocode(addressText);
    } catch {
      return osmGeocoder.geocode(addressText);
    }
  },
};
