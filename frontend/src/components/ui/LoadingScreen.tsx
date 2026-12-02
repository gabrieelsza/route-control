import { MAX_CONNECTION_ATTEMPTS, useConnectionState } from '../../services/connectionState';
import { HalftoneBackdrop } from './HalftoneBackdrop';
import { MonoLabel } from './MonoLabel';

interface RouteBeaconProps {
  tone?: 'default' | 'retrying';
  size?: 'lg' | 'sm';
}

function RouteBeacon({ tone = 'default', size = 'lg' }: RouteBeaconProps) {
  const isRetrying = tone === 'retrying';
  const accentColor = isRetrying ? '#c98a1a' : '#e53935';
  const boxClass = size === 'lg' ? 'w-14 h-14 rounded-[10px]' : 'w-10 h-10 rounded-[8px]';
  const svgSize = size === 'lg' ? 38 : 26;
  const dotSize = size === 'lg' ? 'w-2.5 h-2.5' : 'w-2 h-2';

  return (
    <div
      className={`relative ${boxClass} bg-[var(--bg-surface-subtle)] border border-[var(--border-rule)] inline-flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      {/* Pulso radial no compositor (transform + opacity) */}
      <span
        className="route-pulse absolute w-6 h-6 rounded-full"
        style={{ backgroundColor: `${accentColor}33` }}
      />

      {/* Anel orbital técnico */}
      <svg
        width={svgSize}
        height={svgSize}
        viewBox="0 0 40 40"
        fill="none"
        className="route-orbit"
      >
        <circle
          cx="20"
          cy="20"
          r="16"
          stroke="currentColor"
          strokeOpacity="0.16"
          strokeWidth="2"
        />
        <path
          d="M20 4 A16 16 0 0 1 36 20"
          stroke={accentColor}
          strokeWidth="2.25"
          strokeLinecap="round"
        />
        <path
          d="M20 36 A16 16 0 0 1 7.6 29.8"
          stroke="currentColor"
          strokeOpacity="0.5"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>

      {/* Ponto central de sinal */}
      <span
        className={`absolute ${dotSize} rounded-full`}
        style={{ backgroundColor: accentColor }}
      />
    </div>
  );
}

export interface LoadingScreenProps {
  title?: string;
  description?: string;
  tag?: string;
  theme?: 'dark' | 'cream';
  showAttempts?: boolean;
}

export function LoadingScreen({
  title = 'INICIANDO PLATAFORMA',
  description = 'Estabelecendo conexão segura com os serviços operacionais.',
  tag = 'INICIALIZAÇÃO',
  theme = 'dark',
  showAttempts = true,
}: LoadingScreenProps) {
  const connection = useConnectionState();
  const isRetrying = showAttempts && connection.status === 'connecting' && connection.attempt > 1;
  const currentAttempt = Math.max(1, connection.attempt);
  const maxAttempts = connection.maxAttempts || MAX_CONNECTION_ATTEMPTS;

  const activeTag = isRetrying ? 'RECONECTANDO' : tag;
  const activeTitle = isRetrying ? 'RECONECTANDO AO SERVIDOR' : title;
  const activeDescription = isRetrying
    ? `O serviço demorou para responder. Realizando tentativa ${currentAttempt} de ${maxAttempts} antes de pausar.`
    : description;

  return (
    <div
      data-theme={theme}
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="relative min-h-[100dvh] w-full bg-[var(--bg-canvas)] text-[var(--fg-primary)] flex items-center justify-center px-4 py-10 overflow-hidden"
    >
      {theme === 'dark' && <HalftoneBackdrop />}

      {/* Halo arquitetural sutil atrás do card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[420px] h-[420px] rounded-full opacity-25 blur-3xl"
        style={{
          background: isRetrying
            ? 'radial-gradient(circle, rgba(201,138,26,0.28) 0%, transparent 68%)'
            : 'radial-gradient(circle, rgba(229,57,53,0.22) 0%, transparent 68%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md surface-modal surface-enter p-7 sm:p-8 space-y-6">
        {/* Cabeçalho de marca + estado */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className="w-6 h-6 rounded-[4px] bg-[var(--bg-surface-subtle)] inline-flex items-center justify-center shrink-0"
            >
              <span
                className={`w-[6px] h-[6px] rounded-full ${
                  isRetrying ? 'bg-[#c98a1a]' : 'bg-[#e53935]'
                }`}
              />
            </span>
            <span className="font-mono-tech text-[11px] font-semibold tracking-[-0.02em] text-[var(--fg-primary)] truncate">
              CONTROLEROTAS
            </span>
          </div>

          <MonoLabel dotColor={isRetrying ? 'amber' : 'red'}>{activeTag}</MonoLabel>
        </div>

        {/* Emblema animado + contexto principal */}
        <div className="flex items-start gap-4">
          <RouteBeacon tone={isRetrying ? 'retrying' : 'default'} size="lg" />

          <div className="min-w-0 flex-1 space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-bold uppercase leading-[1.05] tracking-[-0.02em]">
              {activeTitle}
            </h1>
            <p className="text-sm text-[var(--fg-muted)] leading-[1.5]">
              {activeDescription}
            </p>
          </div>
        </div>

        {/* Trilha de progresso no compositor + indicador de tentativas */}
        <div className="surface-inset p-4 space-y-3">
          <div className="relative w-full h-[4px] rounded-full bg-[var(--border-subtle)] overflow-hidden">
            <div
              className={`progress-sweep absolute inset-y-0 left-0 w-2/5 rounded-full ${
                isRetrying ? 'bg-[#c98a1a]' : 'bg-[var(--fg-primary)]'
              }`}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="font-mono-tech text-[11px] text-[var(--fg-muted)] tabular-nums">
              {isRetrying
                ? `TENTATIVA ${currentAttempt} DE ${maxAttempts}`
                : 'SINCRONIZANDO SERVIÇOS...'}
            </span>

            {showAttempts && (
              <div
                className="flex items-center gap-1.5"
                aria-label={`Tentativa ${currentAttempt} de ${maxAttempts}`}
              >
                {Array.from({ length: maxAttempts }, (_, index) => {
                  const stepNumber = index + 1;
                  const isCurrent = stepNumber === currentAttempt;
                  const isPast = stepNumber < currentAttempt;
                  return (
                    <span
                      key={stepNumber}
                      className={`h-1.5 w-5 rounded-[2px] transition-colors duration-200 ${
                        isCurrent
                          ? isRetrying
                            ? 'bg-[#c98a1a]'
                            : 'bg-[var(--fg-primary)]'
                          : isPast
                            ? 'bg-[#e53935]/70'
                            : 'bg-[var(--border-rule)]'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export interface LoadingStateProps {
  label?: string;
  description?: string;
  compact?: boolean;
}

export function LoadingState({
  label = 'CARREGANDO DADOS...',
  description = 'Buscando informações atualizadas no servidor.',
  compact = false,
}: LoadingStateProps) {
  const connection = useConnectionState();
  const isRetrying = connection.status === 'connecting' && connection.attempt > 1;
  const maxAttempts = connection.maxAttempts || MAX_CONNECTION_ATTEMPTS;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`surface-panel surface-enter ${compact ? 'p-4' : 'p-6 sm:p-7'} space-y-4`}
    >
      <div className="flex items-center gap-3.5">
        <RouteBeacon tone={isRetrying ? 'retrying' : 'default'} size="sm" />
        <div className="min-w-0 flex-1">
          <MonoLabel dotColor={isRetrying ? 'amber' : 'none'}>
            {isRetrying
              ? `RECONECTANDO • TENTATIVA ${connection.attempt} DE ${maxAttempts}`
              : label}
          </MonoLabel>
          {!compact && (
            <p className="mt-1 text-sm text-[var(--fg-muted)]">
              {isRetrying
                ? 'O serviço demorou para responder. Realizando nova tentativa automática...'
                : description}
            </p>
          )}
        </div>
      </div>

      <div className="relative w-full h-[3px] rounded-full bg-[var(--bg-surface-subtle)] overflow-hidden">
        <div
          className={`progress-sweep absolute inset-y-0 left-0 w-1/3 rounded-full ${
            isRetrying ? 'bg-[#c98a1a]' : 'bg-[var(--fg-primary)]/80'
          }`}
        />
      </div>
    </div>
  );
}
