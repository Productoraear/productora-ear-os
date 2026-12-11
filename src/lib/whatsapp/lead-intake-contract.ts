/**
 * ════════════════════════════════════════════════════════════════════════════
 * CONTRATO DEL PAYLOAD `/api/webhooks/call-center-intake` (CAPA PURA)
 * ════════════════════════════════════════════════════════════════════════════
 * El generador de Price-Lock del CEO enviaba a la ruta de intake un cuerpo con
 * otra forma (`source`, `clientName`, `format`, `baseRate`, `deposit`…) que el
 * Zod de la ruta RECHAZABA con 400. Y el `catch {}` vacío del componente
 * convertía ese rechazo en «Lead registrado en n8n ✓»: un verde falso sobre un
 * lead perdido (AF-1 / AF-5).
 *
 * Este módulo contiene el ÚNICO constructor válido del cuerpo, espejo exacto
 * del esquema `leadIntakeSchema` de la ruta:
 *
 *   leadId   8..64  alfanumérico (guiones y guion bajo permitidos)
 *   channel  'whatsapp' | 'call'
 *   intent   3..64  slug en minúsculas [a-z0-9_.-]
 *   surface  'floating_cta' | 'mobile_dock' | 'inline' (opcional)
 *   phone    E.164  ^\+[1-9]\d{6,14}$
 *   origin   pathname sin query ni fragmento ^\/[A-Za-z0-9\-._~/%]*$
 *   timestamp ISO-8601
 *
 * INV-14 / SEC-8: aquí NO viaja ningún dato del cliente final (ni su teléfono,
 * ni su nombre, ni el importe). El intake alimenta el workflow n8n con la línea
 * pública de centralita; el detalle comercial viaja por WhatsApp, no por la API.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { CENTRALITA_EAR_OS } from '../constants/ear-os-ssot';

/** Tipos que acepta el `z.enum` de la ruta. */
export type LeadIntakeChannel = 'whatsapp' | 'call';
export type LeadIntakeSurface = 'floating_cta' | 'mobile_dock' | 'inline';

/** Cuerpo exacto que espera `leadIntakeSchema`. */
export interface LeadIntakePayload {
  leadId: string;
  channel: LeadIntakeChannel;
  intent: string;
  surface?: LeadIntakeSurface;
  phone: string;
  origin: string;
  timestamp: string;
}

export interface BuildLeadIntakeInput {
  /** Idempotencia: el mismo `leadId` en 10 min no genera un segundo lead. */
  readonly leadId: string;
  readonly channel?: LeadIntakeChannel;
  readonly intent: string;
  readonly surface?: LeadIntakeSurface;
  /** Ruta de origen SIN query ni fragmento (se recorta si llega completa). */
  readonly origin: string;
  /** Teléfono E.164. Por defecto, la centralita oficial del SSOT. */
  readonly phone?: string;
  /** Instante ISO-8601 (por defecto, ahora). */
  readonly timestamp?: string;
}

const LEAD_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
const INTENT_PATTERN = /^[a-z0-9_.-]{3,64}$/;
const PHONE_PATTERN = /^\+[1-9]\d{6,14}$/;
const ORIGIN_PATTERN = /^\/[A-Za-z0-9\-._~/%]*$/;

/** Prefijo del `leadId` del generador de Price-Lock. */
export const LEAD_INTAKE_ID_PREFIX = 'wa-pricelock';

/**
 * Teléfono de centralita en E.164. `CENTRALITA_EAR_OS` se publica con espacios
 * («+34 693 693 048»), forma que el esquema de la ruta NO admite.
 */
export const CENTRALITA_E164 = CENTRALITA_EAR_OS.replace(/[^\d+]/g, '');

