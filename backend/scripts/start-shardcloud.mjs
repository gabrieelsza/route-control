import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';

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

function runSync(command, args, label, { allowFailure = false } = {}) {
  console.log(`[shardcloud] ${label}...`);
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: process.env,
  });

  if (result.error) {
    if (allowFailure) {
      console.warn(`[shardcloud] Aviso em ${label}:`, result.error.message);
      return;
    }
    console.error(`[shardcloud] Falha ao executar ${label}:`, result.error);
    process.exit(1);
  }

  if (result.status !== 0) {
    if (allowFailure) {
      console.warn(`[shardcloud] Aviso: ${label} retornou código ${result.status}.`);
      return;
    }
    console.error(`[shardcloud] ${label} encerrado com código ${result.status}.`);
    process.exit(result.status ?? 1);
  }
}

function collectTsFiles(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    if (statSync(fullPath).isDirectory()) {
      collectTsFiles(fullPath, files);
    } else if (entry.endsWith('.ts') && !entry.endsWith('.d.ts')) {
      files.push(fullPath);
    }
  }
  return files;
}

function transpileSrcToDist() {
  console.log('[shardcloud] Compilando src/ -> dist/ via TypeScript...');
  const require = createRequire(import.meta.url);
  const ts = require('typescript');

  const srcDir = join(cwd, 'src');
  const distDir = join(cwd, 'dist');
  rmSync(distDir, { recursive: true, force: true });

  const tsFiles = collectTsFiles(srcDir);
  const compilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ES2022,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    esModuleInterop: true,
    sourceMap: false,
  };

  for (const filePath of tsFiles) {
    const source = readFileSync(filePath, 'utf8');
    const relPath = relative(srcDir, filePath);
    const outPath = join(distDir, relPath.replace(/\.ts$/, '.js'));

    const result = ts.transpileModule(source, {
      fileName: filePath,
      compilerOptions,
      reportDiagnostics: true,
    });

    const syntaxErrors = (result.diagnostics ?? []).filter(
      (d) => d.category === ts.DiagnosticCategory.Error
    );
    if (syntaxErrors.length > 0) {
      for (const diag of syntaxErrors) {
        console.error(
          `[shardcloud] Erro de sintaxe em ${relPath}:`,
          ts.flattenDiagnosticMessageText(diag.messageText, '\n')
        );
      }
      process.exit(1);
    }

    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, result.outputText, 'utf8');
  }

  console.log(`[shardcloud] ${tsFiles.length} arquivos compilados em dist/.`);
}

// 1. Garante dependências instaladas (inclusive devDependencies para prisma CLI e typescript)
if (!hasBin('prisma') || !existsSync(join(cwd, 'node_modules', 'typescript'))) {
  runSync(
    npmCmd,
    ['install', '--include=dev', '--no-audit', '--no-fund'],
    'Instalando dependências de produção e build'
  );
}

// 2. Garante engines nativas do Prisma caso o npm do container bloqueie postinstall (allowScripts)
const prismaEnginesPostinstall = join(
  cwd,
  'node_modules',
  '@prisma',
  'engines',
  'scripts',
  'postinstall.js'
);
if (existsSync(prismaEnginesPostinstall)) {
  runSync(
    process.execPath,
    [prismaEnginesPostinstall],
    'Verificando binários do Prisma Engines (Linux)',
    { allowFailure: true }
  );
}

// 3. Gera Prisma Client para PostgreSQL no SO do container
runSync(npmCmd, ['run', 'prisma:generate:pg'], 'Gerando Prisma Client (PostgreSQL)');

// 4. Transpila src/ -> dist/ rapidamente (sem depender de .d.ts externos que o container pode omitir)
transpileSrcToDist();

// 5. Aplica migrações pendentes no PostgreSQL
runSync(npmCmd, ['run', 'prisma:migrate:pg'], 'Aplicando migrações pendentes no PostgreSQL');

// 6. Inicia o servidor Fastify garantindo porta 80 por padrão na ShardCloud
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
