/**
 * ════════════════════════════════════════════════════════════════════════════
 * LEAD SESSION MEMORY — MAMPARO 2: MEMORIA DE SESIÓN SIN AMNESIA (KV STORE)
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva del CEO (2026-11-29): Vinculación determinista entre la sesión web
 * y el webhook de WhatsApp (waRef hash HMAC SHA-256).
 *
 * Persiste los 5 parámetros clave del lead:
 *   1. Tipo de evento (eventType)
 *   2. Fecha (eventDate)
 *   3. Ubicación / Municipio (location)
 *   4. Número de comensales / pax (pax)
 *   5. Presupuesto objetivo (targetBudgetCents)
 *
 * REGLAS CONSTITUCIONALES:
 *  - PROHIBIDO reiniciar saludos institucionales o volver a preguntar datos
 *    ya facilitados.
 *  - Si el cliente salta de Web a WhatsApp, el contexto se recupera mediante
 *    el token seguro firmado HMAC-SHA-256.
 *  - Cero amnesia: almacenamiento dual en memoria y sincronización en disco.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { createHmac, timingSafeEqual } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export interface LeadSessionData {
  readonly sessionId: string;
  readonly waRef: string | null;
  readonly eventType: string | null;
  readonly eventDate: string | null;
  readonly location: string | null;
  readonly pax: number | null;
  readonly targetBudgetCents: number | null;
  readonly providerSlug: string | null;
  readonly selectedMenu: string | null;
  readonly clarificationCount: number;
  readonly agentState: 'ACTIVE' | 'MUTED_FOR_HUMAN';
  readonly hitlStatus: 'NONE' | 'PENDING' | 'CONFIRMED';
  readonly turnsCount: number;
  readonly createdAtIso: string;
  readonly lastUpdatedIso: string;
  readonly historySnippet: readonly string[];
}

const IN_MEMORY_SESSIONS = new Map<string, LeadSessionData>();
const DATA_DIR = path.join(process.cwd(), '.data');
const SESSIONS_FILE = path.join(DATA_DIR, 'lead-session-memory.json');
let diskLoaded = false;

function resolveSigningKey(): string {
  const secret = process.env.EAR_HANDOFF_SECRET || process.env.WHATSAPP_WEBHOOK_SECRET;
  if (typeof secret === 'string' && secret.length >= 16) return secret;
  return 'ear-os-lead-session-hmac-sha256-root-key';
}

/** Carga sesiones del disco si existe el fichero. */
async function loadSessionsFromDisk(): Promise<void> {
  if (diskLoaded) return;
  diskLoaded = true;
  try {
    const raw = await fs.readFile(SESSIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null) {
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'object' && v !== null) {
          IN_MEMORY_SESSIONS.set(k, v as LeadSessionData);
        }
      }
    }
  } catch {
    // Si no existe, continúa silencioso
  }
}

/** Guarda sesiones a disco de forma no bloqueante. */
function schedulePersistToDisk(): void {
  void (async () => {
    try {
      await fs.mkdir(DATA_DIR, { recursive: true });
      const obj: Record<string, LeadSessionData> = {};
      for (const [k, v] of IN_MEMORY_SESSIONS.entries()) {
        obj[k] = v;
      }
      await fs.writeFile(SESSIONS_FILE, JSON.stringify(obj, null, 2), 'utf8');
    } catch {
      // No bloqueante
    }
  })();
}

/** Genera o recupera la sesión activa por sessionId o waRef. */
export function getOrCreateLeadSession(idOrWaRef: string, providerSlug?: string): LeadSessionData {
  void loadSessionsFromDisk();
  const cleanId = idOrWaRef.trim();

  // Buscar coincidencia por key directa o por waRef
  let existing = IN_MEMORY_SESSIONS.get(cleanId);
  if (!existing) {
    for (const session of IN_MEMORY_SESSIONS.values()) {
      if (session.waRef === cleanId) {
        existing = session;
        break;
      }
    }
  }

  if (existing) {
    if (providerSlug && !existing.providerSlug) {
      const updated: LeadSessionData = {
        ...existing,
        providerSlug,
        lastUpdatedIso: new Date().toISOString(),
      };
      IN_MEMORY_SESSIONS.set(cleanId, updated);
      schedulePersistToDisk();
      return updated;
    }
    return existing;
  }

  const now = new Date().toISOString();
  const isWa = cleanId.startsWith('wa-') || cleanId.length === 64; // SHA-256 waRef
  const newSession: LeadSessionData = {
    sessionId: cleanId,
    waRef: isWa ? cleanId : null,
    eventType: null,
    eventDate: null,
    location: null,
    pax: null,
    targetBudgetCents: null,
    providerSlug: providerSlug || null,
    selectedMenu: null,
    clarificationCount: 0,
    agentState: 'ACTIVE',
    hitlStatus: 'NONE',
    turnsCount: 0,
    createdAtIso: now,
    lastUpdatedIso: now,
    historySnippet: [],
  };

  IN_MEMORY_SESSIONS.set(cleanId, newSession);
  schedulePersistToDisk();
  return newSession;
}

