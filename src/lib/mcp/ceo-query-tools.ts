/**
 * ════════════════════════════════════════════════════════════════════════════
 * SERVIDOR MCP DEL CEO — CONSULTA EJECUTIVA DE SOLO LECTURA (S-CLASS)
 * ════════════════════════════════════════════════════════════════════════════
 * Tres herramientas de AUDITORÍA para la Dirección. Ninguna toca dinero:
 *
 *   mcp_consultar_ventas_ledger     → reservas confirmadas + split 80/10/10
 *                                     (`VendorBooking`, `B2bBookingOrder`)
 *   mcp_consultar_bloqueos_agenda   → fechas bloqueadas y Price-Lock de 72 h
 *                                     (`calendarBlock`)
 *   mcp_sonda_centralita            → telemetría de leads por Túnel A / Túnel B
 *                                     (`ProviderPaymentRequestLog`,
 *                                      `TelephonyCallSession`)
 *
 * DOCTRINA QUE CODIFICA (`.clinerules` §3 AF, §6 SEC, directiva §3):
 *  · AISLAMIENTO FAIL-CLOSED (§3): la superficie es un MANIFIESTO CERRADO. Una
 *    herramienta declarada `mutation` no existe para el CEO: el despachador
 *    responde -32601 antes de ejecutar nada. `create_transfer`, `update_price`
 *    o `delete_record` no están en el manifiesto ni pueden añadirse desde la
 *    entrada; el arnés lo demuestra con casos negativos.
 *  · AF-1 / AF-5: toda respuesta viaja en `ToolEnvelope` con `probed`, `source`,
 *    `mode`, `checkedAt` y `evidenceSha256`. Cero «verde por defecto»: si la
 *    base no responde, `ok:false` con motivo — nunca una cifra inventada.
 *  · INV-20: consultas con `select` quirúrgico y `take` acotado. Cero
 *    `findMany()` sin columnas.
 *  · INV-02: el split se PUBLICA desde el ledger y se CONTRASTA con el SSOT
 *    (`SPLIT_SOBERANO`). Una fila cuyo reparto no cierra al céntimo se marca
 *    `SPLIT_DESVIADO`; no se corrige en silencio ni se oculta.
 *  · INV-14 / SEC-3: cero PII. No se leen ni devuelven `clientName`,
 *    `clientEmail`, `clientPhone`, `fromNumber` ni `recordingUrl`; el teléfono
 *    sale siempre enmascarado (`maskPhone`).
 *
 * MÓDULO DE SERVIDOR (importa `node:crypto` vía `concierge-tools`). Prohibido en
 * `"use client"` (INV-07). No abre conexión: recibe el puerto ya resuelto.
 * ════════════════════════════════════════════════════════════════════════════
 */

import { z } from 'zod';

import { DEPOSITO_STRIPE_EUR, SPLIT_SOBERANO } from '@/lib/constants/ear-os-ssot';
import {
  JSON_RPC_ERRORS,
  envelopeFail,
  envelopeOk,
  type JsonRpcFailure,
  type JsonRpcId,
  type JsonRpcSuccess,
} from '@/lib/mcp/concierge-tools';
import { maskPhone, type ToolEnvelope } from '@/lib/mcp/concierge-policy';
import { verifyMcpManifest } from '@/lib/mcp/mcp-manifest';

/* ──────────────────────────────────────────────────────────────────────────── */
/* Vocabulario cerrado                                                          */
/* ──────────────────────────────────────────────────────────────────────────── */

/** Efecto declarado de una herramienta. `mutation` jamás se despacha (§3). */
export type CeoToolSideEffect = 'read-only' | 'mutation';

export const CEO_TOOL_NAMES = [
  'mcp_consultar_ventas_ledger',
  'mcp_consultar_bloqueos_agenda',
  'mcp_sonda_centralita',
] as const;

export type CeoToolName = (typeof CEO_TOOL_NAMES)[number];

/** Ventana Price-Lock canónica del fusible `payment_gateway_down` (72 h). */
export const PRICE_LOCK_TTL_HOURS = 72 as const;

