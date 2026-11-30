import type { ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../ui/Button';
import { MonoLabel } from '../ui/MonoLabel';

export interface ShellNavItem {
  to: string;
  label: string;
  end?: boolean;
}

interface AppShellProps {
  contextLabel: string;
  sectionTag: string;
  title: string;
  subtitle?: string;
  navItems?: ShellNavItem[];
  actions?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  contextLabel,
  sectionTag,
  title,
  subtitle,
  navItems,
  actions,
  children,
}: AppShellProps) {
  const { user, logout, isLoggingOut } = useAuth();

  return (
    <div
      data-theme="dark"
      className="min-h-screen bg-[var(--bg-canvas)] text-[var(--fg-primary)] flex flex-col"
    >
      {/* Ilha de Navegação Glass (TRD §3.3) */}
      <header className="sticky top-0 z-20 px-4 sm:px-8 pt-4">
        <div className="max-w-6xl mx-auto nav-glass px-4 sm:px-6 min-h-[56px] py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-mono-tech text-[12px] tracking-tight text-[var(--fg-primary)] font-semibold">
              CONTROLEROTAS
            </span>
            <span className="text-[var(--border-rule)]">/</span>
            <MonoLabel dotColor="green" className="truncate">
              {contextLabel}
            </MonoLabel>
          </div>

          {navItems && navItems.length > 0 && (
            <nav aria-label="Navegação principal" className="flex items-center gap-1 order-3 sm:order-2 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--border-rule)]">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `font-mono-tech text-[11px] px-3 py-1.5 rounded-[4px] border transition-colors ${
                      isActive
                        ? 'border-[var(--fg-primary)] text-[var(--fg-primary)] bg-[var(--border-faint)]'
                        : 'border-transparent text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--border-faint)]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          )}

          <div className="flex items-center gap-3 order-2 sm:order-3">
            <span className="hidden md:inline font-mono-tech text-[11px] text-[var(--fg-muted)]">
              {user?.name}
            </span>
            <Button
              variant="outline"
              size="compact"
              onClick={() => void logout()}
              disabled={isLoggingOut}
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 sm:px-8 py-8">
        <div className="max-w-6xl mx-auto">
          <div className="pb-6 ruled-bottom flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <MonoLabel dotColor="red">{sectionTag}</MonoLabel>
              <h1 className="mt-3 text-3xl sm:text-4xl font-bold uppercase leading-[0.95] tracking-[-0.02em]">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-3 text-sm sm:text-base text-[var(--fg-muted)] max-w-2xl leading-[1.4]">
                  {subtitle}
                </p>
              )}
            </div>
            {actions && <div className="shrink-0">{actions}</div>}
          </div>

          <div className="mt-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
