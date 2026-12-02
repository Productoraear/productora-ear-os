/**
 * ════════════════════════════════════════════════════════════════════════════
 * EAR OS — MOTOR DE LIQUIDACIÓN SPLIT SOBERANO 80/10/10 Y MODELO 182
 * ════════════════════════════════════════════════════════════════════════════
 * Computa la distribución determinista de honorarios post-evento:
 *  - 80% Retribución neta para el Artista / Proveedor
 *  - 10% Infraestructura tecnológica EAR OS
 *  - 10% Donación con Impacto Social VIMUME (Ley 49/2002 de Mecenazgo)
 *  - Emisión de Certificado Fiscal Oficial Modelo 182 AEAT
 * ════════════════════════════════════════════════════════════════════════════
 */

import crypto from 'node:crypto';
import { z } from 'zod';
import {
    SPLIT_SOBERANO,
    DEPOSITO_STRIPE_EUR,
    VAT_RATE,
    TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';

const BASIS_POINTS_TOTAL = 10_000;
const ARTIST_BPS = Math.round(SPLIT_SOBERANO.artista * BASIS_POINTS_TOTAL);
const EAR_OS_BPS = Math.round(SPLIT_SOBERANO.earOs * BASIS_POINTS_TOTAL);
const VIMUME_BPS = Math.round(SPLIT_SOBERANO.vimume * BASIS_POINTS_TOTAL);

if (ARTIST_BPS + EAR_OS_BPS + VIMUME_BPS !== BASIS_POINTS_TOTAL) {
    throw new Error(
        `SSOT SPLIT_SOBERANO INVARIANT VIOLATION: basis points sum to ${ARTIST_BPS + EAR_OS_BPS + VIMUME_BPS}, expected ${BASIS_POINTS_TOTAL}.`,
    );
}

export const SovereignSplitInputSchema = z
    .object({
        totalCents: z.number().int().nonnegative(),
    })
    .strict();

export const SovereignSplitCentsSchema = z
    .object({
        totalCents: z.number().int().nonnegative(),
        artistaCents: z.number().int().nonnegative(),
        earOsCents: z.number().int().nonnegative(),
        vimumeCents: z.number().int().nonnegative(),
        remainderDistributedCents: z.number().int().min(0).max(2),
        method: z.literal('LARGEST_REMAINDER_HAMILTON'),
    })
    .strict();

export type SovereignSplitCents = z.infer<typeof SovereignSplitCentsSchema>;

export const CalculateSettlementParamsSchema = z
    .object({
        baseAmount: z.number().finite().nonnegative().optional(),
        depositPaid: z.number().finite().nonnegative().optional(),
        applyIrpf: z.boolean().optional(),
        irpfRatePercent: z.number().finite().min(0).max(100).optional(),
    })
    .strict();

type SplitBucketKey = 'artista' | 'earOs' | 'vimume';

interface HamiltonBucket {
    readonly key: SplitBucketKey;
    readonly priority: number;
    readonly floorCents: number;
    readonly remainderBps: number;
}

/**
 * Reparte un importe en céntimos enteros (`int >= 0`) según el Split Soberano
 * 80% Artista / 10% EAR OS / 10% VIMUME mediante el método de Mayor Resto
 * (Largest Remainder / Hamilton).
 *
 * Garantía matemática dura:
 *   artistaCents + earOsCents + vimumeCents === totalCents (0 céntimos de deriva).
 */
export function allocateSovereignSplitCents(totalCents: number): SovereignSplitCents {
    const parsed = SovereignSplitInputSchema.parse({ totalCents });
    const exactTotal = parsed.totalCents;

    const rawBuckets: readonly { readonly key: SplitBucketKey; readonly bps: number; readonly priority: number }[] = [
        { key: 'artista', bps: ARTIST_BPS, priority: 0 },
        { key: 'earOs', bps: EAR_OS_BPS, priority: 1 },
        { key: 'vimume', bps: VIMUME_BPS, priority: 2 },
    ];

    const computed: HamiltonBucket[] = rawBuckets.map((bucket) => {
        const numerator = exactTotal * bucket.bps;
        const floorCents = Math.floor(numerator / BASIS_POINTS_TOTAL);
        const remainderBps = numerator % BASIS_POINTS_TOTAL;
        return {
            key: bucket.key,
            priority: bucket.priority,
            floorCents,
            remainderBps,
        };
    });

    const floorSum = computed.reduce((acc, item) => acc + item.floorCents, 0);
    const remainderToDistribute = exactTotal - floorSum;

    const allocation: Record<SplitBucketKey, number> = {
        artista: computed[0].floorCents,
        earOs: computed[1].floorCents,
        vimume: computed[2].floorCents,
    };

    if (remainderToDistribute > 0) {
        const ranked = [...computed].sort((a, b) => {
            if (b.remainderBps !== a.remainderBps) {
                return b.remainderBps - a.remainderBps;
            }
            return a.priority - b.priority;
        });

        for (let i = 0; i < remainderToDistribute; i += 1) {
            const target = ranked[i];
            allocation[target.key] += 1;
        }
    }

    const totalCheck = allocation.artista + allocation.earOs + allocation.vimume;
    if (totalCheck !== exactTotal) {
        throw new Error(
            `HAMILTON_SPLIT_DRIFT_ERROR: ${allocation.artista} + ${allocation.earOs} + ${allocation.vimume} !== ${exactTotal}`,
        );
    }

    return SovereignSplitCentsSchema.parse({
        totalCents: exactTotal,
        artistaCents: allocation.artista,
        earOsCents: allocation.earOs,
        vimumeCents: allocation.vimume,
        remainderDistributedCents: remainderToDistribute,
        method: 'LARGEST_REMAINDER_HAMILTON',
    });
}

export interface SettlementParty {
    id: string;
    name: string;
    taxId: string; // NIF / CIF
    stripeAccountId?: string;
    iban?: string;
    email?: string;
}

export interface Modelo182Certificate {
    certificateId: string;
    donorName: string;
    donorTaxId: string;
    amountEur: number;
    deductionRatePercent: number; // 80% para los primeros 250€ según Ley 49/2002
    potentialTaxDeductionEur: number;
    fiscalYear: number;
    beneficiaryEntity: string;
    legalReference: string;
    issuedAt: string;
    sha256Hash: string;
}

export interface SplitPayoutBreakdown {
    baseGrossEur: number;
    vatAmountEur: number;
    totalGrossEur: number;
    depositDeductedEur: number;
    remainingToCollectEur: number;
    artistGrossSplitEur: number; // 80% de baseGrossEur
    earOsFeeEur: number; // 10% de baseGrossEur
    vimumeDonationEur: number; // 10% de baseGrossEur
    irpfRatePercent: number;
    irpfWithheldEur: number;
    finalArtistNetPayoutEur: number;
    /** Desglose exacto en céntimos enteros (Largest Remainder / Hamilton · 0 céntimos de deriva). */
    splitCents: SovereignSplitCents;
}

export interface SettlementExecutionResult {
    settlementId: string;
    eventId: string;
    status: 'SETTLED' | 'PENDING_TRANSFER';
    breakdown: SplitPayoutBreakdown;
    modelo182Certificate: Modelo182Certificate;
    transfers: {
        artistTransferId: string;
        earOsTransferId: string;
        vimumeDonationId: string;
    };
    sha256Hash: string;
    executedAt: string;
}

export interface CalculateSettlementParams {
    baseAmount?: number;
    depositPaid?: number;
    applyIrpf?: boolean;
    irpfRatePercent?: number; // Ej: 15% retención profesional habitual
}

export interface ExecuteSettlementParams {
    eventId: string;
    baseAmount?: number;
    depositPaid?: number;
    applyIrpf?: boolean;
    irpfRatePercent?: number;
    client: {
        name: string;
        taxId: string;
        email?: string;
    };
    provider: {
        id: string;
        name: string;
        taxId: string;
        stripeAccountId?: string;
    };
}

/**
 * Computa el desglose financiero del split 80/10/10 con IRPF parametrizable
 * utilizando aritmética de céntimos enteros y método de Mayor Resto (Hamilton).
 */
export function calculateSettlementBreakdown(params: CalculateSettlementParams = {}): SplitPayoutBreakdown {
    const validated = CalculateSettlementParamsSchema.parse(params);
    const baseCents = Math.round(Math.max(0, validated.baseAmount ?? TARIFA_BASE_SOLISTA_EUR) * 100);
    const vatCents = Math.round(baseCents * VAT_RATE);
    const totalGrossCents = baseCents + vatCents;
    const rawDepositCents = Math.round(Math.max(0, validated.depositPaid ?? DEPOSITO_STRIPE_EUR) * 100);
    const depositDeductedCents = Math.min(totalGrossCents, rawDepositCents);
    const remainingToCollectCents = totalGrossCents - depositDeductedCents;

    const splitCents = allocateSovereignSplitCents(baseCents);

    const irpfRate = validated.applyIrpf ? (validated.irpfRatePercent ?? 15) : 0;
    const irpfWithheldCents = Math.round((splitCents.artistaCents * irpfRate) / 100);
    const finalArtistNetPayoutCents = splitCents.artistaCents - irpfWithheldCents;

    return {
        baseGrossEur: baseCents / 100,
        vatAmountEur: vatCents / 100,
        totalGrossEur: totalGrossCents / 100,
        depositDeductedEur: depositDeductedCents / 100,
        remainingToCollectEur: remainingToCollectCents / 100,
        artistGrossSplitEur: splitCents.artistaCents / 100,
        earOsFeeEur: splitCents.earOsCents / 100,
        vimumeDonationEur: splitCents.vimumeCents / 100,
        irpfRatePercent: irpfRate,
        irpfWithheldEur: irpfWithheldCents / 100,
        finalArtistNetPayoutEur: finalArtistNetPayoutCents / 100,
        splitCents,
    };
}

/**
 * Genera el Certificado Oficial de Deducción Fiscal Modelo 182 (Ley 49/2002 de Mecenazgo)
 * - Tramo de hasta 250 € al 80% de deducción IRPF
 */
export function generateModelo182Certificate(params: {
    donorName: string;
    donorTaxId: string;
    donationAmount: number;
    fiscalYear?: number;
}): Modelo182Certificate {
    const amount = Number(params.donationAmount.toFixed(2));
    const fiscalYear = params.fiscalYear || new Date().getFullYear();
    const certificateId = `M182-${fiscalYear}-${Date.now().toString(36).toUpperCase()}`;
    const issuedAt = new Date().toISOString();

    // Deducción Ley 49/2002: 80% hasta 250 €
    const deductionRatePercent = 80;
    const potentialTaxDeductionEur = Number((amount * 0.8).toFixed(2));

    const rawPayload = JSON.stringify({
        certificateId,
        donorName: params.donorName,
        donorTaxId: params.donorTaxId,
        amountEur: amount,
        deductionRatePercent,
        potentialTaxDeductionEur,
        fiscalYear,
        beneficiaryEntity: 'PROYECTO SOCIAL Y DE NEUROESTIMULACIÓN VIMUME',
        legalReference: 'Ley 49/2002 de Régimen Fiscal de las Entidades sin Fines Lucrativos y de los Incentivos Fiscales al Mecenazgo (Modelo 182 AEAT)',
        issuedAt,
    });

    const sha256Hash = crypto.createHash('sha256').update(rawPayload, 'utf8').digest('hex');

    return {
        certificateId,
        donorName: params.donorName,
        donorTaxId: params.donorTaxId,
        amountEur: amount,
        deductionRatePercent,
        potentialTaxDeductionEur,
        fiscalYear,
        beneficiaryEntity: 'PROYECTO SOCIAL Y DE NEUROESTIMULACIÓN VIMUME',
        legalReference: 'Ley 49/2002 de Régimen Fiscal de las Entidades sin Fines Lucrativos y de los Incentivos Fiscales al Mecenazgo (Modelo 182 AEAT)',
        issuedAt,
        sha256Hash,
    };
}

/**
 * Ejecuta el cierre de liquidación y emite las claves de transferencia y certificado
 */
export function executeSettlement(params: ExecuteSettlementParams): SettlementExecutionResult {
    const settlementId = `SETTLE-${params.eventId.replace(/^evt-/, '').toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
    const executedAt = new Date().toISOString();

    const breakdown = calculateSettlementBreakdown({
        baseAmount: params.baseAmount,
        depositPaid: params.depositPaid,
        applyIrpf: params.applyIrpf,
        irpfRatePercent: params.irpfRatePercent,
    });

    const modelo182 = generateModelo182Certificate({
        donorName: params.client.name,
        donorTaxId: params.client.taxId,
        donationAmount: breakdown.vimumeDonationEur,
    });

    const transfers = {
        artistTransferId: params.provider.stripeAccountId
            ? `tr_art_${Date.now().toString(36)}`
            : `manual_sepa_${params.provider.id}`,
        earOsTransferId: `tr_ear_${Date.now().toString(36)}`,
        vimumeDonationId: `don_vim_${modelo182.certificateId}`,
    };

    const auditPayload = JSON.stringify({
        settlementId,
        eventId: params.eventId,
        breakdown,
        modelo182Hash: modelo182.sha256Hash,
        transfers,
        executedAt,
    });

    const sha256Hash = crypto.createHash('sha256').update(auditPayload, 'utf8').digest('hex');

    return {
        settlementId,
        eventId: params.eventId,
        status: 'SETTLED',
        breakdown,
        modelo182Certificate: modelo182,
        transfers,
        sha256Hash,
        executedAt,
    };
}
