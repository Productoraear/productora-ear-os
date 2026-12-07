/**
 * ════════════════════════════════════════════════════════════════════════════
 * PERSISTENCIA DEL CALENDARIO POR ENTIDAD · EAR OS S-CLASS
 * ════════════════════════════════════════════════════════════════════════════
 * Sustituye el `Map<string, ...>` volátil de `vendorCalendarActions.ts`, que:
 *   1. Sembraba a TODOS los proveedores con las fechas reservadas de Edwin
 *      (`['2026-10-12','2026-10-25','2026-11-15']`) — fuga de agenda cruzada.
 *   2. Perdía los bloqueos en cada cold start del servidor.
 *
 * Aquí:
 *   · Cada entidad vive bajo su clave `kind:slug` (aislamiento total).
 *   · Persistencia durable en disco (`.data/entity-calendars.json`), escritura
 *     atómica (tmp + rename) y mutaciones serializadas en proceso.
 *   · Cold start NUNCA inventa fechas: un registro nuevo nace vacío.
 *   · Fallback a memoria si el FS es de solo lectura (edge/CI) sin romper la UX.
 *
 * SOLO SERVIDOR. No importar desde componentes `'use client'`.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';

import type {
  CalendarEntityKind,
  EntityCalendarRecord,
  EntitySlotReservationResult,
} from '@/lib/calendar/entity-calendar-types';
import {
  CALENDAR_MAX_SERVICES_PER_DAY,
  findTimeSlot,
} from '@/lib/calendar/entity-calendar-types';

const STORE_FILE =
  process.env.EAR_ENTITY_CALENDAR_STORE?.trim() ||
  path.join(process.cwd(), '.data', 'entity-calendars.json');

type CalendarStoreShape = Record<string, EntityCalendarRecord>;

interface StoreCache {
  loaded: boolean;
  data: CalendarStoreShape;
}

interface ExternalIcalSyncCacheEntry {
  readonly syncedAt: number;
  readonly url: string;
  readonly externalDates: readonly string[];
}

export interface ExternalIcalSyncResult {
  readonly synced: boolean;
  readonly fromCache: boolean;
  readonly externalDates: readonly string[];
  readonly record: EntityCalendarRecord;
  readonly error?: string;
}

const EXTERNAL_ICAL_TTL_MS = 5 * 60 * 1000;
const EXTERNAL_ICAL_TIMEOUT_MS = 6000;
const MAX_VEVENT_SPAN_DAYS = 366;

const globalCache = globalThis as typeof globalThis & {
  __earEntityCalendarCache?: StoreCache;
  __earEntityCalendarQueue?: Promise<unknown>;
  __earExternalIcalSyncCache?: Map<string, ExternalIcalSyncCacheEntry>;
};

const cache: StoreCache = (globalCache.__earEntityCalendarCache ??= { loaded: false, data: {} });
const externalIcalCache: Map<string, ExternalIcalSyncCacheEntry> = (globalCache.__earExternalIcalSyncCache ??=
  new Map<string, ExternalIcalSyncCacheEntry>());

/** Serializa mutaciones para erradicar lost-updates bajo concurrencia. */
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const previous = globalCache.__earEntityCalendarQueue ?? Promise.resolve();
  const next = previous.then(task, task);
  globalCache.__earEntityCalendarQueue = next.catch(() => undefined);
  return next;
}

/** Slug canónico: minúsculas, alfanumérico y guiones. `null` si es inseguro. */
export function sanitizeEntitySlug(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  const normalized = decoded.trim().toLowerCase();
  if (!normalized || normalized.length > 120) return null;
  if (!/^[a-z0-9][a-z0-9-]*$/.test(normalized)) return null;
  return normalized;
}

/** Clave canónica de aislamiento. */
export function calendarKey(kind: CalendarEntityKind, slug: string): string {
  return `${kind}:${slug}`;
}

