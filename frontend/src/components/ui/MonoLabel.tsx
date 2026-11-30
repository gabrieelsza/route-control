interface MonoLabelProps {
  children: string;
  dotColor?: 'red' | 'green' | 'amber' | 'none';
  className?: string;
}

const DOT_MAP = {
  red: 'bg-[#ff0000]',
  green: 'bg-[#2f7d4c]',
  amber: 'bg-[#c98a1a]',
  none: '',
};

export function MonoLabel({ children, dotColor = 'none', className = '' }: MonoLabelProps) {
  return (
    <span
      className={`font-mono-tech inline-flex items-center gap-2 text-[11px] sm:text-[12px] text-[var(--fg-muted)] ${className}`}
    >
      {dotColor !== 'none' && (
        <span
          className={`inline-block w-[5px] h-[5px] rounded-full shrink-0 ${DOT_MAP[dotColor]}`}
          aria-hidden="true"
        />
      )}
      <span>[ {children} ]</span>
    </span>
  );
}
