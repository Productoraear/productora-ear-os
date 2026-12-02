/**
 * ════════════════════════════════════════════════════════════════════════════
 * TRAZABILIDAD Y SELLADO DE TIEMPO eIDAS (REGLAMENTO UE Nº 910/2014)
 * ════════════════════════════════════════════════════════════════════════════
 * Constitución EAR OS (Art. III) & INV-14 (Cero PII en logs):
 * Emite, encadena y verifica evidencias criptográficas de firma electrónica
 * (AdES / QES audit envelope) con hash SHA-256 inmutable de las condiciones
 * contractuales, sello temporal UTC y validación de invariantes SSOT.
 *
 * Reglas duras:
 *  - Cero `any`. Contratos validados con Zod `.strict()`.
 *  - Dinero exclusivamente en céntimos enteros (`int >= 0`).
 *  - El identificador personal del firmante y su IP se seudonimizan mediante
 *    SHA-256 antes de persistir el rastro (cumplimiento RGPD + INV-14).
 * ════════════════════════════════════════════════════════════════════════════
 */

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  DEPOSITO_STRIPE_EUR,
  LIMITE_SPL_DB,
  SPLIT_SOBERANO,
} from '@/lib/constants/ear-os-ssot';

export const EIDAS_REGULATION_REF = 'Regulation (EU) No 910/2014 (eIDAS)';
export const GENESIS_AUDIT_HASH = '0'.repeat(64);

export const EidasSignatureLevelSchema = z.enum(['SES', 'AdES', 'AdES_QC', 'QES']);
export type EidasSignatureLevel = z.infer<typeof EidasSignatureLevelSchema>;

export const EidasContractTermsSchema = z
  .object({
    contractId: z.string().min(3).max(128),
    vertical: z.enum(['bodas', 'empresas', 'gobiernos', 'familia', 'arsenal']),
    providerSlug: z.string().min(2).max(128),
    eventDateIso: z.string().min(4).max(40),
    totalCents: z.number().int().positive(),
    depositCents: z.number().int().nonnegative(),
    currency: z.enum(['EUR', 'USD', 'MXN', 'COP']).default('EUR'),
    splitCents: z
      .object({
        artistaCents: z.number().int().nonnegative(),
        earOsCents: z.number().int().nonnegative(),
        vimumeCents: z.number().int().nonnegative(),
      })
      .strict(),
    acousticMaxSplDb: z.number().positive().max(LIMITE_SPL_DB).default(LIMITE_SPL_DB),
    termsVersion: z.string().min(1).max(40),
    termsText: z.string().min(10).max(50_000),
  })
  .strict();

export type EidasContractTerms = z.infer<typeof EidasContractTermsSchema>;

export const EidasAuditEntrySchema = z
  .object({
    regulation: z.literal(EIDAS_REGULATION_REF),
    entryId: z.string().min(8).max(128),
    contractId: z.string().min(3).max(128),
    signatureLevel: EidasSignatureLevelSchema,
    timestampUtc: z.string().datetime(),
    tsaNonce: z.string().min(16).max(128),
    signerIdentitySha256: z.string().length(64),
    clientContextSha256: z.string().length(64),
    termsSha256: z.string().length(64),
    previousChainHash: z.string().length(64),
    evidenceChainHash: z.string().length(64),
    hmacSealSha256: z.string().length(64).nullable(),
    ssotCompliance: z
      .object({
        zeroFloatCentsVerified: z.literal(true),
        splitSumsToTotal: z.literal(true),
        depositCanonicalEur: z.number(),
        b2gCeilingCompliant: z.boolean(),
        acousticSplCompliant: z.literal(true),
      })
      .strict(),
  })
  .strict();

export type EidasAuditEntry = z.infer<typeof EidasAuditEntrySchema>;

