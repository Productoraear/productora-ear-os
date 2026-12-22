import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

/**
 * RFC-005 · Bloque 8C.2 — Motor de Tracking First-Party, SubIDs y Atribución Multi-Touch.
 *
 * Garantías:
 *  - `clickId` único con formato `ear_cid_<uuid>` firmado con HMAC-SHA-256 (`timingSafeEqual`).
 *  - `sub1..sub5` sanitizados estrictamente (`^[a-zA-Z0-9_-]{1,64}$`) contra XSS/SQLi/CSV injection.
 *  - `FIRST_CLICK`, `LAST_CLICK` (precedencia `COUPON > CLICK`) y `LINEAR_SPLIT` en céntimos enteros
 *    (`Math.floor` + residuo al último toque para que la suma sea 100 % exacta).
 *  - Deduplicación determinista por `(campaignId, orderRef, clickId)`.
 */

export const CLICK_ID_COOKIE_NAME = 'ear_aff_cid';
export const DEFAULT_ATTRIBUTION_WINDOW_DAYS = 90;
export const SUB_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

const SubIdValueSchema = z.string().regex(SUB_ID_PATTERN).optional();

export const SubIdsSchema = z
  .object({
    sub1: SubIdValueSchema,
    sub2: SubIdValueSchema,
    sub3: SubIdValueSchema,
    sub4: SubIdValueSchema,
    sub5: SubIdValueSchema,
  })
  .strict();

export type SubIds = z.infer<typeof SubIdsSchema>;

export const AttributionModelEnum = z.enum(['FIRST_CLICK', 'LAST_CLICK', 'LINEAR_SPLIT']);
export type AttributionModel = z.infer<typeof AttributionModelEnum>;

export const AttributionConfigSchema = z
  .object({
    schemaVersion: z.literal(1),
    attributionModel: AttributionModelEnum,
    windowDays: z.number().int().min(1).max(365),
  })
  .strict();

export type AttributionConfig = z.infer<typeof AttributionConfigSchema>;

export function sanitizeSubId(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  return SUB_ID_PATTERN.test(trimmed) ? trimmed : undefined;
}

export function sanitizeSubIdsFromSearchParams(params: URLSearchParams): SubIds {
  return {
    sub1: sanitizeSubId(params.get('sub1')),
    sub2: sanitizeSubId(params.get('sub2')),
    sub3: sanitizeSubId(params.get('sub3')),
    sub4: sanitizeSubId(params.get('sub4')),
    sub5: sanitizeSubId(params.get('sub5')),
  };
}

export function generateClickId(): string {
  return `ear_cid_${randomUUID()}`;
}

export function signClickIdCookieValue(clickId: string, secret: string): string {
  const sig = createHmac('sha256', secret).update(clickId).digest('hex');
  return `${clickId}.${sig}`;
}

/**
 * Verifica la cookie firmada `ear_aff_cid` en tiempo constante.
 * Si falta el secreto, el formato es inválido o la firma no coincide, devuelve `null` (fail-closed).
 */
export function verifyClickIdCookieValue(
  cookieValue: string | null | undefined,
  secret: string | null | undefined,
): string | null {
  if (!cookieValue || !secret || secret.length < 8) return null;
  const dotIdx = cookieValue.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const clickId = cookieValue.slice(0, dotIdx);
  const providedSigHex = cookieValue.slice(dotIdx + 1);
  if (!clickId.startsWith('ear_cid_') || !/^[0-9a-f]{64}$/i.test(providedSigHex)) {
    return null;
  }
  const expectedSigHex = createHmac('sha256', secret).update(clickId).digest('hex');
  const providedBuf = Buffer.from(providedSigHex, 'hex');
  const expectedBuf = Buffer.from(expectedSigHex, 'hex');
  if (providedBuf.length !== expectedBuf.length) return null;
  return timingSafeEqual(providedBuf, expectedBuf) ? clickId : null;
}

export function buildClickCookieOptions(windowDays: number, isProduction: boolean): {
  readonly httpOnly: true;
  readonly secure: boolean;
  readonly sameSite: 'lax';
  readonly path: '/';
  readonly maxAge: number;
} {
  const safeDays = Math.min(Math.max(Math.round(windowDays), 1), 365);
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: safeDays * 86_400,
  };
}

