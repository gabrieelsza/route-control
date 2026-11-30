import type { ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../ui/Button';
import { MonoLabel } from '../ui/MonoLabel';

interface DriverShellProps {
  title: string;
  children: ReactNode;
}

export function DriverShell({ title, children }: DriverShellProps) {
  const { user, logout, isLoggingOut } = useAuth();

  return (
    <div
      data-theme="cream"
      className="min-h-screen bg-[var(--bg-canvas)] text-[var(--fg-primary)] flex flex-col"
    >
      <header className="sticky top-0 z-20 bg-[var(--bg-canvas)] ruled-bottom px-4 py-3">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0">
            <MonoLabel dotColor="green" className="text-[12px]">
              {user?.tenantName ?? 'MOTORISTA'}
            </MonoLabel>
            <p className="text-sm font-bold truncate mt-0.5">{user?.name}</p>
          </div>

          <Button
            variant="outline"
            size="compact"
            onClick={() => void logout()}
            disabled={isLoggingOut}
          >
            <LogOut className="w-4 h-4" />
            Sair
          </Button>
        </div>
      </header>

      <main className="flex-1 px-4 py-5">
        <div className="max-w-lg mx-auto">
          <h1 className="text-2xl font-bold uppercase leading-[0.95] pb-4 ruled-bottom">
            {title}
          </h1>
          <div className="mt-4">{children}</div>
        </div>
      </main>
    </div>
  );
}
