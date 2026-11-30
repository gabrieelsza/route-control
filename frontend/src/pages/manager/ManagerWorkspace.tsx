import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { CompanySettingsPage } from './CompanySettingsPage';
import { DashboardPage } from './DashboardPage';
import { DeliveriesPage } from './DeliveriesPage';
import { DeliveryImportPage } from './DeliveryImportPage';
import { DriversPage } from './DriversPage';
import { RoutesPage } from './RoutesPage';

// TRD §6: carrega Leaflet e @dnd-kit sob demanda apenas nas telas de planejamento de rota
const RouteBuilderPage = lazy(() =>
  import('./RouteBuilderPage').then((m) => ({ default: m.RouteBuilderPage }))
);

function RouteLoadingFallback() {
  return (
    <div
      data-theme="dark"
      className="min-h-screen bg-[var(--bg-canvas)] text-[var(--fg-muted)] flex items-center justify-center font-mono-tech text-xs"
    >
      [ CARREGANDO PLANEJAMENTO DE ROTA... ]
    </div>
  );
}

export function ManagerWorkspace() {
  return (
    <Routes>
      <Route index element={<DashboardPage />} />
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
      <Route path="motoristas" element={<DriversPage />} />
      <Route path="empresa" element={<CompanySettingsPage />} />
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  );
}
