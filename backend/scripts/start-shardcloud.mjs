import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const cwd = process.cwd();
const binDir = join(cwd, 'node_modules', '.bin');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

function hasBin(name) {
  return (
    existsSync(join(binDir, name)) ||
    (isWin && existsSync(join(binDir, `${name}.cmd`)))
  );
}

function runSync(command, args, label) {
  console.log(`[shardcloud] ${label}...`);
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: process.env,
  });

  if (result.error) {
    console.error(`[shardcloud] Falha ao executar ${label}:`, result.error);
    process.exit(1);
  }

  if (result.status !== 0) {
    console.error(`[shardcloud] ${label} encerrado com código ${result.status}.`);
    process.exit(result.status ?? 1);
  }
}

// Caso a plataforma instale dependências com NODE_ENV=production omitindo devDependencies,
// garante typescript e prisma CLI para gerar o cliente Linux do PostgreSQL e compilar dist/.
if (!hasBin('prisma') || !hasBin('tsc')) {
  runSync(
    npmCmd,
    ['install', '--include=dev', '--no-audit', '--no-fund'],
    'Instalando dependências de build (Prisma CLI + TypeScript)'
  );
}

runSync(npmCmd, ['run', 'build:prod'], 'Gerando Prisma Client (PostgreSQL) e compilando TypeScript');
runSync(npmCmd, ['run', 'prisma:migrate:pg'], 'Aplicando migrações pendentes no PostgreSQL');

const port = process.env.PORT || '80';
console.log(`[shardcloud] Iniciando API ControleRotas na porta ${port}...`);
const server = spawn(process.execPath, ['dist/server.js'], {
  cwd,
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: port,
  },
});

const forwardSignal = (signal) => {
  if (!server.killed) {
    server.kill(signal);
  }
};

process.once('SIGTERM', () => forwardSignal('SIGTERM'));
process.once('SIGINT', () => forwardSignal('SIGINT'));

server.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
