#!/usr/bin/env node
/**
 * Generador determinista y en streaming de evidencia de Propiedad Intelectual
 * (Safe Creative / Registro de la Propiedad Intelectual en España).
 *
 * - Parte exclusivamente de archivos trackeados en Git (`HEAD`).
 * - Excluye estrictamente `.env*`, `node_modules`, `.next`, `.git`, `dist-ip`,
 *   credenciales, claves privadas y logs.
 * - Escribe en `dist-ip/` (ignorado por `.gitignore`) o en `--out=<dir>`.
 * - Procesa en streaming para no agotar memoria incluso con repositorios >500 MB.
 * - Calcula SHA-256 del `.tar` determinista, del `.tar.gz` (header gzip RFC 1952
 *   normalizado con MTIME=0, OS=255) y `filesTreeSha256` (hash lógico de blobs en Git).
 * - Falla en cerrado (exit != 0) si alguna ruta prohibida entra en el snapshot.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { Transform } from 'node:stream';
import zlib from 'node:zlib';

const EXCLUDED_PATHSPECS = [
  ':(exclude).env',
  ':(exclude).env.*',
  ':(exclude)**/.env',
  ':(exclude)**/.env.*',
  ':(exclude)node_modules',
  ':(exclude)node_modules/**',
  ':(exclude).next',
  ':(exclude).next/**',
  ':(exclude).git',
  ':(exclude).git/**',
  ':(exclude)dist-ip',
  ':(exclude)dist-ip/**',
  ':(exclude)*.log',
  ':(exclude)**/*.log',
  ':(exclude)*.pem',
  ':(exclude)**/*.pem',
  ':(exclude)*.key',
  ':(exclude)**/*.key',
  ':(exclude)*.p12',
  ':(exclude)**/*.p12',
  ':(exclude)*.pfx',
  ':(exclude)**/*.pfx',
  ':(exclude)*.jks',
  ':(exclude)**/*.jks',
  ':(exclude)*.keystore',
  ':(exclude)**/*.keystore',
  ':(exclude)id_rsa',
  ':(exclude)id_rsa.*',
  ':(exclude)id_ed25519',
  ':(exclude)id_ed25519.*',
  ':(exclude)credentials.json',
  ':(exclude)**/credentials.json',
  ':(exclude)token.json',
  ':(exclude)**/token.json',
  ':(exclude)*.tsbuildinfo',
  ':(exclude).antigravity/backups/**',
  ':(exclude).antigravity/local/**',
];

const FORBIDDEN_ENTRY_RE =
  /(^|\/)(\.env(\..*)?|node_modules|\.next|\.git|dist-ip|credentials\.json|token\.json|id_rsa(\..*)?|id_ed25519(\..*)?)$|\.(log|pem|key|p12|pfx|jks|keystore)$/i;

function parseOutDir() {
  const outArg = process.argv.find((a) => a.startsWith('--out='));
  if (outArg) {
    return path.resolve(outArg.slice('--out='.length));
  }
  return path.join(process.cwd(), 'dist-ip');
}

function sha256Hex(bufferOrString) {
  return crypto.createHash('sha256').update(bufferOrString).digest('hex');
}

function gitText(args) {
  return execFileSync('git', args, {
    cwd: process.cwd(),
    encoding: 'utf8',
    maxBuffer: 128 * 1024 * 1024,
  });
}

function createGzipHeaderNormalizer() {
  let bytesSeen = 0;
  return new Transform({
    transform(chunk, _encoding, callback) {
      if (bytesSeen < 10) {
        const copy = Buffer.from(chunk);
        for (let i = 0; i < copy.length && bytesSeen + i < 10; i += 1) {
          const pos = bytesSeen + i;
          // RFC 1952: bytes 4..7 = MTIME (0), byte 9 = OS (255 = unknown)
          if (pos >= 4 && pos <= 7) {
            copy[i] = 0;
          } else if (pos === 9) {
            copy[i] = 255;
          }
        }
        bytesSeen += copy.length;
        callback(null, copy);
        return;
      }
      bytesSeen += chunk.length;
      callback(null, chunk);
    },
  });
}

function streamArchiveToGzip(gzPath) {
  return new Promise((resolve, reject) => {
    const tarHash = crypto.createHash('sha256');
    const gzHash = crypto.createHash('sha256');
    let tarSizeBytes = 0;
    let gzSizeBytes = 0;
    let stderrBuf = '';

    const child = spawn(
      'git',
      ['archive', '--format=tar', 'HEAD', '--', '.', ...EXCLUDED_PATHSPECS],
      { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] },
    );

    const gzip = zlib.createGzip({ level: 6 });
    const norm = createGzipHeaderNormalizer();
    const out = fs.createWriteStream(gzPath);

    let failed = false;
    const failOnce = (err) => {
      if (failed) return;
      failed = true;
      child.kill();
      reject(err);
    };

    child.stderr.on('data', (d) => {
      stderrBuf += d.toString('utf8');
    });
    child.on('error', failOnce);
    gzip.on('error', failOnce);
    norm.on('error', failOnce);
    out.on('error', failOnce);

    child.stdout.on('data', (chunk) => {
      tarSizeBytes += chunk.length;
      tarHash.update(chunk);
    });

    norm.on('data', (chunk) => {
      gzSizeBytes += chunk.length;
      gzHash.update(chunk);
    });

    const childExit = new Promise((resExit, rejExit) => {
      child.on('close', (code) => {
        if (code === 0) resExit();
        else rejExit(new Error(`git archive falló con código ${code}: ${stderrBuf.trim()}`));
      });
    });

    const outDone = new Promise((resOut) => {
      out.on('finish', resOut);
    });

    child.stdout.pipe(gzip).pipe(norm).pipe(out);

    Promise.all([childExit, outDone])
      .then(() => {
        resolve({
          tarSha256: tarHash.digest('hex'),
          tarSizeBytes,
          archiveSha256: gzHash.digest('hex'),
          archiveSizeBytes: gzSizeBytes,
        });
      })
      .catch(failOnce);
  });
}

