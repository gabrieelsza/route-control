import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Clock,
  Lock,
  LogIn,
  RefreshCw,
  SearchX,
  ServerCrash,
  ShieldAlert,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { classifyApiError, type ApiClientError } from '../../services/apiClient';
import {
  MAX_CONNECTION_ATTEMPTS,
  clearConnectionState,
  resetConnectionState,
  useConnectionState,
} from '../../services/connectionState';
import { retryActiveQueries } from '../../services/queryClient';
import { Button } from './Button';
import { HalftoneBackdrop } from './HalftoneBackdrop';
import { MonoLabel } from './MonoLabel';

export type ErrorVariant =
  | 'connection'
  | 'timeout'
  | 'auth'
  | 'forbidden'
  | 'server'
  | 'not_found'
  | 'unexpected';

interface ErrorPresentation {
  variant: ErrorVariant;
  tag: string;
  title: string;
  description: string;
  code: string;
  accent: 'red' | 'amber';
  Icon: LucideIcon;
  showsPausedNotice: boolean;
}

export function resolveErrorPresentation(
  error?: unknown,
  variantOverride?: ErrorVariant
): ErrorPresentation {
  const classified: ApiClientError | null = error ? classifyApiError(error) : null;

  const variant: ErrorVariant =
    variantOverride ??
    (classified
      ? classified.kind === 'network'
        ? 'connection'
        : classified.kind === 'timeout'
          ? 'timeout'
          : classified.kind === 'auth'
            ? 'auth'
            : classified.kind === 'forbidden'
              ? 'forbidden'
              : classified.kind === 'not_found'
                ? 'not_found'
                : classified.kind === 'server'
                  ? 'server'
                  : 'unexpected'
      : 'connection');

  switch (variant) {
    case 'connection':
      return {
        variant,
        tag: 'FALHA DE CONEXÃO',
        title: 'NÃO FOI POSSÍVEL CONECTAR',
        description:
          'O serviço não respondeu após as tentativas automáticas. Pausamos novas requisições para evitar sobrecarga — tente novamente quando o servidor estiver acessível.',
        code: classified?.code ?? 'NETWORK_ERROR',
        accent: 'amber',
        Icon: WifiOff,
        showsPausedNotice: true,
      };
    case 'timeout':
      return {
        variant,
        tag: 'TEMPO ESGOTADO',
        title: 'SERVIDOR DEMOROU A RESPONDER',
        description:
          'A conexão expirou durante a tentativa de acesso. Pausamos novas requisições automáticas para que você decida quando tentar novamente.',
        code: classified?.code ?? 'REQUEST_TIMEOUT',
        accent: 'amber',
        Icon: Clock,
        showsPausedNotice: true,
      };
    case 'auth':
      return {
        variant,
        tag: 'AUTENTICAÇÃO NECESSÁRIA',
        title: 'SUA SESSÃO EXPIROU',
        description:
          classified?.message ||
          'Por segurança, sua autenticação precisa ser renovada para continuar utilizando a plataforma.',
        code: classified?.code ?? 'UNAUTHORIZED',
        accent: 'red',
        Icon: ShieldAlert,
        showsPausedNotice: true,
      };
    case 'forbidden':
      return {
        variant,
        tag: 'ACESSO BLOQUEADO',
        title: 'ACESSO TEMPORARIAMENTE RESTRITO',
        description:
          classified?.message ||
          'Você não possui permissão ativa para acessar este recurso no momento.',
        code: classified?.code ?? 'FORBIDDEN',
        accent: 'red',
        Icon: Lock,
        showsPausedNotice: true,
      };
    case 'server':
      return {
        variant,
        tag: 'SERVIÇO INDISPONÍVEL',
        title: 'INSTABILIDADE NO SERVIDOR',
        description:
          'O servidor encontrou uma falha temporária ao processar a solicitação. As requisições automáticas foram pausadas.',
        code: classified?.code ?? (classified?.status ? `HTTP_${classified.status}` : 'SERVER_ERROR'),
        accent: 'red',
        Icon: ServerCrash,
        showsPausedNotice: true,
      };
    case 'not_found':
      return {
        variant,
        tag: 'REGISTRO INDISPONÍVEL',
        title: 'RECURSO NÃO ENCONTRADO',
        description:
          classified?.message ||
          'O item solicitado não foi localizado ou não está mais disponível nesta empresa.',
        code: classified?.code ?? 'NOT_FOUND',
        accent: 'amber',
        Icon: SearchX,
        showsPausedNotice: false,
      };
    case 'unexpected':
    default:
      return {
        variant: 'unexpected',
        tag: 'ERRO INESPERADO',
        title: 'ALGO SAIU DO ESPERADO',
        description:
          classified?.message ||
          'Ocorreu uma falha inesperada na interface. Recarregue a tela ou tente novamente.',
        code: classified?.code ?? 'UNEXPECTED_ERROR',
        accent: 'red',
        Icon: AlertTriangle,
        showsPausedNotice: false,
      };
  }
}

