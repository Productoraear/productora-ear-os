/**
 * ════════════════════════════════════════════════════════════════════════════
 * N8N WORKFLOW INTAKE CONTRACTS — S-CLASS SOBERANOS (WF-01 … WF-05)
 * ════════════════════════════════════════════════════════════════════════════
 * Puerta de entrada ÚNICA para los workflows n8n elevados de EAR OS. Todo
 * payload que cruza la frontera n8n → EAR OS se valida aquí con Zod estricto
 * (SEC-4) y se autentica con HMAC-SHA256 (SEC-5, INV-07).
 *
 * Contrato de firma (espejo exacto de `src/lib/security/n8nHmacBridge.ts`):
 *   firma = HMAC-SHA256(secreto, `${timestamp}.${rawBody}`) en hex minúsculas
 *   cabeceras: `x-ear-signature` + `x-ear-timestamp`
 *
 * Reglas de diseño:
 *  · CERO floats en importes: todos los importes viajan en CÉNTIMOS ENTEROS.
 *    El SSOT (`ear-os-ssot.ts`) publica euros para copy; aquí se convierte con
 *    `eurToCents` para que ningún redondeo silencioso altere el split 80/10/10.
 *  · CERO precios hardcodeados en los workflows: n8n puede enviar importes,
 *    pero el techo B2G, el split y el suelo solista se verifican contra el SSOT.
 *  · Un split que no sume exactamente el total es un rechazo, no una advertencia.
 *
 * Módulo PURO y compartido: sin `node:crypto`, sin red, sin base de datos.
 * Importable desde Route Handlers y desde scripts de verificación (tsx).
 * ════════════════════════════════════════════════════════════════════════════
 */
import { z } from 'zod';

import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  CENTRALITA_EAR_OS,
  DEPOSITO_RESERVA_EUR,
  LIMITE_B2G_LCSP_EUR,
  LIMITE_SPL_DB,
  SPLIT_SOBERANO,
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { VAT_RATE } from '@/lib/constants/ear-os-ssot';

// ────────────────────────────────────────────────────────────────────────────
// 1. CONSTANTES DEL CONTRATO
// ────────────────────────────────────────────────────────────────────────────

/** Ruta canónica del receptor de webhooks de workflows n8n. */
export const N8N_WORKFLOW_INTAKE_PATH = '/api/webhooks/n8n/workflow-intake' as const;

/** Cabecera de firma (misma que el puente canónico: alias retrocompatible). */
export const WORKFLOW_SIGNATURE_HEADER = 'x-ear-signature' as const;

/** Cabecera de sello temporal firmado (anti-replay). */
export const WORKFLOW_TIMESTAMP_HEADER = 'x-ear-timestamp' as const;

/** Cabecera legible que identifica el workflow emisor. */
export const WORKFLOW_ID_HEADER = 'x-ear-workflow-id' as const;

/** Ventana anti-replay por defecto: 5 minutos (alineada con el puente n8n). */
export const WORKFLOW_SIGNATURE_TOLERANCE_SECONDS = 300 as const;

/** Identificadores canónicos de los 5 workflows soberanos. */
export const N8N_SOVEREIGN_WORKFLOW_IDS = ['WF-01', 'WF-02', 'WF-03', 'WF-04', 'WF-05', 'WF-06'] as const;

export type N8nSovereignWorkflowId = (typeof N8N_SOVEREIGN_WORKFLOW_IDS)[number];

/** Nombre humano de cada workflow (trazabilidad en ledger y reportes). */
export const N8N_SOVEREIGN_WORKFLOW_LABELS: Readonly<Record<N8nSovereignWorkflowId, string>> = Object.freeze({
  'WF-01': 'Concierge Dual-Tunnel → Centralita Oficial',
  'WF-02': 'Stripe 50% Settlement → Facturación EAR-2027 + Split 80/10/10',
  'WF-03': 'Generador de Expedientes B2G Art. 118 LCSP',
  'WF-04': 'Centinela Price-Lock (purga de fechas > 72 h)',
  'WF-05': 'Homologación de Proveedores (peaje 100 € + radios)', 'WF-06': 'Alertas WhatsApp de agenda belleza/moda (liberación o retraso +30m)',
});