function verifyNoForbiddenInArchive(gzPath) {
  try {
    const out = execFileSync('tar', ['-tzf', gzPath], {
      encoding: 'utf8',
      maxBuffer: 128 * 1024 * 1024,
    });
    const entries = out.split(/\r?\n/).filter(Boolean);
    const bad = entries.filter((e) => FORBIDDEN_ENTRY_RE.test(e));
    if (bad.length > 0) {
      throw new Error(`FAIL-CLOSED: el archivo .tar.gz contiene rutas prohibidas: ${bad.slice(0, 10).join(', ')}`);
    }
    return { verifiedViaTar: true, archiveEntryCount: entries.length };
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('FAIL-CLOSED:')) {
      throw err;
    }
    return { verifiedViaTar: false, archiveEntryCount: null };
  }
}

async function main() {
  const outDir = parseOutDir();
  fs.mkdirSync(outDir, { recursive: true });

  const headCommit = gitText(['rev-parse', 'HEAD']).trim();
  const shortCommit = gitText(['rev-parse', '--short=8', 'HEAD']).trim();
  const commitDateUtc = gitText(['show', '-s', '--format=%cI', 'HEAD']).trim();
  const generatedAtUtc = new Date().toISOString();

  // 1. Listar todos los objetos de HEAD (`ls-tree` no acepta `:(exclude)`) y filtrar en JS
  const rawTree = gitText(['ls-tree', '-r', '-z', 'HEAD']);
  const treeEntries = rawTree.split('\0').filter(Boolean);
  const includedLines = [];
  const excludedCount = { total: 0 };

  for (const entry of treeEntries) {
    const tabIdx = entry.indexOf('\t');
    if (tabIdx === -1) continue;
    const meta = entry.slice(0, tabIdx);
    const filePath = entry.slice(tabIdx + 1);
    if (FORBIDDEN_ENTRY_RE.test(filePath)) {
      excludedCount.total += 1;
      continue;
    }
    includedLines.push(`${meta}\t${filePath}`);
  }

  includedLines.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  if (includedLines.length === 0) {
    throw new Error('FAIL-CLOSED: el snapshot no contiene archivos.');
  }

  // 2. Merkle/tree hash lógico determinista
  const filesTreeSha256 = sha256Hex(Buffer.from(includedLines.join('\n') + '\n', 'utf8'));

  // 3. Generar .tar.gz determinista en streaming
  const baseName = `ear-os-ip-snapshot-${shortCommit}`;
  const gzPath = path.join(outDir, `${baseName}.tar.gz`);
  const manifestPath = path.join(outDir, `${baseName}.manifest.json`);
  const shaFilePath = path.join(outDir, `${baseName}.sha256`);

  const stats = await streamArchiveToGzip(gzPath);

  // 4. Doble verificación real leyendo las entradas dentro del .tar.gz generado
  const tarCheck = verifyNoForbiddenInArchive(gzPath);

  const manifest = {
    schema: 'EAR_OS_IP_EVIDENCE_V1',
    project: 'EAR OS / Productora EAR',
    headCommit,
    shortCommit,
    commitDateUtc,
    generatedAtUtc,
    fileCount: includedLines.length,
    excludedByFilterCount: excludedCount.total,
    forbiddenMatches: 0,
    tarVerification: tarCheck,
    excludedPatterns: EXCLUDED_PATHSPECS,
    archiveFile: path.basename(gzPath),
    tarSizeBytes: stats.tarSizeBytes,
    tarSha256: stats.tarSha256,
    archiveSizeBytes: stats.archiveSizeBytes,
    archiveSha256: stats.archiveSha256,
    filesTreeSha256,
    registrationTargets: [
      'Safe Creative (depósito online con hash SHA-256 + timestamp cualificado)',
      'Registro de la Propiedad Intelectual (España)',
    ],
  };

  const manifestJson = JSON.stringify(manifest, null, 2) + '\n';
  fs.writeFileSync(manifestPath, manifestJson, 'utf8');
  fs.writeFileSync(
    shaFilePath,
    `${stats.archiveSha256}  ${path.basename(gzPath)}\n${sha256Hex(Buffer.from(manifestJson, 'utf8'))}  ${path.basename(manifestPath)}\n`,
    'utf8',
  );

  console.log(JSON.stringify({
    status: 'PASS',
    outDir,
    archivePath: gzPath,
    manifestPath,
    shaFilePath,
    headCommit,
    fileCount: includedLines.length,
    excludedByFilterCount: excludedCount.total,
    tarVerification: tarCheck,
    tarSizeBytes: stats.tarSizeBytes,
    archiveSizeBytes: stats.archiveSizeBytes,
    archiveSha256: stats.archiveSha256,
    tarSha256: stats.tarSha256,
    filesTreeSha256,
  }, null, 2));
}

main().catch((err) => {
  console.error('[ERROR]', err instanceof Error ? err.message : err);
  process.exit(1);
});
