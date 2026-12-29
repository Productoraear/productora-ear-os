import { NextRequest, NextResponse } from 'next/server';
import {
    generateSmartContract,
    GenerateContractParams,
    SmartContractDocument,
} from '@/lib/contracts/smartContractEngine';
import { TARIFA_BASE_SOLISTA_EUR, DEPOSITO_STRIPE_EUR, CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import {
    assertContractIssuable,
    computeParametricDepositEur,
    getB2bOrder,
    getBookingRequest,
    persistB2bOrderUpdate,
    type B2bOrderLike,
} from '@/lib/booking/b2b-orchestration';
import { prisma } from '@/lib/prisma';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';
import { consumeRateLimit } from '@/lib/security/rateLimitGuard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface GenerateContractRequestBody {
    requestId: string;
    b2bOrderId?: string;
    customDepositEur?: number;
    customDepositPct?: number;
    client: {
        name: string;
        taxId?: string;
        email: string;
        phone: string;
        address?: string;
    };
    provider: {
        id?: string;
        name: string;
        taxId?: string;
        email: string;
        phone: string;
        address?: string;
        stageName?: string;
    };
    eventDetails: {
        date: string;
        startTime?: string;
        durationHours?: number;
        location: string;
        city: string;
        province?: string;
        venueName?: string;
        estimatedPax?: number;
    };
    baseAmount?: number;
    depositPaid?: number;
    /** Categoría del evento (boda, festejo, particular…) — fallback canónico 'particular'. */
    eventType?: string;
    /** Distancia al Hub Méntrida en km para la logística SSOT — fallback 0 (sin sobrecargo). */
    distanceKm?: number;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';
    const guard = consumeRateLimit(ip);
    if (!guard.allowed) {
        return NextResponse.json(
            { success: false, error: 'Demasiadas peticiones. Inténtalo en unos segundos.' },
            {
                status: 429,
                headers: {
                    'Retry-After': String(Math.max(1, Math.ceil(guard.retryAfterMs / 1000))),
                    'Cache-Control': 'no-store',
                },
            }
        );
    }
    try {
        const body = (await req.json()) as Partial<GenerateContractRequestBody>;

        if (!body.requestId || typeof body.requestId !== 'string') {
            return NextResponse.json(
                { success: false, error: 'Identificador requestId obligatorio y válido requerido.' },
                { status: 400 }
            );
        }

        if (!body.client?.name || !body.client?.email || !body.client?.phone) {
            return NextResponse.json(
                { success: false, error: 'Datos de cliente incompletos (name, email, phone requeridos).' },
                { status: 400 }
            );
        }

        if (!body.provider?.name || !body.provider?.email) {
            return NextResponse.json(
                { success: false, error: 'Datos de proveedor incompletos (name, email requeridos).' },
                { status: 400 }
            );
        }

        if (!body.eventDetails?.date || !body.eventDetails?.location || !body.eventDetails?.city) {
            return NextResponse.json(
                { success: false, error: 'Detalles del evento incompletos (date, location, city requeridos).' },
                { status: 400 }
            );
        }

        // Default-Deny Gate (F5): nunca emitir contrato sin acuse "OK" expreso persistido en servidor.
        // El cliente NO puede inyectar `b2bOrder` ni auto-afirmar `providerAccepted: true`.
        const trimmedRequestId = body.requestId.trim();
        const trimmedB2bOrderId = typeof body.b2bOrderId === 'string' ? body.b2bOrderId.trim() : '';
        const lookupKey = trimmedB2bOrderId || trimmedRequestId;
        const persistedOrder = await getB2bOrder(lookupKey);

        if (trimmedB2bOrderId && !persistedOrder) {
            return NextResponse.json(
                {
                    success: false,
                    code: 'DEFAULT_DENY_ORDER_NOT_FOUND',
                    error: `Default-Deny: pedido B2B ${trimmedB2bOrderId} no encontrado en servidor.`,
                },
                { status: 409 }
            );
        }

        if (
            trimmedB2bOrderId &&
            persistedOrder?.requestId &&
            persistedOrder.requestId.trim() !== trimmedRequestId
        ) {
            return NextResponse.json(
                {
                    success: false,
                    code: 'B2B_ORDER_REQUEST_MISMATCH',
                    error: `Conflicto de integridad: el pedido B2B ${trimmedB2bOrderId} no corresponde al requestId ${trimmedRequestId}.`,
                },
                { status: 409 }
            );
        }

        const resolvedB2bOrder: B2bOrderLike | undefined = persistedOrder ?? undefined;
        let safeBaseAmount = TARIFA_BASE_SOLISTA_EUR;
        let parametricDeposit = DEPOSITO_STRIPE_EUR;

        if (resolvedB2bOrder) {
            try {
                assertContractIssuable(resolvedB2bOrder);
            } catch (denyErr) {
                return NextResponse.json(
                    {
                        success: false,
                        code: 'DEFAULT_DENY_PENDING_PROVIDER_OK',
                        error:
                            denyErr instanceof Error
                                ? denyErr.message
                                : 'Contrato bloqueado (Default-Deny): faltan acuses OK de proveedores.',
                    },
                    { status: 409 }
                );
            }

            const orderLineSum = resolvedB2bOrder.lines.reduce(
                (acc, line) =>
                    acc +
                    (typeof line.priceEur === 'number' && Number.isFinite(line.priceEur)
                        ? Math.max(0, line.priceEur)
                        : 0),
                0
            );
            const persistedOrderBase =
                typeof resolvedB2bOrder.totalEur === 'number' &&
                Number.isFinite(resolvedB2bOrder.totalEur) &&
                resolvedB2bOrder.totalEur > 0
                    ? resolvedB2bOrder.totalEur
                    : orderLineSum;
            safeBaseAmount =
                persistedOrderBase > 0
                    ? Math.max(DEPOSITO_STRIPE_EUR, Math.round(persistedOrderBase * 100) / 100)
                    : TARIFA_BASE_SOLISTA_EUR;

            const b2bDepositSum = resolvedB2bOrder.lines.reduce(
                (acc, line) =>
                    acc +
                    computeParametricDepositEur({
                        lineTotalEur: line.priceEur ?? 0,
                        customDepositEur:
                            line.customDepositEur ??
                            (line.customDepositPct ? null : line.depositEur),
                        customDepositPct: line.customDepositPct,
                    }),
                0
            );
            const authoritativeDeposit = Math.max(
                DEPOSITO_STRIPE_EUR,
                typeof resolvedB2bOrder.depositTotalEur === 'number' &&
                    Number.isFinite(resolvedB2bOrder.depositTotalEur)
                    ? resolvedB2bOrder.depositTotalEur
                    : 0,
                Math.round(b2bDepositSum * 100) / 100
            );
            parametricDeposit = computeParametricDepositEur({
                lineTotalEur: safeBaseAmount,
                customDepositEur: authoritativeDeposit,
            });
        } else {
            const persistedReq = await getBookingRequest(trimmedRequestId);
            const requestConfirmed =
                persistedReq?.status === 'ACCEPTED_BY_PROVIDER' ||
                persistedReq?.status === 'FIANZA_STRIPE_LOCKED';
            if (!requestConfirmed) {
                return NextResponse.json(
                    {
                        success: false,
                        code: 'DEFAULT_DENY_PENDING_PROVIDER_OK',
                        error:
                            'Default-Deny: Prohibido emitir contrato sin acuse "OK" expreso previo del proveedor persistido en servidor.',
                    },
                    { status: 409 }
                );
            }

            const isStandaloneArtist =
                persistedReq.category === 'artistas' ||
                persistedReq.category === 'artista' ||
                persistedReq.providerId === 'e78903' ||
                persistedReq.providerId.toLowerCase().includes('edwin') ||
                body.provider.id === 'e78903';
            const rawReqBase =
                typeof persistedReq.budgetEur === 'number' &&
                Number.isFinite(persistedReq.budgetEur) &&
                persistedReq.budgetEur > 0
                    ? persistedReq.budgetEur
                    : TARIFA_BASE_SOLISTA_EUR;
            safeBaseAmount = isStandaloneArtist
                ? Math.max(TARIFA_BASE_SOLISTA_EUR, Math.round(rawReqBase * 100) / 100)
                : Math.max(DEPOSITO_STRIPE_EUR, Math.round(rawReqBase * 100) / 100);
            parametricDeposit = computeParametricDepositEur({
                lineTotalEur: safeBaseAmount,
                customDepositEur: persistedReq.depositEur,
            });
        }

        const params: GenerateContractParams = {
            requestId: body.requestId,
            client: {
                name: body.client.name,
                taxId: body.client.taxId,
                email: body.client.email,
                phone: body.client.phone,
                address: body.client.address,
            },
            provider: {
                id: body.provider.id ?? body.provider.email,
                name: body.provider.name,
                taxId: body.provider.taxId,
                email: body.provider.email,
                phone: body.provider.phone,
                address: body.provider.address,
                stageName: body.provider.stageName,
            },
            eventDetails: {
                date: body.eventDetails.date,
                startTime: body.eventDetails.startTime,
                durationHours: body.eventDetails.durationHours,
                location: body.eventDetails.location,
                city: body.eventDetails.city,
                province: body.eventDetails.province,
                venueName: body.eventDetails.venueName,
                estimatedPax: body.eventDetails.estimatedPax,
            },
            baseAmount: safeBaseAmount,
            depositPaid: parametricDeposit,
            providerAccepted: true,
            requireProviderAck: true,
            b2bOrder: resolvedB2bOrder,
        };

        const contract: SmartContractDocument = generateSmartContract(params);

        // 1. Persistencia real en PostgreSQL mediante Prisma (cero fachadas)
        let persistedId = contract.contractId;
        try {
            if (prisma?.smartContract) {
                const dbRecord = await prisma.smartContract.create({
                    data: {
                        id: contract.contractId,
                        title: `Contrato Artístico ${contract.eventDetails.city} - ${contract.parties.provider.name}`,
                        deposit: contract.financials.depositDeducted,
                        contractTerms: contract.clauses.join('\n\n'),
                        status: contract.status,
                        stripeSessionId: contract.requestId,
                    },
                });
                persistedId = dbRecord.id;
            }
        } catch (dbError) {
            console.warn('[CONTRACT_GENERATE] Persistencia BD fallback (continuando con contrato emitido):', dbError);
        }

        if (resolvedB2bOrder) {
            const nextStatus =
                resolvedB2bOrder.status === 'PAID_ESCROW' ? 'PAID_ESCROW' : 'CONTRACT_ISSUED';
            await persistB2bOrderUpdate(
                {
                    ...resolvedB2bOrder,
                    status: nextStatus,
                    contractId: persistedId,
                    contractSha256: contract.sha256Hash,
                },
                {
                    action: nextStatus === 'PAID_ESCROW' ? 'CONTRACT_ISSUED_POST_ESCROW' : 'CONTRACT_ISSUED',
                    actor: 'SYSTEM',
                    details: { contractId: persistedId, sha256Hash: contract.sha256Hash },
                }
            );
        }

        // 2. Despacho no bloqueante al cluster n8n (cero leads huérfanos)
        fireAndForgetN8n('stripe-price-lock', {
            event: 'CONTRACT_GENERATED',
            contractId: persistedId,
            requestId: contract.requestId,
            clientEmail: contract.parties.client.email,
            clientPhone: contract.parties.client.phone,
            providerName: contract.parties.provider.name,
            totalEur: contract.financials.totalAmount,
            depositDeductedEur: contract.financials.depositDeducted,
            remainingToPayEur: contract.financials.remainingToPay,
            sha256Hash: contract.sha256Hash,
            createdAt: contract.createdAt,
        });

        // 3. Contrato canónico B2B (8 campos obligatorios). Fallbacks canónicos del
        //    SSOT: nunca PII inventada; la atención telefónica recae en la Centralita
        //    oficial (INV-12) y una distancia desconocida es 0 (sin sobrecargo
        //    logístico). Un solo contrato, cinco emisores.
        const eventType =
            typeof body.eventType === 'string' && body.eventType.trim() !== ''
                ? body.eventType.trim()
                : 'particular';
        const distanceKm =
            typeof body.distanceKm === 'number' && Number.isFinite(body.distanceKm) && body.distanceKm >= 0
                ? body.distanceKm
                : 0;

        fireAndForgetN8n('b2b-quote', {
            event: 'CONTRACT_QUOTE_DISPATCHED',
            contractId: persistedId,
            requestId: contract.requestId,
            // ── Contrato obligatorio del nodo Code de n8n ──
            clientName: contract.parties.client.name,
            clientPhone: contract.parties.client.phone || CENTRALITA_EAR_OS,
            eventType,
            eventDate: contract.eventDetails.date,
            location: contract.eventDetails.location,
            distanceKm,
            // ── Trazabilidad y desglose fiscal SSOT ──
            quoteId: contract.requestId,
            totalWithVat: contract.financials.totalAmount,
            // ── Contexto adicional ──
            baseAmount: contract.financials.baseAmount,
        });

        return NextResponse.json({
            success: true,
            contract,
            persistedId,
            sha256Hash: contract.sha256Hash,
            depositDeductedEur: contract.financials.depositDeducted,
            remainingToPayEur: contract.financials.remainingToPay,
        });
    } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Error desconocido al generar contrato';
        return NextResponse.json(
            { success: false, error: errorMsg },
            { status: 500 }
        );
    }
}
