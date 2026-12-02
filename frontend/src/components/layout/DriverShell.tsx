import type { ReactNode } from 'react';
import { ArrowLeft, LogOut } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../ui/Button';
import { ConnectionPausedBanner } from '../ui/ErrorDisplay';
import { MonoLabel } from '../ui/MonoLabel';

interface DriverShellProps {
  title: string;
  subtitle?: string;
  backTo?: string;
  backLabel?: string;
  headerRight?: ReactNode;
  children: ReactNode;
}

export function DriverShell({
  title,
  subtitle,
  backTo,
  backLabel = 'Minhas rotas',
  headerRight,
  children,
}: DriverShellProps) {
  const { user, logout, isLoggingOut } = useAuth();

  return (
    <div
      data-theme="cream"
      className="min-h-[100dvh] w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--fg-primary)] flex flex-col"
    >
      <header className="sticky top-0 z-20 bg-[var(--bg-nav)] backdrop-blur-md shadow-[var(--shadow-nav)] px-4 py-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <div className="max-w-lg mx-auto flex flex-nowrap items-center justify-between gap-3">
          <div className="min-w-0">
            <MonoLabel dotColor="green" className="text-[11px]">
              {user?.tenantName ?? 'MOTORISTA'}
            </MonoLabel>
            <p className="text-sm font-bold truncate mt-0.5">{user?.name}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerRight}
            <Button
              variant="outline"
              size="compact"
              onClick={() => void logout()}
              disabled={isLoggingOut}
              aria-label="Sair da conta"
            >
              <LogOut className="w-4 h-4" />
              Sair
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 py-5 pb-10">
        <div className="max-w-lg mx-auto">
          <ConnectionPausedBanner />
          {backTo && (
            <div className="mb-4">
              <Link
                to={backTo}
                className="font-mono-tech text-[12px] inline-flex items-center gap-2 min-h-[38px] px-3.5 rounded-[4px] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] text-[var(--fg-primary)] hover:bg-[var(--bg-surface-subtle)] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                {backLabel}
              </Link>
            </div>
          )}

          <div className="pb-1">
            <h1 className="text-2xl font-bold uppercase leading-[1.05] break-words">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1.5 text-sm text-[var(--fg-muted)] break-words leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>

          <div className="mt-5">{children}</div>
        </div>
      </main>
    </div>
  );
}
