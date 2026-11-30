import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { MonoLabel } from './MonoLabel';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  tag?: string;
  children: ReactNode;
}

export function Modal({ open, onClose, title, tag, children }: ModalProps) {
  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 py-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg ruled-box bg-[var(--bg-canvas)] text-[var(--fg-primary)] p-6 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 ruled-bottom">
          <div>
            {tag && <MonoLabel>{tag}</MonoLabel>}
            <h2 className="mt-1.5 text-xl font-bold uppercase tracking-[-0.02em] leading-tight">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="h-[34px] w-[34px] rounded-[4px] border border-[var(--border-rule)] inline-flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--border-faint)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}
