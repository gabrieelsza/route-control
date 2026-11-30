import { env } from '../../config/env.js';
import type {
  EstimateSequenceRequest,
  EstimateSequenceResult,
  OptimizeRouteRequest,
  OptimizeRouteResult,
  RoutingProvider,
} from './routingProvider.js';

const OSRM_BASE_URL = 'https://router.project-osrm.org';
const REQUEST_TIMEOUT_MS = 8_000; // TRD §6: timeout de 8s
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value as T;
}

function setCached<T>(key: string, value: T): void {
  if (memoryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) {
      memoryCache.delete(oldestKey);
    }
  }
  memoryCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

function formatCoords(points: Array<{ lat: number; lng: number }>): string {
  return points.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
}

interface OsrmTripResponse {
  code: string;
  trips?: Array<{ distance: number; duration: number }>;
  waypoints?: Array<{ waypoint_index: number; trips_index: number }>;
}

interface OsrmRouteResponse {
  code: string;
  routes?: Array<{ distance: number; duration: number }>;
}

interface CachedOsrmTrip {
  orderedInputIndices: number[];
  estimatedDistanceMeters: number;
  estimatedDurationSeconds: number;
}

export const osrmRouter: RoutingProvider = {
  name: 'OSRM',

  async optimize(req: OptimizeRouteRequest): Promise<OptimizeRouteResult | null> {
    if (req.stops.length === 0) {
      return {
        orderedStopIds: [],
        estimatedDistanceMeters: 0,
        estimatedDurationSeconds: 0,
        provider: 'OSRM',
        fallbackUsed: false,
      };
    }

    if (req.stops.length === 1) {
      const est = await this.estimateSequence(req);
      if (!est) return null;
      return {
        orderedStopIds: [req.stops[0].id],
        estimatedDistanceMeters: est.estimatedDistanceMeters,
        estimatedDurationSeconds: est.estimatedDurationSeconds,
        provider: 'OSRM',
        fallbackUsed: false,
      };
    }

    const points = [req.origin, ...req.stops.map((s) => ({ lat: s.lat, lng: s.lng }))];
    const coords = formatCoords(points);
    const cacheKey = `osrm:opt:${req.returnToBase ? 'rt' : 'ow'}:${coords}`;
    const cached = getCached<CachedOsrmTrip>(cacheKey);
    if (cached && cached.orderedInputIndices.length === req.stops.length) {
      return {
        orderedStopIds: cached.orderedInputIndices.map((idx) => req.stops[idx].id),
        estimatedDistanceMeters: cached.estimatedDistanceMeters,
        estimatedDurationSeconds: cached.estimatedDurationSeconds,
        provider: 'OSRM',
        fallbackUsed: false,
      };
    }

    const params = req.returnToBase
      ? 'source=first&roundtrip=true&overview=false'
      : 'source=first&roundtrip=false&destination=any&overview=false';

    const url = `${OSRM_BASE_URL}/trip/v1/driving/${coords}?${params}`;

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': env.NOMINATIM_USER_AGENT,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!response.ok) {
        return null;
      }

      const data = (await response.json()) as OsrmTripResponse;
      if (data.code !== 'Ok' || !data.trips?.[0] || !data.waypoints) {
        return null;
      }

      if (data.waypoints.length !== points.length) {
        return null;
      }

      // waypoints[i] corresponde à entrada i (0 = origem, 1..N = req.stops[i-1])
      const stopPositions = req.stops.map((_, idx) => ({
        inputIndex: idx,
        orderIndex: data.waypoints![idx + 1]?.waypoint_index ?? idx + 1,
      }));

      stopPositions.sort((a, b) => a.orderIndex - b.orderIndex);
      const orderedInputIndices = stopPositions.map((item) => item.inputIndex);

      const trip = data.trips[0];
      const cachedValue: CachedOsrmTrip = {
        orderedInputIndices,
        estimatedDistanceMeters: Math.round(trip.distance),
        estimatedDurationSeconds: Math.round(trip.duration),
      };
      setCached(cacheKey, cachedValue);

      return {
        orderedStopIds: orderedInputIndices.map((idx) => req.stops[idx].id),
        estimatedDistanceMeters: cachedValue.estimatedDistanceMeters,
        estimatedDurationSeconds: cachedValue.estimatedDurationSeconds,
        provider: 'OSRM',
        fallbackUsed: false,
      };
    } catch {
      return null;
    }
  },

  async estimateSequence(req: EstimateSequenceRequest): Promise<EstimateSequenceResult | null> {
    if (req.stops.length === 0) {
      return {
        estimatedDistanceMeters: 0,
        estimatedDurationSeconds: 0,
        provider: 'OSRM',
        fallbackUsed: false,
      };
    }

    const points = [
      req.origin,
      ...req.stops.map((s) => ({ lat: s.lat, lng: s.lng })),
      ...(req.returnToBase ? [req.origin] : []),
    ];

    const coords = formatCoords(points);
    const cacheKey = `osrm:est:${coords}`;
    const cached = getCached<EstimateSequenceResult>(cacheKey);
    if (cached) {
      return cached;
    }

    const url = `${OSRM_BASE_URL}/route/v1/driving/${coords}?overview=false`;

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': env.NOMINATIM_USER_AGENT,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!response.ok) {
        return null;
      }

      const data = (await response.json()) as OsrmRouteResponse;
      if (data.code !== 'Ok' || !data.routes?.[0]) {
        return null;
      }

      const route = data.routes[0];
      const result: EstimateSequenceResult = {
        estimatedDistanceMeters: Math.round(route.distance),
        estimatedDurationSeconds: Math.round(route.duration),
        provider: 'OSRM',
        fallbackUsed: false,
      };

      setCached(cacheKey, result);
      return result;
    } catch {
      return null;
    }
  },
};
