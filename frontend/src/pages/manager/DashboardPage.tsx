import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell';
import { MonoLabel } from '../../components/ui/MonoLabel';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { companyService } from '../../services/companyService';
import { MANAGER_NAV_ITEMS } from './managerNav';

export function DashboardPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['company', 'summary'],
    queryFn: () => companyService.getCompanySummary(),
  });

  return (
    <AppShell
      contextLabel={data?.name ?? 'EMPRESA'}
      sectionTag="OPERAÇÃO DIÁRIA"
      title={data?.name ?? 'VISÃO GERAL'}
      subtitle="Acompanhe os indicadores da operação e gerencie motoristas, gestores e configurações da base de partida."
      navItems={MANAGER_NAV_ITEMS}
    >
      {isLoading && (
        <p className="py-8 font-mono-tech text-xs text-[var(--fg-muted)]">
          CARREGANDO RESUMO DA EMPRESA...
        </p>
      )}

      {isError && (
        <p className="py-8 text-sm text-[#ff0000]">
          Não foi possível carregar os dados da empresa.
        </p>
      )}

      {data && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="ruled-box p-4">
              <MonoLabel>MOTORISTAS ATIVOS</MonoLabel>
              <p className="mt-3 text-3xl font-bold">{data.stats.driversCount}</p>
            </div>
            <div className="ruled-box p-4">
              <MonoLabel>GESTORES ATIVOS</MonoLabel>
              <p className="mt-3 text-3xl font-bold">{data.stats.managersCount}</p>
            </div>
            <div className="ruled-box p-4">
              <MonoLabel dotColor="amber">ENTREGAS PENDENTES</MonoLabel>
              <p className="mt-3 text-3xl font-bold">{data.stats.pendingDeliveriesCount}</p>
            </div>
            <div className="ruled-box p-4">
              <MonoLabel dotColor="green">ROTAS ATIVAS</MonoLabel>
              <p className="mt-3 text-3xl font-bold">{data.stats.activeRoutesCount}</p>
            </div>
          </div>

          <section className="ruled-top pt-6">
            <div className="flex items-center justify-between mb-4">
              <MonoLabel>DADOS DA BASE OPERACIONAL</MonoLabel>
              <StatusBadge status={data.status === 'ACTIVE' ? 'ACTIVE_COMPANY' : data.status} />
            </div>

            <div className="divide-y divide-[var(--border-rule)] ruled-top ruled-bottom">
              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <span className="font-mono-tech text-[11px] text-[var(--fg-muted)]">
                  EMPRESA
                </span>
                <span className="sm:col-span-2 text-sm font-medium">{data.name}</span>
              </div>
              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <span className="font-mono-tech text-[11px] text-[var(--fg-muted)]">
                  ENDEREÇO PADRÃO DE PARTIDA
                </span>
                <span className="sm:col-span-2 text-sm">
                  {data.defaultOriginAddress ?? 'Não configurado — defina em Empresa e Gestores'}
                </span>
              </div>
            </div>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Link
              to="/app/rotas"
              className="ruled-box p-5 hover:bg-[var(--border-faint)] transition-colors flex items-center justify-between gap-4"
            >
              <div>
                <MonoLabel dotColor="green">PLANEJAMENTO</MonoLabel>
                <p className="mt-2 font-bold text-lg uppercase">Planejar Rotas</p>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">
                  Montar rascunhos, otimizar paradas, visualizar no mapa e liberar aos motoristas.
                </p>
              </div>
              <ArrowRight className="w-5 h-5 shrink-0 text-[var(--fg-muted)]" />
            </Link>

            <Link
              to="/app/entregas"
              className="ruled-box p-5 hover:bg-[var(--border-faint)] transition-colors flex items-center justify-between gap-4"
            >
              <div>
                <MonoLabel dotColor="amber">CARTEIRA DO DIA</MonoLabel>
                <p className="mt-2 font-bold text-lg uppercase">Gerenciar Entregas</p>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">
                  Cadastrar manualmente, importar planilhas com pré-validação e filtrar pendências.
                </p>
              </div>
              <ArrowRight className="w-5 h-5 shrink-0 text-[var(--fg-muted)]" />
            </Link>

            <Link
              to="/app/motoristas"
              className="ruled-box p-5 hover:bg-[var(--border-faint)] transition-colors flex items-center justify-between gap-4"
            >
              <div>
                <MonoLabel>EQUIPE DE CAMPO</MonoLabel>
                <p className="mt-2 font-bold text-lg uppercase">Gerenciar Motoristas</p>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">
                  Cadastrar, editar veículo/contato e controlar acessos preservando histórico.
                </p>
              </div>
              <ArrowRight className="w-5 h-5 shrink-0 text-[var(--fg-muted)]" />
            </Link>

            <Link
              to="/app/empresa"
              className="ruled-box p-5 hover:bg-[var(--border-faint)] transition-colors flex items-center justify-between gap-4"
            >
              <div>
                <MonoLabel>CONFIGURAÇÕES</MonoLabel>
                <p className="mt-2 font-bold text-lg uppercase">Empresa e Gestores</p>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">
                  Definir endereço padrão de saída das rotas e gerenciar gestores auxiliares.
                </p>
              </div>
              <ArrowRight className="w-5 h-5 shrink-0 text-[var(--fg-muted)]" />
            </Link>
          </section>
        </div>
      )}
    </AppShell>
  );
}
