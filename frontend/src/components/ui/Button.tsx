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
  const heightClass = size === 'compact' ? 'h-[38px] px-4 text-[11px]' : 'h-[50px] px-5 text-[12px]';

  const variantStyles: Record<ButtonVariant, string> = {
    primary:
      'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)] border border-transparent hover:opacity-90',
    outline:
      'bg-transparent text-[var(--fg-primary)] border border-[var(--border-rule)] hover:bg-[var(--border-faint)]',
    ghost:
      'bg-transparent text-[var(--fg-muted)] border border-transparent hover:text-[var(--fg-primary)] hover:bg-[var(--border-faint)]',
    danger:
      'bg-transparent text-[#ff0000] border border-[#ff0000]/40 hover:bg-[#ff0000]/10',
  };

  return (
    <button
      className={`font-mono-tech inline-flex items-center justify-center gap-2 rounded-[4px] transition-opacity cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${heightClass} ${variantStyles[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
