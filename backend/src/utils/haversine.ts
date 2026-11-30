export interface GeoPoint {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_METERS = 6_371_000;
const URBAN_ROAD_FACTOR = 1.3; // TRD §6: fator viário 1.3x
const URBAN_AVG_SPEED_KMH = 30; // TRD §6: velocidade média urbana 30 km/h
const URBAN_AVG_SPEED_MPS = (URBAN_AVG_SPEED_KMH * 1000) / 3600;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Distância geodésica em linha reta (Haversine) em metros.
 */
export function haversineDistanceMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);

  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));

  return EARTH_RADIUS_METERS * c;
}

/**
 * Estima distância viária urbana aplicando fator viário 1.3x sobre Haversine (TRD §6).
 */
export function estimateRoadDistanceMeters(a: GeoPoint, b: GeoPoint): number {
  return Math.round(haversineDistanceMeters(a, b) * URBAN_ROAD_FACTOR);
}

/**
 * Estima duração em segundos considerando velocidade média urbana de 30 km/h (TRD §6).
 */
export function estimateUrbanDurationSeconds(distanceMeters: number): number {
  if (distanceMeters <= 0) {
    return 0;
  }
  return Math.round(distanceMeters / URBAN_AVG_SPEED_MPS);
}

/**
 * Calcula distância total estimada e tempo estimado de uma sequência ordenada de pontos
 * partindo de `origin` e opcionalmente retornando à base.
 */
export function calculateSequenceMetrics(
  origin: GeoPoint,
  orderedPoints: GeoPoint[],
  returnToBase: boolean
): { distanceMeters: number; durationSeconds: number } {
  if (orderedPoints.length === 0) {
    return { distanceMeters: 0, durationSeconds: 0 };
  }

  let totalMeters = 0;
  let previous = origin;

  for (const point of orderedPoints) {
    totalMeters += estimateRoadDistanceMeters(previous, point);
    previous = point;
  }

  if (returnToBase) {
    totalMeters += estimateRoadDistanceMeters(previous, origin);
  }

  return {
    distanceMeters: Math.round(totalMeters),
    durationSeconds: estimateUrbanDurationSeconds(totalMeters),
  };
}