/** Extrae el pathname de un origen absoluto o relativo; `null` si es ilegible. */
export function toOriginPathname(value: string): string | null {
  try {
    const candidate = value.startsWith('/') ? value : new URL(value).pathname;
    const pathname = candidate.split(/[?#]/)[0] ?? '';
    return ORIGIN_PATTERN.test(pathname) ? pathname : null;
  } catch {
    return null;
  }
}

/**
 * Construye un `leadId` determinista y válido para el esquema (≥ 8 caracteres).
 * Dos llamadas en el mismo milisegundo producen el mismo id: es intencional,
 * la deduplicación de la ruta lo absorbe.
 */
export function buildLeadIntakeId(
  seed: number | string,
  prefix: string = LEAD_INTAKE_ID_PREFIX,
): string {
  const suffix = String(seed).replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
  const candidate = `${prefix}-${suffix || Date.now()}`;
  return LEAD_ID_PATTERN.test(candidate) ? candidate : `${prefix}-${Date.now()}`;
}

/**
 * Construye el cuerpo del intake y lo valida contra el MISMO contrato que
 * aplica la ruta. Lanza `Error` con el campo culpable si no compila: el
 * llamador debe mostrar un aviso honesto, nunca un éxito inventado.
 */
export function buildLeadIntakePayload(input: BuildLeadIntakeInput): LeadIntakePayload {
  const origin = toOriginPathname(input.origin);
  if (origin === null) {
    throw new Error('origin debe ser un pathname sin query ni fragmento (ej: /admin/whatsapp).');
  }

  const leadId = input.leadId.trim();
  if (!LEAD_ID_PATTERN.test(leadId)) {
    throw new Error('leadId debe ser alfanumérico de 8 a 64 caracteres (guiones y guion bajo permitidos).');
  }

  const intent = input.intent.trim().toLowerCase();
  if (!INTENT_PATTERN.test(intent)) {
    throw new Error('intent debe ser un slug en minúsculas de 3 a 64 caracteres.');
  }

  const phone = input.phone ?? CENTRALITA_E164;
  if (!PHONE_PATTERN.test(phone)) {
    throw new Error('phone debe estar en E.164 (ej: +34693693048).');
  }

  const timestamp = input.timestamp ?? new Date().toISOString();
  if (Number.isNaN(Date.parse(timestamp))) {
    throw new Error('timestamp debe ser ISO-8601.');
  }

  const payload: LeadIntakePayload = {
    leadId,
    channel: input.channel ?? 'whatsapp',
    intent,
    phone,
    origin,
    timestamp,
  };

  if (input.surface !== undefined) payload.surface = input.surface;

  return payload;
}

/** Resultado normalizado de la ruta (202 con verdad explícita). */
export interface LeadIntakeOutcome {
  readonly ok: boolean;
  readonly accepted: boolean;
  readonly delivered: boolean | null;
  readonly deduplicated: boolean;
  readonly message: string;
}

/**
 * Traduce la respuesta de la ruta a una verdad legible por el CEO.
 *
 * `delivered === true` ⇒ entregado a n8n. `false` ⇒ en la DLQ (se reintenta).
 * `null` ⇒ despacho diferido: ni éxito ni fracaso todavía (AF-1).
 */
export function describeLeadIntakeResponse(status: number, body: unknown): LeadIntakeOutcome {
  const record = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const delivered = typeof record.delivered === 'boolean' ? record.delivered : null;
  const deduplicated = record.deduplicated === true;

  if (!Number.isFinite(status) || status < 200 || status >= 300) {
    const detalle = typeof record.error === 'string' ? record.error : `HTTP ${status}`;
    return {
      ok: false,
      accepted: false,
      delivered: null,
      deduplicated,
      message: `n8n no registró el lead (${detalle}). Envía el enlace por WhatsApp y reintenta.`,
    };
  }

  if (delivered === true) {
    return {
      ok: true,
      accepted: true,
      delivered: true,
      deduplicated,
      message: deduplicated
        ? 'Lead ya registrado en n8n (duplicado absorbido).'
        : 'Lead registrado en n8n.',
    };
  }

  if (delivered === null) {
    return {
      ok: true,
      accepted: true,
      delivered: null,
      deduplicated,
      message: 'Lead aceptado; entrega a n8n diferida (se reintenta en segundo plano).',
    };
  }

  return {
    ok: false,
    accepted: true,
    delivered: false,
    deduplicated,
    message: 'Lead aceptado pero NO entregado a n8n: queda en la cola de reintentos.',
  };
}
