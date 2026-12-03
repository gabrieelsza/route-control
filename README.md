# ControleRotas — Plataforma Inteligente de Gestão de Rotas e Entregas (MVP)

Aplicação web multi-tenant para **planejamento e otimização de rotas**, **execução de entregas em campo pelo celular** e **acompanhamento gerencial em tempo real**.

Construída seguindo rigorosamente **Spec Driven Development (SDD)** — consulte [docs/brd.md](./docs/brd.md), [docs/trd.md](./docs/trd.md), [docs/arquitetura.md](./docs/arquitetura.md) e [docs/sessao_agente.md](./docs/sessao_agente.md).

---

## Principais Capacidades Entregues (MVP v1.1 — 11/11 Pacotes)

- **Multi-tenant & RBAC (`RF-001`, `RF-002`, `RN-001`..`RN-003`):**
  - Isolamento estrito por `tenantId` em todas as camadas (`authGuard`, `tenantGuard`, repositórios, SSE e WebSocket).
  - Perfis: `SUPER_ADMIN` (gestão de empresas clientes), `MANAGER` (gestor da empresa) e `DRIVER` (motorista).
  - Autenticação via JWT em cookie `HttpOnly` (`SameSite=Lax`), URL neutra `/app` com carregamento sob demanda por perfil (`React.lazy`) e proteção contra força bruta no login.
- **Cadastro & Importação de Entregas com Privacidade de Produto (`RF-003`, `RF-005`..`RF-007`, `RN-004`, `RN-005`):**
  - Cadastro manual e importação em lote CSV/XLSX em 2 etapas obrigatórias (pré-validação individual sem escrita + correção inline + confirmação atômica), com colunas opcionais `entrega_padrao` e `observacoes_produto` (retrocompatível).
  - Suporte a *Entrega Padrão* (com observação padrão de produto opcional configurável na empresa) preservando liberdade total de omissão/sigilo sobre o conteúdo entregue.
  - Provedor pluggable de geocodificação (ViaCEP + OSM/Nominatim/Photon no MVP ou Google Maps via `.env`) com `geocode_cache` persistente e zero PII.
- **Planejamento, Otimização, Observações de Rota e Gestão de Imprevistos (`RF-008`..`RF-011`, `RN-006`..`RN-011`, `RN-016`, `RN-018`):**
  - Otimização de paradas com provedor pluggable (OSRM/ORS/Google) + fallback heurístico local **Nearest Neighbor + 2-opt** (`< 100 ms`).
  - Visualização em mapa **Leaflet** (OpenStreetMap dark) e ajuste manual via `@dnd-kit` + botões `↑/↓`.
  - Observações gerais da rota (`routes.notes`) editáveis em rascunho ou rota ativa (`PATCH /api/routes/:id/notes` com SSE `NOTES_UPDATED`), exibidas em destaque ao motorista e travadas no histórico após encerramento.
  - Gestão de imprevistos em rotas ativas: inclusão urgente, remoção auditada, troca de motorista preservando `completedByDriverId` e encerramento manual devolvendo pendentes ao pool.
- **Interface Mobile do Motorista (`RF-012`..`RF-016`, `RN-012`..`RN-017`, `RNF-005`):**
  - Tema **Cream (`#f9f4eb` / `#010101`)** de alto contraste sob sol, alvos táteis de `50px`, zero rolagem horizontal.
  - Consentimento explícito para compartilhamento periódico de localização GPS (~15s via WebSocket com fallback REST), ativo exclusivamente durante rotas `Em Andamento` e interrompido automaticamente ao finalizar/revogar.
  - Deep Links gratuitos do Google Maps (parada individual e rota completa fatiada automaticamente em blocos de até 9 paradas) + cópia em 1 toque.
  - Execução fora de ordem, 5 motivos padronizados de ocorrência (`OTHER` com observação obrigatória), nova tentativa em rota ativa e reversão auditada em `delivery_status_logs`.
- **Painel do Dia em Tempo Real, Acompanhamento ao Vivo (WebSocket) e Histórico (`RF-017`..`RF-019`, `RN-017`, `RNF-002`..`RNF-004`):**
  - Atualização instantânea via **SSE** (`GET /api/events/stream`) + **WebSocket dedicado** (`WS /api/ws/tracking` via `@fastify/websocket`, zero Redis/Docker) com fallback REST/polling e circuit breaker (`DEC-021`).
  - Modal sob demanda **"Acompanhar ao Vivo"** exibindo posição GPS pulsante do motorista, trilha recente (até 100 pontos/rota), status de sinal (`ONLINE`/`STALE`/`NO_SIGNAL`/`NO_CONSENT`), feed cronológico e alertas automáticos de inatividade (> 5 min).
  - Painel consolidado por motorista com drill-down de paradas e histórico com filtros por período/motorista (incluindo inativos), observações da rota e reagendamento em 1 clique de entregas `FAILED`.

