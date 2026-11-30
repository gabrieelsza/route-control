import type { ReactNode } from 'react';
import { ArrowLeft, LogOut } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../ui/Button';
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
      className="min-h-screen w-full overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--fg-primary)] flex flex-col"
    >
      <header className="sticky top-0 z-20 bg-[var(--bg-canvas)] ruled-bottom px-4 py-3">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <MonoLabel dotColor="green" className="text-[12px]">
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
          {backTo && (
            <div className="mb-3">
              <Link
                to={backTo}
                className="font-mono-tech text-[12px] inline-flex items-center gap-2 min-h-[38px] px-3 rounded-[4px] border border-[var(--border-rule)] text-[var(--fg-primary)] hover:bg-[var(--border-faint)]"
              >
                <ArrowLeft className="w-4 h-4" />
                {backLabel}
              </Link>
            </div>
          )}

          <div className="pb-4 ruled-bottom">
            <h1 className="text-2xl font-bold uppercase leading-[0.98] break-words">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1.5 text-sm text-[var(--fg-muted)] break-words">{subtitle}</p>
            )}
          </div>

          <div className="mt-4">{children}</div>
        </div>
      </main>
    </div>
  );
}