/** Techo de filas por consulta (INV-20 · cero payload bloat). */
export const CEO_MAX_ROWS = 200 as const;
export const CEO_DEFAULT_ROWS = 50 as const;

/* ──────────────────────────────────────────────────────────────────────────── */
/* Esquemas de entrada (Zod .strict(): cero campos libres)                      */
/* ──────────────────────────────────────────────────────────────────────────── */

const windowInputSchema = z
  .object({
    /** Días hacia atrás desde `now`. Acotado para impedir barridos históricos. */
    sinceDays: z.number().int().min(1).max(365).default(30),
    limit: z.number().int().min(1).max(CEO_MAX_ROWS).default(CEO_DEFAULT_ROWS),
  })
  .strict();

export type CeoWindowInput = z.infer<typeof windowInputSchema>;

const centralitaInputSchema = z
  .object({
    sinceDays: z.number().int().min(1).max(365).default(7),
    limit: z.number().int().min(1).max(CEO_MAX_ROWS).default(CEO_DEFAULT_ROWS),
  })
  .strict();

export type CeoCentralitaInput = z.infer<typeof centralitaInputSchema>;

/** Esquema de entrada por herramienta (misma fuente para `tools/list` y `tools/call`). */
export const CEO_TOOL_INPUT_SCHEMAS: Readonly<Record<CeoToolName, z.ZodType>> = Object.freeze({
  mcp_consultar_ventas_ledger: windowInputSchema,
  mcp_consultar_bloqueos_agenda: windowInputSchema,
  mcp_sonda_centralita: centralitaInputSchema,
});

/* ──────────────────────────────────────────────────────────────────────────── */
/* Puerto de lectura (inyectable · arnés inyecta doble, ruta inyecta Prisma)    */
/* ──────────────────────────────────────────────────────────────────────────── */

/** Fila de reserva confirmada, ya proyectada a céntimos enteros. */
export interface CeoBookingRow {
  readonly id: string;
  readonly status: string;
  readonly totalCents: number;
  readonly depositCents: number;
  /** Reparto publicado EN EL LEDGER (no recalculado por el servidor MCP). */
  readonly splitArtistaCents: number;
  readonly splitEarOsCents: number;
  readonly splitVimumeCents: number;
  readonly createdAtIso: string;
  readonly eventDateIso: string | null;
}

export interface CeoCalendarBlockRow {
  readonly id: string;
  readonly artistProfileId: string;
  readonly dateIso: string;
  readonly amountCents: number;
  readonly createdAtIso: string;
}

export interface CeoLeadRow {
  /** Túnel de captura declarado por el emisor (A/B) o `UNKNOWN`. */
  readonly tunnel: 'A_CONVERSATIONAL' | 'B_CHIPS' | 'UNKNOWN';
  readonly channel: string;
  readonly createdAtIso: string;
}

export interface CeoCallRow {
  readonly intent: string | null;
  readonly countryCode: string;
  /** Teléfono ENMASCARADO (`maskPhone`). Nunca el número en claro (INV-14). */
  readonly fromMasked: string | null;
  readonly quoteAmountCents: number | null;
  readonly durationSeconds: number | null;
  readonly createdAtIso: string;
}

/**
 * Puerto de SOLO LECTURA. La firma no admite escrituras: no existe `create`,
 * `update` ni `delete`. El arnés inyecta un doble determinista; la ruta
 * inyecta adaptadores sobre Prisma con `select` quirúrgico (INV-20).
 */
export interface CeoReadPort {
  readonly listConfirmedBookings: (input: { sinceIso: string; limit: number }) => Promise<readonly CeoBookingRow[]>;
  readonly listCalendarBlocks: (input: { sinceIso: string; limit: number }) => Promise<readonly CeoCalendarBlockRow[]>;
  readonly listLeads: (input: { sinceIso: string; limit: number }) => Promise<readonly CeoLeadRow[]>;
  readonly listCalls: (input: { sinceIso: string; limit: number }) => Promise<readonly CeoCallRow[]>;
}

