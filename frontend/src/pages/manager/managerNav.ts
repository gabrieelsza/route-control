import type { ShellNavItem } from '../../components/layout/AppShell';

export const MANAGER_NAV_ITEMS: ShellNavItem[] = [
  { to: '/app', label: 'Visão Geral', end: true },
  { to: '/app/entregas', label: 'Entregas' },
  { to: '/app/rotas', label: 'Rotas' },
  { to: '/app/motoristas', label: 'Motoristas' },
  { to: '/app/empresa', label: 'Empresa e Gestores' },
];