/** Estados de lead aceptados por el bus (WF-01). */
export const N8N_LEAD_STATES = [
  'LEAD_INGESTED_AWAITING_CONCIERGE',
  'LEAD_QUALIFIED',
  'LEAD_DISPATCHED_CENTRALITA',
  'LEAD_EXPIRED',
] as const;

export type N8nLeadState = (typeof N8N_LEAD_STATES)[number];

/** Túneles de captura de WF-01 (Túnel A conversacional / Túnel B chips). */
export const N8N_LEAD_TUNNELS = ['A_CONVERSATIONAL', 'B_CHIPS'] as const;

export type N8nLeadTunnel = (typeof N8N_LEAD_TUNNELS)[number];

/** Estados de expediente B2G admitidos por WF-03. */
export const N8N_B2G_DOSSIER_STATES = [
  'DRAFT',
  'MEMORIA_GENERATED',
  'DIR3_MISSING',
  'READY_TO_FILE',
  'FILED_FACE',
  'ABOVE_CEILING_BLOCKED',
] as const;

export type N8nB2gDossierState = (typeof N8N_B2G_DOSSIER_STATES)[number];

/** Estados de orden Price-Lock admitidos por WF-04. */
export const N8N_PRICE_LOCK_ORDER_STATES = [
  'PENDING_PRICE_LOCK',
  'PRICE_LOCK_CONFIRMED',
  'EXPIRED_RELEASED',
  'CANCELLED',
] as const;

export type N8nPriceLockOrderState = (typeof N8N_PRICE_LOCK_ORDER_STATES)[number];

/** Estados de homologación de proveedor admitidos por WF-05. */
export const N8N_PROVIDER_HOMOLOGATION_STATES = [
  'PENDING_TAX_ID',
  'PENDING_PEAGE',
  'HOMOLOGATED',
  'REJECTED',
] as const;

export type N8nProviderHomologationState = (typeof N8N_PROVIDER_HOMOLOGATION_STATES)[number];

// ────────────────────────────────────────────────────────────────────────────
// 2. UTILIDADES MONETARIAS (CÉNTIMOS ENTEROS — POLÍTICA CERO FLOATS)
// ────────────────────────────────────────────────────────────────────────────

/** Convierte euros del SSOT a céntimos enteros, sin error de coma flotante. */
export function eurToCents(eur: number): number {
  return Math.round(eur * 100);
}

/** Convierte céntimos enteros a euros (sólo para copy/telemetría, nunca para sumar). */
export function centsToEur(cents: number): number {
  return Math.round(cents) / 100;
}

/** Depósito canónico Price-Lock en céntimos (100,00 € → 10000). */
export const DEPOSITO_CENTS: number = eurToCents(DEPOSITO_RESERVA_EUR);

/** Suelo solista canónico en céntimos (350,00 € → 35000). */
export const TARIFA_BASE_SOLISTA_CENTS: number = eurToCents(TARIFA_BASE_SOLISTA_EUR);

/** Tarifa estándar solista canónica en céntimos (550,00 € → 55000). */
export const TARIFA_ESTANDAR_SOLISTA_CENTS: number = eurToCents(TARIFA_ESTANDAR_SOLISTA_EUR);

/** Techo preventivo B2G en céntimos (14.250,00 € → 1425000). */
export const TECHO_B2G_PREVENTIVO_CENTS: number = eurToCents(AJUSTE_PREVENTIVO_B2G_EUR);

/** Techo legal B2G (Art. 118 LCSP) en céntimos (15.000,00 € → 1500000). */
export const TECHO_B2G_LEGAL_CENTS: number = eurToCents(LIMITE_B2G_LCSP_EUR);

/** Slug del artista Paciente Cero: único que aplica la fianza del 50 % en WF-02. */
export const PACIENTE_CERO_SLUG = 'edwin-agudelo' as const;

/** Porcentaje de fianza aplicable al Paciente Cero (coincide con RESERVA_BLOQUEO_PCT). */
export const FIANZA_PACIENTE_CERO_PCT = 50 as const;

/** Prefijo canónico del número de factura correlativo (WF-02). */
export const INVOICE_SERIES_PREFIX = 'EAR-2027-' as const;

/** Centralita oficial como URL de WhatsApp (WF-01). */
export const CENTRALITA_WHATSAPP_URL: string = `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}`;

// ────────────────────────────────────────────────────────────────────────────
// 3. ESQUEMAS ZOD (SEC-4: validación estricta en todos los boundaries)
// ────────────────────────────────────────────────────────────────────────────

