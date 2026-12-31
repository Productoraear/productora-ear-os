import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  TARIFA_BASE_SOLISTA_EUR,
} from '../constants/ear-os-ssot';
import {
  PROVINCES_52_NEIGHBORS,
  haversineKm,
  normalizeProvinceKey,
} from '../matching/neighbor-provinces-geo';

export const CONCIERGE_MAX_HISTORY_TURNS = 8;

export const ConciergeErrorCodeSchema = z.enum([
  'INVALID_EVENT_DATE',
  'OUT_OF_BOUNDS_QUOTE',
  'PAYMENT_REQUIRED',
  'INVALID_PAYLOAD',
  'RATE_LIMITED',
  'FORBIDDEN',
  'SERVICE_UNAVAILABLE',
]);

export type ConciergeErrorCode = z.infer<typeof ConciergeErrorCodeSchema>;

export const ConciergeHistoryTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(2000),
});

export const ConciergeChatRequestSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  sessionId: z.string().trim().max(120).optional(),
  pathname: z.string().trim().max(300).optional(),
  history: z.array(ConciergeHistoryTurnSchema).max(40).optional(),
  activeEntity: z
    .object({
      name: z.string().trim().max(160).optional(),
      type: z.string().trim().max(80).optional(),
      location: z.string().trim().max(160).optional(),
      asin: z.string().trim().max(64).optional(),
    })
    .optional(),
  adminAssistantMode: z.boolean().optional(),
  sendEmailSummary: z.boolean().optional(),
  paymentConfirmed: z.boolean().optional(),
  isPaidCategoryClient: z.boolean().optional(),
  emailSummaryRequest: z
    .object({
      recipientEmail: z.string().trim().email().max(180).optional(),
      paymentConfirmed: z.boolean().optional(),
      isPaidCategoryClient: z.boolean().optional(),
    })
    .optional(),
});

export const ConciergeApiErrorSchema = z.object({
  ok: z.literal(false),
  errorCode: ConciergeErrorCodeSchema,
  traceId: z.string().uuid(),
  error: z.string().min(1),
});

const SPANISH_MONTHS: Record<string, number> = {
  enero: 1,
  febrero: 2,
  feb: 2,
  marzo: 3,
  abril: 4,
  abr: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Validación determinista de fechas en texto libre antes de invocar al LLM.
 * Rechaza fechas imposibles (ej. 31 feb, 31 abr) o fechas pasadas explícitas.
 */
export function validateConciergeDateInText(text: string):
  | { valid: true }
  | { valid: false; errorCode: 'INVALID_EVENT_DATE'; reason: string } {
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  // 1) ISO YYYY-MM-DD
  const isoMatch = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(text);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (!isValidCalendarDate(y, m, d)) {
      return {
        valid: false,
        errorCode: 'INVALID_EVENT_DATE',
        reason: `La fecha ${isoMatch[0]} no existe en el calendario.`,
      };
    }
    if (Date.UTC(y, m - 1, d) < todayUtc) {
      return {
        valid: false,
        errorCode: 'INVALID_EVENT_DATE',
        reason: `La fecha ${isoMatch[0]} es anterior al día de hoy.`,
      };
    }
  }

  // 2) DD/MM/YYYY o DD-MM-YYYY (sin solaparse con la cola de YYYY-MM-DD)
  const dmyMatch = /(?<!\d[/-])\b(\d{1,2})[/-](\d{1,2})(?:[/-](20\d{2}))?\b/.exec(text);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = dmyMatch[3] ? Number(dmyMatch[3]) : now.getUTCFullYear();
    if (!isValidCalendarDate(y, m, d)) {
      return {
        valid: false,
        errorCode: 'INVALID_EVENT_DATE',
        reason: `La fecha ${dmyMatch[0]} no es válida en el calendario.`,
      };
    }
    if (dmyMatch[3] && Date.UTC(y, m - 1, d) < todayUtc) {
      return {
        valid: false,
        errorCode: 'INVALID_EVENT_DATE',
        reason: `La fecha ${dmyMatch[0]} ya ha pasado.`,
      };
    }
  }

  // 3) "31 de febrero", "31 feb", "31 de abril", "31 abr"
  const textDateMatch =
    /\b(\d{1,2})\s*(?:de\s+)?(enero|febrero|feb|marzo|abril|abr|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)(?:\s+(?:de\s+)?(20\d{2}))?\b/i.exec(
      text
    );
  if (textDateMatch) {
    const d = Number(textDateMatch[1]);
    const monthName = textDateMatch[2].toLowerCase();
    const m = SPANISH_MONTHS[monthName];
    const y = textDateMatch[3] ? Number(textDateMatch[3]) : now.getUTCFullYear();
    if (!m || !isValidCalendarDate(y, m, d)) {
      return {
        valid: false,
        errorCode: 'INVALID_EVENT_DATE',
        reason: `La fecha "${textDateMatch[0]}" no existe en el calendario.`,
      };
    }
  }

  return { valid: true };
}