export function buildDeduplicationKey(params: {
  readonly campaignId?: string | null;
  readonly orderRef: string;
  readonly clickId?: string | null;
}): string {
  const camp = (params.campaignId ?? 'global').trim().toLowerCase();
  const order = params.orderRef.trim();
  const click = (params.clickId ?? 'no_click').trim();
  return `${camp}:${order}:${click}`;
}

export interface AttributionTouch {
  readonly clickId: string;
  readonly affiliateId: string;
  readonly clickedAt: Date;
}

export interface AttributionAllocation {
  readonly affiliateId: string;
  readonly clickId: string | null;
  readonly amountCents: number;
  readonly shareSource: 'COUPON' | 'FIRST_CLICK' | 'LAST_CLICK' | 'LINEAR_SPLIT';
}

export interface ResolveAttributionResult {
  readonly attributed: boolean;
  readonly source: 'COUPON' | 'FIRST_CLICK' | 'LAST_CLICK' | 'LINEAR_SPLIT' | 'NOT_CREDITED';
  readonly allocations: readonly AttributionAllocation[];
}

/**
 * Resuelve atribución en céntimos enteros según el modelo configurado en campaña.
 * - `FIRST_CLICK`: 100% al primer toque válido dentro de `windowDays`.
 * - `LAST_CLICK`: 100% al último toque válido (`COUPON > CLICK` si hay cupón explícito).
 * - `LINEAR_SPLIT`: reparto con `Math.floor` + residuo al último toque (suma 100% exacta).
 */
export function resolveMultiTouchAttribution(params: {
  readonly model: AttributionModel;
  readonly windowDays: number;
  readonly totalCommissionCents: number;
  readonly couponAffiliateId?: string | null;
  readonly touches: readonly AttributionTouch[];
  readonly conversionAt?: Date;
}): ResolveAttributionResult {
  const totalCents = Math.max(0, Math.round(params.totalCommissionCents));
  const convMs = (params.conversionAt ?? new Date()).getTime();
  const windowMs = Math.max(1, params.windowDays) * 86_400_000;

  if (totalCents === 0) {
    return { attributed: false, source: 'NOT_CREDITED', allocations: [] };
  }

  // Precedencia estricta: cupón explícito sobre clic en LAST_CLICK.
  if (params.model === 'LAST_CLICK' && params.couponAffiliateId) {
    return {
      attributed: true,
      source: 'COUPON',
      allocations: [
        {
          affiliateId: params.couponAffiliateId,
          clickId: null,
          amountCents: totalCents,
          shareSource: 'COUPON',
        },
      ],
    };
  }

  const validTouches = [...params.touches]
    .filter((t) => {
      const ageMs = convMs - t.clickedAt.getTime();
      return ageMs >= 0 && ageMs <= windowMs;
    })
    .sort((a, b) => a.clickedAt.getTime() - b.clickedAt.getTime());

  if (validTouches.length === 0) {
    return { attributed: false, source: 'NOT_CREDITED', allocations: [] };
  }

  if (params.model === 'FIRST_CLICK') {
    const first = validTouches[0];
    return {
      attributed: true,
      source: 'FIRST_CLICK',
      allocations: [
        {
          affiliateId: first.affiliateId,
          clickId: first.clickId,
          amountCents: totalCents,
          shareSource: 'FIRST_CLICK',
        },
      ],
    };
  }

  if (params.model === 'LAST_CLICK') {
    const last = validTouches[validTouches.length - 1];
    return {
      attributed: true,
      source: 'LAST_CLICK',
      allocations: [
        {
          affiliateId: last.affiliateId,
          clickId: last.clickId,
          amountCents: totalCents,
          shareSource: 'LAST_CLICK',
        },
      ],
    };
  }

  // LINEAR_SPLIT exacto en céntimos enteros: Math.floor + residuo al último toque.
  const count = validTouches.length;
  const baseShare = Math.floor(totalCents / count);
  const remainder = totalCents - baseShare * count;

  const allocations: AttributionAllocation[] = validTouches.map((touch, idx) => ({
    affiliateId: touch.affiliateId,
    clickId: touch.clickId,
    amountCents: idx === count - 1 ? baseShare + remainder : baseShare,
    shareSource: 'LINEAR_SPLIT',
  }));

  return {
    attributed: true,
    source: 'LINEAR_SPLIT',
    allocations,
  };
}
