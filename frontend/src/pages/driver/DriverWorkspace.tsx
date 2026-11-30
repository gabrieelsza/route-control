import { Navigate, Route, Routes } from 'react-router-dom';
import { DriverHomePage } from './DriverHomePage';
import { DriverRoutePage } from './DriverRoutePage';

export function DriverWorkspace() {
  return (
    <Routes>
      <Route index element={<DriverHomePage />} />
      <Route path="rotas/:id" element={<DriverRoutePage />} />
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  );
}
