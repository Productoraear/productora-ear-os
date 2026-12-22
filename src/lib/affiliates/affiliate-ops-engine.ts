import { z } from 'zod';
import {
  EDWIN_FLOOR_CENTS,
  MIN_PAYOUT_CENTS,
  validatePayoutIban,
} from './affiliate-pro-contracts';
import {
  DEFAULT_HOLD_HOURS,
  evaluateIbanFreeze72h,
  renderAffiliateShortcodes,
} from './affiliate-pro-engine';

const CSV_FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Anti-CSV Formula Injection (OWASP): si una celda empieza por =, +, -, @, \t o \r
 * se prefija con comilla simple (') para impedir ejecución en Excel/Sheets.
 */
export function sanitizeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = CSV_FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildSafeCsv(
  headers: readonly string[],
  rows: readonly (readonly (string | number | boolean | null | undefined)[])[],
): string {
  const headLine = headers.map(sanitizeCsvCell).join(';');
  const bodyLines = rows.map((row) => row.map(sanitizeCsvCell).join(';'));
  return `\uFEFF${[headLine, ...bodyLines].join('\n')}`;
}

export interface PayoutExportCandidate {
  readonly affiliateCode: string;
  readonly holderLabel: string;
  readonly status: 'APPROVED' | 'PENDING' | 'REVERSED' | 'PAID_LOCKED';
  readonly holdUntil: Date | null;
  readonly ibanChangedAt: Date | null;
  readonly kycVerified: boolean;
  readonly ibanRaw: string;
  readonly bic: string;
  readonly amountCents: number;
  readonly clawbackBalanceCents?: number;
}

/**
 * Filtro estricto para exportación de remesa bancaria (`type=payouts`):
 * APPROVED + fuera de Escrow +48h + sin IBAN_FREEZE 72h + KYC + IBAN válido + >= 5000 céntimos.
 */
export function filterExportablePayouts(
  candidates: readonly PayoutExportCandidate[],
  now: Date = new Date(),
): readonly PayoutExportCandidate[] {
  return candidates.filter((c) => {
    if (c.status !== 'APPROVED') return false;
    if (c.holdUntil && now.getTime() < c.holdUntil.getTime()) return false;
    if (evaluateIbanFreeze72h(c.ibanChangedAt, now).frozen) return false;
    if (!c.kycVerified) return false;
    if (!validatePayoutIban(c.ibanRaw).valid) return false;
    if ((c.clawbackBalanceCents ?? 0) > 0) return false;
    return c.amountCents >= MIN_PAYOUT_CENTS;
  });
}

export interface DailyTrendPoint {
  readonly dateIso: string;
  readonly clicks: number;
  readonly conversions: number;
  readonly ctrPct: number;
}

export function buildDailyTrendsSeries(input: {
  days: 14 | 30;
  clickDatesIso: readonly string[];
  conversionDatesIso: readonly string[];
  now?: Date;
}): readonly DailyTrendPoint[] {
  const base = input.now ?? new Date();
  const clicksByDay = new Map<string, number>();
  const convByDay = new Map<string, number>();

  for (const d of input.clickDatesIso) {
    const key = d.slice(0, 10);
    clicksByDay.set(key, (clicksByDay.get(key) ?? 0) + 1);
  }
  for (const d of input.conversionDatesIso) {
    const key = d.slice(0, 10);
    convByDay.set(key, (convByDay.get(key) ?? 0) + 1);
  }

  const out: DailyTrendPoint[] = [];
  for (let i = input.days - 1; i >= 0; i--) {
    const dt = new Date(base.getTime() - i * 86_400_000);
    const key = dt.toISOString().slice(0, 10);
    const clicks = clicksByDay.get(key) ?? 0;
    const conversions = convByDay.get(key) ?? 0;
    const ctrPct = clicks > 0 ? Math.round((conversions / clicks) * 1000) / 10 : 0;
    out.push({ dateIso: key, clicks, conversions, ctrPct });
  }
  return out;
}

export interface SubAffiliateNodeInput {
  readonly id: string;
  readonly affiliateCode: string;
  readonly sponsorAffiliateId: string | null;
  readonly status: 'APPROVED' | 'IN_REVIEW' | 'REJECTED';
  readonly healthScore: number;
  readonly mode: 'MY_AFFILIATES' | 'ALL_AFFILIATES';
}

export interface SubAffiliateTreeNode extends SubAffiliateNodeInput {
  readonly children: readonly SubAffiliateTreeNode[];
}

export function buildSubAffiliateTree(
  nodes: readonly SubAffiliateNodeInput[],
): readonly SubAffiliateTreeNode[] {
  const byId = new Set(nodes.map((n) => n.id));
  const childrenMap = new Map<string, SubAffiliateNodeInput[]>();

  for (const n of nodes) {
    const parent = n.sponsorAffiliateId && byId.has(n.sponsorAffiliateId) ? n.sponsorAffiliateId : '__ROOT__';
    const arr = childrenMap.get(parent) ?? [];
    arr.push(n);
    childrenMap.set(parent, arr);
  }

  const build = (parentId: string, depth: number): SubAffiliateTreeNode[] => {
    if (depth > 8) return [];
    const list = childrenMap.get(parentId) ?? [];
    return list.map((item) => ({
      ...item,
      children: build(item.id, depth + 1),
    }));
  };

  return build('__ROOT__', 0);
}

export const BroadcastSegmentSchema = z.enum([
  'ALL_APPROVED',
  'IN_REVIEW',
  'HIGH_HEALTH',
  'NEW_THIS_MONTH',
  'WITH_PENDING_PAYOUT',
]);
export type BroadcastSegment = z.infer<typeof BroadcastSegmentSchema>;

export interface BroadcastRecipient {
  readonly affiliateCode: string;
  readonly status: 'APPROVED' | 'IN_REVIEW' | 'REJECTED';
  readonly healthScore: number;
  readonly createdAtIso: string;
  readonly pendingPayoutCents: number;
  readonly tier: string;
}

export function filterBroadcastSegment(
  recipients: readonly BroadcastRecipient[],
  segment: BroadcastSegment,
  now: Date = new Date(),
): readonly BroadcastRecipient[] {
  const currentMonth = now.toISOString().slice(0, 7);
  switch (segment) {
    case 'ALL_APPROVED':
      return recipients.filter((r) => r.status === 'APPROVED');
    case 'IN_REVIEW':
      return recipients.filter((r) => r.status === 'IN_REVIEW');
    case 'HIGH_HEALTH':
      return recipients.filter((r) => r.healthScore >= 80);
    case 'NEW_THIS_MONTH':
      return recipients.filter((r) => r.createdAtIso.slice(0, 7) === currentMonth);
    case 'WITH_PENDING_PAYOUT':
      return recipients.filter((r) => r.pendingPayoutCents >= MIN_PAYOUT_CENTS);
  }
}

export function renderBroadcastPreview(
  body: string,
  sample: { code: string; tier: string },
): string {
  return renderAffiliateShortcodes(body, {
    code: sample.code,
    link: `https://www.productoraear.com/f/${sample.code}`,
    coupon: sample.code,
    tier: sample.tier,
  });
}

export function validateManualOrderCredit(input: {
  orderTotalCents: number;
  commissionCents: number;
  isEdwinAgudelo: boolean;
  eventDateIso?: string;
  now?: Date;
}):
  | { ok: true; holdUntilIso: string }
  | { ok: false; errorCode: 'BELOW_EDWIN_FLOOR' | 'VALIDATION_ERROR'; error: string } {
  if (input.orderTotalCents <= 0 || input.commissionCents < 0) {
    return {
      ok: false,
      errorCode: 'VALIDATION_ERROR',
      error: 'Importes no válidos para abono manual.',
    };
  }
  if (input.isEdwinAgudelo && input.orderTotalCents < EDWIN_FLOOR_CENTS) {
    return {
      ok: false,
      errorCode: 'BELOW_EDWIN_FLOOR',
      error: `El pedido de Edwin Agudelo (${input.orderTotalCents} cént.) incumple el suelo de 350,00 € (${EDWIN_FLOOR_CENTS} cént.).`,
    };
  }
  const baseMs = input.eventDateIso
    ? new Date(input.eventDateIso).getTime()
    : (input.now ?? new Date()).getTime();
  const safeBaseMs = Number.isFinite(baseMs) ? baseMs : (input.now ?? new Date()).getTime();
  const holdUntilIso = new Date(safeBaseMs + DEFAULT_HOLD_HOURS * 3_600_000).toISOString();
  return { ok: true, holdUntilIso };
}

export function validateRejectionReason(reason: string): boolean {
  return reason.trim().length >= 5;
}

export type StudioContentFormat = 'POST' | 'EMAIL' | 'AD' | 'SHORT_VIDEO';

export function checkStudioDailyQuota(usedToday: number, maxPerDay = 5): {
  allowed: boolean;
  remaining: number;
} {
  const safeUsed = Math.max(0, Math.round(usedToday));
  const safeMax = Math.max(1, Math.round(maxPerDay));
  return {
    allowed: safeUsed < safeMax,
    remaining: Math.max(0, safeMax - safeUsed),
  };
}

export function generateAffiliateStudioContent(input: {
  format: StudioContentFormat;
  campaignName: string;
  affiliateCode: string;
  link: string;
  coupon: string;
}): string {
  const disclosure = '[Aviso: enlace de afiliado — puedo recibir una comisión sin coste extra para ti.]';
  const code = input.affiliateCode.toUpperCase();
  const coupon = input.coupon.toUpperCase();

  switch (input.format) {
    case 'POST':
      return `${disclosure}\n\n¿Preparando ${input.campaignName}? Con Productora EAR tienes precio transparente y reserva garantizada.\nUsa mi código ${coupon} o entra aquí:\n${input.link}`;
    case 'EMAIL':
      return `Asunto: Recomendación para ${input.campaignName} (código ${coupon})\n\nHola,\n\nTe comparto acceso directo a ${input.campaignName} en Productora EAR con presupuesto cerrado y reserva segura:\n${input.link}\n\nCódigo de prescriptor: ${code}\n\n${disclosure}`;
    case 'AD':
      return `${disclosure}\n${input.campaignName} en directo con garantía Productora EAR. Código ${coupon} → ${input.link}`;
    case 'SHORT_VIDEO':
      return `[0-3s] ¿Buscas ${input.campaignName} sin sorpresas?\n[3-12s] En Productora EAR ves el precio real y bloqueas fecha con 100 €.\n[12-20s] Entra en el enlace y usa el código ${coupon}: ${input.link}\n${disclosure}`;
  }
}

export interface ZeroPiiMetricsSummary {
  readonly activePartners: number;
  readonly clicksLast30d: number;
  readonly conversionsLast30d: number;
  readonly pendingPayoutCents: number;
  readonly openFraudFlags: number;
  readonly topPartnerCodes: readonly string[];
}

export function answerProgramQuestionZeroPii(
  question: string,
  metrics: ZeroPiiMetricsSummary,
): string {
  const q = question.toLowerCase();
  const ctr =
    metrics.clicksLast30d > 0
      ? ((metrics.conversionsLast30d / metrics.clicksLast30d) * 100).toFixed(2)
      : '0.00';

  if (/top|mejor|ranking|afiliad/.test(q)) {
    return metrics.topPartnerCodes.length > 0
      ? `Top afiliados (códigos anonimizados): ${metrics.topPartnerCodes.slice(0, 5).join(', ')}. Socios activos: ${metrics.activePartners}.`
      : `Aún faltan conversiones registradas en BD para calcular el ranking Top Afiliados (${metrics.activePartners} activos).`;
  }
  if (/fraude|alerta|riesgo|flag/.test(q)) {
    return `Alertas antifraude abiertas: ${metrics.openFraudFlags}. Revisa las fichas de riesgo Alto antes de aprobar pagos.`;
  }
  if (/pago|retiro|pendiente|payout|eur/.test(q)) {
    return `Saldo pendiente acumulado: ${(metrics.pendingPayoutCents / 100).toFixed(2)} € (solo se exportan comisiones APPROVED, KYC OK, sin Escrow +48h ni IBAN_FREEZE 72h).`;
  }
  if (/clic|ctr|conversion|tr[aá]fico/.test(q)) {
    return `Últimos 30 días: ${metrics.clicksLast30d} clics, ${metrics.conversionsLast30d} conversiones (CTR ${ctr}%).`;
  }
  return `Resumen del programa (solo lectura, Zero-PII): ${metrics.activePartners} activos, ${metrics.clicksLast30d} clics, ${metrics.conversionsLast30d} conversiones (CTR ${ctr}%), ${(metrics.pendingPayoutCents / 100).toFixed(2)} € pendientes, ${metrics.openFraudFlags} alertas antifraude.`;
}

export interface FraudReviewCard {
  readonly id: string;
  readonly affiliateCode: string;
  readonly flagType: string;
  readonly risk: 'ALTO' | 'MEDIO' | 'BAJO';
  readonly confidenceIndex: number;
  readonly checklist: readonly string[];
}

export function buildFraudReviewCards(
  flags: readonly { id: string; affiliateCode: string; flagType: string; trustScore: number }[],
): readonly FraudReviewCard[] {
  const rank = { ALTO: 3, MEDIO: 2, BAJO: 1 };
  return flags
    .map((f): FraudReviewCard => {
      const risk: 'ALTO' | 'MEDIO' | 'BAJO' =
        f.flagType === 'SELF_REFERRAL' || f.flagType === 'IBAN_CHANGE_72H' || f.trustScore < 40
          ? 'ALTO'
          : f.flagType === 'DUPLICATE_CLICK' || f.trustScore < 70
            ? 'MEDIO'
            : 'BAJO';
      const checklist =
        f.flagType === 'SELF_REFERRAL'
          ? ['Comprobar coincidencia de email/UID/teléfono/IBAN', 'Verificar si existe relación societaria']
          : f.flagType === 'IBAN_CHANGE_72H'
            ? ['Confirmar titularidad bancaria SEPA', 'Esperar fin de ventana IBAN_FREEZE (72 h)']
            : ['Revisar picos de clics en la misma IP (hash)', 'Validar tasa de conversión histórica'];
      return {
        id: f.id,
        affiliateCode: f.affiliateCode,
        flagType: f.flagType,
        risk,
        confidenceIndex: Math.max(0, Math.min(100, Math.round(f.trustScore))),
        checklist,
      };
    })
    .sort((a, b) => rank[b.risk] - rank[a.risk]);
}

export interface CommissionAdviceCard {
  readonly vertical: string;
  readonly currentPct: number;
  readonly suggestedPct: number;
  readonly rationale: string;
  readonly mode: 'ADVISORY_ONLY';
}

export function buildCommissionAdviceCards(): readonly CommissionAdviceCard[] {
  return [
    {
      vertical: 'Bodas',
      currentPct: 10,
      suggestedPct: 10,
      rationale: 'Alineado con Split 80/10/10. Mantener 10% base y subir a 12% solo tras 3+ conversiones reales.',
      mode: 'ADVISORY_ONLY',
    },
    {
      vertical: 'Fincas',
      currentPct: 10,
      suggestedPct: 12,
      rationale: 'Alto ticket medio: valorar incentivo +2% en Tier SILVER (siempre sin romper el suelo de 350 € Edwin).',
      mode: 'ADVISORY_ONLY',
    },
    {
      vertical: 'B2G',
      currentPct: 5,
      suggestedPct: 5,
      rationale: 'Regla B2B/anual fija del 5% sobre margen operativo neto; solo lectura hasta decisión CEO.',
      mode: 'ADVISORY_ONLY',
    },
  ];
}
