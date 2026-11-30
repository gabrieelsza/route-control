/**
 * RF-013 / TRD §6:
 * Gerador de Deep Links gratuitos do Google Maps (zero custo de API/billing)
 * com fatiamento automático em blocos de até 9 paradas para respeitar o limite
 * prático de waypoints do aplicativo Google Maps no celular.
 */

export const MAX_GOOGLE_MAPS_STOPS_PER_LEG = 9;

export interface MapsStopLocation {
  sequenceOrder?: number;
  addressText: string;
  lat?: number | null;
  lng?: number | null;
}

export interface MapsRouteLeg {
  legNumber: number;
  totalLegs: number;
  startIndex: number;
  endIndex: number;
  startStopNumber: number;
  endStopNumber: number;
  stopCount: number;
  includesReturnToBase: boolean;
  label: string;
  url: string;
}

function resolveLocationQuery(stop: MapsStopLocation): string {
  const trimmed = stop.addressText.trim();
  if (trimmed.length > 0) {
    return trimmed;
  }
  if (
    typeof stop.lat === 'number' &&
    typeof stop.lng === 'number' &&
    Number.isFinite(stop.lat) &&
    Number.isFinite(stop.lng)
  ) {
    return `${stop.lat},${stop.lng}`;
  }
  return '';
}

/**
 * Gera URL do Google Maps para navegar até uma parada individual.
 */
export function buildSingleStopMapsUrl(stop: MapsStopLocation): string {
  const destination = resolveLocationQuery(stop);
  const params = new URLSearchParams({
    api: '1',
    destination,
    travelmode: 'driving',
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/**
 * Gera um ou mais trechos sequenciais (máximo de 9 paradas por trecho)
 * para abrir a navegação completa da rota no Google Maps.
 */
export function buildRouteMapsLegs(
  stops: MapsStopLocation[],
  options?: {
    originAddress?: string | null;
    returnToBase?: boolean;
    maxPerLeg?: number;
  }
): MapsRouteLeg[] {
  const validStops = stops.filter((stop) => resolveLocationQuery(stop).length > 0);
  if (validStops.length === 0) {
    return [];
  }

  const maxPerLeg = Math.max(1, options?.maxPerLeg ?? MAX_GOOGLE_MAPS_STOPS_PER_LEG);
  const chunks: MapsStopLocation[][] = [];

  for (let i = 0; i < validStops.length; i += maxPerLeg) {
    chunks.push(validStops.slice(i, i + maxPerLeg));
  }

  const totalLegs = chunks.length;
  const originTrimmed = options?.originAddress?.trim() ?? '';

  return chunks.map((chunk, chunkIdx) => {
    const legNumber = chunkIdx + 1;
    const isLastLeg = chunkIdx === totalLegs - 1;
    const startIndex = chunkIdx * maxPerLeg + 1;
    const endIndex = startIndex + chunk.length - 1;
    const startStopNumber = chunk[0].sequenceOrder ?? startIndex;
    const endStopNumber = chunk[chunk.length - 1].sequenceOrder ?? endIndex;

    const locations = chunk.map(resolveLocationQuery);
    const includesReturnToBase = Boolean(isLastLeg && options?.returnToBase && originTrimmed);

    const params = new URLSearchParams({
      api: '1',
      travelmode: 'driving',
    });

    if (includesReturnToBase) {
      params.set('waypoints', locations.join('|'));
      params.set('destination', originTrimmed);
    } else if (locations.length === 1) {
      params.set('destination', locations[0]);
    } else {
      params.set('waypoints', locations.slice(0, -1).join('|'));
      params.set('destination', locations[locations.length - 1]);
    }

    const rangeText =
      startStopNumber === endStopNumber
        ? `Parada ${startStopNumber}`
        : `Paradas ${startStopNumber}–${endStopNumber}`;

    const returnSuffix = includesReturnToBase ? ' + Base' : '';
    const label =
      totalLegs > 1
        ? `Trecho ${legNumber}: ${rangeText}${returnSuffix}`
        : `Rota completa: ${rangeText}${returnSuffix}`;

    return {
      legNumber,
      totalLegs,
      startIndex,
      endIndex,
      startStopNumber,
      endStopNumber,
      stopCount: chunk.length,
      includesReturnToBase,
      label,
      url: `https://www.google.com/maps/dir/?${params.toString()}`,
    };
  });
}
