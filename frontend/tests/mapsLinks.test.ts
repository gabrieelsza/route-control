import { describe, expect, it } from 'vitest';
import {
  buildRouteMapsLegs,
  buildSingleStopMapsUrl,
  MAX_GOOGLE_MAPS_STOPS_PER_LEG,
} from '../src/utils/mapsLinks';

describe('mapsLinks — Deep Links Google Maps (RF-013, TRD §6)', () => {
  it('gera link válido para parada individual usando endereço', () => {
    const url = buildSingleStopMapsUrl({
      addressText: 'Rua Augusta, 500 - São Paulo - SP',
      lat: -23.5535,
      lng: -46.6522,
    });

    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe('https://www.google.com/maps/dir/');
    expect(parsed.searchParams.get('api')).toBe('1');
    expect(parsed.searchParams.get('travelmode')).toBe('driving');
    expect(parsed.searchParams.get('destination')).toBe('Rua Augusta, 500 - São Paulo - SP');
  });

  it('usa coordenadas como fallback quando endereço estiver vazio', () => {
    const url = buildSingleStopMapsUrl({
      addressText: '   ',
      lat: -23.5649,
      lng: -46.652,
    });
    const parsed = new URL(url);
    expect(parsed.searchParams.get('destination')).toBe('-23.5649,-46.652');
  });

  it('gera trecho único para até 9 paradas sem retorno à base', () => {
    const stops = Array.from({ length: 5 }, (_, idx) => ({
      sequenceOrder: idx + 1,
      addressText: `Rua Exemplo, ${idx + 1}00 - SP`,
    }));

    const legs = buildRouteMapsLegs(stops);
    expect(legs).toHaveLength(1);
    expect(legs[0].label).toBe('Rota completa: Paradas 1–5');
    expect(legs[0].stopCount).toBe(5);

    const parsed = new URL(legs[0].url);
    expect(parsed.searchParams.get('waypoints')).toBe(
      'Rua Exemplo, 100 - SP|Rua Exemplo, 200 - SP|Rua Exemplo, 300 - SP|Rua Exemplo, 400 - SP'
    );
    expect(parsed.searchParams.get('destination')).toBe('Rua Exemplo, 500 - SP');
  });

  it('fatia automaticamente rotas com mais de 9 paradas em blocos sequenciais', () => {
    expect(MAX_GOOGLE_MAPS_STOPS_PER_LEG).toBe(9);
    const stops = Array.from({ length: 14 }, (_, idx) => ({
      sequenceOrder: idx + 1,
      addressText: `Av. Entrega, ${idx + 1} - São Paulo`,
    }));

    const legs = buildRouteMapsLegs(stops, {
      originAddress: 'Av. Paulista, 1000 - São Paulo',
      returnToBase: true,
    });

    expect(legs).toHaveLength(2);
    expect(legs[0].label).toBe('Trecho 1: Paradas 1–9');
    expect(legs[0].stopCount).toBe(9);
    expect(legs[0].includesReturnToBase).toBe(false);

    expect(legs[1].label).toBe('Trecho 2: Paradas 10–14 + Base');
    expect(legs[1].stopCount).toBe(5);
    expect(legs[1].includesReturnToBase).toBe(true);

    const leg2Url = new URL(legs[1].url);
    expect(leg2Url.searchParams.get('destination')).toBe('Av. Paulista, 1000 - São Paulo');
    expect(leg2Url.searchParams.get('waypoints')?.split('|')).toHaveLength(5);
  });

  it('retorna lista vazia quando não há paradas válidas', () => {
    expect(buildRouteMapsLegs([])).toEqual([]);
  });
});