/**
 * Purga cualquier jerga técnica o referencia prohibida en la salida pública.
 */
export function sanitizeConciergePublicReply(
  reply: string,
  options?: { isAdminMode?: boolean; isEzkertzaFicha?: boolean }
): string {
  if (options?.isAdminMode) {
    return reply.trim();
  }
  let cleaned = reply
    .replace(/\bPrice-?Lock\b/gi, 'señal deducible')
    .replace(/\bS-Class\b/gi, 'de alta gama')
    .replace(/\bSSOT\b/gi, 'tarifa oficial')
    .replace(/\bSHA-256\b/gi, 'verificación segura')
    .replace(/\bSplit\s+Soberano\b/gi, 'reparto transparente')
    .replace(/\bW\/pax\b/gi, 'potencia calibrada')
    .replace(/\bdB\s*SPL\b/gi, 'nivel sonoro calibrado')
    .replace(/\bLey\s+37\/2003\b/gi, 'normativa acústica')
    .replace(/\brider\s+ac[uú]stico\b/gi, 'ficha de sonido')
    .replace(/\bCAD\s*2D\b/gi, 'diseño de mesas')
    .replace(/\bLCSP\b/gi, 'contratación pública')
    .replace(/\bOtzarreta\b/gi, 'Ezkertza Berria')
    .replace(/\bZarautz\b/gi, 'Derio (Bizkaia)')
    .replace(/\bPENDING_ACK\b/gi, 'pendiente de confirmación')
    .replace(/\bCaja Negra\b/gi, 'asistente de presupuesto');

  if (options?.isEzkertzaFicha) {
    cleaned = cleaned.replace(/Split\s*80\/10\/10/gi, 'acuerdo directo');
  }
  return cleaned.trim();
}

export function resolveConciergeProviderPhone(provider: {
  phone?: string | null;
  isPaid?: boolean;
  isClaimed?: boolean;
  acceptDirectPhoneTransfer?: boolean;
}): string {
  const isPaidProvider = Boolean(provider.isPaid || provider.isClaimed);
  if (
    isPaidProvider &&
    provider.acceptDirectPhoneTransfer === true &&
    typeof provider.phone === 'string' &&
    provider.phone.trim().length >= 9
  ) {
    return provider.phone.trim();
  }
  return CENTRALITA_EAR_OS;
}

export function canSendConciergeEmailSummary(input?: {
  paymentConfirmed?: boolean;
  isPaidCategoryClient?: boolean;
}): boolean {
  if (!input) return false;
  return input.paymentConfirmed === true || input.isPaidCategoryClient === true;
}

export function detectWeddingPlannerMultiService(
  message: string,
  history: readonly { role: 'user' | 'assistant'; content: string }[] = []
): { isPlanner: boolean; serviceCount: number; preloadedBudgetHref: string | null } {
  const combined = `${history.map((h) => h.content).join(' ')} ${message}`.toLowerCase();
  const isPlanner =
    /\b(wedding\s*planner|agencia|organizador|organizadora|coordinador|coordinadora)\b/i.test(
      combined
    );
  if (!isPlanner) {
    return { isPlanner: false, serviceCount: 0, preloadedBudgetHref: null };
  }
  const serviceTokens = [
    'finca',
    'catering',
    'mariachi',
    'fotograf',
    'video',
    'dj',
    'sonido',
    'iluminacion',
    'flor',
    'autobus',
    'transporte',
    'maquillaje',
    'peluquer',
    'animacion',
    'decoracion',
    'carpa',
    'cortador',
  ];
  const matched = serviceTokens.filter((token) => combined.includes(token));
  const serviceCount = matched.length;
  if (serviceCount > 5) {
    return {
      isPlanner: true,
      serviceCount,
      preloadedBudgetHref: `/presupuesto?rol=wedding-planner&servicios=${encodeURIComponent(matched.join(','))}`,
    };
  }
  return { isPlanner: true, serviceCount, preloadedBudgetHref: null };
}

export function buildNeighborProvinceSuggestions(province: string): string[] {
  const key = normalizeProvinceKey(province);
  const origin = PROVINCES_52_NEIGHBORS[key];
  if (!origin) return [];
  return Object.entries(PROVINCES_52_NEIGHBORS)
    .filter(([k]) => k !== key)
    .map(([, node]) => ({
      name: node.name,
      km: Math.round(haversineKm(origin.lat, origin.lon, node.lat, node.lon)),
    }))
    .sort((a, b) => a.km - b.km)
    .slice(0, 3)
    .map((n) => `${n.name} (~${n.km} km)`);
}

