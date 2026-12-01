/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · LEDGER JSON DE MERCH (W53_T23) · server-only
 * ════════════════════════════════════════════════════════════════════════════
 * Capa de datos DECLARADA del inventario de merch: el schema físico no expone
 * un modelo de producto, así que la persistencia vive en un fichero JSON por
 * artista (`.data/career_merch_ledger_<artistId>.json`), nunca simulada:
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

import { merchProductListSchema, type MerchProduct } from '@/lib/career/merch';

/** Ruta relativa del ledger dentro de `.data/` (sufijo por artista, aislado). */
export function ledgerFileName(artistId: string): string {
  const safe = artistId.replace(/[^A-Za-z0-9_-]/g, '_');
  return path.join('.data', `career_merch_ledger_${safe}.json`);
}

export type MerchLedgerStatus = 'OK' | 'MISSING' | 'CORRUPT' | 'IO_ERROR';

export interface MerchLedgerRead {
  /** true cuando una lectura en blanco es legítima (OK o MISSING). */
  readonly ok: boolean;
  readonly status: MerchLedgerStatus;
  readonly products: readonly MerchProduct[];
}

export async function readMerchLedger(
  artistId: string,
  cwd: string = process.cwd(),
): Promise<MerchLedgerRead> {
  const filePath = path.join(cwd, ledgerFileName(artistId));
  let raw: string;
  try {
    raw = await readFile(filePath, 'utf8');
  } catch (error) {
    const missing =
      typeof error === 'object' &&
      error !== null &&
      (error as { code?: unknown }).code === 'ENOENT';
    if (missing) return { ok: true, status: 'MISSING', products: [] };
    return { ok: false, status: 'IO_ERROR', products: [] };
  }
  try {
    const parsed = merchProductListSchema.safeParse(JSON.parse(raw) as unknown);
    if (!parsed.success) return { ok: true, status: 'CORRUPT', products: [] };
    return { ok: true, status: 'OK', products: parsed.data };
  } catch {
    return { ok: true, status: 'CORRUPT', products: [] };
  }
}

/** Persistencia atómica (tmp + rename) del inventario de un artista. */
export async function writeMerchLedger(
  artistId: string,
  products: readonly MerchProduct[],
  cwd: string = process.cwd(),
): Promise<{ readonly ok: boolean; readonly code?: string }> {
  const dir = path.join(cwd, '.data');
  const filePath = path.join(cwd, ledgerFileName(artistId));
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  try {
    await mkdir(dir, { recursive: true });
    await writeFile(tmpPath, `${JSON.stringify(products, null, 2)}\n`, 'utf8');
    await rename(tmpPath, filePath);
    return { ok: true };
  } catch {
    return { ok: false, code: 'LEDGER_IO_ERROR' };
  }
}