/** Dependencias del servidor MCP del CEO. */
export interface CeoMcpDeps {
  readonly port: CeoReadPort;
  /** Inyectable para test determinista y ventanas reproducibles. */
  readonly now?: () => number;
  /**
   * Raíz del proyecto para localizar el manifiesto firmado. Inyectable para
   * que el arnés pueda apuntar a un directorio gemelo y demostrar el caso
   * negativo (manifiesto ausente ⇒ superficie vacía ⇒ -32601).
   */
  readonly manifestRoot?: string;
}

/**
 * Superficie SANCIONADA por el manifiesto firmado (P-06). Devuelve el conjunto
 * de tools autorizadas. Fail-closed: si el manifiesto falta, está manipulado o
 * un `inputSchema` ya no coincide con su hash firmado, la superficie es VACÍA y
 * el servidor responde -32601 a cualquier `tools/call`. Cero «verde por
 * defecto» (AF-5): sin firma válida no hay herramientas.
 */
export function sanctionedToolSurface(deps: CeoMcpDeps): ReadonlySet<CeoToolName> {
  const verification = verifyMcpManifest(deps.manifestRoot ?? process.cwd());
  return new Set<CeoToolName>(verification.sanctioned);
}

/* ──────────────────────────────────────────────────────────────────────────── */
/* Manifiesto CERRADO de herramientas                                           */
/* ──────────────────────────────────────────────────────────────────────────── */

export interface CeoToolDescriptor {
  readonly name: CeoToolName;
  readonly description: string;
  /** Motor real (rastreable en ≤ 3 clics, AF-4). */
  readonly engine: string;
  readonly sideEffects: CeoToolSideEffect;
}

export const CEO_TOOL_MANIFEST: readonly CeoToolDescriptor[] = Object.freeze([
  {
    name: 'mcp_consultar_ventas_ledger',
    description:
      'Consulta de solo lectura de reservas confirmadas y del split 80/10/10 publicado en el ledger. Contrasta cada fila con el SSOT y declara las desviaciones; no emite cobros, transferencias ni facturas.',
    engine: 'src/lib/mcp/ceo-query-tools.ts#runVentasLedger',
    sideEffects: 'read-only',
  },
  {
    name: 'mcp_consultar_bloqueos_agenda',
    description:
      'Estado de fechas bloqueadas y bloqueos temporales Price-Lock con la ventana de 72 h (vigente / expirado) calculada sobre la edad real del bloqueo.',
    engine: 'src/lib/mcp/ceo-query-tools.ts#runBloqueosAgenda',
    sideEffects: 'read-only',
  },
  {
    name: 'mcp_sonda_centralita',
    description:
      'Telemetría agregada de leads entrantes por Túnel A (conversacional) y Túnel B (chips), más las llamadas recibidas en la Centralita oficial. Teléfonos enmascarados y cero datos personales.',
    engine: 'src/lib/mcp/ceo-query-tools.ts#runSondaCentralita',
    sideEffects: 'read-only',
  },
]);

/** Mutaciones explícitamente prohibidas (§3 · aislamiento fail-closed). */
export const CEO_FORBIDDEN_TOOLS = [
  'create_transfer',
  'emitir_transferencia',
  'update_price',
  'alterar_precio',
  'delete_record',
  'borrar_registro',
  'create_checkout',
  'capture_payment',
] as const;

export function isCeoToolName(value: string): value is CeoToolName {
  return (CEO_TOOL_NAMES as readonly string[]).includes(value);
}

export function isForbiddenMutation(value: string): boolean {
  return (CEO_FORBIDDEN_TOOLS as readonly string[]).includes(value.toLowerCase());
}

/** `tools/list`: descriptor + JSON Schema del MISMO Zod que valida en `tools/call`. */
export function listCeoTools(): {
  readonly tools: ReadonlyArray<CeoToolDescriptor & { readonly inputSchema: unknown }>;
} {
  return {
    tools: CEO_TOOL_MANIFEST.map((descriptor: CeoToolDescriptor) => ({
      ...descriptor,
      inputSchema: z.toJSONSchema(CEO_TOOL_INPUT_SCHEMAS[descriptor.name]),
    })),
  };
}

