import type { InputHTMLAttributes } from 'react';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
}

export function Field({ label, hint, id, className = '', ...rest }: FieldProps) {
  return (
    <div>
      <label
        htmlFor={id}
        className="block font-mono-tech text-[11px] text-[var(--fg-muted)] mb-1.5"
      >
        {label}
      </label>
      <input
        id={id}
        className={`w-full h-[46px] px-3.5 rounded-[4px] border border-[var(--border-rule)] bg-[var(--input-bg)] text-[var(--fg-primary)] text-base sm:text-sm focus:outline-none focus:border-[var(--fg-primary)] disabled:opacity-50 ${className}`}
        {...rest}
      />
      {hint && <p className="mt-1 text-xs text-[var(--fg-muted)]">{hint}</p>}
    </div>
  );
}