export interface ErrorScreenProps {
  error?: unknown;
  variant?: ErrorVariant;
  title?: string;
  description?: string;
  theme?: 'dark' | 'cream';
  attemptsCount?: number;
  onRetry?: () => void | Promise<void>;
  retryLabel?: string;
  isRetrying?: boolean;
  secondaryAction?: {
    label: string;
    onClick: () => void | Promise<void>;
  };
}

export function ErrorScreen({
  error,
  variant,
  title,
  description,
  theme = 'dark',
  attemptsCount,
  onRetry,
  retryLabel = 'Tentar novamente',
  isRetrying = false,
  secondaryAction,
}: ErrorScreenProps) {
  const connection = useConnectionState();
  const presentation = resolveErrorPresentation(error, variant);
  const { Icon } = presentation;
  const resolvedTitle = title ?? presentation.title;
  const resolvedDescription = description ?? presentation.description;
  const showAttempts =
    presentation.variant === 'connection' ||
    presentation.variant === 'timeout' ||
    presentation.variant === 'server';
  const totalAttempts = attemptsCount ?? connection.maxAttempts ?? MAX_CONNECTION_ATTEMPTS;

  const badgeTone =
    presentation.accent === 'amber'
      ? 'bg-[#c98a1a]/14 text-[#e0a236] border-[#c98a1a]/25'
      : 'bg-[#e53935]/14 text-[#ff5252] border-[#e53935]/25';

  return (
    <div
      data-theme={theme}
      role="alert"
      className="relative min-h-[100dvh] w-full bg-[var(--bg-canvas)] text-[var(--fg-primary)] flex items-center justify-center px-4 py-10 overflow-hidden"
    >
      {theme === 'dark' && <HalftoneBackdrop />}

      <div className="relative z-10 w-full max-w-md surface-modal surface-enter p-7 sm:p-8 space-y-6">
        {/* Cabeçalho de marca + categoria do erro */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className="w-6 h-6 rounded-[4px] bg-[var(--bg-surface-subtle)] inline-flex items-center justify-center shrink-0"
            >
              <span
                className={`w-[6px] h-[6px] rounded-full ${
                  presentation.accent === 'amber' ? 'bg-[#c98a1a]' : 'bg-[#e53935]'
                }`}
              />
            </span>
            <span className="font-mono-tech text-[11px] font-semibold tracking-[-0.02em] text-[var(--fg-primary)] truncate">
              CONTROLEROTAS
            </span>
          </div>

          <MonoLabel dotColor={presentation.accent}>{presentation.tag}</MonoLabel>
        </div>

        {/* Ícone semântico + título e descrição */}
        <div className="flex items-start gap-4">
          <div
            className={`w-14 h-14 rounded-[10px] border inline-flex items-center justify-center shrink-0 ${badgeTone}`}
            aria-hidden="true"
          >
            <Icon className="w-6 h-6" />
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-bold uppercase leading-[1.05] tracking-[-0.02em]">
              {resolvedTitle}
            </h1>
            <p className="text-sm text-[var(--fg-muted)] leading-[1.55]">
              {resolvedDescription}
            </p>
          </div>
        </div>

        {/* Metadados técnicos + confirmação de pausa */}
        <div className="surface-inset p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[11px] text-[var(--fg-muted)] tabular-nums">
            <span>CÓDIGO: {presentation.code}</span>
            {showAttempts && <span>{totalAttempts} TENTATIVAS REALIZADAS</span>}
          </div>

          {presentation.showsPausedNotice && (
            <p className="font-mono-tech text-[10px] text-[var(--fg-muted)] flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  presentation.accent === 'amber' ? 'bg-[#c98a1a]' : 'bg-[#e53935]'
                }`}
              />
              REQUISIÇÕES AUTOMÁTICAS PAUSADAS ATÉ NOVA SOLICITAÇÃO
            </p>
          )}
        </div>

        {/* Ações explícitas do usuário */}
        <div className="space-y-2.5 pt-1">
          {onRetry && (
            <Button
              type="button"
              className="w-full"
              disabled={isRetrying}
              onClick={() => void onRetry()}
            >
              <RefreshCw className={`w-4 h-4 ${isRetrying ? 'animate-spin' : ''}`} />
              {isRetrying ? 'Tentando reconectar...' : retryLabel}
            </Button>
          )}

          {secondaryAction && (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={isRetrying}
              onClick={() => void secondaryAction.onClick()}
            >
              {secondaryAction.label}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export interface ErrorStateProps {
  error?: unknown;
  variant?: ErrorVariant;
  title?: string;
  description?: string;
  onRetry?: () => void | Promise<unknown>;
  retryLabel?: string;
  isRetrying?: boolean;
  secondaryAction?: ReactNode;
  compact?: boolean;
}

export function ErrorState({
  error,
  variant,
  title,
  description,
  onRetry,
  retryLabel = 'Tentar novamente',
  isRetrying = false,
  secondaryAction,
  compact = false,
}: ErrorStateProps) {
  const presentation = resolveErrorPresentation(error, variant);
  const { Icon } = presentation;
  const resolvedTitle = title ?? presentation.title;
  const resolvedDescription = description ?? presentation.description;

  const badgeTone =
    presentation.accent === 'amber'
      ? 'bg-[#c98a1a]/14 text-[#c98a1a] border-[#c98a1a]/25'
      : 'bg-[#e53935]/14 text-[#e53935] border-[#e53935]/25';

  const handleRetry = () => {
    if (!onRetry) return;
    resetConnectionState();
    void onRetry();
  };

  return (
    <div
      role="alert"
      className={`surface-panel surface-enter ${compact ? 'p-4' : 'p-5 sm:p-6'} space-y-4`}
    >
      <div className="flex items-start gap-3.5">
        <div
          className={`w-11 h-11 rounded-[8px] border inline-flex items-center justify-center shrink-0 ${badgeTone}`}
          aria-hidden="true"
        >
          <Icon className="w-5 h-5" />
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <MonoLabel dotColor={presentation.accent}>{presentation.tag}</MonoLabel>
          <h2 className="text-base sm:text-lg font-bold uppercase tracking-[-0.02em]">
            {resolvedTitle}
          </h2>
          <p className="text-sm text-[var(--fg-muted)] leading-relaxed">{resolvedDescription}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <span className="font-mono-tech text-[10px] text-[var(--fg-muted)] surface-pill">
          CÓDIGO: {presentation.code}
          {presentation.showsPausedNotice ? ' • REQUISIÇÕES PAUSADAS' : ''}
        </span>

        <div className="flex flex-wrap items-center gap-2">
          {secondaryAction}
          {onRetry && (
            <Button
              type="button"
              variant="primary"
              size="compact"
              disabled={isRetrying}
              onClick={handleRetry}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin' : ''}`} />
              {isRetrying ? 'Reconectando...' : retryLabel}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function ConnectionPausedBanner() {
  const connection = useConnectionState();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  if (!connection.paused) {
    return null;
  }

  const isAuthIssue = connection.status === 'auth_error';
  const accentClasses = isAuthIssue
    ? 'bg-[#e53935]/12 border-[#e53935]/30'
    : 'bg-[#c98a1a]/12 border-[#c98a1a]/30';

  const handleReconnect = () => {
    void retryActiveQueries(queryClient);
  };

  const handleGoToLogin = () => {
    clearConnectionState();
    queryClient.clear();
    navigate('/login', { replace: true });
  };

  return (
    <div
      role="alert"
      className={`mb-6 rounded-[8px] border p-4 shadow-[var(--shadow-card)] surface-enter flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${accentClasses}`}
    >
      <div className="flex items-start gap-3 min-w-0">
        {isAuthIssue ? (
          <ShieldAlert className="w-4 h-4 text-[#e53935] shrink-0 mt-0.5" />
        ) : (
          <WifiOff className="w-4 h-4 text-[#c98a1a] shrink-0 mt-0.5" />
        )}
        <div className="min-w-0">
          <p className="font-mono-tech text-[11px] text-[var(--fg-primary)]">
            {isAuthIssue
              ? 'AUTENTICAÇÃO INTERROMPIDA • REQUISIÇÕES PAUSADAS'
              : 'CONEXÃO COM A API PAUSADA'}
          </p>
          <p className="mt-0.5 text-xs sm:text-sm text-[var(--fg-muted)]">
            {isAuthIssue
              ? connection.lastError?.message ||
                'Sua sessão expirou ou foi revogada. Faça login novamente para continuar.'
              : `Não foi possível conectar após ${connection.maxAttempts} tentativas. Novas requisições automáticas foram interrompidas.`}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isAuthIssue ? (
          <Button type="button" size="compact" onClick={handleGoToLogin}>
            <LogIn className="w-3.5 h-3.5" />
            Ir para o Login
          </Button>
        ) : (
          <Button type="button" size="compact" onClick={handleReconnect}>
            <RefreshCw className="w-3.5 h-3.5" />
            Reconectar
          </Button>
        )}
      </div>
    </div>
  );
}