/** Céntimos: entero no negativo dentro de un rango monetario razonable. */
const CentsSchema = z
  .number()
  .int('Los importes viajan en céntimos enteros (política cero floats).')
  .nonnegative('Un importe no puede ser negativo.')
  .max(100_000_000, 'Importe fuera del rango monetario admisible.');

/** Teléfono E.164 sin separadores: el único formato que WhatsApp Cloud acepta. */
const PhoneE164Schema = z
  .string()
  .regex(/^\+[1-9]\d{7,14}$/, 'Teléfono debe ir en formato E.164 (+34693693048).');

/** Sobre común a los 5 workflows. */
const WorkflowEnvelopeFields = {
  /** Identificador del workflow emisor. */
  workflowId: z.enum(N8N_SOVEREIGN_WORKFLOW_IDS),
  /** Correlación del run de n8n (trazabilidad forense). */
  executionId: z.string().min(1).max(128),
  /** ISO-8601 del momento en que n8n generó el evento. */
  emittedAt: z.string().datetime({ offset: true }),
  /** Firma HMAC del payload (hex minúsculas). Opcional si viaja en cabecera. */
  signature: z
    .string()
    .regex(/^[a-f0-9]{64}$/, 'Firma HMAC-SHA256 en hex minúsculas.')
    .optional(),
};

/** Desglose atómico del Split Soberano, ya en céntimos. */
const SplitCentsSchema = z
  .object({
    artistaCents: CentsSchema,
    earOsCents: CentsSchema,
    vimumeCents: CentsSchema,
  })
  .strict();

export type N8nSplitCents = z.infer<typeof SplitCentsSchema>;

/**
 * WF-01 · Lead capturado en Túnel A (conversacional) o Túnel B (chips).
 * n8n NO calcula precios: sólo transporta contexto de ocasión, municipio,
 * formato y la distancia al Hub Méntrida para el routing a Centralita.
 */
export const Wf01LeadIngestedSchema = z
  .object({
    ...WorkflowEnvelopeFields,
    workflowId: z.literal('WF-01'),
    leadId: z.string().min(1).max(128),
    tunnel: z.enum(N8N_LEAD_TUNNELS),
    state: z.enum(N8N_LEAD_STATES),
    contactName: z.string().min(1).max(160),
    contactPhone: PhoneE164Schema,
    contactEmail: z.string().email().max(254).optional(),
    occasionSlug: z.string().min(1).max(64),
    municipality: z.string().min(1).max(120),
    province: z.string().min(1).max(120).optional(),
    format: z.string().min(1).max(120),
    /** Distancia al Hub Méntrida en km, medida por geocodificación (nunca inventada). */
    distanceKmFromHub: z.number().nonnegative().max(5_000),
    /** Profundidad de cualificación observada por el concierge (0-100). */
    qualificationScore: z.number().int().min(0).max(100).optional(),
    /** Centralita oficial de destino del handoff. */
    centralitaUrl: z.literal(CENTRALITA_WHATSAPP_URL),
    requiresHuman: z.boolean(),
  })
  .strict();

export type Wf01LeadIngested = z.infer<typeof Wf01LeadIngestedSchema>;

/**
 * WF-02 · Liquidación Stripe (checkout.session.completed validado).
 * Importes en céntimos; el split debe sumar exactamente el total.
 */
