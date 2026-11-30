import { env } from '../../config/env.js';
import type {
  EstimateSequenceRequest,
  EstimateSequenceResult,
  OptimizeRouteRequest,
  OptimizeRouteResult,
  RoutingProvider,
} from './routingProvider.js';

const ORS_BASE_URL = 'https://api.openrouteservice.org';
const REQUEST_TIMEOUT_MS = 8_000;

interface OrsOptimizationResponse {
  routes?: Array<{
    distance?: number;
    duration?: number;
    steps?: Array<{ type: string; job?: number }>;
  }>;
}

interface OrsDirectionsResponse {
  routes?: Array<{
    summary?: {
      distance?: number;
      duration?: number;
    };
  }>;
}

/**
 * Adaptador pluggable para OpenRouteService (VROOM / Directions).
 * Ativo quando ROUTING_PROVIDER=ors e ORS_API_KEY estiver preenchida no .env.
 */
export const orsRouter: RoutingProvider = {
  name: 'ORS',

  async optimize(req: OptimizeRouteRequest): Promise<OptimizeRouteResult | null> {
    if (!env.ORS_API_KEY) {
      return null;
    }

    if (req.stops.length === 0) {
      return {
        orderedStopIds: [],
        estimatedDistanceMeters: 0,
        estimatedDurationSeconds: 0,
        provider: 'ORS',
        fallbackUsed: false,
      };
    }

    const body = {
      jobs: req.stops.map((stop, idx) => ({
        id: idx + 1,
        location: [stop.lng, stop.lat],
      })),
      vehicles: [
        {
          id: 1,
          profile: 'driving-car',
          start: [req.origin.lng, req.origin.lat],
          ...(req.returnToBase ? { end: [req.origin.lng, req.origin.lat] } : {}),
        },
      ],
      options: { g: false },
    };

    try {
      const response = await fetch(`${ORS_BASE_URL}/optimization`, {
        method: 'POST',
        headers: {
          Authorization: env.ORS_API_KEY,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!response.ok) {
        return null;
      }

      const data = (await response.json()) as OrsOptimizationResponse;
      const route = data.routes?.[0];
      if (!route || !route.steps) {
        return null;
      }

      const orderedStopIds: string[] = [];
      for (const step of route.steps) {
        if (step.type === 'job' && typeof step.job === 'number') {
          const stop = req.stops[step.job - 1];
          if (stop) {
            orderedStopIds.push(stop.id);
          }
        }
      }

      if (orderedStopIds.length !== req.stops.length) {
        return null;
      }

      // VROOM retorna duration em segundos; se distance vier ausente, consulta estimateSequence
      let distanceMeters = typeof route.distance === 'number' ? Math.round(route.distance) : 0;
      let durationSeconds = typeof route.duration === 'number' ? Math.round(route.duration) : 0;

      if (distanceMeters <= 0) {
        const orderedStops = orderedStopIds
          .map((id) => req.stops.find((s) => s.id === id))
          .filter((s): s is NonNullable<typeof s> => Boolean(s));
        const est = await this.estimateSequence({
          origin: req.origin,
          stops: orderedStops,
          returnToBase: req.returnToBase,
        });
        if (est) {
          distanceMeters = est.estimatedDistanceMeters;
          durationSeconds = est.estimatedDurationSeconds;
        }
      }

      if (distanceMeters <= 0) {
        return null;
      }

      return {
        orderedStopIds,
        estimatedDistanceMeters: distanceMeters,
        estimatedDurationSeconds: durationSeconds,
        provider: 'ORS',
        fallbackUsed: false,
      };
    } catch {
      return null;
    }
  },

  async estimateSequence(req: EstimateSequenceRequest): Promise<EstimateSequenceResult | null> {
    if (!env.ORS_API_KEY) {
      return null;
    }

    if (req.stops.length === 0) {
      return {
        estimatedDistanceMeters: 0,
        estimatedDurationSeconds: 0,
        provider: 'ORS',
        fallbackUsed: false,
      };
    }

    const coordinates = [
      [req.origin.lng, req.origin.lat],
      ...req.stops.map((s) => [s.lng, s.lat]),
      ...(req.returnToBase ? [[req.origin.lng, req.origin.lat]] : []),
    ];

    try {
      const response = await fetch(`${ORS_BASE_URL}/v2/directions/driving-car`, {
        method: 'POST',
        headers: {
          Authorization: env.ORS_API_KEY,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ coordinates }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!response.ok) {
        return null;
      }

      const data = (await response.json()) as OrsDirectionsResponse;
      const summary = data.routes?.[0]?.summary;
      if (!summary || typeof summary.distance !== 'number' || typeof summary.duration !== 'number') {
        return null;
      }

      return {
        estimatedDistanceMeters: Math.round(summary.distance),
        estimatedDurationSeconds: Math.round(summary.duration),
        provider: 'ORS',
        fallbackUsed: false,
      };
    } catch {
      return null;
    }
  },
};
