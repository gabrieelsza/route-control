import { env } from '../../config/env.js';
import { googleRouter } from './googleRouter.js';
import { localFallbackRouter, solveLocal2Opt } from './localFallback.js';
import { orsRouter } from './orsRouter.js';
import { osrmRouter } from './osrmRouter.js';
import type {
  EstimateSequenceRequest,
  EstimateSequenceResult,
  OptimizeRouteRequest,
  OptimizeRouteResult,
  RoutingProvider,
} from './routingProvider.js';

export interface OptimizationWithBaselineResult extends OptimizeRouteResult {
  baselineDistanceMeters: number;
  estimatedSavingsMeters: number;
  savingsPercent: number;
}

function resolvePrimaryProvider(): RoutingProvider {
  if (env.NODE_ENV === 'test' && env.ROUTING_PROVIDER === 'osrm') {
    // Em testes automatizados padrão, evita chamadas externas lentas quando não houver override
    return localFallbackRouter;
  }

  switch (env.ROUTING_PROVIDER) {
    case 'local':
      return localFallbackRouter;
    case 'ors':
      return env.ORS_API_KEY ? orsRouter : osrmRouter;
    case 'google':
      return env.GOOGLE_MAPS_API_KEY ? googleRouter : osrmRouter;
    case 'osrm':
    default:
      return osrmRouter;
  }
}

export const routingService = {
  /**
   * Estima distância e duração para uma sequência fixa de paradas (ex.: após reordenação manual).
   * Tenta o provedor configurado e cai automaticamente para o estimador local Haversine 1.3x.
   */
  async estimateSequence(
    req: EstimateSequenceRequest,
    options?: { providerOverride?: RoutingProvider }
  ): Promise<EstimateSequenceResult> {
    if (req.stops.length === 0) {
      return {
        estimatedDistanceMeters: 0,
        estimatedDurationSeconds: 0,
        provider: 'LOCAL_2OPT',
        fallbackUsed: false,
      };
    }

    const provider = options?.providerOverride ?? resolvePrimaryProvider();
    if (provider.name !== 'LOCAL_2OPT') {
      const external = await provider.estimateSequence(req);
      if (external) {
        return external;
      }

      const fallback = (await localFallbackRouter.estimateSequence(req))!;
      return {
        ...fallback,
        fallbackUsed: true,
      };
    }

    const local = (await localFallbackRouter.estimateSequence(req))!;
    return local;
  },

  /**
   * RF-009: Otimiza a sequência de paradas considerando origem e returnToBase.
   * Calcula também o baseline na ordem original para exibir economia estimada (KPI-004).
   * Caso o provedor externo falhe ou exceda 8s, executa fallback heurístico Nearest Neighbor + 2-opt.
   */
  async optimize(
    req: OptimizeRouteRequest,
    options?: { providerOverride?: RoutingProvider; existingBaselineMeters?: number | null }
  ): Promise<OptimizationWithBaselineResult> {
    if (req.stops.length === 0) {
      return {
        orderedStopIds: [],
        estimatedDistanceMeters: 0,
        estimatedDurationSeconds: 0,
        baselineDistanceMeters: 0,
        estimatedSavingsMeters: 0,
        savingsPercent: 0,
        provider: 'LOCAL_2OPT',
        fallbackUsed: false,
      };
    }

    const provider = options?.providerOverride ?? resolvePrimaryProvider();
    let result: OptimizeRouteResult | null = null;
    let baselineDistanceMeters: number | null = null;

    if (provider.name !== 'LOCAL_2OPT') {
      const [externalOpt, externalBaseline] = await Promise.all([
        provider.optimize(req),
        provider.estimateSequence(req),
      ]);

      if (externalOpt) {
        result = externalOpt;
        if (externalBaseline) {
          baselineDistanceMeters = externalBaseline.estimatedDistanceMeters;
        }
      }
    }

    if (!result) {
      const localBaseline = (await localFallbackRouter.estimateSequence(req))!;
      const localOpt = solveLocal2Opt(req);
      const fellBack = provider.name !== 'LOCAL_2OPT';

      result = {
        ...localOpt,
        fallbackUsed: fellBack,
        warning: fellBack
          ? 'Provedor externo indisponível no momento. Otimização calculada com algoritmo local (Nearest Neighbor + 2-opt).'
          : null,
      };
      baselineDistanceMeters = localBaseline.estimatedDistanceMeters;
    }

    if (baselineDistanceMeters === null) {
      const localBaseline = (await localFallbackRouter.estimateSequence(req))!;
      baselineDistanceMeters = localBaseline.estimatedDistanceMeters;
    }

    // Preserva baseline original maior se a rota já teve uma medição prévia antes de otimizações repetidas
    const referenceBaseline =
      options?.existingBaselineMeters && options.existingBaselineMeters > baselineDistanceMeters
        ? options.existingBaselineMeters
        : Math.max(baselineDistanceMeters, result.estimatedDistanceMeters);

    const estimatedSavingsMeters = Math.max(0, referenceBaseline - result.estimatedDistanceMeters);
    const savingsPercent =
      referenceBaseline > 0
        ? Math.round((estimatedSavingsMeters / referenceBaseline) * 1000) / 10
        : 0;

    return {
      ...result,
      baselineDistanceMeters: referenceBaseline,
      estimatedSavingsMeters,
      savingsPercent,
    };
  },
};