export function buildCeoAssistantReply(message: string): string {
  const q = message.trim().toLowerCase();

  // Saludo breve: nunca lanzar un párrafo enorme ni jerga técnica.
  if (/^(hola|buenas|buenos d[ií]as|buenas tardes|buenas noches|hey|qu[eé] tal|empecemos)[!.,\s]*$/i.test(q)) {
    return 'Hola Edwin. ¿Qué revisamos hoy: producción, ventas, agenda o tarifas?';
  }
  if (/venta|cobro|ingreso|caja|dinero|factur|margen|reparto|80\/10/.test(q)) {
    return 'En cada contratación propia el reparto es 80 % artista, 10 % producción y 10 % obra social. Para revisar cobros y cierres del mes, dime si quieres revisar un evento concreto o la previsión de tesorería.';
  }
  if (/producci[oó]n|almac[eé]n|equipo|sonido|flota|itv|montaje|kit|albar[aá]n|stock/.test(q)) {
    return 'En Almacén tienes el stock en tiempo real, kits, posibles faltantes, albaranes firmados y avisos de ITV. ¿Qué fecha o evento estás preparando?';
  }
  if (/agenda|fecha|evento|reserva|disponib|bolo/.test(q)) {
    return 'Indícame la fecha y ciudad del evento y te ayudo a organizar el enfoque comercial, la logística y las prioridades de producción.';
  }
  if (/ayuntamiento|b2g|instituc|p[uú]blic|concurso|licitac|14\.?250|15\.?000|lcsp/.test(q)) {
    return `Hasta ${AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} € sin IVA se gestiona como contrato directo (límite legal 15.000 €). Por encima de esa cifra conviene preparar concurso público.`;
  }
  if (/tarifa|edwin|precio|fianza|se[ñn]al|dep[oó]sito|descuento/.test(q)) {
    return `Edwin Agudelo parte de ${TARIFA_BASE_SOLISTA_EUR} € (reserva del 50 %). Para otros servicios del catálogo la señal estándar es ${DEPOSITO_STRIPE_EUR} €. Atención directa: ${CENTRALITA_EAR_OS}.`;
  }
  if (/cliente|cerrar|negoci|presupuest|propuest|correo|mensaje|llamar/.test(q)) {
    return 'Dime el tipo de cliente, ciudad y presupuesto aproximado, y te propongo el siguiente paso para cerrar con margen sano y sin rodeos.';
  }
  return 'Dime en una frase qué necesitas revisar hoy: ventas, producción, tarifas, agenda o un acuerdo comercial.';
}

interface FailedConciergeQueryRecord {
  traceId: string;
  reason: string;
  pathname: string;
  createdAt: string;
}

const failedQueriesBuffer: FailedConciergeQueryRecord[] = [];

export async function recordConciergeAuditEvent(params: {
  traceId?: string;
  action: string;
  decision: 'ALLOW' | 'DENY' | 'ESCALATE_HITL';
  pathname: string;
  reason?: string;
}): Promise<string> {
  const traceId = params.traceId ?? randomUUID();
  if (params.decision !== 'ALLOW') {
    failedQueriesBuffer.push({
      traceId,
      reason: params.reason ?? params.action,
      pathname: params.pathname,
      createdAt: new Date().toISOString(),
    });
    if (failedQueriesBuffer.length > 200) {
      failedQueriesBuffer.shift();
    }
  }

  try {
    const { prisma } = await import('../prisma');
    const last = await prisma.auditEvent.findFirst({
      orderBy: { seq: 'desc' },
      select: { seq: true, eventHash: true },
    });
    const nextSeq = (last?.seq ?? 0) + 1;
    const previousHash = last?.eventHash ?? '0'.repeat(64);
    const payloadSha256 = createHash('sha256')
      .update(`${traceId}:${params.action}:${params.pathname}`)
      .digest('hex');
    const eventHash = createHash('sha256')
      .update(`${nextSeq}:${previousHash}:${payloadSha256}`)
      .digest('hex');

    await prisma.auditEvent.create({
      data: {
        seq: nextSeq,
        traceId: traceId.replace(/-/g, ''),
        spanId: randomUUID().replace(/-/g, '').slice(0, 16),
        target: 'internal',
        action: params.action.slice(0, 64),
        actor: 'ai:concierge',
        decision: params.decision,
        autonomyPct: 60,
        humanInTheLoopState: params.decision === 'ESCALATE_HITL' ? 'PENDING' : 'NOT_REQUIRED',
        payloadSha256,
        previousHash,
        eventHash,
        source: 'live',
      },
    });
  } catch {
    // Non-blocking audit persistence (graceful fallback when DB is offline)
  }

  return traceId;
}

export function getWeeklyFailedConciergeDigest(): {
  count: number;
  items: readonly FailedConciergeQueryRecord[];
} {
  return {
    count: failedQueriesBuffer.length,
    items: [...failedQueriesBuffer],
  };
}
