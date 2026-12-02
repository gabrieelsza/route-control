import { Navigate, Route, Routes } from 'react-router-dom';
import { useLiveEvents } from '../../hooks/useLiveEvents';
import { DriverHomePage } from './DriverHomePage';
import { DriverRoutePage } from './DriverRoutePage';

export function DriverWorkspace() {
  useLiveEvents(true);

  return (
    <Routes>
      <Route index element={<DriverHomePage />} />
      <Route path="rotas/:id" element={<DriverRoutePage />} />
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  );
}
