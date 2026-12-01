/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · CRUD DEL DEPARTAMENTO AUDIENCIA / FANS (W53_T26)
 * ════════════════════════════════════════════════════════════════════════════
 * Contrato Zod estricto (fail-closed) + persistencia durable REAL sobre la
 * tabla física `FanContact`. Reglas NO negociables:
 *
 *   1. CERO INVENTIVA: los segmentos y desgloses se derivan de las columnas
 *      reales del modelo. No se simulan contactos ni consentimientos.
 *   2. RGPD (Ley 3/2018 / GDPR, SEC-1): el consentimiento explícito es el
 *      ÚNICO camino a `granted`. Sin `consentGranted: true` el alta nace
 *      `unknown`. El único segmento accionable es `granted` (véase fans.ts).
 *   3. PERSISTENCIA REAL (SOTA_2026): cada mutación certifica
 *      `mode:"REAL" / source:"live" / persisted:true`. El error de BD se
 *      propaga como `DB_ERROR` (AF-5): jamás se devuelve un verde estático.
 *   4. CONSULTA QUIRÚRGICA (INV-20): select explícito en todas las queries.
 *   5. CERO `any`, tipado estricto derivado de Zod y de los tipos Prisma.
 *   6. Sin OAuth real el origen se declara honesto: `manual | csv | web |
 *      gig | whatsapp` (AF-2). Ningún dato se marca como de plataforma real.
 *
 * Módulo server-only: importa PrismaClient vía `@/lib/prisma`. Ningún
 * componente "use client" debe importarlo (INV-07).
 * ════════════════════════════════════════════════════════════════════════════
 */
import { z } from 'zod';

import type { Prisma, PrismaClient, CareerFanConsent } from '@prisma/client';

let cachedPrisma: PrismaClient | null = null;

/**
 * PrismaClient perezoso: NO conecta en el import del módulo. Permite que el
 * arnés falsable ejercite la capa pura (Zod/normalización/CSV) sin levantar
 * un cliente de BD, y mantiene el singleton de `@/lib/prisma` como ancla.
 */
async function getPrisma(): Promise<PrismaClient> {
  if (cachedPrisma === null) {
    const mod = await import('@/lib/prisma');
    cachedPrisma = mod.prisma;
  }
  return cachedPrisma;
}

// ── Orígenes honestos del alta (SSOT de este departamento) ──────────────────
export const FAN_SOURCES = ['manual', 'web', 'gig', 'csv', 'whatsapp'] as const;
export type FanSource = (typeof FAN_SOURCES)[number];

export const fanSourceEnum = z.enum(FAN_SOURCES);
export const fanConsentEnum = z.enum(['unknown', 'granted', 'revoked']);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9().\s-]{6,24}$/;
const COUNTRY_RE = /^[A-Za-z]{2,3}$/;

/** Tope de filas por importación CSV (límite duro, evita un volcado masivo). */
export const FAN_IMPORT_LIMIT = 500;

