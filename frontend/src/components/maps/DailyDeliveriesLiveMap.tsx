import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useMemo, useRef } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import type {
  LiveMapDeliveryItem,
  LiveMapDeliveryStatus,
  LiveMapRouteSummary,
} from '../../types/api';
import { formatFailureReason } from '../../utils/formatters';
import { MonoLabel } from '../ui/MonoLabel';

interface DailyDeliveriesLiveMapProps {
  base: { address: string | null; lat: number | null; lng: number | null } | null;
  deliveries: LiveMapDeliveryItem[];
  routes: LiveMapRouteSummary[];
  selectedDeliveryId: string | null;
  onSelectDelivery: (id: string) => void;
}

const DEFAULT_CENTER: [number, number] = [-15.8267, -47.9218];

const STATUS_PIN_STYLE: Record<
  LiveMapDeliveryStatus,
  { bg: string; fg: string; border: string; label: string }
> = {
  COMPLETED: {
    bg: '#22c55e',
    fg: '#071a0e',
    border: '#dcfce7',
    label: 'Concluída',
  },
  PENDING: {
    bg: '#eab308',
    fg: '#1a1402',
    border: '#fef9c3',
    label: 'Pendente',
  },
  ISSUE: {
    bg: '#ef4444',
    fg: '#ffffff',
    border: '#fee2e2',
    label: 'Pendências',
  },
};

