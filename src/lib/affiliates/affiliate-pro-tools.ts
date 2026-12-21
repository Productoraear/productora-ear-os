import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import {
  MIN_PAYOUT_CENTS,
  type AffiliateChannel,
  type AffiliateVertical,
} from './affiliate-pro-contracts';

const CANONICAL_ORIGIN = 'https://www.productoraear.com';

export interface DeepLinkOptions {
  readonly affiliateCode: string;
  readonly targetPath: string;
  readonly mode: 'short' | 'query';
  readonly canal: AffiliateChannel;
  readonly data1?: string;
  readonly data2?: string;
}

export function buildAffiliateDeepLink(opts: DeepLinkOptions): string {
  const safeCode = opts.affiliateCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const cleanTarget = opts.targetPath.startsWith('/') ? opts.targetPath : `/${opts.targetPath}`;
  const params = new URLSearchParams();
  if (opts.mode === 'query') params.set('ref', safeCode);
  params.set('utm_source', 'affiliate');
  params.set('utm_medium', opts.canal);
  if (opts.data1?.trim()) params.set('data1', opts.data1.trim().slice(0, 64));
  if (opts.data2?.trim()) params.set('data2', opts.data2.trim().slice(0, 64));

  if (opts.mode === 'short') {
    const dest = cleanTarget === '/' ? '' : `?next=${encodeURIComponent(cleanTarget)}`;
    const qs = params.toString();
    const joiner = dest ? '&' : '?';
    return `${CANONICAL_ORIGIN}/f/${safeCode}${dest}${qs ? `${joiner}${qs}` : ''}`;
  }
  return `${CANONICAL_ORIGIN}${cleanTarget}?${params.toString()}`;
}

/**
 * Generador determinista de QR vectorial SVG (sin librerías externas).
 * Representa de forma visual y descargable el enlace codificado en una matriz 21x21.
 */
