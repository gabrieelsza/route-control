import {
  calculateSequenceMetrics,
  estimateRoadDistanceMeters,
  estimateUrbanDurationSeconds,
  type GeoPoint,
} from '../../utils/haversine.js';
import type {
  EstimateSequenceRequest,
  EstimateSequenceResult,
  OptimizeRouteRequest,
  OptimizeRouteResult,
  RoutingProvider,
  RoutingStopInput,
} from './routingProvider.js';

/**
 * Calcula distância total de uma permutação de índices (0..n-1) a partir de uma matriz
 * onde o índice 0 representa a origem e 1..n representam as paradas.
 */
function routeCost(order: number[], matrix: number[][], returnToBase: boolean): number {
  if (order.length === 0) return 0;
  let total = matrix[0][order[0]];
  for (let i = 0; i < order.length - 1; i++) {
    total += matrix[order[i]][order[i + 1]];
  }
  if (returnToBase) {
    total += matrix[order[order.length - 1]][0];
  }
  return total;
}

function buildDistanceMatrix(origin: GeoPoint, stops: RoutingStopInput[]): number[][] {
  const points: GeoPoint[] = [origin, ...stops.map((s) => ({ lat: s.lat, lng: s.lng }))];
  const n = points.length;
  const matrix: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dist = estimateRoadDistanceMeters(points[i], points[j]);
      matrix[i][j] = dist;
      matrix[j][i] = dist;
    }
  }

  return matrix;
}

/**
 * Heurística construtiva Nearest Neighbor iniciando sempre na origem (índice 0).
 */
function nearestNeighborOrder(stopCount: number, matrix: number[][]): number[] {
  const unvisited = new Set<number>();
  for (let i = 1; i <= stopCount; i++) {
    unvisited.add(i);
  }

  const order: number[] = [];
  let current = 0;

  while (unvisited.size > 0) {
    let bestNode = -1;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const candidate of unvisited) {
      const d = matrix[current][candidate];
      if (d < bestDist) {
        bestDist = d;
        bestNode = candidate;
      }
    }

    order.push(bestNode);
    unvisited.delete(bestNode);
    current = bestNode;
  }

  return order;
}

/**
 * Refinamento local 2-opt: inverte subsegmentos enquanto reduzir a distância total.
 */
function twoOptImprove(initialOrder: number[], matrix: number[][], returnToBase: boolean): number[] {
  const n = initialOrder.length;
  if (n < 2) {
    return [...initialOrder];
  }

  let best = [...initialOrder];
  let bestCost = routeCost(best, matrix, returnToBase);
  let improved = true;
  let guard = 0;
  const maxIterations = 250;

  while (improved && guard < maxIterations) {
    improved = false;
    guard += 1;

    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const candidate = [
          ...best.slice(0, i),
          ...best.slice(i, j + 1).reverse(),
          ...best.slice(j + 1),
        ];
        const candidateCost = routeCost(candidate, matrix, returnToBase);
        if (candidateCost + 1 < bestCost) {
          best = candidate;
          bestCost = candidateCost;
          improved = true;
        }
      }
    }
  }

  return best;
}

/**
 * Algoritmo heurístico local (Nearest Neighbor + 2-opt) — TRD §6 & ADR-005.
 * Garante resposta < 100ms e nunca devolve sequência pior que a ordem original.
 */
export function solveLocal2Opt(req: OptimizeRouteRequest): OptimizeRouteResult {
  const { origin, stops, returnToBase } = req;

  if (stops.length === 0) {
    return {
      orderedStopIds: [],
      estimatedDistanceMeters: 0,
      estimatedDurationSeconds: 0,
      provider: 'LOCAL_2OPT',
      fallbackUsed: false,
    };
  }

  if (stops.length === 1) {
    const metrics = calculateSequenceMetrics(origin, [stops[0]], returnToBase);
    return {
      orderedStopIds: [stops[0].id],
      estimatedDistanceMeters: metrics.distanceMeters,
      estimatedDurationSeconds: metrics.durationSeconds,
      provider: 'LOCAL_2OPT',
      fallbackUsed: false,
    };
  }

  const matrix = buildDistanceMatrix(origin, stops);
  const originalIndices = stops.map((_, idx) => idx + 1);
  const originalCost = routeCost(originalIndices, matrix, returnToBase);

  const nnIndices = nearestNeighborOrder(stops.length, matrix);
  const optFromNN = twoOptImprove(nnIndices, matrix, returnToBase);
  const optFromOriginal = twoOptImprove(originalIndices, matrix, returnToBase);

  const costNN = routeCost(optFromNN, matrix, returnToBase);
  const costOrigOpt = routeCost(optFromOriginal, matrix, returnToBase);

  let chosen = originalIndices;
  let chosenCost = originalCost;

  if (costNN < chosenCost) {
    chosen = optFromNN;
    chosenCost = costNN;
  }
  if (costOrigOpt < chosenCost) {
    chosen = optFromOriginal;
    chosenCost = costOrigOpt;
  }

  return {
    orderedStopIds: chosen.map((idx) => stops[idx - 1].id),
    estimatedDistanceMeters: Math.round(chosenCost),
    estimatedDurationSeconds: estimateUrbanDurationSeconds(chosenCost),
    provider: 'LOCAL_2OPT',
    fallbackUsed: false,
  };
}

export const localFallbackRouter: RoutingProvider = {
  name: 'LOCAL_2OPT',

  async optimize(req: OptimizeRouteRequest): Promise<OptimizeRouteResult> {
    return solveLocal2Opt(req);
  },

  async estimateSequence(req: EstimateSequenceRequest): Promise<EstimateSequenceResult> {
    const metrics = calculateSequenceMetrics(req.origin, req.stops, req.returnToBase);
    return {
      estimatedDistanceMeters: metrics.distanceMeters,
      estimatedDurationSeconds: metrics.durationSeconds,
      provider: 'LOCAL_2OPT',
      fallbackUsed: false,
    };
  },
};