/** Valida `YYYY-MM-DD` real (rechaza 2026-02-31). */
export function isValidIsoDate(raw: string | null | undefined): raw is string {
  if (typeof raw !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const parsed = new Date(`${raw}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === raw;
}

function sortedUnique(values: readonly string[]): string[] {
  return Array.from(new Set(values)).sort();
}

function emptyRecord(
  kind: CalendarEntityKind,
  slug: string,
  displayName: string,
): EntityCalendarRecord {
  return {
    kind,
    slug,
    displayName,
    blockedDates: [],
    reservedSlots: {},
    confirmedDates: [],
    externalIcalUrl: null,
    updatedAt: new Date().toISOString(),
  };
}

async function loadFromDisk(): Promise<void> {
  if (cache.loaded) return;
  try {
    const raw = await fs.readFile(STORE_FILE, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const result: CalendarStoreShape = {};
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        if (!value || typeof value !== 'object') continue;
        const record = value as Partial<EntityCalendarRecord>;
        if (typeof record.kind !== 'string' || typeof record.slug !== 'string') continue;
        result[key] = {
          kind: record.kind as CalendarEntityKind,
          slug: record.slug,
          displayName: typeof record.displayName === 'string' ? record.displayName : record.slug,
          blockedDates: Array.isArray(record.blockedDates)
            ? sortedUnique(record.blockedDates.filter(isValidIsoDate))
            : [],
          reservedSlots:
            record.reservedSlots && typeof record.reservedSlots === 'object'
              ? Object.fromEntries(
                  Object.entries(record.reservedSlots)
                    .filter(([date]) => isValidIsoDate(date))
                    .map(([date, slots]) => [
                      date,
                      Array.isArray(slots)
                        ? sortedUnique(slots.filter((s): s is string => typeof s === 'string'))
                        : [],
                    ]),
                )
              : {},
          confirmedDates: Array.isArray(record.confirmedDates)
            ? sortedUnique(record.confirmedDates.filter(isValidIsoDate))
            : [],
          externalIcalUrl:
            typeof record.externalIcalUrl === 'string' ? record.externalIcalUrl : null,
          updatedAt:
            typeof record.updatedAt === 'string' ? record.updatedAt : new Date().toISOString(),
        };
      }
      cache.data = result;
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT') {
      console.warn('[entityCalendarStore] store ilegible, se opera en memoria:', code ?? error);
    }
  } finally {
    cache.loaded = true;
  }
}

async function persistToDisk(): Promise<void> {
  try {
    await fs.mkdir(path.dirname(STORE_FILE), { recursive: true });
    const tmp = `${STORE_FILE}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(cache.data, null, 2), 'utf8');
    await fs.rename(tmp, STORE_FILE);
  } catch (error) {
    // FS de solo lectura (CI/edge): la memoria mantiene la sesión viva.
    console.warn('[entityCalendarStore] persistencia no disponible:', error);
  }
}

/**
 * Devuelve el calendario de una entidad. Crea el registro vacío si no existe.
 * NUNCA inyecta fechas ajenas (la semilla contaminante de Edwin queda erradicada).
 */
export async function getEntityCalendar(
  kind: CalendarEntityKind,
  slug: string,
  displayName?: string,
): Promise<EntityCalendarRecord> {
  await loadFromDisk();
  const key = calendarKey(kind, slug);
  const existing = cache.data[key];
  if (existing) {
    if (displayName && displayName.trim() && existing.displayName !== displayName) {
      existing.displayName = displayName.trim();
    }
    return existing;
  }

  const created = emptyRecord(kind, slug, displayName?.trim() || slug);
  cache.data[key] = created;
  await enqueue(persistToDisk);
  return created;
}

/** Alterna el bloqueo de una fecha (día completo) para UNA entidad. */
export async function toggleEntityDateBlock(
  kind: CalendarEntityKind,
  slug: string,
  date: string,
  displayName?: string,
): Promise<{ record: EntityCalendarRecord; action: 'block' | 'unblock'; date: string } | null> {
  if (!isValidIsoDate(date)) return null;
  const record = await getEntityCalendar(kind, slug, displayName);

  const action = await enqueue(async (): Promise<'block' | 'unblock'> => {
    const index = record.blockedDates.indexOf(date);
    if (index >= 0) {
      record.blockedDates.splice(index, 1);
      record.confirmedDates = record.confirmedDates.filter((d) => d !== date);
      record.updatedAt = new Date().toISOString();
      await persistToDisk();
      return 'unblock';
    }
    record.blockedDates = sortedUnique([...record.blockedDates, date]);
    record.updatedAt = new Date().toISOString();
    await persistToDisk();
    return 'block';
  });

  return { record, action, date };
}