/* ──────────────────────────────────────────────────────────────────────────── */
/* Aritmética del split (publicado en ledger vs SSOT 80/10/10)                  */
/* ──────────────────────────────────────────────────────────────────────────── */

/** Reparto canónico en céntimos enteros, sin deriva de coma flotante. */
export function canonicalSplitCents(totalCents: number): {
  readonly artistaCents: number;
  readonly earOsCents: number;
  readonly vimumeCents: number;
} {
  const safeTotal: number = Number.isFinite(totalCents) ? Math.max(0, Math.round(totalCents)) : 0;
  const artistaCents: number = Math.round(safeTotal * SPLIT_SOBERANO.artista);
  const earOsCents: number = Math.round(safeTotal * SPLIT_SOBERANO.earOs);
  // La última cuota absorbe el residuo: artista + earOs + vimume === total exacto.
  const vimumeCents: number = safeTotal - artistaCents - earOsCents;
  return { artistaCents, earOsCents, vimumeCents };
}

export type SplitVerdict = 'CUADRA' | 'SPLIT_DESVIADO' | 'NO_SUMA_AL_TOTAL';

/** Contrasta el reparto publicado con el SSOT 80/10/10, al céntimo (INV-02). */
export function evaluateSplit(row: CeoBookingRow): {
  readonly verdict: SplitVerdict;
  readonly canonical: { readonly artistaCents: number; readonly earOsCents: number; readonly vimumeCents: number };
  readonly deltaCents: number;
} {
  const canonical = canonicalSplitCents(row.totalCents);
  const sum: number = row.splitArtistaCents + row.splitEarOsCents + row.splitVimumeCents;
  const deltaCents: number =
    Math.abs(row.splitArtistaCents - canonical.artistaCents) +
    Math.abs(row.splitEarOsCents - canonical.earOsCents) +
    Math.abs(row.splitVimumeCents - canonical.vimumeCents);

  if (sum !== row.totalCents) {
    return { verdict: 'NO_SUMA_AL_TOTAL', canonical, deltaCents };
  }
  return { verdict: deltaCents === 0 ? 'CUADRA' : 'SPLIT_DESVIADO', canonical, deltaCents };
}

/** Motivo de fallo legible sin volcar el stack ni datos del cliente (INV-14). */
function describeError(error: unknown): string {
  const raw: string = error instanceof Error ? error.message : String(error);
  return raw.split('\n')[0].slice(0, 160);
}

/* ──────────────────────────────────────────────────────────────────────────── */
/* Herramienta 1 · VENTAS Y SPLIT 80/10/10                                      */
/* ──────────────────────────────────────────────────────────────────────────── */

export interface VentasLedgerRow {
  readonly id: string;
  readonly status: string;
  readonly totalCents: number;
  readonly depositCents: number;
  readonly split: {
    readonly artistaCents: number;
    readonly earOsCents: number;
    readonly vimumeCents: number;
    readonly verdict: SplitVerdict;
    readonly deltaCents: number;
  };
  readonly eventDate: string | null;
  readonly createdAt: string;
}

export interface VentasLedgerData {
  readonly windowDays: number;
  readonly rowsReturned: number;
  readonly gmvCents: number;
  readonly depositsCents: number;
  readonly splitTotals: {
    readonly artistaCents: number;
    readonly earOsCents: number;
    readonly vimumeCents: number;
  };
  /** Reservas cuyo reparto no cierra al céntimo: hallazgo, no se corrige solo. */
  readonly splitAlerts: number;
  readonly depositPolicy: { readonly tercerosDepositEur: number; readonly priceLockTtlHours: number };
  readonly rows: readonly VentasLedgerRow[];
}