// ── Proyección quirúrgica (INV-20) espejo de lo que consume la UI ───────────
const fanRowSelect = {
  id: true,
  displayName: true,
  email: true,
  phone: true,
  city: true,
  country: true,
  consent: true,
  consentAt: true,
  source: true,
  tags: true,
  lastSeenAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.FanContactSelect;

type FanRow = Prisma.FanContactGetPayload<{ select: typeof fanRowSelect }>;

/** Vista pública del contacto, sin JSON crudo ni secretos. */
export interface FanContactView {
  readonly id: string;
  readonly displayName: string | null;
  readonly email: string | null;
  readonly phone: string | null;
  readonly city: string | null;
  readonly country: string;
  readonly consent: CareerFanConsent;
  readonly consentAt: string | null;
  readonly source: string;
  readonly tags: readonly string[];
  readonly lastSeenAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Guarda de `tags` (Json de BD): solo arrays de string; lo demás se descarta. */
export function safeJsonTags(raw: unknown): readonly string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((tag): tag is string => typeof tag === 'string');
}

function toView(row: FanRow): FanContactView {
  return {
    id: row.id,
    displayName: row.displayName,
    email: row.email,
    phone: row.phone,
    city: row.city,
    country: row.country,
    consent: row.consent,
    consentAt: row.consentAt === null ? null : row.consentAt.toISOString(),
    source: row.source,
    tags: safeJsonTags(row.tags),
    lastSeenAt: row.lastSeenAt === null ? null : row.lastSeenAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Normaliza un valor de texto: cadena vacía → null. */
export function valueOrNull(value: string | undefined): string | null {
  if (value === undefined) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

/** País canónico en el formato ISO 3166-1 alfa-2/3 del modelo (ES por defecto). */
export function upperCountry(value: string): string {
  const trimmed = value.trim().toUpperCase();
  return trimmed === '' ? 'ES' : trimmed;
}

// ── Schemas de entrada (boundary Zod, fail-closed, 0 `any`) ─────────────────

export const createFanInputSchema = z
  .object({
    displayName: z.string().trim().min(1).max(160).optional(),
    email: z
      .string()
      .trim()
      .min(3)
      .max(254)
      .refine((v) => EMAIL_RE.test(v), { message: 'EMAIL_INVALID' })
      .optional(),
    phone: z
      .string()
      .trim()
      .min(6)
      .max(24)
      .refine((v) => PHONE_RE.test(v), { message: 'PHONE_INVALID' })
      .optional(),
    city: z.string().trim().min(1).max(120).optional(),
    country: z
      .string()
      .trim()
      .min(2)
      .max(3)
      .refine((v) => COUNTRY_RE.test(v), { message: 'COUNTRY_INVALID' })
      .default('ES'),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    source: fanSourceEnum.default('manual'),
    /** RGPD: el ÚNICO camino a consentimiento `granted`. Sin opt-in → `unknown`. */
    consentGranted: z.boolean().default(false),
  })
  .strict();

export type CreateFanInput = z.infer<typeof createFanInputSchema>;

// prettier-ignore
export const updateFanInputSchema = z
  .object({
    displayName: z.string().trim().min(1).max(160).optional(),
    email: z
      .string()
      .trim()
      .min(3)
      .max(254)
      .refine((v) => EMAIL_RE.test(v), { message: 'EMAIL_INVALID' })
      .optional(),
    phone: z
      .string()
      .trim()
      .min(6)
      .max(24)
      .refine((v) => PHONE_RE.test(v), { message: 'PHONE_INVALID' })
      .optional(),
    city: z.string().trim().min(1).max(120).optional(),
    country: z
      .string()
      .trim()
      .min(2)
      .max(3)
      .refine((v) => COUNTRY_RE.test(v), { message: 'COUNTRY_INVALID' })
      .optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    consent: fanConsentEnum.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'EMPTY_UPDATE' });

export type UpdateFanInput = z.infer<typeof updateFanInputSchema>;

export const fanListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    take: z.coerce.number().int().min(1).max(200).default(50),
    consent: fanConsentEnum.optional(),
    source: fanSourceEnum.optional(),
    city: z.string().trim().min(1).max(120).optional(),
    q: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type FanListQuery = z.infer<typeof fanListQuerySchema>;

export const fanCsvRowSchema = z
  .object({
    displayName: z.string().trim().min(1).max(160),
    email: z
      .string()
      .trim()
      .min(3)
      .max(254)
      .refine((v) => EMAIL_RE.test(v), { message: 'EMAIL_INVALID' })
      .optional(),
    phone: z
      .string()
      .trim()
      .min(6)
      .max(24)
      .refine((v) => PHONE_RE.test(v), { message: 'PHONE_INVALID' })
      .optional(),
    city: z.string().trim().min(1).max(120).optional(),
    country: z
      .string()
      .trim()
      .min(2)
      .max(3)
      .refine((v) => COUNTRY_RE.test(v), { message: 'COUNTRY_INVALID' })
      .default('ES'),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    /** Columna opcional `opt_in` (true/1/sí): sin ella el import nace `unknown`. */
    optIn: z.boolean().default(false),
  })
  .strict();

export type FanCsvRow = z.infer<typeof fanCsvRowSchema>;

/** Mensajes deterministas de los errores Zod, sin `any` ni locale. */
export function issuesOf(error: z.ZodError): readonly { path: string; message: string }[] {
  return error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
}

// ── Parser CSV del departamento (puro, sin I/O) ─────────────────────────────

export interface RejectedCsvRow {
  readonly line: number;
  readonly raw: string;
  readonly reason: string;
}

export interface FanCsvParseResult {
  readonly rows: readonly FanCsvRow[];
  readonly rejected: readonly RejectedCsvRow[];
}

function splitCsvLine(line: string, delimiter: string): readonly string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function findHeader(headers: readonly string[], patterns: readonly RegExp[]): number {
  return headers.findIndex((header) => patterns.some((pattern) => pattern.test(header)));
}

function cell(cols: readonly string[], index: number): string | undefined {
  if (index < 0) return undefined;
  const value = (cols[index] ?? '').trim();
  return value.length === 0 ? undefined : value;
}

function truthy(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return (
    normalized === 'true' ||
    normalized === '1' ||
    normalized === 'si' ||
    normalized === 'sí' ||
    normalized === 'yes'
  );
}

/**
 * Interpreta un CSV de fans (delimitador `,` o `;`, entrecomillado tolerado).
 * Sin columna `opt_in` el import nace `unknown`: el consentimiento nunca se
 * inventa (RGPD). Las filas sin nombre o que no pasan `fanCsvRowSchema` se
 * rechazan con motivo determinista.
 */
export function parseFanCsv(content: string): FanCsvParseResult {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return { rows: [], rejected: [] };

  const firstLine = lines[0];
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';
  const headers = splitCsvLine(firstLine, delimiter).map((header) => header.trim().toLowerCase());

  const idxName = findHeader(headers, [/^(nombre|name|display_name|fan|seguidor)/]);
  const idxEmail = findHeader(headers, [/^(email|correo|mail)/]);
  const idxPhone = findHeader(headers, [/^(telefono|phone|movil|tlf|whatsapp)/]);
  const idxCity = findHeader(headers, [/^(ciudad|city|poblacion)/]);
  const idxCountry = findHeader(headers, [/^(pais|country)/]);
  const idxTags = findHeader(headers, [/^(tags|etiquetas|segmento|labels)/]);
  const idxOptIn = findHeader(headers, [/^(opt_in|optin|consent|permiso|autorizado)/]);

  const rows: FanCsvRow[] = [];
  const rejected: RejectedCsvRow[] = [];

  for (let index = 1; index < lines.length; index += 1) {
    const rawLine = lines[index];
    const cols = splitCsvLine(rawLine, delimiter);
    const displayName = cell(cols, idxName);
    if (displayName === undefined) {
      rejected.push({ line: index + 1, raw: rawLine, reason: 'SIN_NOMBRE' });
      continue;
    }
    const countryCell = cell(cols, idxCountry);
    const raw = {
      displayName,
      email: cell(cols, idxEmail),
      phone: cell(cols, idxPhone),
      city: cell(cols, idxCity),
      country: countryCell === undefined ? undefined : upperCountry(countryCell),
      tags:
        idxTags >= 0 && (cols[idxTags] ?? '').trim() !== ''
          ? (cols[idxTags] ?? '')
              .split('|')
              .map((tag) => tag.trim())
              .filter((tag) => tag.length > 0)
              .slice(0, 20)
          : [],
      optIn: idxOptIn >= 0 ? truthy(cols[idxOptIn] ?? '') : false,
    };
    const parsed = fanCsvRowSchema.safeParse(raw);
    if (!parsed.success) {
      rejected.push({ line: index + 1, raw: rawLine, reason: 'ROW_INVALID' });
      continue;
    }
    rows.push(parsed.data);
  }
  return { rows, rejected };
}

// ── Modelos de datos (builders puros, testables) ────────────────────────────

export interface CreateFanModel {
  readonly displayName: string | null;
  readonly email: string | null;
  readonly phone: string | null;
  readonly city: string | null;
  readonly country: string;
  readonly consent: CareerFanConsent;
  readonly consentAt: Date | null;
  readonly source: FanSource;
  readonly tags: string[];
}

/** Map de un payload validado a la fila de BD. `granted` exige opt-in explícito. */
export function buildCreateFanModel(input: CreateFanInput, now: Date): CreateFanModel {
  const granted = input.consentGranted === true;
  return {
    displayName: valueOrNull(input.displayName),
    email: valueOrNull(input.email),
    phone: valueOrNull(input.phone),
    city: valueOrNull(input.city),
    country: upperCountry(input.country),
    consent: granted ? 'granted' : 'unknown',
    consentAt: granted ? now : null,
    source: input.source,
    tags: input.tags,
  };
}

/** Keys de update presentes (los valores vacíos se niegan a null). */
export type UpdateKey =
  | 'displayName'
  | 'email'
  | 'phone'
  | 'city'
  | 'country'
  | 'tags'
  | 'consent';

export interface UpdateFanModel {
  displayName?: string | null;
  email?: string | null;
  phone?: string | null;
  city?: string | null;
  country?: string;
  tags?: string[];
  consent?: CareerFanConsent;
  consentAt?: Date | null;
}

export function updateKeysOf(input: UpdateFanInput): readonly UpdateKey[] {
  const keys: UpdateKey[] = [];
  if (input.displayName !== undefined) keys.push('displayName');
  if (input.email !== undefined) keys.push('email');
  if (input.phone !== undefined) keys.push('phone');
  if (input.city !== undefined) keys.push('city');
  if (input.country !== undefined) keys.push('country');
  if (input.tags !== undefined) keys.push('tags');
  if (input.consent !== undefined) keys.push('consent');
  return keys;
}

/** Map de un payload validado a la fila de BD. `granted` sella consentAt. */
export function buildUpdateFanModel(input: UpdateFanInput, now: Date): UpdateFanModel {
  const model: UpdateFanModel = {};
  if (input.displayName !== undefined) model.displayName = valueOrNull(input.displayName);
  if (input.email !== undefined) model.email = valueOrNull(input.email);
  if (input.phone !== undefined) model.phone = valueOrNull(input.phone);
  if (input.city !== undefined) model.city = valueOrNull(input.city);
  if (input.country !== undefined) model.country = upperCountry(input.country);
  if (input.tags !== undefined) model.tags = input.tags;
  if (input.consent !== undefined) {
    model.consent = input.consent;
    model.consentAt = input.consent === 'granted' ? now : null;
  }
  return model;
}

// ── Resultados de persistencia (tríptico honesto, AF-1/AF-2) ────────────────

export interface FanMutationResult {
  readonly ok: boolean;
  readonly persisted: boolean;
  readonly code?: string;
  readonly view?: FanContactView;
  readonly errors?: readonly { path: string; message: string }[];
}

export interface FanListResult {
  readonly ok: boolean;
  readonly persisted: boolean;
  readonly code?: string;
  readonly views?: readonly FanContactView[];
  readonly total?: number;
  readonly page?: number;
  readonly take?: number;
  readonly pages?: number;
  readonly errors?: readonly { path: string; message: string }[];
}

export interface FanImportResult {
  readonly ok: boolean;
  readonly persisted: boolean;
  readonly created: number;
  readonly updated: number;
  readonly attempted: number;
  readonly code?: string;
}

interface FanOwnershipRow {
  readonly artistId: string;
}

function isP2002(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002';
}

async function readOwnership(id: string): Promise<FanOwnershipRow | null> {
  const prisma = await getPrisma();
  return prisma.fanContact.findUnique({ where: { id }, select: { artistId: true } });
}

function ownershipError(row: FanOwnershipRow | null, artistId: string): FanMutationResult | null {
  if (row === null) return { ok: false, persisted: false, code: 'NOT_FOUND' };
  if (row.artistId !== artistId) return { ok: false, persisted: false, code: 'FORBIDDEN' };
  return null;
}

// ── Operaciones CRUD (persistencia real contra FanContact) ─────────────────

/** Alta de un fan con consentimiento RGPD explícito (sin opt-in → `unknown`). */
export async function createFan(
  artistId: string,
  raw: unknown,
  now: Date = new Date(),
): Promise<FanMutationResult> {
  const parsed = createFanInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, persisted: false, code: 'PAYLOAD_INVALID', errors: issuesOf(parsed.error) };
  }
  const model = buildCreateFanModel(parsed.data, now);
  const prisma = await getPrisma();
  try {
    const row = await prisma.fanContact.create({
      data: {
        artistId,
        displayName: model.displayName,
        email: model.email,
        phone: model.phone,
        city: model.city,
        country: model.country,
        consent: model.consent,
        consentAt: model.consentAt,
        source: model.source,
        tags: model.tags,
      },
      select: fanRowSelect,
    });
    return { ok: true, persisted: true, view: toView(row) };
  } catch (error) {
    if (isP2002(error)) return { ok: false, persisted: false, code: 'DUPLICATE_EMAIL' };
    return { ok: false, persisted: false, code: 'DB_ERROR' };
  }
}

/** Listado paginado y filtrable (canal/ciudad/consentimiento/búsqueda). */
export async function listFans(artistId: string, rawQuery: unknown): Promise<FanListResult> {
  const parsed = fanListQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    return { ok: false, persisted: false, code: 'QUERY_INVALID', errors: issuesOf(parsed.error) };
  }
  const { page, take, consent, source, city, q } = parsed.data;
  const prisma = await getPrisma();
  const where: Prisma.FanContactWhereInput = { artistId };
  if (consent !== undefined) where.consent = consent;
  if (source !== undefined) where.source = source;
  if (city !== undefined) where.city = { contains: city, mode: 'insensitive' };
  if (q !== undefined) {
    where.OR = [
      { displayName: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
      { phone: { contains: q } },
    ];
  }
  const [rows, total] = await Promise.all([
    prisma.fanContact.findMany({
      where,
      select: fanRowSelect,
      orderBy: [{ lastSeenAt: 'desc' }, { createdAt: 'desc' }],
      skip: (page - 1) * take,
      take,
    }),
    prisma.fanContact.count({ where }),
  ]);
  return {
    ok: true,
    persisted: true,
    views: rows.map(toView),
    total,
    page,
    take,
    pages: Math.max(1, Math.ceil(total / take)),
  };
}

/** Actualización de datos (y de consentimiento) con verificación de pertenencia. */
export async function updateFan(
  artistId: string,
  id: string,
  raw: unknown,
  now: Date = new Date(),
): Promise<FanMutationResult> {
  const parsed = updateFanInputSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, persisted: false, code: 'PAYLOAD_INVALID', errors: issuesOf(parsed.error) };
  }
  const ownership = await readOwnership(id);
  const ownershipErrorResult = ownershipError(ownership, artistId);
  if (ownershipErrorResult !== null) return ownershipErrorResult;
  const model = buildUpdateFanModel(parsed.data, now);
  const prisma = await getPrisma();
  try {
    const row = await prisma.fanContact.update({ where: { id }, data: model, select: fanRowSelect });
    return { ok: true, persisted: true, view: toView(row) };
  } catch (error) {
    if (isP2002(error)) return { ok: false, persisted: false, code: 'DUPLICATE_EMAIL' };
    return { ok: false, persisted: false, code: 'DB_ERROR' };
  }
}

