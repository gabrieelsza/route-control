import type { GeoPoint } from '../../utils/haversine.js';

export type RoutingProviderName = 'OSRM' | 'ORS' | 'GOOGLE' | 'LOCAL_2OPT';

export interface RoutingStopInput {
  id: string;
  lat: number;
  lng: number;
}

export interface OptimizeRouteRequest {
  origin: GeoPoint;
  stops: RoutingStopInput[];
  returnToBase: boolean;
}

export interface OptimizeRouteResult {
  orderedStopIds: string[];
  estimatedDistanceMeters: number;
  estimatedDurationSeconds: number;
  provider: RoutingProviderName;
  fallbackUsed: boolean;
  warning?: string | null;
}

export interface EstimateSequenceRequest {
  origin: GeoPoint;
  stops: RoutingStopInput[];
  returnToBase: boolean;
}

export interface EstimateSequenceResult {
  estimatedDistanceMeters: number;
  estimatedDurationSeconds: number;
  provider: RoutingProviderName;
  fallbackUsed: boolean;
}

export interface RoutingProvider {
  readonly name: RoutingProviderName;
  optimize(req: OptimizeRouteRequest): Promise<OptimizeRouteResult | null>;
  estimateSequence(req: EstimateSequenceRequest): Promise<EstimateSequenceResult | null>;
}
