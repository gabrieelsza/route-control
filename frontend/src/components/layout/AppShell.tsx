import type { ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../ui/Button';
import { ConnectionPausedBanner } from '../ui/ErrorDisplay';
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
      className="min-h-[100dvh] w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--fg-primary)] flex flex-col"
    >
      {/* Barra de Navegação estática de linha única — nunca quebra independente da quantidade de links */}
      <header className="sticky top-0 z-30 px-4 sm:px-8 pt-4">
        <div className="max-w-6xl mx-auto nav-glass px-3.5 sm:px-4 h-[56px] flex flex-nowrap items-center justify-between gap-3 overflow-hidden">
          <div className="flex items-center gap-2.5 shrink-0">
            <span
              aria-hidden="true"
              className="w-6 h-6 rounded-[4px] bg-[var(--bg-surface-subtle)] inline-flex items-center justify-center shrink-0"
            >
              <span className="w-[6px] h-[6px] rounded-full bg-[#ff0000]" />
            </span>
            <span className="font-mono-tech text-[12px] tracking-[-0.02em] text-[var(--fg-primary)] font-semibold whitespace-nowrap">
              CONTROLEROTAS
            </span>
          </div>

          {navItems && navItems.length > 0 && (
            <nav
              aria-label="Navegação principal"
              className="flex-1 min-w-0 flex items-center flex-nowrap gap-1 overflow-x-auto no-scrollbar px-1"
            >
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `font-mono-tech text-[11px] h-[34px] px-3 rounded-[4px] inline-flex items-center transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] font-semibold'
                        : 'text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--border-faint)]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          )}

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden lg:inline font-mono-tech text-[11px] text-[var(--fg-muted)] max-w-[140px] truncate">
              {user?.name}
            </span>
            <Button
              variant="ghost"
              size="compact"
              onClick={() => void logout()}
              disabled={isLoggingOut}
              className="h-[34px] px-3 bg-[var(--bg-surface-subtle)] hover:bg-[var(--border-faint)] text-[var(--fg-primary)]"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 sm:px-8 py-8">
        <div className="max-w-6xl mx-auto">
          <ConnectionPausedBanner />
          <div className="pb-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
            <div className="min-w-[260px] flex-1">
              <MonoLabel dotColor="red">{sectionTag}</MonoLabel>
              <h1 className="mt-2.5 text-3xl sm:text-4xl font-bold uppercase leading-[0.98] tracking-[-0.025em] break-words">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-2.5 text-sm sm:text-[15px] text-[var(--fg-muted)] max-w-2xl leading-[1.5]">
                  {subtitle}
                </p>
              )}
            </div>
            {actions && <div className="max-w-full">{actions}</div>}
          </div>

          <div className="mt-7">{children}</div>
        </div>
      </main>
    </div>
  );
}
