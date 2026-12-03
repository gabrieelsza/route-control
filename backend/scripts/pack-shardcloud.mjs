import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { deflateRawSync } from 'node:zlib';

const rootDir = process.cwd();
const outputFile = join(rootDir, 'controle-rotas-backend-shardcloud.zip');

const INCLUDED_TOP_LEVEL = [
  '.shardcloud',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'prisma-pg',
  'scripts',
  'src',
];

const EXCLUDED_NAMES = new Set([
  'node_modules',
  'dist',
  'coverage',
  '.env',
  '.env.local',
  'dev.db',
  'dev.db-journal',
  'controle-rotas-backend-shardcloud.zip',
  'pack-shardcloud.mjs',
]);

// Tabela CRC-32 padrão IEEE 802.3 para gerar arquivo ZIP 100% compatível com Linux (separadores "/")
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[i] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc = crcTable[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function collectFiles(entryPath, files = []) {
  const stats = statSync(entryPath);
  if (stats.isDirectory()) {
    for (const entry of readdirSync(entryPath)) {
      if (EXCLUDED_NAMES.has(entry) || entry.endsWith('.log') || entry.endsWith('.db')) {
        continue;
      }
      collectFiles(join(entryPath, entry), files);
    }
    return files;
  }

  files.push(entryPath);
  return files;
}

function buildZip(filePaths) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const fullPath of filePaths) {
    const relPath = relative(rootDir, fullPath).replace(/\\/g, '/');
    const nameBuf = Buffer.from(relPath, 'utf8');
    const rawBuf = readFileSync(fullPath);
    const compressedBuf = deflateRawSync(rawBuf);
    const crc = crc32(rawBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // local file header signature
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(8, 8); // compression method: deflate
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0, 12); // mod date
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressedBuf.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra field length

    localParts.push(localHeader, nameBuf, compressedBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // central file header signature
    centralHeader.writeUInt16LE(0x0314, 4); // version made by: Unix
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 filename flag
    centralHeader.writeUInt16LE(8, 10); // compression method: deflate
    centralHeader.writeUInt16LE(0, 12); // mod time
    centralHeader.writeUInt16LE(0, 14); // mod date
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressedBuf.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra length
    centralHeader.writeUInt16LE(0, 32); // comment length
    centralHeader.writeUInt16LE(0, 34); // disk number
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE((0o100644 << 16) >>> 0, 38); // external attrs (regular file)
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressedBuf.length;
  }

  const centralSize = centralParts.reduce((sum, buf) => sum + buf.length, 0);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0); // end of central dir signature
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(filePaths.length, 8);
  endRecord.writeUInt16LE(filePaths.length, 10);
  endRecord.writeUInt32LE(centralSize, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, endRecord]);
}

const files = [];
for (const entry of INCLUDED_TOP_LEVEL) {
  collectFiles(join(rootDir, entry), files);
}

const zipBuffer = buildZip(files);
writeFileSync(outputFile, zipBuffer);

console.log(
  `[shardcloud] Pacote gerado com ${files.length} arquivos (${(zipBuffer.length / 1024).toFixed(1)} KB): ${outputFile}`
);