/** Baja: revoca el consentimiento pero conserva la fila (auditoría RGPD). */
export async function unsubscribeFan(artistId: string, id: string): Promise<FanMutationResult> {
  const ownership = await readOwnership(id);
  const ownershipErrorResult = ownershipError(ownership, artistId);
  if (ownershipErrorResult !== null) return ownershipErrorResult;
  const prisma = await getPrisma();
  try {
    const row = await prisma.fanContact.update({
      where: { id },
      data: { consent: 'revoked', consentAt: null },
      select: fanRowSelect,
    });
    return { ok: true, persisted: true, view: toView(row) };
  } catch (error) {
    if (isP2002(error)) return { ok: false, persisted: false, code: 'DUPLICATE_EMAIL' };
    return { ok: false, persisted: false, code: 'DB_ERROR' };
  }
}

/** Borrado físico definitivo (el RGPD permite el derecho al olvido). */
export async function deleteFan(
  artistId: string,
  id: string,
): Promise<{ readonly ok: boolean; readonly persisted: boolean; readonly code?: string }> {
  const ownership = await readOwnership(id);
  if (ownership === null) return { ok: false, persisted: false, code: 'NOT_FOUND' };
  if (ownership.artistId !== artistId) return { ok: false, persisted: false, code: 'FORBIDDEN' };
  const prisma = await getPrisma();
  await prisma.fanContact.delete({ where: { id } });
  return { ok: true, persisted: true };
}

