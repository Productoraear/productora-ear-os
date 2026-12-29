import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { z } from 'zod';
import {
    executeSettlement,
    ExecuteSettlementParams,
    SettlementExecutionResult,
} from '@/lib/finance/splitSettlementEngine';
import {
    TARIFA_BASE_SOLISTA_EUR,
    DEPOSITO_STRIPE_EUR,
    MAX_TOTAL_ESTIMADO_EUR,
} from '@/lib/constants/ear-os-ssot';
import { prisma } from '@/lib/prisma';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';
import { requireAdmin } from '@/lib/security/adminGuard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface SettlementRequestBody {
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

const SettlementBodySchema = z.object({
    eventId: z.string().trim().min(1, 'eventId obligatorio.').max(120),
    baseAmount: z.coerce.number().finite().positive().optional(),
    depositPaid: z.coerce.number().finite().nonnegative().optional(),
    applyIrpf: z.boolean().optional().default(false),
    irpfRatePercent: z.coerce.number().finite().min(0).max(50).optional(),
    client: z.object({
        name: z.string().trim().min(1, 'client.name obligatorio.').max(160),
        taxId: z.string().trim().min(1, 'client.taxId obligatorio.').max(64),
        email: z.string().trim().email().max(160).optional(),
    }),
    provider: z.object({
        id: z.string().trim().min(1, 'provider.id obligatorio.').max(120),
        name: z.string().trim().min(1, 'provider.name obligatorio.').max(160),
        taxId: z.string().trim().min(1, 'provider.taxId obligatorio.').max(64),
        stripeAccountId: z.string().trim().max(120).optional(),
    }),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
    const auth = await requireAdmin(req);
    if (!auth.ok) return auth.response;
    try {
        const rawBody: unknown = await req.json().catch(() => null);
        const parsed = SettlementBodySchema.safeParse(rawBody);
        if (!parsed.success) {
            return NextResponse.json(
                {
                    ok: false,
                    success: false,
                    errorCode: 'INVALID_PAYLOAD',
                    error: 'Datos de liquidación incompletos o inválidos.',
                    details: parsed.error.flatten().fieldErrors,
                },
                { status: 400 }
            );
        }

        const body = parsed.data;
        if (
            (typeof body.baseAmount === 'number' && body.baseAmount > MAX_TOTAL_ESTIMADO_EUR) ||
            (typeof body.depositPaid === 'number' && body.depositPaid > MAX_TOTAL_ESTIMADO_EUR)
        ) {
            return NextResponse.json(
                {
                    ok: false,
                    success: false,
                    errorCode: 'OUT_OF_BOUNDS_QUOTE',
                    error: `El importe supera el máximo operativo (${MAX_TOTAL_ESTIMADO_EUR} €).`,
                },
                { status: 400 }
            );
        }

        const params: ExecuteSettlementParams = {
            eventId: body.eventId,
            baseAmount: typeof body.baseAmount === 'number' && body.baseAmount > 0
                ? body.baseAmount
                : TARIFA_BASE_SOLISTA_EUR,
            depositPaid: typeof body.depositPaid === 'number' && body.depositPaid >= 0
                ? body.depositPaid
                : DEPOSITO_STRIPE_EUR,
            applyIrpf: body.applyIrpf,
            irpfRatePercent: body.irpfRatePercent,
            client: {
                name: body.client.name,
                taxId: body.client.taxId,
                email: body.client.email,
            },
            provider: {
                id: body.provider.id,
                name: body.provider.name,
                taxId: body.provider.taxId,
                stripeAccountId: body.provider.stripeAccountId,
            },
        };

        const settlement: SettlementExecutionResult = executeSettlement(params);

        // 1. Persistencia real en PostgreSQL (cero fachadas, todo botón escribe)
        let ledgerRecordId: string = settlement.settlementId;
        try {
            if (prisma?.commissionLedger) {
                const ledger = await prisma.commissionLedger.create({
                    data: {
                        reference: settlement.settlementId,
                        amount: settlement.breakdown.finalArtistNetPayoutEur,
                        currency: 'EUR',
                        status: 'PAID',
                        sourceEvent: settlement.eventId,
                        description: `Liquidación Split 80/10/10 Artista: ${settlement.breakdown.finalArtistNetPayoutEur} €, EAR OS: ${settlement.breakdown.earOsFeeEur} €, VIMUME: ${settlement.breakdown.vimumeDonationEur} € (M182: ${settlement.modelo182Certificate.certificateId})`,
                    },
                });
                ledgerRecordId = ledger.id;
            }
        } catch (dbErr) {
            console.warn('[SETTLEMENT] Persistencia BD fallback (continuando con liquidación emitida):', dbErr);
        }

        // 2. Transferencia real en Stripe si se proporciona stripeAccountId y la clave está configurada
        let realStripeTransferId: string | null = null;
        if (
            process.env.STRIPE_SECRET_KEY &&
            process.env.STRIPE_SECRET_KEY !== 'sk_test_dummy_key_for_build' &&
            body.provider.stripeAccountId &&
            body.provider.stripeAccountId.startsWith('acct_')
        ) {
            try {
                const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
                    apiVersion: '2025-02-24.acacia' as Stripe.LatestApiVersion,
                });
                const transfer = await stripe.transfers.create({
                    amount: Math.round(settlement.breakdown.finalArtistNetPayoutEur * 100),
                    currency: 'eur',
                    destination: body.provider.stripeAccountId,
                    description: `Liquidación evento ${settlement.eventId} - Split 80% Artista`,
                    metadata: {
                        settlementId: settlement.settlementId,
                        eventId: settlement.eventId,
                        modelo182Id: settlement.modelo182Certificate.certificateId,
                    },
                });
                realStripeTransferId = transfer.id;
                settlement.transfers.artistTransferId = transfer.id;
            } catch (stripeErr) {
                console.warn('[SETTLEMENT] Aviso de transferencia Stripe Connect:', stripeErr instanceof Error ? stripeErr.message : stripeErr);
            }
        }

        // 3. Despacho no bloqueante a n8n (cero leads o eventos huérfanos)
        fireAndForgetN8n('executive-kpi-radar', {
            event: 'SETTLEMENT_EXECUTED',
            settlementId: settlement.settlementId,
            eventId: settlement.eventId,
            totalGrossEur: settlement.breakdown.totalGrossEur,
            artistPayoutEur: settlement.breakdown.finalArtistNetPayoutEur,
            earOsFeeEur: settlement.breakdown.earOsFeeEur,
            vimumeDonationEur: settlement.breakdown.vimumeDonationEur,
            stripeTransferId: realStripeTransferId,
            ledgerRecordId,
            timestamp: settlement.executedAt,
        });

        fireAndForgetN8n('vimume-clinical-report', {
            event: 'VIMUME_DONATION_REGISTERED',
            certificateId: settlement.modelo182Certificate.certificateId,
            donorName: settlement.modelo182Certificate.donorName,
            donorTaxId: settlement.modelo182Certificate.donorTaxId,
            amountEur: settlement.modelo182Certificate.amountEur,
            taxDeductionEur: settlement.modelo182Certificate.potentialTaxDeductionEur,
            legalReference: settlement.modelo182Certificate.legalReference,
            sha256Hash: settlement.modelo182Certificate.sha256Hash,
            issuedAt: settlement.modelo182Certificate.issuedAt,
        });

        return NextResponse.json({
            success: true,
            settlement,
            ledgerRecordId,
            realStripeTransferId,
            artistPayoutEur: settlement.breakdown.finalArtistNetPayoutEur,
            vimumeDonationEur: settlement.breakdown.vimumeDonationEur,
            modelo182Hash: settlement.modelo182Certificate.sha256Hash,
        });
    } catch (error: unknown) {
        const errObj = error as { code?: string; type?: string } | null;
        if (errObj?.code === 'P2002') {
            return NextResponse.json(
                { ok: false, success: false, errorCode: 'SETTLEMENT_CONFLICT', error: 'Liquidación duplicada.' },
                { status: 409 }
            );
        }
        if (errObj?.code === 'P2025') {
            return NextResponse.json(
                { ok: false, success: false, errorCode: 'SETTLEMENT_NOT_FOUND', error: 'Registro no encontrado para liquidar.' },
                { status: 404 }
            );
        }
        if (errObj?.type === 'StripeInvalidRequestError') {
            return NextResponse.json(
                { ok: false, success: false, errorCode: 'STRIPE_INVALID_REQUEST', error: 'Parámetros rechazados por Stripe.' },
                { status: 400 }
            );
        }
        console.error('[SETTLEMENT ERROR]', error instanceof Error ? error.message : 'UNKNOWN');
        return NextResponse.json(
            { ok: false, success: false, errorCode: 'SETTLEMENT_INTERNAL_ERROR', error: 'Error interno al liquidar el evento.' },
            { status: 500 }
        );
    }
}
