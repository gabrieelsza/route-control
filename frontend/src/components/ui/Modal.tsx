import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useModalIsolation } from '../../hooks/useModalIsolation';
import { MonoLabel } from './MonoLabel';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  tag?: string;
  size?: 'default' | 'wide';
  theme?: 'dark' | 'cream';
  closeDisabled?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  tag,
  size = 'default',
  theme = 'dark',
  closeDisabled = false,
  footer,
  children,
}: ModalProps) {
  const portalHostRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const [isScrolled, setIsScrolled] = useState(false);

  useModalIsolation(open, dialogRef, portalHostRef);

  const handleScroll = useCallback(() => {
    const el = scrollBodyRef.current;
    if (!el) return;
    const nextScrolled = el.scrollTop > 4;
    setIsScrolled((prev) => (prev === nextScrolled ? prev : nextScrolled));
  }, []);

  useEffect(() => {
    if (!open) {
      setIsScrolled(false);
    }
  }, [open]);

  if (!open) return null;

  const modalContent = (
    <div
      ref={portalHostRef}
      data-modal-portal="true"
      data-theme={theme}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-[3px] p-4 sm:p-6 overflow-hidden overscroll-none modal-backdrop-enter"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`w-full ${
          size === 'wide' ? 'max-w-5xl' : 'max-w-lg'
        } max-h-[90dvh] flex flex-col overflow-hidden surface-modal text-[var(--fg-primary)] focus:outline-none modal-dialog-enter`}
      >
        <div
          className={`shrink-0 flex items-start justify-between gap-4 px-5 pt-5 pb-3.5 sm:px-6 sm:pt-6 sm:pb-4 border-b transition-colors duration-150 ${
            isScrolled ? 'border-[var(--border-rule)]' : 'border-transparent'
          }`}
        >
          <div className="min-w-0">
            {tag && <MonoLabel>{tag}</MonoLabel>}
            <h2 className="mt-1 text-xl font-bold uppercase tracking-[-0.02em] leading-tight break-words">
              {title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={closeDisabled}
            aria-label="Fechar janela"
            title="Fechar"
            className="h-[34px] px-2.5 rounded-[4px] bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] inline-flex items-center justify-center gap-1.5 font-mono-tech text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--border-faint)] active:scale-[0.97] transition-[color,background-color,transform] duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Fechar</span>
          </button>
        </div>

        <div
          ref={scrollBodyRef}
          onScroll={handleScroll}
          data-modal-scroll-body="true"
          className="flex-1 min-h-0 overflow-y-auto modal-scroll px-5 pb-5 pt-2 sm:px-6 sm:pb-6"
        >
          {children}
        </div>

        {footer && (
          <div className="shrink-0 px-5 py-3.5 sm:px-6 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
