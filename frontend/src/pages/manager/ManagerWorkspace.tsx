import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { LoadingScreen } from '../../components/ui/LoadingScreen';
import { LiveEventsProvider } from '../../hooks/useLiveEvents';
import { CompanySettingsPage } from './CompanySettingsPage';
import { DashboardPage } from './DashboardPage';
import { DeliveriesPage } from './DeliveriesPage';
import { DeliveryImportPage } from './DeliveryImportPage';
import { DriversPage } from './DriversPage';
import { HistoryPage } from './HistoryPage';
import { RoutesPage } from './RoutesPage';

// TRD §6: carrega Leaflet e @dnd-kit sob demanda apenas nas telas com mapa/planejamento
const RouteBuilderPage = lazy(() =>
  import('./RouteBuilderPage').then((m) => ({ default: m.RouteBuilderPage }))
);
const LiveDeliveriesMapPage = lazy(() =>
  import('./LiveDeliveriesMapPage').then((m) => ({ default: m.LiveDeliveriesMapPage }))
);

function RouteLoadingFallback() {
  return (
    <LoadingScreen
      tag="PLANEJAMENTO"
      title="CARREGANDO ROTA"
      description="Preparando o mapa interativo e a sequência editável de paradas."
      showAttempts={false}
    />
  );
}

function LiveMapLoadingFallback() {
  return (
    <LoadingScreen
      tag="ACOMPANHAMENTO EM TEMPO REAL"
      title="CARREGANDO MAPA DO DIA"
      description="Preparando o mapa único com todas as unidades de entrega do dia."
      showAttempts={false}
    />
  );
}

export function ManagerWorkspace() {
  return (
    <LiveEventsProvider>
      <Routes>
        <Route index element={<DashboardPage />} />
        <Route
          path="mapa-entregas"
          element={
            <Suspense fallback={<LiveMapLoadingFallback />}>
              <LiveDeliveriesMapPage />
            </Suspense>
          }
        />
        <Route path="entregas" element={<DeliveriesPage />} />
        <Route path="entregas/importar" element={<DeliveryImportPage />} />
        <Route path="rotas" element={<RoutesPage />} />
        <Route
          path="rotas/nova"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <RouteBuilderPage />
            </Suspense>
          }
        />
        <Route
          path="rotas/:id"
          element={
            <Suspense fallback={<RouteLoadingFallback />}>
              <RouteBuilderPage />
            </Suspense>
          }
        />
        <Route path="historico" element={<HistoryPage />} />
        <Route path="motoristas" element={<DriversPage />} />
        <Route path="empresa" element={<CompanySettingsPage />} />
        <Route path="*" element={<Navigate to="/app" replace />} />
      </Routes>
    </LiveEventsProvider>
  );
}