/** Actualiza parcialmente los slots de la sesión. */
export function updateLeadSession(
  idOrWaRef: string,
  partial: Partial<LeadSessionData>,
): LeadSessionData {
  const current = getOrCreateLeadSession(idOrWaRef);
  const updated: LeadSessionData = {
    ...current,
    ...partial,
    sessionId: current.sessionId,
    lastUpdatedIso: new Date().toISOString(),
    turnsCount: current.turnsCount + 1,
  };

  IN_MEMORY_SESSIONS.set(current.sessionId, updated);
  if (updated.waRef && updated.waRef !== current.sessionId) {
    IN_MEMORY_SESSIONS.set(updated.waRef, updated);
  }

  schedulePersistToDisk();
  return updated;
}

function isValidCalendarIsoDate(y: number, m: number, d: number): boolean {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Extrae automáticamente los 5 parámetros de un texto de usuario. */
export function extractParamsFromText(
  text: string,
  current: LeadSessionData,
): { readonly updatedSession: LeadSessionData; readonly newlyDiscovered: string[] } {
  const lower = text.toLowerCase();
  const newlyDiscovered: string[] = [];

  let eventType = current.eventType;
  if (!eventType) {
    if (lower.includes('boda') || lower.includes('nupcial') || lower.includes('matrimonio')) {
      eventType = 'boda';
      newlyDiscovered.push('eventType');
    } else if (lower.includes('comunion') || lower.includes('comunión')) {
      eventType = 'comunión';
      newlyDiscovered.push('eventType');
    } else if (lower.includes('cumpleaños') || lower.includes('aniversario') || lower.includes('serenata')) {
      eventType = 'celebración privada';
      newlyDiscovered.push('eventType');
    } else if (lower.includes('empresa') || lower.includes('corporativo') || lower.includes('gala')) {
      eventType = 'evento corporativo';
      newlyDiscovered.push('eventType');
    } else if (lower.includes('festejo') || lower.includes('ayuntamiento') || lower.includes('concierto')) {
      eventType = 'festejo popular';
      newlyDiscovered.push('eventType');
    }
  }

  let eventDate = current.eventDate;
  if (!eventDate) {
    // Regex para ISO (YYYY-MM-DD)
    const isoMatch = text.match(/\b(202[5-9])-(\d{2})-(\d{2})\b/);
    if (isoMatch) {
      const y = Number(isoMatch[1]);
      const m = Number(isoMatch[2]);
      const d = Number(isoMatch[3]);
      if (isValidCalendarIsoDate(y, m, d)) {
        eventDate = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
        newlyDiscovered.push('eventDate');
      }
    } else {
      // Regex para fechas en español: "18 de julio de 2027", "18 julio 2027", "18/07/2027"
      const esMatch =
        text.match(
          /\b(\d{1,2})(?:\s*(?:de\s+|\/\s*)|\s+)(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b(?:\s*(?:de\s+|\/\s*)?(202[5-9])\b)?/i,
        ) ??
        text.match(
          /\b(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(202[5-9]))?\b/,
        );
      if (esMatch) {
        const day = esMatch[1].padStart(2, '0');
        const monthRaw = esMatch[2].toLowerCase();
        const year = esMatch[3] || '2027';
        const monthsMap: Record<string, string> = {
          enero: '01',
          febrero: '02',
          marzo: '03',
          abril: '04',
          mayo: '05',
          junio: '06',
          julio: '07',
          agosto: '08',
          septiembre: '09',
          octubre: '10',
          noviembre: '11',
          diciembre: '12',
        };
        const month = monthsMap[monthRaw] || monthRaw.padStart(2, '0');
        if (isValidCalendarIsoDate(Number(year), Number(month), Number(day))) {
          eventDate = `${year}-${month}-${day}`;
          newlyDiscovered.push('eventDate');
        }
      }
    }
  }

  let location = current.location;
  if (!location) {
    const geoKeywords = [
      'derio',
      'bilbao',
      'bizkaia',
      'vizcaya',
      'txorierri',
      'getxo',
      'madrid',
      'méntrida',
      'mentrida',
      'toledo',
      'barcelona',
      'valencia',
      'sevilla',
    ];
    for (const geo of geoKeywords) {
      if (lower.includes(geo)) {
        location = geo.charAt(0).toUpperCase() + geo.slice(1);
        newlyDiscovered.push('location');
        break;
      }
    }
  }

  let pax = current.pax;
  if (!pax) {
    const paxMatch = text.match(/(\d{1,4})\s*(?:pax|personas|invitados|comensales)/i);
    if (paxMatch) {
      const val = parseInt(paxMatch[1], 10);
      if (val > 0 && val <= 5000) {
        pax = val;
        newlyDiscovered.push('pax');
      }
    }
  }

  let targetBudgetCents = current.targetBudgetCents;
  if (!targetBudgetCents) {
    const budgetMatch = text.match(
      /(\d{1,3}(?:[.\s]\d{3})*|\d{2,6})(?:[.,](\d{2}))?\s*(?:€|euros?\b|eur\b)/i,
    );
    if (budgetMatch) {
      const whole = budgetMatch[1].replace(/[.\s]/g, '');
      const decimals = budgetMatch[2] || '00';
      const cents = parseInt(`${whole}${decimals.slice(0, 2).padEnd(2, '0')}`, 10);
      if (cents > 0) {
        targetBudgetCents = cents;
        newlyDiscovered.push('targetBudgetCents');
      }
    }
  }

  // Menú seleccionado si aplica
  let selectedMenu = current.selectedMenu;
  if (!selectedMenu) {
    if (lower.includes('tradicion') || lower.includes('tradición')) selectedMenu = 'Menú Tradición (145 €)';
    else if (lower.includes('asador') || lower.includes('sarmiento')) selectedMenu = 'Menú Asador (155 €)';
    else if (lower.includes('ezkertza')) selectedMenu = 'Menú Ezkertza (165 €)';
    else if (lower.includes('soberano')) selectedMenu = 'Menú Soberano (185 €)';
    if (selectedMenu) newlyDiscovered.push('selectedMenu');
  }

  const updatedSession = updateLeadSession(current.sessionId, {
    eventType,
    eventDate,
    location,
    pax,
    targetBudgetCents,
    selectedMenu,
  });

  return { updatedSession, newlyDiscovered };
}

/** Devuelve true si la sesión ya tiene datos acumulados para no repetir saludos. */
export function shouldSkipGreeting(session: LeadSessionData): boolean {
  if (session.turnsCount > 0) return true;
  return Boolean(
    session.eventType ||
      session.eventDate ||
      session.location ||
      session.pax ||
      session.targetBudgetCents ||
      session.selectedMenu,
  );
}

/** Genera un token HMAC-SHA-256 con los parámetros de la sesión para saldos Web -> WhatsApp. */
export function generateSessionHandoffToken(session: LeadSessionData): string {
  const payload = {
    sid: session.sessionId,
    et: session.eventType,
    ed: session.eventDate,
    loc: session.location,
    pax: session.pax,
    bg: session.targetBudgetCents,
    ps: session.providerSlug,
    sm: session.selectedMenu,
    ts: Date.now(),
  };

  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = createHmac('sha256', resolveSigningKey()).update(body).digest('base64url');
  return `${body}.${signature}`;
}

/** Restaura y sincroniza la sesión desde un token HMAC recibido en WhatsApp. */
export function restoreSessionFromHandoffToken(token: string): LeadSessionData | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, signature] = parts;

  const expectedSig = createHmac('sha256', resolveSigningKey()).update(body).digest('base64url');
  const bufA = Buffer.from(signature, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  if (bufA.length !== bufB.length || !timingSafeEqual(bufA, bufB)) {
    return null; // Firma inválida
  }

  try {
    const raw = Buffer.from(body, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw);
    const sid = typeof parsed.sid === 'string' ? parsed.sid : `restored-${Date.now()}`;
    return updateLeadSession(sid, {
      eventType: parsed.et || null,
      eventDate: parsed.ed || null,
      location: parsed.loc || null,
      pax: typeof parsed.pax === 'number' ? parsed.pax : null,
      targetBudgetCents: typeof parsed.bg === 'number' ? parsed.bg : null,
      providerSlug: parsed.ps || null,
      selectedMenu: parsed.sm || null,
    });
  } catch {
    return null;
  }
}
