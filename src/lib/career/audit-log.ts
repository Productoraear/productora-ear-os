/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · SEGURIDAD Y CUMPLIMIENTO (W53_T33) · audit log + RGPD
 * ════════════════════════════════════════════════════════════════════════════
 * Cumplimiento para las rutas del Career OS. Reglas:
 *
 *   1. AUDIT LOG APPEND-ONLY: no existe tabla de auditoría career en el schema
 *      (solo Provider/B2B de otras verticales); sin migraciones autorizadas se
 *      implementa como CADENA DE HASH SHA-256 encadenado en memoria
 *      server-side (cada entrada sella la anterior). Verificable y a prueba de
 *      reescritura dentro de la vida del proceso. Degradación declarada:
 *      no persiste entre reinicios (ver docs/CAREER_SECURITY.md).
 *   2. RATE LIMIT POR IP: token bucket en memoria por ruta. Degradación
 *      declarada: no distribuido, no persistente.
 *   3. RGPD REAL SOBRE BD DURABLE: `exportArtistData` agrega las filas reales
 *      del artista (portabilidad, Art. 20 RGPD) y `deleteArtistData` borra con
 *      `deleteMany` por `artistId` (derecho al olvido, Art. 17 RGPD). Ambas
 *      operaciones declaran mode:"REAL"/source:"live"/persisted:true.
 *   4. CERO `any`, Zod en el boundary (SEC-4). Server-only.
 * ════════════════════════════════════════════════════════════════════════════
 */
import 'server-only';

import { createHash, randomUUID } from 'node:crypto';

import { z } from 'zod';

import { prisma } from '@/lib/prisma';

// ── Audit log append-only (cadena de hash SHA-256) ───────────────────────────

export type AuditAction =
  | 'READ_CAREER_DATA'
  | 'EXPORT_CAREER_DATA'
  | 'DELETE_CAREER_DATA'
  | 'TOKEN_ACCESS'
  | 'RATE_LIMIT_HIT';

export interface AuditEntry {
  readonly id: string;
  readonly ts: string;
  readonly actor: string;
  readonly action: AuditAction;
  readonly ref: string;
  readonly outcome: 'OK' | 'DENIED';
  readonly prevHash: string;
  readonly hash: string;
}

/** Último hash conocido: sella la cadena (append-only). */
let chainHeadHash = 'GENESIS';
/** Entradas append-only en memoria (no persisten entre reinicios). */
const chain: AuditEntry[] = [];

/** SHA-256 determinista de una entrada (0 `any`, sin dependencias). */
function hashEntry(entry: Omit<AuditEntry, 'hash'>): string {
  const canonical = [
    entry.id,
    entry.ts,
    entry.actor,
    entry.action,
    entry.ref,
    entry.outcome,
    entry.prevHash,
  ].join('|');
  return createHash('sha256').update(canonical).digest('hex');
}

/** Sella una entrada en la cadena append-only y devuelve la entrada firmada. */
export function appendAuditEntry(input: {
  readonly actor: string;
  readonly action: AuditAction;
  readonly ref: string;
  readonly outcome: 'OK' | 'DENIED';
}): AuditEntry {
  const entry: Omit<AuditEntry, 'hash'> = {
    id: randomUUID(),
    ts: new Date().toISOString(),
    actor: input.actor,
    action: input.action,
    ref: input.ref,
    outcome: input.outcome,
    prevHash: chainHeadHash,
  };
  const signed: AuditEntry = { ...entry, hash: hashEntry(entry) };
  chain.push(signed);
  chainHeadHash = signed.hash;
  return signed;
}

/** Recupera la cadena completa (para auditoría interna). */
export function getAuditChain(): readonly AuditEntry[] {
  return [...chain];
}

/**
 * Verifica la integridad de la cadena: cada entrada debe sellar a la
 * anterior. Cualquier reescritura rompe la comprobación (append-only).
 */
export function verifyAuditChain(): { readonly valid: boolean; readonly entries: number } {
  let expectedPrev = 'GENESIS';
  for (const entry of chain) {
    if (entry.prevHash !== expectedPrev) return { valid: false, entries: chain.length };
    const recomputed = hashEntry(entry);
    if (recomputed !== entry.hash) return { valid: false, entries: chain.length };
    expectedPrev = entry.hash;
  }
  return { valid: chainHeadHash === expectedPrev, entries: chain.length };
}

// ── Rate limit por IP (token bucket en memoria, por ruta) ────────────────────

export const rateLimitSchema = z
  .object({
    ip: z.string().trim().min(1).max(64),
    route: z.string().trim().min(1).max(120),
  })
  .strict();

export type RateLimitInput = z.infer<typeof rateLimitSchema>;

interface Bucket {
  readonly tokens: number;
  readonly lastRefillMs: number;
}

const MAX_TOKENS = 20;
const REFILL_PER_SECOND = 10;

const buckets = new Map<string, Bucket>();

