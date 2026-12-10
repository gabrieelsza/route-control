import type { ShellNavItem } from '../../components/layout/AppShell';

export const MANAGER_NAV_ITEMS: ShellNavItem[] = [
  { to: '/app', label: 'Painel do Dia', end: true },
  { to: '/app/mapa-entregas', label: 'Mapa Ao Vivo' },
  { to: '/app/entregas', label: 'Entregas' },
  { to: '/app/rotas', label: 'Rotas' },
  { to: '/app/historico', label: 'Histórico' },
  { to: '/app/motoristas', label: 'Motoristas' },
  { to: '/app/empresa', label: 'Empresa e Gestores' },
];