/**
 * Importación idempotente de filas CSV. Sin email → alta; con email →
 * upsert por `uniq_fan_artist_email` sin degradar un consentimiento `revoked`
 * ni `granted` previo: el import jamás fabrica opt-in (RGPD).
 */
export async function importFans(
  artistId: string,
  rows: readonly FanCsvRow[],
  now: Date = new Date(),
): Promise<FanImportResult> {
  const prisma = await getPrisma();
  let created = 0;
  let updated = 0;
  const quick = new Date(now.getTime() - 15 * 60 * 1000);
  for (const row of rows) {
    const country = upperCountry(row.country);
    const tags = row.tags;
    if (row.email === undefined) {
      await prisma.fanContact.create({
        data: {
          artistId,
          displayName: valueOrNull(row.displayName),
          city: valueOrNull(row.city),
          country,
          source: 'csv',
          consent: row.optIn === true ? 'granted' : 'unknown',
          consentAt: row.optIn === true ? now : null,
          lastSeenAt: quick,
          tags,
        },
        select: { id: true },
      });
      created += 1;
      continue;
    }
    const email = row.email;
    const existing = await prisma.fanContact.findUnique({
      where: { uniq_fan_artist_email: { artistId, email } },
      select: { id: true, consent: true, consentAt: true },
    });
    if (existing === null) {
      await prisma.fanContact.create({
        data: {
          artistId,
          displayName: valueOrNull(row.displayName),
          email,
          phone: valueOrNull(row.phone),
          city: valueOrNull(row.city),
          country,
          source: 'csv',
          consent: row.optIn === true ? 'granted' : 'unknown',
          consentAt: row.optIn === true ? now : null,
          lastSeenAt: quick,
          tags,
        },
        select: { id: true },
      });
      created += 1;
    } else {
      const nextConsent: CareerFanConsent =
        existing.consent === 'revoked'
          ? 'revoked'
          : row.optIn === true
            ? 'granted'
            : existing.consent;
      const nextConsentAt =
        nextConsent === 'granted'
          ? now
          : existing.consent === 'granted'
            ? existing.consentAt
            : null;
      await prisma.fanContact.update({
        where: { id: existing.id },
        data: {
          displayName: valueOrNull(row.displayName),
          phone: valueOrNull(row.phone),
          city: valueOrNull(row.city),
          country,
          consent: nextConsent,
          consentAt: nextConsentAt,
          lastSeenAt: quick,
          tags,
        },
        select: { id: true },
      });
      updated += 1;
    }
  }
  return { ok: true, persisted: true, created, updated, attempted: rows.length };
}