import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useMemo } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import type { RouteStopDetail } from '../../types/api';
import { MonoLabel } from '../ui/MonoLabel';

interface DriverLiveMarkerPoint {
  lat: number;
  lng: number;
  recordedAt?: string | null;
  accuracyMeters?: number | null;
}

interface RoutePreviewMapProps {
  originAddress: string;
  originLat: number | null;
  originLng: number | null;
  stops: RouteStopDetail[];
  returnToBase: boolean;
  driverLocation?: DriverLiveMarkerPoint | null;
  recentTrail?: Array<{ lat: number; lng: number }>;
  driverName?: string;
}

const DEFAULT_CENTER: [number, number] = [-15.8267, -47.9218];

function createDriverLiveIcon() {
  return L.divIcon({
    className: 'route-pin-icon',
    html: `<div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
      <span class="route-pulse" style="position:absolute;inset:0;border-radius:50%;background:rgba(255,0,0,0.45);"></span>
      <span style="
        position:relative;
        width:16px;
        height:16px;
        border-radius:50%;
        background:#ff0000;
        border:2.5px solid #f9f4eb;
        box-shadow:0 2px 10px rgba(0,0,0,0.6);
      "></span>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

function createBaseIcon() {
  return L.divIcon({
    className: 'route-pin-icon',
    html: `<div style="
      width: 28px;
      height: 28px;
      border-radius: 6px;
      background: #f9f4eb;
      color: #010101;
      border: 1.5px solid #010101;
      box-shadow: 0 3px 10px rgba(0,0,0,0.45);
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: 'Sometype Mono', monospace;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: -0.02em;
    ">B</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

function createStopIcon(sequenceOrder: number, status: string) {
  let borderColor = '#f9f4eb';
  let dotColor = '';
  if (status === 'COMPLETED') {
    borderColor = '#2f7d4c';
    dotColor = '#2f7d4c';
  } else if (status === 'FAILED') {
    borderColor = '#ff0000';
    dotColor = '#ff0000';
  }

  return L.divIcon({
    className: 'route-pin-icon',
    html: `<div style="
      position: relative;
      width: 26px;
      height: 26px;
      border-radius: 6px;
      background: #1d2022;
      color: #f9f4eb;
      border: 1.5px solid ${borderColor};
      box-shadow: 0 3px 10px rgba(0,0,0,0.45);
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: 'Sometype Mono', monospace;
      font-size: 11px;
      font-weight: 600;
    ">${sequenceOrder}${
      dotColor
        ? `<span style="position:absolute;top:-3px;right:-3px;width:6px;height:6px;border-radius:50%;background:${dotColor};"></span>`
        : ''
    }</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -13],
  });
}

function FitMapBounds({ points }: { points: Array<[number, number]> }) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 14, { animate: false });
      return;
    }
    const bounds = L.latLngBounds(points);
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15, animate: false });
  }, [map, points]);

  return null;
}

export function RoutePreviewMap({
  originAddress,
  originLat,
  originLng,
  stops,
  returnToBase,
  driverLocation = null,
  recentTrail = [],
  driverName,
}: RoutePreviewMapProps) {
  const hasOrigin = originLat !== null && originLng !== null;

  const geocodedStops = useMemo(
    () => stops.filter((s) => s.delivery.lat !== null && s.delivery.lng !== null),
    [stops]
  );

  const allPoints = useMemo<Array<[number, number]>>(() => {
    const pts: Array<[number, number]> = [];
    if (hasOrigin) {
      pts.push([originLat!, originLng!]);
    }
    for (const stop of geocodedStops) {
      pts.push([stop.delivery.lat!, stop.delivery.lng!]);
    }
    if (driverLocation) {
      pts.push([driverLocation.lat, driverLocation.lng]);
    }
    return pts;
  }, [hasOrigin, originLat, originLng, geocodedStops, driverLocation]);

  const outboundPath = useMemo<Array<[number, number]>>(() => {
    const pts: Array<[number, number]> = [];
    if (hasOrigin) {
      pts.push([originLat!, originLng!]);
    }
    for (const stop of geocodedStops) {
      pts.push([stop.delivery.lat!, stop.delivery.lng!]);
    }
    return pts;
  }, [hasOrigin, originLat, originLng, geocodedStops]);

  const returnSegment = useMemo<Array<[number, number]> | null>(() => {
    if (!returnToBase || !hasOrigin || geocodedStops.length === 0) {
      return null;
    }
    const last = geocodedStops[geocodedStops.length - 1];
    return [
      [last.delivery.lat!, last.delivery.lng!],
      [originLat!, originLng!],
    ];
  }, [returnToBase, hasOrigin, originLat, originLng, geocodedStops]);

  const trailPositions = useMemo<Array<[number, number]>>(
    () => recentTrail.map((p) => [p.lat, p.lng]),
    [recentTrail]
  );

  const baseIcon = useMemo(() => createBaseIcon(), []);
  const driverLiveIcon = useMemo(() => createDriverLiveIcon(), []);

  const missingCoordsCount = stops.length - geocodedStops.length;

  return (
    <div className="surface-panel overflow-hidden">
      <div className="px-4 py-3.5 bg-[var(--bg-surface-subtle)] flex flex-wrap items-center justify-between gap-2">
        <MonoLabel dotColor={allPoints.length > 0 ? 'green' : 'amber'}>
          {`MAPA DA SEQUÊNCIA (${geocodedStops.length}/${stops.length} LOCALIZADAS)`}
        </MonoLabel>
        <div className="flex flex-wrap items-center gap-3 font-mono-tech text-[10px] text-[var(--fg-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3.5 h-3.5 rounded-[3px] bg-[#f9f4eb] text-[#010101] text-center leading-[14px] font-bold">
              B
            </span>
            BASE
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3.5 h-3.5 rounded-[3px] border border-[#f9f4eb] text-[#f9f4eb] text-center leading-[12px]">
              1
            </span>
            PARADAS
          </span>
          {driverLocation && (
            <span className="inline-flex items-center gap-1.5 text-[var(--fg-primary)]">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#ff0000] border border-[#f9f4eb]" />
              MOTORISTA (GPS)
            </span>
          )}
          {returnToBase && (
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-4 border-t border-dashed border-[#c98a1a]" />
              RETORNO
            </span>
          )}
        </div>
      </div>

      {allPoints.length === 0 ? (
        <div className="h-[340px] flex flex-col items-center justify-center p-6 text-center">
          <MonoLabel dotColor="amber">SEM COORDENADAS PARA EXIBIR</MonoLabel>
          <p className="mt-2 text-sm text-[var(--fg-muted)] max-w-sm">
            Adicione entregas com endereço geocodificado ou acione a otimização para visualizar o
            trajeto no mapa.
          </p>
        </div>
      ) : (
        <div className="h-[380px] lg:h-[440px] w-full relative">
          <MapContainer
            center={allPoints[0] ?? DEFAULT_CENTER}
            zoom={12}
            scrollWheelZoom={true}
            className="h-full w-full"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <FitMapBounds points={allPoints} />

            {outboundPath.length >= 2 && (
              <Polyline
                positions={outboundPath}
                pathOptions={{
                  color: '#f9f4eb',
                  weight: 2.5,
                  opacity: 0.85,
                }}
              />
            )}

            {trailPositions.length >= 2 && (
              <Polyline
                positions={trailPositions}
                pathOptions={{
                  color: '#ff3b30',
                  weight: 2.5,
                  opacity: 0.9,
                  dashArray: '4 6',
                }}
              />
            )}

            {returnSegment && (
              <Polyline
                positions={returnSegment}
                pathOptions={{
                  color: '#c98a1a',
                  weight: 2,
                  opacity: 0.85,
                  dashArray: '6 6',
                }}
              />
            )}

            {hasOrigin && (
              <Marker position={[originLat!, originLng!]} icon={baseIcon}>
                <Popup>
                  <div className="text-xs space-y-1">
                    <p className="font-mono-tech text-[10px] opacity-70">PONTO DE SAÍDA</p>
                    <p className="font-semibold">{originAddress}</p>
                  </div>
                </Popup>
              </Marker>
            )}

            {driverLocation && (
              <Marker
                position={[driverLocation.lat, driverLocation.lng]}
                icon={driverLiveIcon}
                zIndexOffset={1000}
              >
                <Popup>
                  <div className="text-xs space-y-1">
                    <p className="font-mono-tech text-[10px] text-[#ff3b30]">
                      LOCALIZAÇÃO EM TEMPO REAL
                    </p>
                    <p className="font-semibold">{driverName ?? 'Motorista em rota'}</p>
                    {driverLocation.accuracyMeters != null && (
                      <p className="opacity-80">
                        Precisão aprox.: ±{Math.round(driverLocation.accuracyMeters)} m
                      </p>
                    )}
                  </div>
                </Popup>
              </Marker>
            )}

            {geocodedStops.map((stop) => (
              <Marker
                key={stop.id}
                position={[stop.delivery.lat!, stop.delivery.lng!]}
                icon={createStopIcon(stop.sequenceOrder, stop.status)}
              >
                <Popup>
                  <div className="text-xs space-y-1">
                    <p className="font-mono-tech text-[10px] opacity-70">
                      PARADA #{String(stop.sequenceOrder).padStart(2, '0')}
                    </p>
                    <p className="font-semibold">{stop.delivery.recipientName}</p>
                    <p className="opacity-80">{stop.delivery.addressText}</p>
                    {stop.delivery.orderCode && (
                      <p className="font-mono-tech text-[10px] opacity-70">
                        PEDIDO: {stop.delivery.orderCode}
                      </p>
                    )}
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      )}

      {missingCoordsCount > 0 && (
        <div className="px-4 py-2.5 bg-[#c98a1a]/12 text-xs text-[#e0a236] font-mono-tech">
          AVISO: {missingCoordsCount} parada(s) sem coordenadas não aparecem no mapa, mas
          continuam listadas na sequência.
        </div>
      )}
    </div>
  );
}
