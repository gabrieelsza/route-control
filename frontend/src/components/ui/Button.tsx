import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'primary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'default' | 'compact';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'default',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const heightClass =
    size === 'compact' ? 'h-[38px] px-4 text-[11px]' : 'h-[50px] px-5 text-[12px]';

  const variantStyles: Record<ButtonVariant, string> = {
    primary:
      'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] hover:opacity-90 shadow-[var(--shadow-card)]',
    outline:
      'bg-[var(--bg-surface-elevated)] text-[var(--fg-primary)] border border-[var(--border-rule)] hover:bg-[var(--border-faint)]',
    ghost:
      'bg-transparent text-[var(--fg-muted)] hover:text-[var(--fg-primary)] hover:bg-[var(--border-faint)]',
    danger:
      'bg-[#ff0000]/10 text-[#ff3b30] border border-[#ff0000]/25 hover:bg-[#ff0000]/18',
  };

  return (
    <button
      className={`font-mono-tech inline-flex items-center justify-center gap-2 rounded-[4px] transition-[opacity,background-color,transform] duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap ${heightClass} ${variantStyles[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