---

## Pré-requisitos

- **Node.js 20+ LTS** e **npm 10+**
- **Zero Docker obrigatório** em desenvolvimento local (usa SQLite via Prisma; schema pronto para PostgreSQL em produção).

---

## Como Rodar Localmente (Setup em 1 Minuto)

### 1. Backend (`http://localhost:3333`)

```bash
cd backend
cp .env.example .env
npm install
npx prisma migrate dev
npx prisma db seed
npm run dev
```

### 2. Frontend (`http://localhost:5173`)

Em outro terminal:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Acesse `http://localhost:5173` no navegador.

---

## Credenciais de Seed Local (Ambiente de Desenvolvimento)

> Apenas para testes locais (não expostas na interface de login).

| Perfil | E-mail | Senha |
| :--- | :--- | :--- |
| **Administrador Geral (`SUPER_ADMIN`)** | `admin@rotas.local` | `Admin@123` |
| **Gestor — Piloto Messias (`MANAGER`)** | `messias@piloto.local` | `Messias@123` |
| **Motorista — Carlos (`DRIVER`)** | `carlos@piloto.local` | `Driver@123` |
| **Motorista — João (`DRIVER`)** | `joao@piloto.local` | `Driver@123` |

---

## Scripts de Qualidade, Testes e Build

### Backend (`backend/`)
```bash
npm run typecheck   # TypeScript strict (tsc --noEmit)
npm run test        # Vitest + Supertest (unitários, integração e E2E dos 3 fluxos críticos)
npm run build       # Compilação TypeScript para dist/
```

### Frontend (`frontend/`)
```bash
npm run typecheck   # TypeScript strict (tsc --noEmit)
npm run test        # Vitest + Testing Library
npm run build       # Build de produção Vite (sem sourcemaps, chunks hasheados)
```

---

## Variáveis de Ambiente e Deploy em Produção (ShardCloud Pro + Vercel + Neon)

- **Backend na ShardCloud Pro (`backend/` — Always-On 24/7, sem cold start):**
  - Edite `SUBDOMAIN` em `backend/.shardcloud` com o subdomínio desejado (`https://<subdominio>.shardweb.app`).
  - Gere o pacote ZIP pronto para upload na ShardCloud (sem `node_modules`, `dist`, `.env` ou SQLite):
    ```bash
    cd backend
    npm run pack:shardcloud
    ```
  - No painel da ShardCloud, configure as variáveis de ambiente obrigatórias:
    - `NODE_ENV=production`
    - `DATABASE_URL` (PostgreSQL Neon pooler com `?sslmode=require&pgbouncer=true`)
    - `DIRECT_URL` (PostgreSQL Neon direto sem `-pooler`, com `?sslmode=require`)
    - `JWT_SECRET` (segredo aleatório com no mínimo 32 caracteres)
    - `FRONTEND_URL` (URL do frontend na Vercel, ex.: `https://seu-app.vercel.app`)
    - `COOKIE_SAME_SITE=lax` (quando usando o rewrite `/api/*` da Vercel na mesma origem) ou `none` (se chamar a API cross-domain)
    - `GEOCODING_PROVIDER=osm`, `ROUTING_PROVIDER=osrm`, `TRACKING_INACTIVITY_THRESHOLD_MINUTES=5`
  - O comando `CUSTOM_COMMAND=npm run start:shardcloud` gera o Prisma Client Linux (`prisma-pg/schema.prisma`), compila o TypeScript, aplica migrações pendentes (`prisma migrate deploy`) e sobe o Fastify na porta `PORT` (`80`) injetada pela ShardCloud.
- **Frontend na Vercel (`frontend/`):**
  - Atualize o destino de `/api/:path*` em `frontend/vercel.json` para `https://<subdominio>.shardweb.app/api/:path*`.
  - Configure `VITE_API_URL=/api` (aproveitando o rewrite same-origin) e `VITE_WS_URL=wss://<subdominio>.shardweb.app/api/ws/tracking` (WebSocket direto com autenticação por `wsTicket`).

---

## Estrutura de Pastas

```text
├── docs/                  # Documentação SDD (BRD, TRD, Arquitetura, Memória de Sessão)
├── .github/workflows/     # Pipeline CI (backend + frontend)
├── backend/               # Fastify + TypeScript + Prisma + Zod + Vitest
└── frontend/              # React 19 + Vite + Tailwind CSS v4 + Leaflet + @dnd-kit
```
