import { env } from '../../config/env.js';
import type {
  EstimateSequenceRequest,
  EstimateSequenceResult,
  OptimizeRouteRequest,
  OptimizeRouteResult,
  RoutingProvider,
} from './routingProvider.js';

const GOOGLE_ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const REQUEST_TIMEOUT_MS = 8_000;

interface GoogleComputeRoutesResponse {
  routes?: Array<{
    distanceMeters?: number;
    duration?: string; // ex.: "1620s"
    optimizedIntermediateWaypointIndex?: number[];
  }>;
}

function parseGoogleDurationSeconds(duration?: string): number {
  if (!duration) return 0;
  const match = /^(\d+(?:\.\d+)?)s$/.exec(duration.trim());
  return match ? Math.round(Number(match[1])) : 0;
}

/**
 * Adaptador opcional para Google Maps Routes API (TRD §6).
 * Ativado apenas quando ROUTING_PROVIDER=google e GOOGLE_MAPS_API_KEY presente.
 * Limite da API: até 25 waypoints intermediários; acima disso, retorna null para acionar fallback.
 */
export const googleRouter: RoutingProvider = {
  name: 'GOOGLE',

  async optimize(req: OptimizeRouteRequest): Promise<OptimizeRouteResult | null> {
    if (!env.GOOGLE_MAPS_API_KEY || req.stops.length === 0 || req.stops.length > 25) {
      return null;
    }

    if (req.stops.length === 1) {
      const est = await this.estimateSequence(req);
      if (!est) return null;
      return {
        orderedStopIds: [req.stops[0].id],
        estimatedDistanceMeters: est.estimatedDistanceMeters,
        estimatedDurationSeconds: est.estimatedDurationSeconds,
        provider: 'GOOGLE',
        fallbackUsed: false,
      };
    }

    const destination = req.returnToBase
      ? { location: { latLng: { latitude: req.origin.lat, longitude: req.origin.lng } } }
      : {
          location: {
            latLng: {
              latitude: req.stops[req.stops.length - 1].lat,
              longitude: req.stops[req.stops.length - 1].lng,
            },
          },
        };

    const intermediateStops = req.returnToBase
      ? req.stops
      : req.stops.slice(0, req.stops.length - 1);

    const payload = {
      origin: { location: { latLng: { latitude: req.origin.lat, longitude: req.origin.lng } } },
      destination,
      intermediates: intermediateStops.map((s) => ({
        location: { latLng: { latitude: s.lat, longitude: s.lng } },
      })),
      travelMode: 'DRIVE',
      optimizeWaypointOrder: true,
    };

    try {
      const response = await fetch(GOOGLE_ROUTES_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
          'X-Goog-FieldMask':
            'routes.distanceMeters,routes.duration,routes.optimizedIntermediateWaypointIndex',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!response.ok) {
        return null;
      }

      const data = (await response.json()) as GoogleComputeRoutesResponse;
      const route = data.routes?.[0];
      if (!route || typeof route.distanceMeters !== 'number') {
        return null;
      }

      const indices = route.optimizedIntermediateWaypointIndex ?? intermediateStops.map((_, i) => i);
      const ordered = indices
        .map((idx) => intermediateStops[idx]?.id)
        .filter((id): id is string => Boolean(id));

      if (!req.returnToBase) {
        ordered.push(req.stops[req.stops.length - 1].id);
      }

      if (ordered.length !== req.stops.length) {
        return null;
      }

      return {
        orderedStopIds: ordered,
        estimatedDistanceMeters: Math.round(route.distanceMeters),
        estimatedDurationSeconds: parseGoogleDurationSeconds(route.duration),
        provider: 'GOOGLE',
        fallbackUsed: false,
      };
    } catch {
      return null;
    }
  },

  async estimateSequence(req: EstimateSequenceRequest): Promise<EstimateSequenceResult | null> {
    if (!env.GOOGLE_MAPS_API_KEY || req.stops.length === 0 || req.stops.length > 25) {
      return null;
    }

    const allDestinations = req.returnToBase
      ? [...req.stops, { id: 'origin', lat: req.origin.lat, lng: req.origin.lng }]
      : req.stops;

    const finalDest = allDestinations[allDestinations.length - 1];
    const intermediates = allDestinations.slice(0, allDestinations.length - 1);

    const payload = {
      origin: { location: { latLng: { latitude: req.origin.lat, longitude: req.origin.lng } } },
      destination: { location: { latLng: { latitude: finalDest.lat, longitude: finalDest.lng } } },
      ...(intermediates.length > 0
        ? {
            intermediates: intermediates.map((s) => ({
              location: { latLng: { latitude: s.lat, longitude: s.lng } },
            })),
          }
        : {}),
      travelMode: 'DRIVE',
      optimizeWaypointOrder: false,
    };

    try {
      const response = await fetch(GOOGLE_ROUTES_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
          'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!response.ok) {
        return null;
      }

      const data = (await response.json()) as GoogleComputeRoutesResponse;
      const route = data.routes?.[0];
      if (!route || typeof route.distanceMeters !== 'number') {
        return null;
      }

      return {
        estimatedDistanceMeters: Math.round(route.distanceMeters),
        estimatedDurationSeconds: parseGoogleDurationSeconds(route.duration),
        provider: 'GOOGLE',
        fallbackUsed: false,
      };
    } catch {
      return null;
    }
  },
};
