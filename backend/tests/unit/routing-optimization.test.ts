import { describe, expect, it } from 'vitest';
import { solveLocal2Opt } from '../../src/providers/routing/localFallback.js';
import type { RoutingProvider } from '../../src/providers/routing/routingProvider.js';
import { routingService } from '../../src/providers/routing/routingService.js';
import {
  calculateSequenceMetrics,
  estimateRoadDistanceMeters,
  estimateUrbanDurationSeconds,
  haversineDistanceMeters,
} from '../../src/utils/haversine.js';
import { assertRouteTransition, canTransitionRouteStatus } from '../../src/utils/stateMachine.js';

describe('Pacote 4 (Unit) — Roteirização, Heurística 2-opt e Máquina de Estados', () => {
  const origin = { lat: -23.5649, lng: -46.652 }; // Av. Paulista

  it('calcula distância Haversine, fator viário 1.3x e tempo urbano 30 km/h', () => {
    const pointB = { lat: -23.5505, lng: -46.6333 }; // Praça da Sé (~2.5 km)
    const straight = haversineDistanceMeters(origin, pointB);
    const road = estimateRoadDistanceMeters(origin, pointB);
    const duration = estimateUrbanDurationSeconds(road);

    expect(straight).toBeGreaterThan(2000);
    expect(straight).toBeLessThan(3000);
    expect(road).toBe(Math.round(straight * 1.3));
    expect(duration).toBeGreaterThan(250);
  });

  it('RF-009 / ADR-005: Nearest Neighbor + 2-opt melhora sequência em zigue-zague (com e sem retorno à base)', () => {
    // Sequência propositalmente ruim (vai longe, volta perto, vai longe de novo)
    const stops = [
      { id: 'far-south', lat: -23.625, lng: -46.64 },
      { id: 'near-1', lat: -23.568, lng: -46.651 },
      { id: 'mid-south', lat: -23.595, lng: -46.645 },
      { id: 'near-2', lat: -23.574, lng: -46.649 },
      { id: 'far-north', lat: -23.515, lng: -46.655 },
    ];

    const baselineOpen = calculateSequenceMetrics(origin, stops, false);
    const optOpen = solveLocal2Opt({ origin, stops, returnToBase: false });

    expect(optOpen.orderedStopIds).toHaveLength(stops.length);
    expect(new Set(optOpen.orderedStopIds)).toEqual(new Set(stops.map((s) => s.id)));
    expect(optOpen.estimatedDistanceMeters).toBeLessThan(baselineOpen.distanceMeters);

    const baselineLoop = calculateSequenceMetrics(origin, stops, true);
    const optLoop = solveLocal2Opt({ origin, stops, returnToBase: true });

    expect(optLoop.estimatedDistanceMeters).toBeLessThan(baselineLoop.distanceMeters);
    expect(optLoop.estimatedDistanceMeters).toBeGreaterThan(optOpen.estimatedDistanceMeters);
  });

  it('RNF-003: otimização local de 40 paradas executa em menos de 100ms', () => {
    const stops = Array.from({ length: 40 }, (_, i) => ({
      id: `stop-${i + 1}`,
      lat: -23.5 + ((i * 7) % 19) * 0.008,
      lng: -46.72 + ((i * 11) % 17) * 0.009,
    }));

    const start = performance.now();
    const result = solveLocal2Opt({ origin, stops, returnToBase: false });
    const elapsedMs = performance.now() - start;

    expect(result.orderedStopIds).toHaveLength(40);
    expect(elapsedMs).toBeLessThan(100);
  });

  it('TRD §6: usa provedor externo quando disponível e aciona fallback 2-opt com fallbackUsed=true em caso de falha', async () => {
    const stops = [
      { id: 's1', lat: -23.62, lng: -46.64 },
      { id: 's2', lat: -23.57, lng: -46.65 },
      { id: 's3', lat: -23.59, lng: -46.645 },
    ];

    const mockExternalProvider: RoutingProvider = {
      name: 'OSRM',
      async optimize() {
        return {
          orderedStopIds: ['s2', 's3', 's1'],
          estimatedDistanceMeters: 8500,
          estimatedDurationSeconds: 1100,
          provider: 'OSRM',
          fallbackUsed: false,
        };
      },
      async estimateSequence() {
        return {
          estimatedDistanceMeters: 12000,
          estimatedDurationSeconds: 1600,
          provider: 'OSRM',
          fallbackUsed: false,
        };
      },
    };

    const okResult = await routingService.optimize(
      { origin, stops, returnToBase: false },
      { providerOverride: mockExternalProvider }
    );

    expect(okResult.provider).toBe('OSRM');
    expect(okResult.fallbackUsed).toBe(false);
    expect(okResult.baselineDistanceMeters).toBe(12000);
    expect(okResult.estimatedDistanceMeters).toBe(8500);
    expect(okResult.estimatedSavingsMeters).toBe(3500);
    expect(okResult.savingsPercent).toBeGreaterThan(25);

    const failingProvider: RoutingProvider = {
      name: 'OSRM',
      async optimize() {
        return null;
      },
      async estimateSequence() {
        return null;
      },
    };

    const fallbackResult = await routingService.optimize(
      { origin, stops, returnToBase: false },
      { providerOverride: failingProvider }
    );

    expect(fallbackResult.provider).toBe('LOCAL_2OPT');
    expect(fallbackResult.fallbackUsed).toBe(true);
    expect(fallbackResult.warning).toContain('fallback'.replace('fallback', 'local'));
    expect(fallbackResult.orderedStopIds).toHaveLength(3);
    expect(fallbackResult.estimatedSavingsMeters).toBeGreaterThan(0);
  });

  it('RN-009: máquina de estados valida transições permitidas e bloqueia inválidas', () => {
    expect(canTransitionRouteStatus('DRAFT', 'PUBLISHED')).toBe(true);
    expect(canTransitionRouteStatus('PUBLISHED', 'DRAFT')).toBe(true);
    expect(canTransitionRouteStatus('PUBLISHED', 'IN_PROGRESS')).toBe(true);
    expect(canTransitionRouteStatus('DRAFT', 'IN_PROGRESS')).toBe(false);
    expect(canTransitionRouteStatus('COMPLETED', 'DRAFT')).toBe(false);

    expect(() => assertRouteTransition('DRAFT', 'IN_PROGRESS')).toThrowError();
    expect(() => assertRouteTransition('COMPLETED', 'PUBLISHED')).toThrowError();
  });
});