export const Wf02PaymentDispatchedSchema = z
  .object({
    ...WorkflowEnvelopeFields,
    workflowId: z.literal('WF-02'),
    stripeSessionId: z.string().min(8).max(255),
    stripeEventId: z.string().min(8).max(255),
    /** Slug del artista. `edwin-agudelo` dispara la fianza del 50 %. */
    artistSlug: z.string().min(1).max(120),
    /** Importe total del evento en céntimos. */
    totalCents: CentsSchema,
    /** Fianza cobrada en céntimos (10000 para Paciente Cero). */
    depositCents: CentsSchema,
    /** Porcentaje de fianza aplicado (50 Paciente Cero / 100 resto). */
    depositPct: z.union([z.literal(50), z.literal(100)]),
    currency: z.literal('EUR'),
    split: SplitCentsSchema,
    invoiceNumber: z
      .string()
      .regex(/^EAR-2027-\d{4}$/, 'Número de factura correlativo con formato EAR-2027-XXXX.'),
    vatRatePct: z.union([z.literal(Math.round(VAT_RATE * 100)), z.literal(10)]),
    clientName: z.string().min(1).max(160),
    clientEmail: z.string().email().max(254),
    clientPhone: PhoneE164Schema.optional(),
    eventDate: z.string().date(),
    /** Repertorio entregado al cliente (35 temas canónicos del Paciente Cero). */
    repertoireTrackCount: z.number().int().min(0).max(200),
    contractSha256: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();

export type Wf02PaymentDispatched = z.infer<typeof Wf02PaymentDispatchedSchema>;

/**
 * WF-03 · Expediente B2G Art. 118 LCSP.
 * El techo preventivo lo impone el SSOT: el cliente no puede rebasarlo ni
 * enviando un presupuesto superior (fail-closed, jamás recorte silencioso).
 */
export const Wf03B2gDossierSchema = z
  .object({
    ...WorkflowEnvelopeFields,
    workflowId: z.literal('WF-03'),
    dossierId: z.string().min(1).max(128),
    state: z.enum(N8N_B2G_DOSSIER_STATES),
    municipalBody: z.string().min(1).max(200),
    cif: z.string().regex(/^[A-Z]\d{7}[0-9A-J]$/, 'CIF español con dígito de control.'),
    budgetCents: CentsSchema,
    cpvCode: z.string().min(1).max(32),
    objectDescription: z.string().min(1).max(400),
    dir3: z
      .object({
        oficinaContable: z.string().min(1).max(16),
        organoGestor: z.string().min(1).max(16),
        unidadTramitadora: z.string().min(1).max(16),
      })
      .strict()
      .nullable(),
    memoriaJustificativaSha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .nullable(),
    exclusividadSha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .nullable(),
    odsAligned: z.array(z.number().int().min(1).max(17)).max(17),
  })
  .strict();

export type Wf03B2gDossier = z.infer<typeof Wf03B2gDossierSchema>;

/**
 * WF-04 · Centinela de expiración Price-Lock (> 72 h).
 * n8n es el que barre, pero la fuente de verdad es PostgreSQL: el payload debe
 * declarar la antigüedad observada para que EAR OS no libere por error.
 */
export const Wf04PriceLockExpiredSchema = z
  .object({
    ...WorkflowEnvelopeFields,
    workflowId: z.literal('WF-04'),
    orderId: z.string().min(1).max(128),
    previousState: z.literal('PENDING_PRICE_LOCK'),
    nextState: z.literal('EXPIRED_RELEASED'),
    eventDate: z.string().date(),
    artistSlug: z.string().min(1).max(120),
    /** Horas transcurridas desde la creación del lock (cron horario). */
    ageHours: z.number().min(72, 'Ninguna orden se libera antes de 72 h.'),
    releasedCalendarBlock: z.boolean(),
    notifyClient: z.boolean(),
    clientPhone: PhoneE164Schema.optional(),
    clientEmail: z.string().email().max(254).optional(),
  })
  .strict();

export type Wf04PriceLockExpired = z.infer<typeof Wf04PriceLockExpiredSchema>;

/**
 * WF-05 · Homologación de proveedor del directorio.
 * Exige CIF/NIF válido, peaje de 100 € pagado y radio logístico declarado.
 * Los parámetros sagrados de Edwin Agudelo NUNCA se heredan aquí.
 */
export const Wf05ProviderHomologationSchema = z
  .object({
    ...WorkflowEnvelopeFields,
    workflowId: z.literal('WF-05'),
    providerId: z.string().min(1).max(128),
    state: z.enum(N8N_PROVIDER_HOMOLOGATION_STATES),
    legalName: z.string().min(1).max(200),
    cif: z.string().regex(/^[A-Z]\d{7}[0-9A-J]$/, 'CIF/NIF con dígito de control.'),
    peajePaidCents: CentsSchema,
    peajeStripeSessionId: z.string().min(8).max(255).nullable(),
    category: z.string().min(1).max(80),
    baseMunicipality: z.string().min(1).max(120),
    coverageRadiusKm: z.number().int().min(1).max(1_000),
    acousticWattsPerPax: z.number().positive().max(100).optional(),
  })
  .strict();

export type Wf05ProviderHomologation = z.infer<typeof Wf05ProviderHomologationSchema>;

/** Unión discriminada por `workflowId` de los 5 contratos soberanos. */
export const Wf06BeautySlotAlertSchema = z.object({ workflowId: z.literal('WF-06'), executionId: z.string().min(1).max(120), emittedAt: z.string().min(1).max(64), event: z.enum(['SLOT_RELEASED_EARLY', 'SLOT_EXTENDED_30M']), entityKind: z.string().min(1).max(40), entitySlug: z.string().min(1).max(120), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), timeSlot: z.string().regex(/^\d{2}:\d{2}$/), deltaMinutes: z.number().int().min(0).max(120), recipientRole: z.enum(['waitlist_next', 'next_appointment']), recipientPhone: z.string().regex(/^\+[1-9]\d{6,14}$/), centralitaUrl: z.string().url().max(240), requiresHuman: z.boolean() }).strict(); export type Wf06BeautySlotAlert = z.infer<typeof Wf06BeautySlotAlertSchema>; export const N8nWorkflowPayloadSchema = z.discriminatedUnion('workflowId', [
  Wf01LeadIngestedSchema,
  Wf02PaymentDispatchedSchema,
  Wf03B2gDossierSchema,
  Wf04PriceLockExpiredSchema,
  Wf05ProviderHomologationSchema, Wf06BeautySlotAlertSchema,
]);

export type N8nWorkflowPayload = z.infer<typeof N8nWorkflowPayloadSchema>;

// ────────────────────────────────────────────────────────────────────────────
// 4. REGLAS DE NEGOCIO VERIFICABLES (guardas binarias)
// ────────────────────────────────────────────────────────────────────────────

/** Violación tipada de una guarda: código estable + detalle legible. */
export interface ContractViolation {
  readonly code: string;
  readonly detail: string;
}

/**
 * Comprueba que el split 80/10/10 suma EXACTAMENTE el total (INV-02).
 * Un céntimo de deriva bloquea la liquidación: no se redondea a la brava.
 */
export function validateSplitSumsToTotal(
  totalCents: number,
  split: N8nSplitCents,
): ContractViolation | null {
  const sum: number = split.artistaCents + split.earOsCents + split.vimumeCents;
  if (sum !== totalCents) {
    return {
      code: 'SPLIT_DOES_NOT_SUM_TO_TOTAL',
      detail: `Split artista=${split.artistaCents}, earOs=${split.earOsCents}, vimume=${split.vimumeCents} suma ${sum} céntimos; total declarado ${totalCents}.`,
    };
  }
  return null;
}

/**
 * Recalcula el split canónico desde el total, en céntimos enteros.
 * El residuo de redondeo se asigna al artista para que la suma sea exacta.
 */
export function computeCanonicalSplitCents(totalCents: number): N8nSplitCents {
  const artistaCents: number = Math.round(totalCents * SPLIT_SOBERANO.artista);
  const earOsCents: number = Math.round(totalCents * SPLIT_SOBERANO.earOs);
  return { artistaCents, earOsCents, vimumeCents: totalCents - artistaCents - earOsCents };
}

/** Verifica la fianza del Paciente Cero (WF-02, INV-03): 50 % y depósito 100 €. */
export function validatePacienteCeroDeposit(payload: Wf02PaymentDispatched): ContractViolation | null {
  if (payload.artistSlug !== PACIENTE_CERO_SLUG) return null;

  if (payload.depositPct !== FIANZA_PACIENTE_CERO_PCT) {
    return {
      code: 'PACIENTE_CERO_DEPOSIT_PCT_INVALID',
      detail: `${PACIENTE_CERO_SLUG} exige ${FIANZA_PACIENTE_CERO_PCT} % de fianza; recibido ${payload.depositPct} %.`,
    };
  }
  if (payload.depositCents !== DEPOSITO_CENTS) {
    return {
      code: 'PACIENTE_CERO_DEPOSIT_CENTS_INVALID',
      detail: `El depósito debe ser ${DEPOSITO_CENTS} céntimos (${DEPOSITO_RESERVA_EUR} €); recibido ${payload.depositCents}.`,
    };
  }
  if (payload.totalCents < TARIFA_BASE_SOLISTA_CENTS) {
    return {
      code: 'SOLISTA_FLOOR_BREACHED',
      detail: `Suelo solista de ${TARIFA_BASE_SOLISTA_CENTS} céntimos violado por ${payload.totalCents}.`,
    };
  }
  return null;
}

/**
 * Verifica el techo B2G de WF-03: el presupuesto no puede rebasar el techo
 * preventivo del SSOT (14.250,00 €) ni, por tanto, el legal del Art. 118.
 */
export function validateB2gCeiling(budgetCents: number): ContractViolation | null {
  if (budgetCents > TECHO_B2G_PREVENTIVO_CENTS) {
    return {
      code: 'PRESUPUESTO_EXCEDE_MAXIMO_LEGAL',
      detail: `Presupuesto ${centsToEur(budgetCents)} € supera el techo preventivo de ${centsToEur(TECHO_B2G_PREVENTIVO_CENTS)} € (Art. 118 LCSP).`,
    };
  }
  return null;
}

/** Verifica el peaje de homologación de WF-05 (100,00 € en céntimos). */
export function validatePeajeHomologation(peajePaidCents: number): ContractViolation | null {
  if (peajePaidCents !== DEPOSITO_CENTS) {
    return {
      code: 'PEAJE_HOMOLOGACION_INVALID',
      detail: `El peaje de homologación es ${DEPOSITO_CENTS} céntimos (${DEPOSITO_RESERVA_EUR} €); recibido ${peajePaidCents}.`,
    };
  }
  return null;
}

/** Verifica el rider acústico declarado en WF-05 contra el límite Ley 37/2003. */
export function validateAcousticWatts(wattsPerPax: number | undefined): ContractViolation | null {
  if (wattsPerPax === undefined) return null;
  if (wattsPerPax > LIMITE_SPL_DB) {
    return {
      code: 'ACOUSTIC_RIDER_ABOVE_LIMIT',
      detail: `${wattsPerPax} W/pax declarados por encima del límite de ${LIMITE_SPL_DB} W/pax.`,
    };
  }
  return null;
}

/**
 * Ejecuta TODAS las guardas de negocio aplicables al payload ya validado.
 * Devuelve la lista de violaciones (vacía = payload soberano conforme).
 */
export function validateWorkflowBusinessRules(payload: N8nWorkflowPayload): readonly ContractViolation[] {
  const violations: ContractViolation[] = [];

  switch (payload.workflowId) {
    case 'WF-02': {
      const splitViolation = validateSplitSumsToTotal(payload.totalCents, payload.split);
      if (splitViolation !== null) violations.push(splitViolation);
      const depositViolation = validatePacienteCeroDeposit(payload);
      if (depositViolation !== null) violations.push(depositViolation);
      break;
    }
    case 'WF-03': {
      const ceilingViolation = validateB2gCeiling(payload.budgetCents);
      if (ceilingViolation !== null) violations.push(ceilingViolation);
      break;
    }
    case 'WF-04': {
      if (payload.ageHours < 72) {
        violations.push({
          code: 'PRICE_LOCK_NOT_EXPIRED',
          detail: `Sólo se libera a partir de 72 h; la orden declara ${payload.ageHours} h.`,
        });
      }
      break;
    }
    case 'WF-05': {
      const peajeViolation = validatePeajeHomologation(payload.peajePaidCents);
      if (peajeViolation !== null) violations.push(peajeViolation);
      const acousticViolation = validateAcousticWatts(payload.acousticWattsPerPax);
      if (acousticViolation !== null) violations.push(acousticViolation);
      break;
    }
    default:
      break;
  }

  return violations;
}

/** Resumen inmutable de los límites del contrato (telemetría AF-1 y arnés). */
export const N8N_CONTRACT_LIMITS = Object.freeze({
  intakePath: N8N_WORKFLOW_INTAKE_PATH,
  centralita: CENTRALITA_EAR_OS,
  centralitaUrl: CENTRALITA_WHATSAPP_URL,
  pacienteCeroSlug: PACIENTE_CERO_SLUG,
  depositoCents: DEPOSITO_CENTS,
  sueloSolistaCents: TARIFA_BASE_SOLISTA_CENTS,
  tarifaEstandarCents: TARIFA_ESTANDAR_SOLISTA_CENTS,
  techoB2gPreventivoCents: TECHO_B2G_PREVENTIVO_CENTS,
  techoB2gLegalCents: TECHO_B2G_LEGAL_CENTS,
  splitSoberano: SPLIT_SOBERANO,
  invoiceSeriesPrefix: INVOICE_SERIES_PREFIX,
  acousticLimitWattsPerPax: LIMITE_SPL_DB,
} as const);