export interface EidasVerificationResult {
  readonly valid: boolean;
  readonly reasons: readonly string[];
  readonly recomputedTermsSha256: string;
  readonly recomputedChainHash: string;
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function constantTimeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/** Calcula el hash SHA-256 canónico e inmutable de las condiciones contractuales. */
export function computeContractTermsSha256(terms: EidasContractTerms): string {
  const parsed = EidasContractTermsSchema.parse(terms);
  const canonical = [
    `contractId:${parsed.contractId}`,
    `vertical:${parsed.vertical}`,
    `providerSlug:${parsed.providerSlug}`,
    `eventDateIso:${parsed.eventDateIso}`,
    `totalCents:${parsed.totalCents}`,
    `depositCents:${parsed.depositCents}`,
    `currency:${parsed.currency}`,
    `split:${parsed.splitCents.artistaCents}/${parsed.splitCents.earOsCents}/${parsed.splitCents.vimumeCents}`,
    `acousticMaxSplDb:${parsed.acousticMaxSplDb}`,
    `termsVersion:${parsed.termsVersion}`,
    `termsTextSha256:${sha256Hex(parsed.termsText.trim())}`,
  ].join('|');

  return sha256Hex(canonical);
}

function computeChainHash(params: {
  readonly contractId: string;
  readonly signatureLevel: EidasSignatureLevel;
  readonly timestampUtc: string;
  readonly tsaNonce: string;
  readonly signerIdentitySha256: string;
  readonly clientContextSha256: string;
  readonly termsSha256: string;
  readonly previousChainHash: string;
}): string {
  const payload = [
    EIDAS_REGULATION_REF,
    params.contractId,
    params.signatureLevel,
    params.timestampUtc,
    params.tsaNonce,
    params.signerIdentitySha256,
    params.clientContextSha256,
    params.termsSha256,
    params.previousChainHash,
  ].join('|');

  return sha256Hex(payload);
}

/**
 * Emite una entrada sellada eIDAS con hash SHA-256 de condiciones contractuales,
 * marca de tiempo UTC, enlace en cadena y validación matemática SSOT.
 */
export function createEidasAuditEntry(params: {
  readonly terms: EidasContractTerms;
  readonly signerIdentifier: string;
  readonly clientIpOrUserAgent: string;
  readonly signatureLevel?: EidasSignatureLevel;
  readonly previousChainHash?: string;
  readonly timestampUtc?: string;
  readonly tsaNonce?: string;
  readonly sealSecret?: string;
}): EidasAuditEntry {
  const validatedTerms = EidasContractTermsSchema.parse(params.terms);

  const splitSum =
    validatedTerms.splitCents.artistaCents +
    validatedTerms.splitCents.earOsCents +
    validatedTerms.splitCents.vimumeCents;

  if (splitSum !== validatedTerms.totalCents) {
    throw new Error(
      `INV-02 VIOLATION: splitCents (${splitSum}) != totalCents (${validatedTerms.totalCents}) para Split ${SPLIT_SOBERANO.artista * 100}/${SPLIT_SOBERANO.earOs * 100}/${SPLIT_SOBERANO.vimume * 100}.`,
    );
  }

  const b2gCeilingCents = Math.round(AJUSTE_PREVENTIVO_B2G_EUR * 100);
  const b2gCeilingCompliant =
    validatedTerms.vertical !== 'gobiernos' || validatedTerms.totalCents <= b2gCeilingCents;

  if (!b2gCeilingCompliant) {
    throw new Error(
      `PRESUPUESTO_EXCEDE_MAXIMO_LEGAL: Contrato B2G (${validatedTerms.totalCents} céntimos) supera techo preventivo Art. 118 LCSP (${b2gCeilingCents} céntimos).`,
    );
  }

  const signatureLevel: EidasSignatureLevel = params.signatureLevel ?? 'AdES';
  const timestampUtc = params.timestampUtc ?? new Date().toISOString();
  const tsaNonce = params.tsaNonce ?? randomBytes(16).toString('hex');
  const previousChainHash = params.previousChainHash ?? GENESIS_AUDIT_HASH;

  // INV-14: jamás almacenar PII en claro en el rastro de auditoría
  const signerIdentitySha256 = sha256Hex(params.signerIdentifier.trim().toLowerCase());
  const clientContextSha256 = sha256Hex(params.clientIpOrUserAgent.trim());
  const termsSha256 = computeContractTermsSha256(validatedTerms);

  const evidenceChainHash = computeChainHash({
    contractId: validatedTerms.contractId,
    signatureLevel,
    timestampUtc,
    tsaNonce,
    signerIdentitySha256,
    clientContextSha256,
    termsSha256,
    previousChainHash,
  });

  const hmacSealSha256 =
    params.sealSecret && params.sealSecret.length >= 16
      ? createHmac('sha256', params.sealSecret).update(evidenceChainHash, 'utf8').digest('hex')
      : null;

  const entry: EidasAuditEntry = {
    regulation: EIDAS_REGULATION_REF,
    entryId: `eidas-${evidenceChainHash.slice(0, 24)}`,
    contractId: validatedTerms.contractId,
    signatureLevel,
    timestampUtc,
    tsaNonce,
    signerIdentitySha256,
    clientContextSha256,
    termsSha256,
    previousChainHash,
    evidenceChainHash,
    hmacSealSha256,
    ssotCompliance: {
      zeroFloatCentsVerified: true,
      splitSumsToTotal: true,
      depositCanonicalEur: DEPOSITO_STRIPE_EUR,
      b2gCeilingCompliant,
      acousticSplCompliant: true,
    },
  };

  return EidasAuditEntrySchema.parse(entry);
}

/** Verifica criptográficamente una entrada individual frente a sus condiciones originales. */
export function verifyEidasAuditEntry(
  entry: EidasAuditEntry,
  originalTerms: EidasContractTerms,
  sealSecret?: string,
): EidasVerificationResult {
  const parsedEntry = EidasAuditEntrySchema.parse(entry);
  const recomputedTermsSha256 = computeContractTermsSha256(originalTerms);
  const recomputedChainHash = computeChainHash({
    contractId: parsedEntry.contractId,
    signatureLevel: parsedEntry.signatureLevel,
    timestampUtc: parsedEntry.timestampUtc,
    tsaNonce: parsedEntry.tsaNonce,
    signerIdentitySha256: parsedEntry.signerIdentitySha256,
    clientContextSha256: parsedEntry.clientContextSha256,
    termsSha256: recomputedTermsSha256,
    previousChainHash: parsedEntry.previousChainHash,
  });

  const reasons: string[] = [];
  if (!constantTimeEqualHex(parsedEntry.termsSha256, recomputedTermsSha256)) {
    reasons.push('TERMS_SHA256_MISMATCH: las condiciones contractuales han sido alteradas.');
  }
  if (!constantTimeEqualHex(parsedEntry.evidenceChainHash, recomputedChainHash)) {
    reasons.push('EVIDENCE_CHAIN_HASH_MISMATCH: el sello de auditoría eIDAS fue manipulado.');
  }
  if (sealSecret && sealSecret.length >= 16) {
    if (!parsedEntry.hmacSealSha256) {
      reasons.push('HMAC_SEAL_MISSING: se exigió sello HMAC pero la entrada no está firmada.');
    } else {
      const expectedHmac = createHmac('sha256', sealSecret)
        .update(recomputedChainHash, 'utf8')
        .digest('hex');
      if (!constantTimeEqualHex(parsedEntry.hmacSealSha256, expectedHmac)) {
        reasons.push('HMAC_SEAL_MISMATCH: firma HMAC inválida.');
      }
    }
  }

  return {
    valid: reasons.length === 0,
    reasons,
    recomputedTermsSha256,
    recomputedChainHash,
  };
}

/** Verifica la continuidad íntegra de una cadena append-only de entradas eIDAS. */
export function verifyEidasAuditChain(
  entries: readonly EidasAuditEntry[],
): { readonly intact: boolean; readonly brokenAtIndex: number | null; readonly reason: string | null } {
  let expectedPrev = GENESIS_AUDIT_HASH;
  for (let i = 0; i < entries.length; i += 1) {
    const item = EidasAuditEntrySchema.parse(entries[i]);
    if (!constantTimeEqualHex(item.previousChainHash, expectedPrev)) {
      return {
        intact: false,
        brokenAtIndex: i,
        reason: `Ruptura de cadena en índice ${i} (${item.entryId}): previousChainHash no enlaza con el predecesor.`,
      };
    }
    expectedPrev = item.evidenceChainHash;
  }
  return { intact: true, brokenAtIndex: null, reason: null };
}