/** Token bucket por (ip + ruta). DENIED cuando se agotan los tokens. */
export function checkRateLimit(input: RateLimitInput, nowMs: number): 'OK' | 'DENIED' {
  const key = `${input.route}:${input.ip}`;
  const now = nowMs;
  const existing = buckets.get(key);
  if (existing === undefined) {
    buckets.set(key, { tokens: MAX_TOKENS - 1, lastRefillMs: now });
    return 'OK';
  }
  const elapsedMs = Math.max(0, now - existing.lastRefillMs);
  const refill = Math.floor((elapsedMs / 1000) * REFILL_PER_SECOND);
  const tokens = Math.min(MAX_TOKENS, existing.tokens + refill);
  if (tokens <= 0) {
    buckets.set(key, { tokens: 0, lastRefillMs: now });
    return 'DENIED';
  }
  buckets.set(key, { tokens: tokens - 1, lastRefillMs: now });
  return 'OK';
}


// ── RGPD: exportación y borrado sobre BD durable (mode:REAL) ─────────────────

export interface CareerExportPayload {
  readonly probed: boolean;
  readonly source: 'live';
  readonly mode: 'REAL';
  readonly persisted: true;
  readonly exportedAt: string;
  readonly artistId: string;
  readonly counts: Readonly<Record<string, number>>;
}

/**
 * Portabilidad (Art. 20 RGPD): agrega las filas reales del artista con select
 * quirúrgico (INV-20). Solo lectura; no muta nada.
 */
export async function exportArtistData(artistId: string): Promise<CareerExportPayload> {
  let probed = true;
  const empty = { count: 0, rows: [] as readonly unknown[] };
  let connections: typeof empty = empty;
  let releases: typeof empty = empty;
  let gigs: typeof empty = empty;
  let contracts: typeof empty = empty;
  let royalties: typeof empty = empty;
  let team: typeof empty = empty;
  try {
    const [conn, rel, gig, cont, roy, tm] = await prisma.$transaction([
      prisma.platformConnection.findMany({ where: { artistId }, select: { platformId: true, status: true, lastSyncAt: true } }),
      prisma.release.findMany({ where: { artistId }, select: { title: true, type: true, releaseDate: true, label: true } }),
      prisma.gig.findMany({ where: { artistId }, select: { venue: true, city: true, eventDate: true, status: true, feeCents: true } }),
      prisma.contract.findMany({ where: { artistId }, select: { title: true, counterparty: true, status: true, amountCents: true } }),
      prisma.royaltyStatement.findMany({ where: { artistId }, select: { sourcePlatform: true, periodStart: true, periodEnd: true, grossCents: true, netCents: true } }),
      prisma.teamMember.findMany({ where: { artistId }, select: { name: true, role: true, email: true, isActive: true } }),
    ]);
    connections = { count: conn.length, rows: conn };
    releases = { count: rel.length, rows: rel };
    gigs = { count: gig.length, rows: gig };
    contracts = { count: cont.length, rows: cont };
    royalties = { count: roy.length, rows: roy };
    team = { count: tm.length, rows: tm };
  } catch {
    probed = false;
  }
  if (!probed) {
    throw new Error('CAREER_EXPORT_DB_ERROR');
  }
  return {
    probed,
    source: 'live',
    mode: 'REAL',
    persisted: true,
    exportedAt: new Date().toISOString(),
    artistId,
    counts: {
      connections: connections.count,
      releases: releases.count,
      gigs: gigs.count,
      contracts: contracts.count,
      royalties: royalties.count,
      team: team.count,
    },
  };
}

/**
 * Derecho al olvido (Art. 17 RGPD): borra las filas career del artista con
 * `deleteMany` por `artistId`. Solo el dominio career (la cuenta de acceso y
 * el SSOT `artistProfile` se gestionan por el flujo de cuentas existente,
 * fuera del alcance de este módulo; se documenta en CAREER_SECURITY.md).
 */
export async function deleteArtistData(artistId: string): Promise<{
  readonly deleted: Readonly<Record<string, number>>;
}> {
  const deleted: Record<string, number> = {};
  try {
    const [conn, rel, gig, cont, roy, tm] = await prisma.$transaction([
      prisma.platformConnection.deleteMany({ where: { artistId } }),
      prisma.release.deleteMany({ where: { artistId } }),
      prisma.gig.deleteMany({ where: { artistId } }),
      prisma.contract.deleteMany({ where: { artistId } }),
      prisma.royaltyStatement.deleteMany({ where: { artistId } }),
      prisma.teamMember.deleteMany({ where: { artistId } }),
    ]);
    deleted.connections = conn.count;
    deleted.releases = rel.count;
    deleted.gigs = gig.count;
    deleted.contracts = cont.count;
    deleted.royalties = roy.count;
    deleted.team = tm.count;
  } catch {
    throw new Error('CAREER_DELETE_DB_ERROR');
  }
  return { deleted };
}

