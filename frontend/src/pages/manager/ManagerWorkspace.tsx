import { Navigate, Route, Routes } from 'react-router-dom';
import { CompanySettingsPage } from './CompanySettingsPage';
import { DashboardPage } from './DashboardPage';
import { DeliveriesPage } from './DeliveriesPage';
import { DeliveryImportPage } from './DeliveryImportPage';
import { DriversPage } from './DriversPage';

export function ManagerWorkspace() {
  return (
    <Routes>
      <Route index element={<DashboardPage />} />
      <Route path="entregas" element={<DeliveriesPage />} />
      <Route path="entregas/importar" element={<DeliveryImportPage />} />
      <Route path="motoristas" element={<DriversPage />} />
      <Route path="empresa" element={<CompanySettingsPage />} />
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  );
}