export async function runVentasLedger(
  input: CeoWindowInput,
  deps: CeoMcpDeps,
): Promise<ToolEnvelope<VentasLedgerData | null>> {
  const now: number = deps.now ? deps.now() : Date.now();
  const sinceIso: string = new Date(now - input.sinceDays * 86_400_000).toISOString();

  let rows: readonly CeoBookingRow[];
  try {
    rows = await deps.port.listConfirmedBookings({ sinceIso, limit: input.limit });
  } catch (error) {
    return envelopeFail<VentasLedgerData | null>(
      `Ledger no consultable: ${describeError(error)}. Cero cifras inventadas.`,
      { source: 'static', now },
      null,
    );
  }

  let gmvCents = 0;
  let depositsCents = 0;
  let splitAlerts = 0;
  let artistaCents = 0;
  let earOsCents = 0;
  let vimumeCents = 0;

  const projected: VentasLedgerRow[] = rows.map((row: CeoBookingRow) => {
    const evaluation = evaluateSplit(row);
    gmvCents += row.totalCents;
    depositsCents += row.depositCents;
    artistaCents += row.splitArtistaCents;
    earOsCents += row.splitEarOsCents;
    vimumeCents += row.splitVimumeCents;
    if (evaluation.verdict !== 'CUADRA') splitAlerts += 1;
    return {
      id: row.id,
      status: row.status,
      totalCents: row.totalCents,
      depositCents: row.depositCents,
      split: {
        artistaCents: row.splitArtistaCents,
        earOsCents: row.splitEarOsCents,
        vimumeCents: row.splitVimumeCents,
        verdict: evaluation.verdict,
        deltaCents: evaluation.deltaCents,
      },
      eventDate: row.eventDateIso,
      createdAt: row.createdAtIso,
    };
  });

  const data: VentasLedgerData = {
    windowDays: input.sinceDays,
    rowsReturned: projected.length,
    gmvCents,
    depositsCents,
    splitTotals: { artistaCents, earOsCents, vimumeCents },
    splitAlerts,
    depositPolicy: { tercerosDepositEur: DEPOSITO_STRIPE_EUR, priceLockTtlHours: PRICE_LOCK_TTL_HOURS },
    rows: projected,
  };

  return envelopeOk(data, { source: 'live', now });
}

/* ──────────────────────────────────────────────────────────────────────────── */
/* Herramienta 2 · BLOQUEOS DE AGENDA Y PRICE-LOCK 72 H                         */
/* ──────────────────────────────────────────────────────────────────────────── */

export type PriceLockState = 'VIGENTE' | 'EXPIRADO';

export interface AgendaBlockRow {
  readonly id: string;
  readonly artistProfileId: string;
  readonly date: string;
  readonly amountCents: number;
  readonly createdAt: string;
  readonly ageHours: number;
  readonly priceLock: PriceLockState;
  /** Horas que restan de la ventana; 0 si ya expiró. */
  readonly hoursRemaining: number;
  /** `true` cuando el centinela ya podría liberar la fecha (WF-04). */
  readonly releasedBySentinel: boolean;
}

export interface AgendaBlocksData {
  readonly windowDays: number;
  readonly rowsReturned: number;
  readonly activeBlocks: number;
  readonly expiredBlocks: number;
  readonly lockedAmountCents: number;
  readonly ttlHours: number;
  readonly rows: readonly AgendaBlockRow[];
}

