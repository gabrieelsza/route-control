interface StatusBadgeProps {
  status: string;
}

const STATUS_CONFIG: Record<string, { label: string; dot: string; tone: string }> = {
  ACTIVE: { label: 'ATIVO', dot: 'bg-[#2f7d4c]', tone: 'bg-[#2f7d4c]/12 text-[var(--fg-primary)]' },
  ACTIVE_COMPANY: {
    label: 'ATIVA',
    dot: 'bg-[#2f7d4c]',
    tone: 'bg-[#2f7d4c]/12 text-[var(--fg-primary)]',
  },
  INACTIVE: {
    label: 'INATIVO',
    dot: 'bg-[#ff0000]',
    tone: 'bg-[#ff0000]/12 text-[var(--fg-primary)]',
  },
  SUSPENDED: {
    label: 'SUSPENSA',
    dot: 'bg-[#ff0000]',
    tone: 'bg-[#ff0000]/12 text-[var(--fg-primary)]',
  },
  DRAFT: {
    label: 'RASCUNHO',
    dot: 'bg-[var(--fg-muted)]',
    tone: 'bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)]',
  },
  PUBLISHED: {
    label: 'LIBERADA',
    dot: 'bg-[#c98a1a]',
    tone: 'bg-[#c98a1a]/14 text-[var(--fg-primary)]',
  },
  IN_PROGRESS: {
    label: 'EM ANDAMENTO',
    dot: 'bg-[#ff0000]',
    tone: 'bg-[#ff0000]/12 text-[var(--fg-primary)]',
  },
  PENDING: {
    label: 'PENDENTE',
    dot: 'bg-[#c98a1a]',
    tone: 'bg-[#c98a1a]/14 text-[var(--fg-primary)]',
  },
  IN_ROUTE: {
    label: 'EM ROTA',
    dot: 'bg-[#c98a1a]',
    tone: 'bg-[#c98a1a]/14 text-[var(--fg-primary)]',
  },
  COMPLETED: {
    label: 'CONCLUÍDA',
    dot: 'bg-[#2f7d4c]',
    tone: 'bg-[#2f7d4c]/14 text-[var(--fg-primary)]',
  },
  FAILED: {
    label: 'NÃO REALIZADA',
    dot: 'bg-[#ff0000]',
    tone: 'bg-[#ff0000]/12 text-[var(--fg-primary)]',
  },
  CANCELLED: {
    label: 'CANCELADA',
    dot: 'bg-[var(--fg-muted)]',
    tone: 'bg-[var(--bg-surface-subtle)] text-[var(--fg-muted)]',
  },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const cfg = STATUS_CONFIG[status] ?? {
    label: status,
    dot: 'bg-[var(--fg-muted)]',
    tone: 'bg-[var(--bg-surface-subtle)] text-[var(--fg-primary)]',
  };

  return (
    <span
      className={`font-mono-tech inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] text-[11px] shrink-0 ${cfg.tone}`}
    >
      <span className={`w-[5px] h-[5px] rounded-full ${cfg.dot}`} aria-hidden="true" />
      {cfg.label}
    </span>
  );
}