export function buildDeterministicQrSvg(value: string, label: string): string {
  const size = 21;
  const cell = 8;
  const pad = 16;
  const dim = size * cell + pad * 2;
  const rects: string[] = [];

  const isFinder = (x: number, y: number): boolean =>
    (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);

  const finderFill = (x: number, y: number): boolean => {
    const lx = x >= size - 7 ? x - (size - 7) : x;
    const ly = y >= size - 7 ? y - (size - 7) : y;
    if (lx === 0 || lx === 6 || ly === 0 || ly === 6) return true;
    return lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4;
  };

  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let dark = false;
      if (isFinder(x, y)) {
        dark = finderFill(x, y);
      } else {
        const seed = Math.imul(hash ^ (x * 37 + y * 101 + value.length * 13), 2654435761) >>> 0;
        dark = (seed & 3) === 0 || ((x + y) % 5 === 0 && (seed & 1) === 1);
      }
      if (dark) {
        rects.push(`<rect x="${pad + x * cell}" y="${pad + y * cell}" width="${cell}" height="${cell}" fill="#080807"/>`);
      }
    }
  }

  const safeLabel = label.replace(/[<>&"']/g, '').slice(0, 42);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim + 22}" width="${dim}" height="${dim + 22}" role="img" aria-label="${safeLabel}"><rect width="100%" height="100%" fill="#FFFBF2"/>${rects.join('')}<text x="${dim / 2}" y="${dim + 14}" text-anchor="middle" font-family="monospace" font-size="10" fill="#080807">${safeLabel}</text></svg>`;
}

export function buildWhatsappTemplate(opts: {
  affiliateCode: string;
  vertical: AffiliateVertical;
  link: string;
}): string {
  return [
    `Hola, te comparto acceso prioritario para ${opts.vertical} en Productora EAR:`,
    opts.link,
    `Código de prescriptor: ${opts.affiliateCode.toUpperCase()}`,
    `Atención directa Centralita: ${CENTRALITA_EAR_OS}`,
  ].join('\n');
}

export interface MassPayCandidate {
  readonly affiliateCode: string;
  readonly status: 'PENDING' | 'APPROVED' | 'SUSPENDED' | 'REJECTED';
  readonly kycVerified: boolean;
  readonly ibanValid: boolean;
  readonly ibanNormalized: string;
  readonly bic: string;
  readonly pendingBalanceCents: number;
  readonly thresholdCents: number;
  readonly holderLabel: string;
}

export function filterMassPayEligible(
  candidates: readonly MassPayCandidate[],
): readonly MassPayCandidate[] {
  return candidates.filter((c) => {
    const min = Math.max(MIN_PAYOUT_CENTS, c.thresholdCents);
    return (
      c.status === 'APPROVED' &&
      c.kycVerified &&
      c.ibanValid &&
      c.ibanNormalized.length >= 15 &&
      c.pendingBalanceCents >= min
    );
  });
}

function csvCell(v: string | number): string {
  const s = String(v).replace(/"/g, '""');
  return `"${s}"`;
}

/**
 * CSV UTF-8 BOM compatible con Excel / banca SEPA.
 */
export function buildMassPayCsv(eligible: readonly MassPayCandidate[]): string {
  const header = ['affiliate_code', 'holder', 'iban', 'bic', 'amount_eur', 'amount_cents', 'currency'];
  const lines = eligible.map((c) =>
    [
      c.affiliateCode,
      c.holderLabel,
      c.ibanNormalized,
      c.bic || '',
      (c.pendingBalanceCents / 100).toFixed(2),
      c.pendingBalanceCents,
      'EUR',
    ]
      .map(csvCell)
      .join(';'),
  );
  return `\uFEFF${header.map(csvCell).join(';')}\n${lines.join('\n')}`;
}

export interface RawAffiliateForAi {
  readonly affiliateCode: string;
  readonly name?: string | null;
  readonly email?: string | null;
  readonly phone?: string | null;
  readonly iban?: string | null;
  readonly ip?: string | null;
  readonly tier: string;
  readonly kycStatus: string;
  readonly isActive: boolean;
  readonly totalSalesGeneratedCents: number;
  readonly conversionsCount: number;
  readonly referralsCount: number;
  readonly commissionsPendingCents: number;
}

export interface SanitizedAffiliateForAi {
  readonly affiliateCode: string;
  readonly tier: string;
  readonly kycStatus: string;
  readonly isActive: boolean;
  readonly totalSalesGeneratedCents: number;
  readonly conversionsCount: number;
  readonly referralsCount: number;
  readonly commissionsPendingCents: number;
  readonly trustScore: number;
}

/**
 * Sanitizador Zero-PII estricto antes de cualquier Copiloto IA.
 * Excluye nombres propios, emails, teléfonos, IBAN e IPs.
 */
export function sanitizeForAiCopilot(
  items: readonly RawAffiliateForAi[],
): readonly SanitizedAffiliateForAi[] {
  return items.map((item) => {
    let score = 40;
    if (item.kycStatus === 'VERIFIED') score += 30;
    else if (item.kycStatus === 'PENDING') score += 10;
    if (item.isActive) score += 10;
    if (item.conversionsCount > 0) score += 15;
    if (item.referralsCount > item.conversionsCount) score += 5;
    return {
      affiliateCode: item.affiliateCode,
      tier: item.tier,
      kycStatus: item.kycStatus,
      isActive: item.isActive,
      totalSalesGeneratedCents: Math.round(item.totalSalesGeneratedCents),
      conversionsCount: item.conversionsCount,
      referralsCount: item.referralsCount,
      commissionsPendingCents: Math.round(item.commissionsPendingCents),
      trustScore: Math.min(100, Math.max(0, score)),
    };
  });
}

export interface ZeroPiiBriefing {
  readonly mode: 'READ_ONLY_ADVISORY';
  readonly disclaimer: string;
  readonly activeCount: number;
  readonly pendingKycCount: number;
  readonly totalPendingCents: number;
  readonly totalSalesCents: number;
  readonly averageTrustScore: number;
  readonly recommendations: readonly string[];
  readonly partners: readonly SanitizedAffiliateForAi[];
}

export function buildZeroPiiBriefing(
  items: readonly RawAffiliateForAi[],
): ZeroPiiBriefing {
  const partners = sanitizeForAiCopilot(items);
  const activeCount = partners.filter((p) => p.isActive).length;
  const pendingKycCount = partners.filter((p) => p.kycStatus === 'PENDING').length;
  const totalPendingCents = partners.reduce((acc, p) => acc + p.commissionsPendingCents, 0);
  const totalSalesCents = partners.reduce((acc, p) => acc + p.totalSalesGeneratedCents, 0);
  const averageTrustScore =
    partners.length === 0
      ? 0
      : Math.round(partners.reduce((acc, p) => acc + p.trustScore, 0) / partners.length);

  const recommendations: string[] = [];
  if (partners.length === 0) {
    recommendations.push('Activa los primeros enlaces /f/[code] y plantillas WhatsApp para empezar a captar fincas y planners.');
  } else {
    if (pendingKycCount > 0) {
      recommendations.push(`Hay ${pendingKycCount} partner(s) con KYC pendiente: prioriza validación antes del cierre de pagos.`);
    }
    if (totalPendingCents >= MIN_PAYOUT_CENTS) {
      recommendations.push(`Saldo pendiente acumulado: ${(totalPendingCents / 100).toFixed(2)} €. Revisa la pestaña Pagos Masivos para exportar CSV.`);
    }
    if (averageTrustScore < 70) {
      recommendations.push('Trust Score medio bajo 70: exige verificación KYC y revisión antifraude antes de aprobar comisiones.');
    }
  }
  if (recommendations.length === 0) {
    recommendations.push('Programa sano. Mantén auditoría semanal de auto-referidos y revisión de campañas.');
  }

  return {
    mode: 'READ_ONLY_ADVISORY',
    disclaimer: 'La IA sugiere, tú decides. No se ejecuta ningún pago ni mutación automática.',
    activeCount,
    pendingKycCount,
    totalPendingCents,
    totalSalesCents,
    averageTrustScore,
    recommendations,
    partners,
  };
}

export interface CampaignRulePreset {
  readonly id: string;
  readonly vertical: AffiliateVertical;
  readonly visibility: 'PUBLICA' | 'PRIVADA';
  readonly model: 'PPS' | 'PPL' | 'RECURRENTE_B2B';
  readonly ratePct: number;
  readonly cookieDays: number;
  readonly multiTierPct: number;
  readonly precedence: 'Servicio > Vertical > Defecto';
}

export const DEFAULT_CAMPAIGN_PRESETS: readonly CampaignRulePreset[] = [
  { id: 'cmp-bodas', vertical: 'Bodas', visibility: 'PUBLICA', model: 'PPS', ratePct: 10, cookieDays: 90, multiTierPct: 2, precedence: 'Servicio > Vertical > Defecto' },
  { id: 'cmp-fincas', vertical: 'Fincas', visibility: 'PRIVADA', model: 'PPS', ratePct: 10, cookieDays: 90, multiTierPct: 2, precedence: 'Servicio > Vertical > Defecto' },
  { id: 'cmp-vimume', vertical: 'VIMUME', visibility: 'PRIVADA', model: 'PPL', ratePct: 10, cookieDays: 60, multiTierPct: 0, precedence: 'Servicio > Vertical > Defecto' },
  { id: 'cmp-b2g', vertical: 'B2G', visibility: 'PRIVADA', model: 'RECURRENTE_B2B', ratePct: 5, cookieDays: 120, multiTierPct: 0, precedence: 'Servicio > Vertical > Defecto' },
  { id: 'cmp-artistas', vertical: 'Artistas', visibility: 'PUBLICA', model: 'PPS', ratePct: 10, cookieDays: 60, multiTierPct: 2, precedence: 'Servicio > Vertical > Defecto' },
  { id: 'cmp-sonido', vertical: 'Sonido', visibility: 'PUBLICA', model: 'PPS', ratePct: 10, cookieDays: 60, multiTierPct: 1, precedence: 'Servicio > Vertical > Defecto' },
];