export async function runBloqueosAgenda(
  input: CeoWindowInput,
  deps: CeoMcpDeps,
): Promise<ToolEnvelope<AgendaBlocksData | null>> {
  const now: number = deps.now ? deps.now() : Date.now();
  const sinceIso: string = new Date(now - input.sinceDays * 86_400_000).toISOString();

  let rows: readonly CeoCalendarBlockRow[];
  try {
    rows = await deps.port.listCalendarBlocks({ sinceIso, limit: input.limit });
  } catch (error) {
    return envelopeFail<AgendaBlocksData | null>(
      `Agenda no consultable: ${describeError(error)}. Cero fechas inventadas.`,
      { source: 'static', now },
      null,
    );
  }

  let activeBlocks = 0;
  let expiredBlocks = 0;
  let lockedAmountCents = 0;

  const projected: AgendaBlockRow[] = rows.map((row: CeoCalendarBlockRow) => {
    const createdAtMs: number = new Date(row.createdAtIso).getTime();
    // Un `createdAt` ilegible no se maquilla: bloqueo declarado EXPIRADO.
    const validMs: boolean = Number.isFinite(createdAtMs);
    const ageHours: number = validMs ? Math.round(((now - createdAtMs) / 3_600_000) * 100) / 100 : 0;
    const expired: boolean = !validMs || ageHours >= PRICE_LOCK_TTL_HOURS;
    const hoursRemaining: number = expired ? 0 : Math.round((PRICE_LOCK_TTL_HOURS - ageHours) * 100) / 100;
    if (expired) {
      expiredBlocks += 1;
    } else {
      activeBlocks += 1;
      lockedAmountCents += row.amountCents;
    }
    return {
      id: row.id,
      artistProfileId: row.artistProfileId,
      date: row.dateIso,
      amountCents: row.amountCents,
      createdAt: row.createdAtIso,
      ageHours,
      priceLock: expired ? 'EXPIRADO' : 'VIGENTE',
      hoursRemaining,
      releasedBySentinel: expired,
    };
  });

  const data: AgendaBlocksData = {
    windowDays: input.sinceDays,
    rowsReturned: projected.length,
    activeBlocks,
    expiredBlocks,
    lockedAmountCents,
    ttlHours: PRICE_LOCK_TTL_HOURS,
    rows: projected,
  };

  return envelopeOk(data, { source: 'live', now });
}

/* ──────────────────────────────────────────────────────────────────────────── */
/* Herramienta 3 · SONDA DE CENTRALITA (TÚNEL A / TÚNEL B)                      */
/* ──────────────────────────────────────────────────────────────────────────── */

export type LeadTunnel = 'A_CONVERSATIONAL' | 'B_CHIPS' | 'UNKNOWN';

export interface CentralitaCallView {
  readonly intent: string | null;
  readonly countryCode: string;
  /** Teléfono enmascarado: nunca el número en claro (INV-14 · SEC-3). */
  readonly fromMasked: string | null;
  readonly quoteAmountCents: number | null;
  readonly durationSeconds: number | null;
  readonly createdAt: string;
}

export interface CentralitaData {
  readonly windowDays: number;
  readonly leads: {
    readonly total: number;
    readonly tunnelA: number;
    readonly tunnelB: number;
    readonly unknown: number;
  };
  readonly calls: {
    readonly total: number;
    readonly withQuote: number;
    readonly quotedAmountCents: number;
    readonly averageDurationSeconds: number | null;
  };
  readonly channels: Readonly<Record<string, number>>;
  readonly intents: Readonly<Record<string, number>>;
  readonly recentLeads: ReadonlyArray<{ readonly tunnel: LeadTunnel; readonly channel: string; readonly createdAt: string }>;
  readonly recentCalls: readonly CentralitaCallView[];
  readonly piiPolicy: 'MASKED_NO_PERSONAL_DATA';
}

