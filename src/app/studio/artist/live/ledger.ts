/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · LEDGER JSON DE LIVE Y SHOWS (W53_T24) · server-only
 * ════════════════════════════════════════════════════════════════════════════
 * Capa de datos DECLARADA del departamento Live: el schema físico expone `Gig`
 * y `Track` pero no un modelo de setlist/rider/soundcheck, así que la
 * persistencia vive en un fichero JSON por artista
 * (`.data/career_live_ledger_<artistId>.json`), nunca simulada:
 *
 *   1. ESCRITURA ATÓMICA: tmp + rename (un lector nunca ve un fichero a medias).
 *   2. LECTURA FAIL-CLOSED: fichero corrupto → `CORRUPT` (no se interpreta a
 *      medias ni se reescribe en silencio); ausente → `MISSING` (nada inventado,
 *      AF-5); cualquier otro error de I/O → `IO_ERROR`.
 *   3. AISLAMIENTO POR ARTISTA: un fichero por `artistId` (multi-artista seguro).
 *   4. Módulo server-only (INV-07): importa `node:fs`; prohibido en "use client".
 * ════════════════════════════════════════════════════════════════════════════
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

import {
  emptyLiveLedger,
  liveLedgerSchema,
  type LiveLedger,
} from '@/lib/career/live';

/** Ruta relativa del ledger dentro de `.data/` (sufijo por artista, aislado). */
export function liveLedgerFileName(artistId: string): string {
  const safe = artistId.replace(/[^A-Za-z0-9_-]/g, '_');
  return path.join('.data', `career_live_ledger_${safe}.json`);
}

export type LiveLedgerStatus = 'OK' | 'MISSING' | 'CORRUPT' | 'IO_ERROR';

export interface LiveLedgerRead {
  /** true cuando una lectura en blanco es legítima (OK o MISSING). */
  readonly ok: boolean;
  readonly status: LiveLedgerStatus;
  readonly ledger: LiveLedger;
}

export async function readLiveLedger(
  artistId: string,
  cwd: string = process.cwd(),
): Promise<LiveLedgerRead> {
  const filePath = path.join(cwd, liveLedgerFileName(artistId));
  let raw: string;
  try {
    raw = await readFile(filePath, 'utf8');
  } catch (error) {
    const missing =
      typeof error === 'object' &&
      error !== null &&
      (error as { code?: unknown }).code === 'ENOENT';
    if (missing) return { ok: true, status: 'MISSING', ledger: emptyLiveLedger() };
    return { ok: false, status: 'IO_ERROR', ledger: emptyLiveLedger() };
  }
  try {
    const parsed = liveLedgerSchema.safeParse(JSON.parse(raw) as unknown);
    if (!parsed.success) return { ok: true, status: 'CORRUPT', ledger: emptyLiveLedger() };
    return { ok: true, status: 'OK', ledger: parsed.data };
  } catch {
    return { ok: true, status: 'CORRUPT', ledger: emptyLiveLedger() };
  }
}

/** Persistencia atómica (tmp + rename) del ledger Live de un artista. */
export async function writeLiveLedger(
  artistId: string,
  ledger: LiveLedger,
  cwd: string = process.cwd(),
): Promise<{ readonly ok: boolean; readonly code?: string }> {
  const dir = path.join(cwd, '.data');
  const filePath = path.join(cwd, liveLedgerFileName(artistId));
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  try {
    await mkdir(dir, { recursive: true });
    await writeFile(tmpPath, `${JSON.stringify(ledger, null, 2)}\n`, 'utf8');
    await rename(tmpPath, filePath);
    return { ok: true };
  } catch {
    return { ok: false, code: 'LEDGER_IO_ERROR' };
  }
}