function createBaseIcon() {
  return L.divIcon({
    className: 'route-pin-icon',
    html: `<div style="
      width: 30px;
      height: 30px;
      border-radius: 6px;
      background: #f9f4eb;
      color: #0f1112;
      border: 2px solid #0f1112;
      box-shadow: 0 3px 12px rgba(0,0,0,0.55);
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: 'Sometype Mono', monospace;
      font-size: 12px;
      font-weight: 700;
    ">B</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -15],
  });
}

function createNumberedDeliveryIcon(
  mapNumber: number,
  status: LiveMapDeliveryStatus,
  selected: boolean
) {
  const palette = STATUS_PIN_STYLE[status];
  const size = selected ? 34 : 28;
  const half = Math.round(size / 2);
  const ring = selected
    ? `box-shadow: 0 0 0 3px #f9f4eb, 0 6px 18px rgba(0,0,0,0.65); transform: scale(1.06);`
    : `box-shadow: 0 3px 10px rgba(0,0,0,0.55);`;

  return L.divIcon({
    className: 'route-pin-icon',
    html: `<div style="
      width: ${size}px;
      height: ${size}px;
      border-radius: 9999px;
      background: ${palette.bg};
      color: ${palette.fg};
      border: 2px solid ${palette.border};
      ${ring}
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: 'Sometype Mono', monospace;
      font-size: ${mapNumber >= 100 ? '10px' : '11px'};
      font-weight: 700;
      letter-spacing: -0.02em;
      line-height: 1;
    ">${mapNumber}</div>`,
    iconSize: [size, size],
    iconAnchor: [half, half],
    popupAnchor: [0, -half],
  });
}

function createDriverPulseIcon() {
  return L.divIcon({
    className: 'route-pin-icon',
    html: `<div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
      <span class="route-pulse" style="position:absolute;inset:0;border-radius:50%;background:rgba(249,244,235,0.45);"></span>
      <span style="
        position:relative;
        width:12px;
        height:12px;
        border-radius:50%;
        background:#f9f4eb;
        border:2px solid #0f1112;
        box-shadow:0 2px 8px rgba(0,0,0,0.65);
      "></span>
    </div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12],
  });
}

function FitInitialBounds({
  points,
  resetKey,
}: {
  points: Array<[number, number]>;
  resetKey: string;
}) {
  const map = useMap();
  const lastFittedKey = useRef<string | null>(null);

  useEffect(() => {
    if (points.length === 0) return;
    if (lastFittedKey.current === resetKey) return;
    lastFittedKey.current = resetKey;

    if (points.length === 1) {
      map.setView(points[0], 13, { animate: false });
      return;
    }
    const bounds = L.latLngBounds(points);
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14, animate: false });
  }, [map, points, resetKey]);

  return null;
}

function FocusSelectedDelivery({
  selected,
}: {
  selected: LiveMapDeliveryItem | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (!selected || selected.lat == null || selected.lng == null) return;
    const currentZoom = map.getZoom();
    map.panTo([selected.lat, selected.lng], { animate: true, duration: 0.35 });
    if (currentZoom < 12) {
      map.setZoom(13, { animate: true });
    }
  }, [map, selected]);

  return null;
}

function formatKm(km: number | null): string {
  if (km == null) return 'Distância indisponível';
  return `${km.toFixed(1).replace('.', ',')} km`;
}

function buildCompactDescription(item: LiveMapDeliveryItem): string {
  const parts: string[] = [];
  if (item.description.orderCode) parts.push(`Pedido ${item.description.orderCode}`);
  if (item.description.productNotes) parts.push(item.description.productNotes);
  if (item.description.notes) parts.push(item.description.notes);
  if (item.mapStatus === 'ISSUE' && item.description.failureReason) {
    parts.push(`Pendência: ${formatFailureReason(item.description.failureReason)}`);
  }
  if (parts.length === 0) return item.description.addressText;
  return parts.join(' • ');
}

export function DailyDeliveriesLiveMap({
  base,
  deliveries,
  routes,
  selectedDeliveryId,
  onSelectDelivery,
}: DailyDeliveriesLiveMapProps) {
  const geocodedDeliveries = useMemo(
    () => deliveries.filter((d) => d.lat !== null && d.lng !== null),
    [deliveries]
  );

  const selectedDelivery = useMemo(
    () => deliveries.find((d) => d.id === selectedDeliveryId) ?? null,
    [deliveries, selectedDeliveryId]
  );

  const selectedRoute = useMemo(() => {
    if (!selectedDelivery?.route) return null;
    return routes.find((r) => r.id === selectedDelivery.route?.id) ?? null;
  }, [routes, selectedDelivery]);

  const hasBase = base?.lat != null && base?.lng != null;

  const allPoints = useMemo<Array<[number, number]>>(() => {
    const pts: Array<[number, number]> = [];
    if (hasBase) {
      pts.push([base!.lat!, base!.lng!]);
    }
    for (const item of geocodedDeliveries) {
      pts.push([item.lat!, item.lng!]);
    }
    return pts;
  }, [hasBase, base, geocodedDeliveries]);

  const boundsResetKey = useMemo(
    () => `${geocodedDeliveries.length}:${geocodedDeliveries[0]?.id ?? ''}:${geocodedDeliveries[geocodedDeliveries.length - 1]?.id ?? ''}`,
    [geocodedDeliveries]
  );

  const baseIcon = useMemo(() => createBaseIcon(), []);
  const driverPulseIcon = useMemo(() => createDriverPulseIcon(), []);

  const liveDriverPositions = useMemo(
    () => routes.filter((r) => r.lastLocation !== null),
    [routes]
  );

  const selectedRoutePath = useMemo<Array<[number, number]>>(() => {
    if (!selectedRoute) return [];
    return selectedRoute.pathCoordinates.map((pt) => [pt.lat, pt.lng]);
  }, [selectedRoute]);

  const missingCoordsCount = deliveries.length - geocodedDeliveries.length;

  return (
    <div className="surface-panel overflow-hidden">
      <div className="px-4 py-3 bg-[var(--bg-surface-subtle)] flex flex-wrap items-center justify-between gap-2">
        <MonoLabel dotColor={geocodedDeliveries.length > 0 ? 'green' : 'amber'}>
          {`MAPA ÚNICO DO DIA (${geocodedDeliveries.length}/${deliveries.length} NO MAPA)`}
        </MonoLabel>

        <div className="flex flex-wrap items-center gap-3 font-mono-tech text-[10px] text-[var(--fg-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-full bg-[#22c55e] border border-[#dcfce7]" />
            CONCLUÍDA
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-full bg-[#eab308] border border-[#fef9c3]" />
            PENDENTE
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-full bg-[#ef4444] border border-[#fee2e2]" />
            PENDÊNCIAS
          </span>
          {hasBase && (
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-3.5 h-3.5 rounded-[3px] bg-[#f9f4eb] text-[#0f1112] text-center leading-[14px] font-bold">
                B
              </span>
              BASE
            </span>
          )}
        </div>
      </div>

      {allPoints.length === 0 ? (
        <div className="h-[440px] lg:h-[580px] flex flex-col items-center justify-center p-6 text-center">
          <MonoLabel dotColor="amber">SEM ENTREGAS LOCALIZADAS PARA ESTA DATA</MonoLabel>
          <p className="mt-2 text-sm text-[var(--fg-muted)] max-w-md">
            Nenhuma unidade de entrega geocodificada foi encontrada para o dia selecionado.
          </p>
        </div>
      ) : (
        <div className="h-[460px] lg:h-[580px] w-full relative">
          <MapContainer
            center={allPoints[0] ?? DEFAULT_CENTER}
            zoom={11}
            scrollWheelZoom={true}
            className="h-full w-full"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <FitInitialBounds points={allPoints} resetKey={boundsResetKey} />
            <FocusSelectedDelivery selected={selectedDelivery} />

            {/* Destaca o trajeto da rota quando o gestor clica em uma entrega */}
            {selectedRoutePath.length >= 2 && (
              <Polyline
                positions={selectedRoutePath}
                pathOptions={{
                  color: '#f9f4eb',
                  weight: 2.5,
                  opacity: 0.85,
                  dashArray: '6 6',
                }}
              />
            )}

            {hasBase && (
              <Marker position={[base!.lat!, base!.lng!]} icon={baseIcon}>
                <Popup>
                  <div className="text-xs space-y-1">
                    <p className="font-mono-tech text-[10px] opacity-70">BASE OPERACIONAL</p>
                    <p className="font-semibold">{base?.address ?? 'Ponto de partida'}</p>
                  </div>
                </Popup>
              </Marker>
            )}

            {liveDriverPositions.map((route) => (
              <Marker
                key={`drv-${route.id}`}
                position={[route.lastLocation!.lat, route.lastLocation!.lng]}
                icon={driverPulseIcon}
                zIndexOffset={600}
              >
                <Popup>
                  <div className="text-xs space-y-1">
                    <p className="font-mono-tech text-[10px] opacity-70">MOTORISTA EM CAMPO</p>
                    <p className="font-semibold">{route.driverName}</p>
                    <p className="opacity-80">{route.title}</p>
                  </div>
                </Popup>
              </Marker>
            ))}

            {geocodedDeliveries.map((item) => {
              const isSelected = item.id === selectedDeliveryId;
              const statusInfo = STATUS_PIN_STYLE[item.mapStatus];

              return (
                <Marker
                  key={item.id}
                  position={[item.lat!, item.lng!]}
                  icon={createNumberedDeliveryIcon(item.mapNumber, item.mapStatus, isSelected)}
                  zIndexOffset={isSelected ? 900 : item.mapStatus === 'ISSUE' ? 400 : 100}
                  eventHandlers={{
                    click: () => onSelectDelivery(item.id),
                  }}
                >
                  <Popup>
                    <div className="text-xs space-y-1.5 min-w-[210px] max-w-[260px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tech text-[10px] opacity-75">
                          ENTREGA #{String(item.mapNumber).padStart(2, '0')}
                        </span>
                        <span
                          className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-[3px] font-semibold"
                          style={{ backgroundColor: statusInfo.bg, color: statusInfo.fg }}
                        >
                          {statusInfo.label}
                        </span>
                      </div>
                      <p className="font-bold text-[13px] leading-snug">{item.recipientName}</p>
                      <p className="opacity-85 leading-snug">{buildCompactDescription(item)}</p>
                      <div className="pt-1 border-t border-white/10 space-y-0.5 font-mono-tech text-[10px]">
                        <p>DISTÂNCIA: {formatKm(item.distanceKm)} DA BASE</p>
                        <p>
                          ROTA:{' '}
                          {item.route
                            ? `${item.route.title} (#${item.route.sequenceOrder}/${item.route.totalStops})`
                            : 'Sem rota vinculada'}
                        </p>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>
      )}

      {missingCoordsCount > 0 && (
        <div className="px-4 py-2.5 bg-[#c98a1a]/12 text-xs text-[#e0a236] font-mono-tech">
          AVISO: {missingCoordsCount} unidade(s) sem coordenadas não aparecem no mapa, mas seguem
          visíveis na lista ao lado.
        </div>
      )}
    </div>
  );
}