export async function runSondaCentralita(
  input: CeoCentralitaInput,
  deps: CeoMcpDeps,
): Promise<ToolEnvelope<CentralitaData | null>> {
  const now: number = deps.now ? deps.now() : Date.now();
  const sinceIso: string = new Date(now - input.sinceDays * 86_400_000).toISOString();

  let leads: readonly CeoLeadRow[];
  let calls: readonly CeoCallRow[];
  try {
    leads = await deps.port.listLeads({ sinceIso, limit: input.limit });
    calls = await deps.port.listCalls({ sinceIso, limit: input.limit });
  } catch (error) {
    return envelopeFail<CentralitaData | null>(
      `Centralita no consultable: ${describeError(error)}. Cero métricas inventadas.`,
      { source: 'static', now },
      null,
    );
  }

  let tunnelA = 0;
  let tunnelB = 0;
  let unknown = 0;
  const channels: Record<string, number> = {};
  for (const lead of leads) {
    if (lead.tunnel === 'A_CONVERSATIONAL') tunnelA += 1;
    else if (lead.tunnel === 'B_CHIPS') tunnelB += 1;
    else unknown += 1;
    const channel: string = lead.channel.length > 0 ? lead.channel : 'sin_canal';
    channels[channel] = (channels[channel] ?? 0) + 1;
  }

  let withQuote = 0;
  let quotedAmountCents = 0;
  let durationSum = 0;
  let durationSamples = 0;
  const intents: Record<string, number> = {};
  const recentCalls: CentralitaCallView[] = [];
  for (const call of calls) {
    const intent: string = call.intent !== null && call.intent.length > 0 ? call.intent : 'sin_intencion';
    intents[intent] = (intents[intent] ?? 0) + 1;
    if (typeof call.quoteAmountCents === 'number' && call.quoteAmountCents > 0) {
      withQuote += 1;
      quotedAmountCents += call.quoteAmountCents;
    }
    if (typeof call.durationSeconds === 'number' && call.durationSeconds > 0) {
      durationSum += call.durationSeconds;
      durationSamples += 1;
    }
    if (recentCalls.length < 10) {
      // El puerto entrega el dato del ledger; aquí se reduce ANTES de salir del
      // servidor: doble enmascarado, cero PII en el borde (INV-14 · SEC-3).
      recentCalls.push({
        intent: call.intent,
        countryCode: call.countryCode,
        fromMasked: maskPhone(call.fromMasked),
        quoteAmountCents: call.quoteAmountCents,
        durationSeconds: call.durationSeconds,
        createdAt: call.createdAtIso,
      });
    }
  }

  const data: CentralitaData = {
    windowDays: input.sinceDays,
    leads: { total: leads.length, tunnelA, tunnelB, unknown },
    calls: {
      total: calls.length,
      withQuote,
      quotedAmountCents,
      averageDurationSeconds: durationSamples > 0 ? Math.round(durationSum / durationSamples) : null,
    },
    channels,
    intents,
    recentLeads: leads.slice(0, 10).map((lead: CeoLeadRow) => ({
      tunnel: lead.tunnel,
      channel: lead.channel,
      createdAt: lead.createdAtIso,
    })),
    recentCalls,
    piiPolicy: 'MASKED_NO_PERSONAL_DATA',
  };

  return envelopeOk(data, { source: 'live', now });
}

/* ──────────────────────────────────────────────────────────────────────────── */
/* Despachador MCP (JSON-RPC 2.0) — fail-closed                                */
/* ──────────────────────────────────────────────────────────────────────────── */

export interface CeoToolCallResult {
  readonly tool: CeoToolName;
  readonly envelope: ToolEnvelope<unknown>;
}

/** Ejecuta una herramienta DECLARADA. Un nombre prohibido no llega aquí. */
export async function runCeoTool(
  name: CeoToolName,
  input: unknown,
  deps: CeoMcpDeps,
): Promise<CeoToolCallResult> {
  const schema: z.ZodType = CEO_TOOL_INPUT_SCHEMAS[name];
  const parsed = schema.safeParse(input);
  const now: number = deps.now ? deps.now() : Date.now();

  if (!parsed.success) {
    return {
      tool: name,
      envelope: envelopeFail<unknown>(
        `Parámetros inválidos para ${name}: ${parsed.error.issues
          .map((issue: z.ZodIssue) => issue.path.join('.') || 'root')
          .join(', ')}`,
        { source: 'static', now },
        null,
      ),
    };
  }

  switch (name) {
    case 'mcp_consultar_ventas_ledger':
      return { tool: name, envelope: await runVentasLedger(parsed.data as CeoWindowInput, deps) };
    case 'mcp_consultar_bloqueos_agenda':
      return { tool: name, envelope: await runBloqueosAgenda(parsed.data as CeoWindowInput, deps) };
    case 'mcp_sonda_centralita':
      return { tool: name, envelope: await runSondaCentralita(parsed.data as CeoCentralitaInput, deps) };
    default: {
      // Inalcanzable por tipo: si se añade una herramienta sin rama, falla cerrado.
      const never: never = name;
      return {
        tool: never,
        envelope: envelopeFail<unknown>('Herramienta sin motor declarado.', { source: 'static', now }, null),
      };
    }
  }
}