/** Reemplaza la lista completa de bloqueos (importación iCal / conciliación). */
export async function setEntityBlockedDates(
  kind: CalendarEntityKind,
  slug: string,
  dates: readonly string[],
  displayName?: string,
): Promise<EntityCalendarRecord> {
  const record = await getEntityCalendar(kind, slug, displayName);
  await enqueue(async () => {
    record.blockedDates = sortedUnique(dates.filter(isValidIsoDate));
    record.updatedAt = new Date().toISOString();
    await persistToDisk();
  });
  return record;
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  // IPv6 loopback, unspecified, ULA (fc00::/7), link-local (fe80::/10), IPv4-mapped
  if (host.includes(':')) {
    if (
      host === '::1' ||
      host === '::' ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe8') ||
      host.startsWith('fe9') ||
      host.startsWith('fea') ||
      host.startsWith('feb') ||
      host.startsWith('::ffff:')
    ) {
      return true;
    }
    return false;
  }

  // IPv4 private / loopback / link-local / CGNAT / unspecified
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  return false;
}

/**
 * Normaliza `webcal://` / `webcals://` a `https://` y valida SSRF-safe.
 * Rechaza esquemas no-HTTPS, localhost e IPs privadas/link-local.
 */
export function normalizeExternalIcalUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const normalizedScheme = trimmed.replace(/^webcals?:\/\//i, 'https://');
  if (normalizedScheme.length > 500) return null;

  let parsed: URL;
  try {
    parsed = new URL(normalizedScheme);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') return null;
  if (isPrivateOrLocalHostname(parsed.hostname)) return null;

  return parsed.toString().slice(0, 500);
}

interface ParsedIcalDateToken {
  readonly isoDate: string;
  readonly isAllDay: boolean;
  readonly isMidnight: boolean;
}

function parseIcalDateLine(line: string): ParsedIcalDateToken | null {
  const colonIdx = line.indexOf(':');
  if (colonIdx < 0) return null;

  const metaPart = line.slice(0, colonIdx).toUpperCase();
  const valuePart = line.slice(colonIdx + 1).trim();

  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?$/i.exec(valuePart);
  if (!match) return null;

  const isoDate = `${match[1]}-${match[2]}-${match[3]}`;
  if (!isValidIsoDate(isoDate)) return null;

  const hasTime = typeof match[4] === 'string';
  const isAllDay = !hasTime || metaPart.includes('VALUE=DATE');
  const isMidnight = hasTime && match[4] === '00' && match[5] === '00' && match[6] === '00';

  return { isoDate, isAllDay, isMidnight };
}

function shiftIsoDateDays(isoDate: string, deltaDays: number): string {
  const dt = new Date(`${isoDate}T00:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

/**
 * Parsea un feed RFC 5545 `.ics` y devuelve fechas `YYYY-MM-DD` ocupadas.
 * - Soporta `DTSTART` / `DTEND` en `YYYYMMDD`, `YYYYMMDDTHHMMSSZ` y `TZID=...:YYYYMMDD...`.
 * - Respeta `DTEND` exclusivo en eventos de día completo (resta 1 día para no bloquear el día siguiente).
 * - Ignora bloques `VEVENT` con `STATUS:CANCELLED`.
 */
export function parseIcalBlockedDates(icsText: string): string[] {
  if (!icsText || typeof icsText !== 'string') return [];

  // RFC 5545 §3.1: desdoblar líneas continuadas (CRLF + espacio/tab).
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const dates: string[] = [];
  let inEvent = false;
  let cancelled = false;
  let startToken: ParsedIcalDateToken | null = null;
  let endToken: ParsedIcalDateToken | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const upper = line.toUpperCase();
    if (upper === 'BEGIN:VEVENT') {
      inEvent = true;
      cancelled = false;
      startToken = null;
      endToken = null;
      continue;
    }

    if (upper === 'END:VEVENT') {
      if (inEvent && !cancelled && startToken) {
        let endIso = endToken ? endToken.isoDate : startToken.isoDate;
        if (endToken && (endToken.isAllDay || startToken.isAllDay || endToken.isMidnight)) {
          const exclusiveAdjusted = shiftIsoDateDays(endToken.isoDate, -1);
          endIso = exclusiveAdjusted < startToken.isoDate ? startToken.isoDate : exclusiveAdjusted;
        }
        if (endIso < startToken.isoDate) {
          endIso = startToken.isoDate;
        }

        let cursor = startToken.isoDate;
        for (let step = 0; step < MAX_VEVENT_SPAN_DAYS; step += 1) {
          dates.push(cursor);
          if (cursor >= endIso) break;
          cursor = shiftIsoDateDays(cursor, 1);
        }
      }
      inEvent = false;
      continue;
    }

    if (!inEvent) continue;

    if (upper.startsWith('STATUS:')) {
      const statusVal = upper.slice('STATUS:'.length).trim();
      if (statusVal === 'CANCELLED') {
        cancelled = true;
      }
      continue;
    }

    if (upper.startsWith('DTSTART:') || upper.startsWith('DTSTART;')) {
      startToken = parseIcalDateLine(line);
      continue;
    }

    if (upper.startsWith('DTEND:') || upper.startsWith('DTEND;')) {
      endToken = parseIcalDateLine(line);
    }
  }

  return sortedUnique(dates);
}

/** Guarda la URL del feed externo Google/Apple/Outlook/Calendly/TPV de la entidad. */
export async function setEntityExternalIcal(
  kind: CalendarEntityKind,
  slug: string,
  icalUrl: string | null,
  displayName?: string,
): Promise<EntityCalendarRecord> {
  const record = await getEntityCalendar(kind, slug, displayName);
  const key = calendarKey(kind, slug);
  await enqueue(async () => {
    record.externalIcalUrl = normalizeExternalIcalUrl(icalUrl);
    record.updatedAt = new Date().toISOString();
    externalIcalCache.delete(key);
    await persistToDisk();
  });
  return record;
}

/**
 * Sincroniza un feed externo `.ics` / `webcal://` hacia `blockedDates` de la entidad
 * con caché TTL de 5 minutos en memoria y modo fail-open ante errores de red.
 * Nunca elimina `blockedDates` manuales ni `confirmedDates` / `reservedSlots` pagados.
 */
export async function syncExternalIcalToEntity(
  kind: CalendarEntityKind,
  slug: string,
  options?: { readonly force?: boolean; readonly displayName?: string },
): Promise<ExternalIcalSyncResult> {
  const record = await getEntityCalendar(kind, slug, options?.displayName);
  const safeUrl = normalizeExternalIcalUrl(record.externalIcalUrl);
  if (!safeUrl) {
    return { synced: false, fromCache: false, externalDates: [], record };
  }

  const key = calendarKey(kind, slug);
  const cached = externalIcalCache.get(key);
  const now = Date.now();
  if (
    !options?.force &&
    cached &&
    cached.url === safeUrl &&
    now - cached.syncedAt < EXTERNAL_ICAL_TTL_MS
  ) {
    return {
      synced: true,
      fromCache: true,
      externalDates: cached.externalDates,
      record,
    };
  }

  try {
    const response = await fetch(safeUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(EXTERNAL_ICAL_TIMEOUT_MS),
      headers: {
        Accept: 'text/calendar, text/plain;q=0.9, */*;q=0.1',
        'User-Agent': 'EAR-OS-CalendarSync/1.0',
      },
    });

    if (!response.ok) {
      return {
        synced: false,
        fromCache: false,
        externalDates: cached?.externalDates ?? [],
        record,
        error: `HTTP ${response.status}`,
      };
    }

    const icsText = await response.text();
    const externalDates = parseIcalBlockedDates(icsText);
    const previousExternalSet = new Set(cached?.externalDates ?? []);
    const nextExternalSet = new Set(externalDates);

    await enqueue(async () => {
      const preservedManual = record.blockedDates.filter(
        (date) => !previousExternalSet.has(date) || nextExternalSet.has(date),
      );
      const merged = sortedUnique([...preservedManual, ...externalDates]);
      const changed =
        merged.length !== record.blockedDates.length ||
        merged.some((d, idx) => d !== record.blockedDates[idx]);

      if (changed) {
        record.blockedDates = merged;
        record.updatedAt = new Date().toISOString();
        await persistToDisk();
      }
    });

    externalIcalCache.set(key, {
      syncedAt: now,
      url: safeUrl,
      externalDates,
    });

    return {
      synced: true,
      fromCache: false,
      externalDates,
      record,
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[entityCalendarStore] external iCal sync fail-open (${key}):`, message);
    return {
      synced: false,
      fromCache: false,
      externalDates: cached?.externalDates ?? [],
      record,
      error: message,
    };
  }
}

/**
 * Reserva atómica de una franja de UNA entidad.
 * Reglas: día no bloqueado, franja canónica existente, sin duplicado,
 * tope de 6 servicios/día con buffer de 30 min.
 */
export async function reserveEntitySlot(
  kind: CalendarEntityKind,
  slug: string,
  date: string,
  timeSlot: string,
  displayName?: string,
): Promise<EntitySlotReservationResult> {
  const normalizedSlot = timeSlot.trim().slice(0, 5);
  const slot = findTimeSlot(normalizedSlot);
  if (!isValidIsoDate(date) || !slot) {
    return { success: false, date, timeSlot: normalizedSlot, reason: 'INVALID_INPUT', bookedSlots: [] };
  }

  const record = await getEntityCalendar(kind, slug, displayName);

  return enqueue(async (): Promise<EntitySlotReservationResult> => {
    const booked = record.reservedSlots[date] ?? [];

    if (record.blockedDates.includes(date)) {
      return { success: false, date, timeSlot: slot.startTime, reason: 'FULL_DAY_BLOCKED', bookedSlots: booked };
    }
    if (booked.includes(slot.startTime)) {
      return { success: false, date, timeSlot: slot.startTime, reason: 'ALREADY_RESERVED', bookedSlots: booked };
    }
    if (booked.length >= CALENDAR_MAX_SERVICES_PER_DAY) {
      return { success: false, date, timeSlot: slot.startTime, reason: 'MAX_DAILY_CAP_REACHED', bookedSlots: booked };
    }

    const next = sortedUnique([...booked, slot.startTime]);
    record.reservedSlots[date] = next;
    record.confirmedDates = sortedUnique([...record.confirmedDates, date]);
    record.updatedAt = new Date().toISOString();
    await persistToDisk();

    return { success: true, date, timeSlot: slot.startTime, reason: 'RESERVED', bookedSlots: next };
  });
}

/** Libera una reserva (cancelación / reembolso). */
export async function releaseEntitySlot(
  kind: CalendarEntityKind,
  slug: string,
  date: string,
  timeSlot: string,
): Promise<EntitySlotReservationResult> {
  const normalizedSlot = timeSlot.trim().slice(0, 5);
  if (!isValidIsoDate(date) || !findTimeSlot(normalizedSlot)) {
    return { success: false, date, timeSlot: normalizedSlot, reason: 'INVALID_INPUT', bookedSlots: [] };
  }
  const record = await getEntityCalendar(kind, slug);

  return enqueue(async (): Promise<EntitySlotReservationResult> => {
    const booked = record.reservedSlots[date] ?? [];
    const next = booked.filter((slot) => slot !== normalizedSlot);
    if (next.length === 0) {
      delete record.reservedSlots[date];
      record.confirmedDates = record.confirmedDates.filter((d) => d !== date);
    } else {
      record.reservedSlots[date] = next;
    }
    record.updatedAt = new Date().toISOString();
    await persistToDisk();
    return {
      success: true,
      date,
      timeSlot: normalizedSlot,
      reason: 'RESERVED' as const,
      bookedSlots: next,
    };
  });
}

/** Instantánea de todos los calendarios (telemetría / panel admin). */
export async function listEntityCalendars(): Promise<readonly EntityCalendarRecord[]> {
  await loadFromDisk();
  return Object.values(cache.data);
}

/** Borra un calendario (solo operaciones de soporte/admin). */
export async function deleteEntityCalendar(
  kind: CalendarEntityKind,
  slug: string,
): Promise<boolean> {
  await loadFromDisk();
  const key = calendarKey(kind, slug);
  if (!cache.data[key]) return false;
  return enqueue(async () => {
    delete cache.data[key];
    await persistToDisk();
    return true;
  });
}

/** Fija explícitamente el estado de bloqueo de una fecha (idempotente). */
export async function setEntityDateBlock(
  kind: CalendarEntityKind,
  slug: string,
  date: string,
  blocked: boolean,
  displayName?: string,
): Promise<EntityCalendarRecord | null> {
  if (!isValidIsoDate(date)) return null;
  const record = await getEntityCalendar(kind, slug, displayName);

  await enqueue(async () => {
    const isBlocked = record.blockedDates.includes(date);
    if (blocked && !isBlocked) {
      record.blockedDates = sortedUnique([...record.blockedDates, date]);
    } else if (!blocked && isBlocked) {
      record.blockedDates = record.blockedDates.filter((d) => d !== date);
      record.confirmedDates = record.confirmedDates.filter((d) => d !== date);
    }
    record.updatedAt = new Date().toISOString();
    await persistToDisk();
  });

  return record;
}
