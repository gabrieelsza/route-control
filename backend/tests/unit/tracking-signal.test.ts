import { describe, expect, it } from 'vitest';
import { computeTrackingSignal } from '../../src/services/trackingService.js';

describe('Pacote 10 (Unit) — Classificação Determinística de Sinal GPS e Inatividade (RN-017 / PR-005)', () => {
  const baseNow = new Date('2026-12-02T14:00:00.000Z');

  it('retorna NO_CONSENT quando motorista não autorizou ou revogou o consentimento', () => {
    for (const status of ['NOT_ASKED', 'DENIED', 'REVOKED']) {
      const res = computeTrackingSignal(
        {
          routeStatus: 'IN_PROGRESS',
          trackingConsentStatus: status,
          startedAt: new Date('2026-12-02T13:30:00.000Z'),
          lastLocationAt: null,
          lastStopExecutedAt: null,
        },
        baseNow,
        5
      );
      expect(res.signalState).toBe('NO_CONSENT');
      expect(res.isInactiveAlert).toBe(false);
    }
  });

  it('retorna NO_SIGNAL sem alerta antes do limiar e dispara alerta >= 5 min sem ping nem atividade', () => {
    const recentStart = computeTrackingSignal(
      {
        routeStatus: 'IN_PROGRESS',
        trackingConsentStatus: 'GRANTED',
        startedAt: new Date('2026-12-02T13:57:00.000Z'), // 3 min atrás
        lastLocationAt: null,
        lastStopExecutedAt: null,
      },
      baseNow,
      5
    );
    expect(recentStart.signalState).toBe('NO_SIGNAL');
    expect(recentStart.isInactiveAlert).toBe(false);

    const oldStart = computeTrackingSignal(
      {
        routeStatus: 'IN_PROGRESS',
        trackingConsentStatus: 'GRANTED',
        startedAt: new Date('2026-12-02T13:54:00.000Z'), // 6 min atrás
        lastLocationAt: null,
        lastStopExecutedAt: null,
      },
      baseNow,
      5
    );
    expect(oldStart.signalState).toBe('NO_SIGNAL');
    expect(oldStart.inactiveMinutes).toBe(6);
    expect(oldStart.isInactiveAlert).toBe(true);
  });

  it('retorna ONLINE quando último ping ou atividade de parada foi há <= 2 min', () => {
    const res = computeTrackingSignal(
      {
        routeStatus: 'IN_PROGRESS',
        trackingConsentStatus: 'GRANTED',
        startedAt: new Date('2026-12-02T13:00:00.000Z'),
        lastLocationAt: new Date('2026-12-02T13:58:30.000Z'), // 1.5 min atrás
        lastStopExecutedAt: null,
      },
      baseNow,
      5
    );
    expect(res.signalState).toBe('ONLINE');
    expect(res.isInactiveAlert).toBe(false);
  });

  it('retorna STALE sem alerta entre 2 e 5 min, e dispara alerta >= 5 min apenas se sem atividade recente de parada', () => {
    const staleNoAlert = computeTrackingSignal(
      {
        routeStatus: 'IN_PROGRESS',
        trackingConsentStatus: 'GRANTED',
        startedAt: new Date('2026-12-02T13:00:00.000Z'),
        lastLocationAt: new Date('2026-12-02T13:56:30.000Z'), // 3.5 min atrás
        lastStopExecutedAt: null,
      },
      baseNow,
      5
    );
    expect(staleNoAlert.signalState).toBe('STALE');
    expect(staleNoAlert.isInactiveAlert).toBe(false);

    const staleWithAlert = computeTrackingSignal(
      {
        routeStatus: 'IN_PROGRESS',
        trackingConsentStatus: 'GRANTED',
        startedAt: new Date('2026-12-02T13:00:00.000Z'),
        lastLocationAt: new Date('2026-12-02T13:53:00.000Z'), // 7 min atrás
        lastStopExecutedAt: new Date('2026-12-02T13:50:00.000Z'), // 10 min atrás
      },
      baseNow,
      5
    );
    expect(staleWithAlert.signalState).toBe('STALE');
    expect(staleWithAlert.inactiveMinutes).toBe(7);
    expect(staleWithAlert.isInactiveAlert).toBe(true);

    // Atividade recente de parada evita falso alerta quando GPS ficou em segundo plano
    const savedByStopActivity = computeTrackingSignal(
      {
        routeStatus: 'IN_PROGRESS',
        trackingConsentStatus: 'GRANTED',
        startedAt: new Date('2026-12-02T13:00:00.000Z'),
        lastLocationAt: new Date('2026-12-02T13:50:00.000Z'), // 10 min atrás
        lastStopExecutedAt: new Date('2026-12-02T13:59:00.000Z'), // 1 min atrás
      },
      baseNow,
      5
    );
    expect(savedByStopActivity.signalState).toBe('ONLINE');
    expect(savedByStopActivity.isInactiveAlert).toBe(false);
  });
});
