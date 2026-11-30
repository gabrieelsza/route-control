interface StatusBadgeProps {
  status: string;
}

const STATUS_CONFIG: Record<string, { label: string; dot: string }> = {
  ACTIVE: { label: 'ATIVO', dot: 'bg-[#2f7d4c]' },
  ACTIVE_COMPANY: { label: 'ATIVA', dot: 'bg-[#2f7d4c]' },
  INACTIVE: { label: 'INATIVO', dot: 'bg-[#ff0000]' },
  SUSPENDED: { label: 'SUSPENSA', dot: 'bg-[#ff0000]' },
  DRAFT: { label: 'RASCUNHO', dot: 'bg-[var(--fg-muted)]' },
  PUBLISHED: { label: 'LIBERADA', dot: 'bg-[#c98a1a]' },
  IN_PROGRESS: { label: 'EM ANDAMENTO', dot: 'bg-[#ff0000]' },
  PENDING: { label: 'PENDENTE', dot: 'bg-[#c98a1a]' },
  IN_ROUTE: { label: 'EM ROTA', dot: 'bg-[#c98a1a]' },
  COMPLETED: { label: 'CONCLUÍDA', dot: 'bg-[#2f7d4c]' },
  FAILED: { label: 'NÃO REALIZADA', dot: 'bg-[#ff0000]' },
  CANCELLED: { label: 'CANCELADA', dot: 'bg-[var(--fg-muted)]' },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const cfg = STATUS_CONFIG[status] ?? { label: status, dot: 'bg-[var(--fg-muted)]' };

  return (
    <span className="font-mono-tech inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] border border-[var(--border-rule)] text-[11px] text-[var(--fg-primary)]">
      <span className={`w-[5px] h-[5px] rounded-full ${cfg.dot}`} aria-hidden="true" />
      {cfg.label}
    </span>
  );
}
