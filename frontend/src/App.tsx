import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { AppErrorBoundary } from './components/ui/AppErrorBoundary';
import { ErrorScreen } from './components/ui/ErrorDisplay';
import { LoadingScreen } from './components/ui/LoadingScreen';
import { useAuth } from './hooks/useAuth';
import { LoginPage } from './pages/LoginPage';
import type { ApiClientError } from './services/apiClient';
import { useConnectionState } from './services/connectionState';
import { createAppQueryClient } from './services/queryClient';

const PlatformWorkspace = lazy(() =>
  import('./pages/admin/TenantsPage').then((mod) => ({ default: mod.TenantsPage }))
);

const OperationsWorkspace = lazy(() =>
  import('./pages/manager/ManagerWorkspace').then((mod) => ({
    default: mod.ManagerWorkspace,
  }))
);

const FieldWorkspace = lazy(() =>
  import('./pages/driver/DriverWorkspace').then((mod) => ({
    default: mod.DriverWorkspace,
  }))
);

const queryClient = createAppQueryClient();

interface SessionErrorGateProps {
  error: ApiClientError | null;
  isFetching: boolean;
  onRetry: () => Promise<void>;
  onResetToLogin: () => Promise<void>;
}

function SessionErrorGate({
  error,
  isFetching,
  onRetry,
  onResetToLogin,
}: SessionErrorGateProps) {
  const navigate = useNavigate();

  const handleGoToLogin = async () => {
    await onResetToLogin();
    navigate('/login', { replace: true });
  };

  if (error?.kind === 'auth') {
    return (
      <ErrorScreen
        error={error}
        variant="auth"
        onRetry={handleGoToLogin}
        retryLabel="Fazer login novamente"
      />
    );
  }

  if (error?.kind === 'forbidden') {
    return (
      <ErrorScreen
        error={error}
        variant="forbidden"
        onRetry={handleGoToLogin}
        retryLabel="Voltar para o Login"
        isRetrying={isFetching}
        secondaryAction={{
          label: 'Verificar acesso novamente',
          onClick: onRetry,
        }}
      />
    );
  }

  return (
    <ErrorScreen
      error={error}
      onRetry={onRetry}
      retryLabel="Tentar novamente"
      isRetrying={isFetching}
      secondaryAction={{
        label: 'Recarregar página',
        onClick: () => window.location.reload(),
      }}
    />
  );
}

function WorkspaceRouter() {
  const {
    user,
    isCheckingSession,
    isFetching,
    isError,
    error,
    retrySession,
    clearSessionForLogin,
  } = useAuth();
  const connection = useConnectionState();

  if (isCheckingSession) {
    return (
      <LoadingScreen
        tag="AUTENTICAÇÃO"
        title="VERIFICANDO SESSÃO"
        description="Validando suas credenciais e preparando seu ambiente operacional."
      />
    );
  }

  if (isError) {
    return (
      <SessionErrorGate
        error={error}
        isFetching={isFetching}
        onRetry={retrySession}
        onResetToLogin={clearSessionForLogin}
      />
    );
  }

  if (connection.status === 'auth_error' && connection.lastError) {
    return (
      <SessionErrorGate
        error={connection.lastError}
        isFetching={isFetching}
        onRetry={retrySession}
        onResetToLogin={clearSessionForLogin}
      />
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <Suspense
      fallback={
        <LoadingScreen
          tag="AMBIENTE"
          title="PREPARANDO PAINEL"
          description="Carregando módulos do seu perfil operacional."
          theme={user.role === 'DRIVER' ? 'cream' : 'dark'}
          showAttempts={false}
        />
      }
    >
      {user.role === 'SUPER_ADMIN' && (
        <Routes>
          <Route index element={<PlatformWorkspace />} />
          <Route path="*" element={<Navigate to="/app" replace />} />
        </Routes>
      )}
      {user.role === 'MANAGER' && <OperationsWorkspace />}
      {user.role === 'DRIVER' && <FieldWorkspace />}
    </Suspense>
  );
}

function PublicOnlyLogin() {
  const {
    user,
    isCheckingSession,
    isFetching,
    isError,
    error,
    retrySession,
    clearSessionForLogin,
  } = useAuth();

  if (isCheckingSession) {
    return <LoadingScreen />;
  }

  if (isError && error && error.kind !== 'auth') {
    return (
      <SessionErrorGate
        error={error}
        isFetching={isFetching}
        onRetry={retrySession}
        onResetToLogin={clearSessionForLogin}
      />
    );
  }

  if (user) {
    return <Navigate to="/app" replace />;
  }

  return <LoginPage />;
}

function RootRedirect() {
  const {
    user,
    isCheckingSession,
    isFetching,
    isError,
    error,
    retrySession,
    clearSessionForLogin,
  } = useAuth();

  if (isCheckingSession) {
    return <LoadingScreen />;
  }

  if (isError) {
    return (
      <SessionErrorGate
        error={error}
        isFetching={isFetching}
        onRetry={retrySession}
        onResetToLogin={clearSessionForLogin}
      />
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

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
    <AppErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </QueryClientProvider>
    </AppErrorBoundary>
  );
}
