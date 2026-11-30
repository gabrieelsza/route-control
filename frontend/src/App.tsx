import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './hooks/useAuth';
import { LoginPage } from './pages/LoginPage';

const PlatformWorkspace = lazy(() =>
  import('./pages/admin/TenantsPage').then((mod) => ({ default: mod.TenantsPage }))
);

const OperationsWorkspace = lazy(() =>
  import('./pages/manager/ManagerWorkspace').then((mod) => ({
    default: mod.ManagerWorkspace,
  }))
);

const FieldWorkspace = lazy(() =>
  import('./pages/driver/DriverHomePage').then((mod) => ({
    default: mod.DriverHomePage,
  }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: true,
      retry: 1,
    },
  },
});

function LoadingScreen({ label = 'CARREGANDO...' }: { label?: string }) {
  return (
    <div
      data-theme="dark"
      className="min-h-screen bg-[var(--bg-canvas)] text-[var(--fg-primary)] flex items-center justify-center"
    >
      <span className="font-mono-tech text-xs text-[var(--fg-muted)]">[ {label} ]</span>
    </div>
  );
}

function WorkspaceRouter() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingScreen label="VERIFICANDO SESSÃO..." />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <Suspense fallback={<LoadingScreen />}>
      {user.role === 'SUPER_ADMIN' && (
        <Routes>
          <Route index element={<PlatformWorkspace />} />
          <Route path="*" element={<Navigate to="/app" replace />} />
        </Routes>
      )}
      {user.role === 'MANAGER' && <OperationsWorkspace />}
      {user.role === 'DRIVER' && (
        <Routes>
          <Route index element={<FieldWorkspace />} />
          <Route path="*" element={<Navigate to="/app" replace />} />
        </Routes>
      )}
    </Suspense>
  );
}

function PublicOnlyLogin() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (user) {
    return <Navigate to="/app" replace />;
  }

  return <LoginPage />;
}

function RootRedirect() {
  const { user, isLoading } = useAuth();
  if (isLoading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to="/app" replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<PublicOnlyLogin />} />
      <Route path="/app/*" element={<WorkspaceRouter />} />
      <Route path="*" element={<RootRedirect />} />
    </Routes>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