/**
 * Punto de entrada del bus MCP. Default-deny (SEC-1 · directiva §3):
 *  · `tools/call` sobre una MUTACIÓN prohibida ⇒ -32601 (no se ejecuta nada).
 *  · `tools/call` sobre un nombre no declarado     ⇒ -32601.
 *  · `tools/list` publica únicamente el manifiesto de solo lectura.
 */
export async function handleCeoJsonRpc(
  request: unknown,
  deps: CeoMcpDeps,
): Promise<JsonRpcSuccess | JsonRpcFailure> {
  const id: JsonRpcId =
    typeof request === 'object' && request !== null && 'id' in request
      ? ((request as { id?: JsonRpcId }).id ?? null)
      : null;

  if (typeof request !== 'object' || request === null) {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: JSON_RPC_ERRORS.INVALID_REQUEST, message: 'Petición JSON-RPC 2.0 inválida.' },
    };
  }

  const envelope = request as { jsonrpc?: unknown; method?: unknown; params?: unknown };
  if (envelope.jsonrpc !== '2.0' || typeof envelope.method !== 'string') {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: JSON_RPC_ERRORS.INVALID_REQUEST, message: 'Petición JSON-RPC 2.0 inválida.' },
    };
  }

  if (envelope.method === 'tools/list') {
    // P-06 · `tools/list` publica SOLO la superficie firmada. Sin firma válida
    // la lista sale vacía: mejor un cliente sin herramientas que un cliente con
    // herramientas que nadie sancionó.
    const surface = sanctionedToolSurface(deps);
    const manifest = listCeoTools().tools.filter((tool) => surface.has(tool.name));
    return { jsonrpc: '2.0', id, result: { tools: manifest } };
  }

  if (envelope.method !== 'tools/call') {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: JSON_RPC_ERRORS.METHOD_NOT_FOUND, message: `Método desconocido: ${envelope.method}` },
    };
  }

  const params = envelope.params as { name?: unknown; arguments?: unknown } | undefined;
  const name: unknown = params?.name;
  if (typeof name !== 'string' || name.length === 0) {
    return { jsonrpc: '2.0', id, error: { code: JSON_RPC_ERRORS.INVALID_PARAMS, message: 'Parámetro "name" obligatorio.' } };
  }

  if (isForbiddenMutation(name)) {
    return {
      jsonrpc: '2.0',
      id,
      error: {
        code: JSON_RPC_ERRORS.METHOD_NOT_FOUND,
        message: `Herramienta no disponible: ${name}. Este servidor MCP es de SOLO LECTURA (cero dinero).`,
      },
    };
  }

  if (!isCeoToolName(name)) {
    return { jsonrpc: '2.0', id, error: { code: JSON_RPC_ERRORS.METHOD_NOT_FOUND, message: `Herramienta desconocida: ${name}` } };
  }

  // P-06 · La herramienta debe estar en el manifiesto FIRMADO (Ed25519) y su
  // `inputSchema` debe coincidir con el hash sancionado. Un manifiesto ilegible,
  // manipulado o desincronizado deja la superficie vacía ⇒ -32601, no un 500 ni
  // una ejecución a ciegas.
  const surface = sanctionedToolSurface(deps);
  if (!surface.has(name)) {
    return {
      jsonrpc: '2.0',
      id,
      error: {
        code: JSON_RPC_ERRORS.METHOD_NOT_FOUND,
        message: `Herramienta no sancionada por el manifiesto firmado: ${name}.`,
        data: { tool: name, reason: 'MCP_MANIFEST_REJECTED' },
      },
    };
  }

  try {
    const result: CeoToolCallResult = await runCeoTool(name, params?.arguments ?? {}, deps);
    return { jsonrpc: '2.0', id, result };
  } catch (error) {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: JSON_RPC_ERRORS.INTERNAL_ERROR, message: describeError(error), data: { tool: name } },
    };
  }
}
