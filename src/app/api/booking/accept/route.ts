import { NextRequest, NextResponse } from 'next/server';
import { DEPOSITO_STRIPE_EUR, SPLIT_SOBERANO, CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import {
    verifyAcceptanceToken,
    ACCEPTANCE_SLA_MS,
    AcceptancePayload,
    TokenVerification,
} from '@/lib/booking/acceptance-token';
import {
    acknowledgeAndPersistB2bLine,
    assertContractIssuable,
    computeParametricDepositEur,
    getB2bOrder,
    getBookingRequest,
    markBookingRequestAccepted,
    saveB2bCheckoutSession,
} from '@/lib/booking/b2b-orchestration';
import { createCheckoutSession } from '@/lib/payments';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BOOKING_STATUS_ACCEPTED = 'ACCEPTED_BY_PROVIDER' as const;

interface AcceptRequestBody {
    token?: string;
    notes?: string;
}

/**
 * GET /api/booking/accept?token=...
 * Valida el token criptográfico HMAC SHA-256 sin consumir ni mutar estado.
 * Soporta SLA unitario (2h) y B2B multi-proveedor (24h).
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
    try {
        const token = req.nextUrl.searchParams.get('token');

        if (!token) {
            return NextResponse.json(
                { success: false, error: 'Token criptográfico de aceptación requerido.' },
                { status: 400 }
            );
        }

        const verification: TokenVerification = verifyAcceptanceToken(token);

        if (!verification.valid) {
            const errorMessages: Record<string, string> = {
                MALFORMED: 'El enlace de aceptación está corrupto o incompleto.',
                BAD_SIGNATURE: 'Firma criptográfica inválida (posible manipulación de URL).',
                EXPIRED: 'La ventana de exclusividad SLA para este bolo ha expirado.',
                NO_SECRET: 'Servidor no configurado para validación criptográfica.',
            };

            return NextResponse.json(
                {
                    success: false,
                    reason: verification.reason,
                    code: verification.code,
                    error: errorMessages[verification.reason] ?? 'Token no válido.',
                },
                { status: verification.status }
            );
        }

        const { payload, remainingMs } = verification;
        const slaTotalMs = payload.slaMs && payload.slaMs > 0 ? payload.slaMs : ACCEPTANCE_SLA_MS;

        if (payload.orderId && payload.lineId) {
            const order = await getB2bOrder(payload.orderId);
            const targetLine = order?.lines.find((l) => l.id === payload.lineId) ?? null;

            if (!order || !targetLine) {
                return NextResponse.json(
                    {
                        success: false,
                        valid: false,
                        reason: 'ORDER_OR_LINE_NOT_FOUND',
                        code: 'ORDER_OR_LINE_NOT_FOUND',
                        error: `Partida ${payload.lineId} en pedido ${payload.orderId} no encontrada.`,
                    },
                    { status: 404 }
                );
            }

            if (targetLine.providerId !== payload.providerId) {
                return NextResponse.json(
                    {
                        success: false,
                        valid: false,
                        reason: 'PROVIDER_SUPERSEDED',
                        code: 'PROVIDER_SUPERSEDED',
                        error: 'Esta partida ya fue reasignada a otro proveedor vía Buy Box.',
                    },
                    { status: 409 }
                );
            }

            if (targetLine.status !== 'PENDING' && targetLine.status !== 'CONFIRMED') {
                return NextResponse.json(
                    {
                        success: false,
                        valid: false,
                        reason: 'B2B_LINE_NOT_PENDING',
                        code: 'B2B_LINE_NOT_PENDING',
                        error: `La partida se encuentra en estado ${targetLine.status} y no admite confirmación.`,
                    },
                    { status: 409 }
                );
            }

            const depositAmountEur = computeParametricDepositEur({
                lineTotalEur: targetLine.priceEur ?? 0,
                customDepositEur:
                    targetLine.customDepositEur ??
                    (targetLine.customDepositPct ? null : targetLine.depositEur),
                customDepositPct: targetLine.customDepositPct,
            });
            const alreadyAccepted = targetLine.status === 'CONFIRMED';

            return NextResponse.json({
                success: true,
                valid: true,
                mode: 'B2B_2PC',
                status: alreadyAccepted ? BOOKING_STATUS_ACCEPTED : 'PENDING_ACCEPTANCE',
                payload,
                remainingMs,
                slaTotalMs,
                depositAmountEur,
                linePriceEur:
                    typeof targetLine.priceEur === 'number' && targetLine.priceEur > 0
                        ? targetLine.priceEur
                        : null,
                splitNetoArtistaPct: SPLIT_SOBERANO.artista * 100,
                alreadyAccepted,
                orderStatus: order.status ?? null,
                checkoutUrl: order.checkoutUrl ?? null,
            });
        }

        const persisted = await getBookingRequest(payload.requestId);
        if (persisted && persisted.providerId !== payload.providerId) {
            return NextResponse.json(
                {
                    success: false,
                    valid: false,
                    reason: 'PROVIDER_SUPERSEDED',
                    code: 'PROVIDER_SUPERSEDED',
                    error: 'Esta solicitud ya fue reasignada a otro proveedor vía Buy Box.',
                },
                { status: 409 }
            );
        }
        if (persisted && persisted.status === 'REJECTED_BY_PROVIDER') {
            return NextResponse.json(
                {
                    success: false,
                    valid: false,
                    reason: 'BOOKING_REJECTED',
                    code: 'BOOKING_REJECTED',
                    error: 'Esta solicitud ya fue rechazada y no admite confirmación.',
                },
                { status: 409 }
            );
        }

        const alreadyAccepted =
            persisted?.status === BOOKING_STATUS_ACCEPTED ||
            persisted?.status === 'FIANZA_STRIPE_LOCKED';
        const depositAmountEur = computeParametricDepositEur({
            lineTotalEur: persisted?.budgetEur ?? 0,
            customDepositEur: persisted?.depositEur ?? DEPOSITO_STRIPE_EUR,
        });

        return NextResponse.json({
            success: true,
            valid: true,
            mode: 'SINGLE_BOOKING',
            status: alreadyAccepted ? BOOKING_STATUS_ACCEPTED : 'PENDING_ACCEPTANCE',
            payload,
            remainingMs,
            slaTotalMs,
            depositAmountEur,
            linePriceEur:
                typeof persisted?.budgetEur === 'number' && persisted.budgetEur > 0
                    ? persisted.budgetEur
                    : null,
            splitNetoArtistaPct: SPLIT_SOBERANO.artista * 100,
            alreadyAccepted,
            checkoutUrl: alreadyAccepted ? (persisted?.checkoutUrl ?? null) : null,
        });
    } catch (err) {
        console.error('[booking/accept][GET] Error interno:', err instanceof Error ? err.message : String(err));
        return NextResponse.json(
            { success: false, error: 'Error interno al verificar la invitación.' },
            { status: 500 }
        );
    }
}

/**
 * POST /api/booking/accept
 * Formaliza la aceptación expresa ("OK") del proveedor en almacén persistente:
 * - Si es B2B (`orderId` + `lineId`), transiciona la línea a `CONFIRMED` y solo
 *   habilita Checkout cuando TODAS las líneas están confirmadas (2PC Default-Deny).
 * - Calcula fianza paramétrica (`>= DEPOSITO_STRIPE_EUR = 100,00 €`).
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
    try {
        let bodyRaw: unknown;
        try {
            bodyRaw = await req.json();
        } catch {
            return NextResponse.json(
                { success: false, error: 'Cuerpo de solicitud JSON inválido.' },
                { status: 400 }
            );
        }

        if (typeof bodyRaw !== 'object' || bodyRaw === null) {
            return NextResponse.json(
                { success: false, error: 'El cuerpo debe ser un objeto JSON.' },
                { status: 400 }
            );
        }

        const body = bodyRaw as AcceptRequestBody;
        const token = body.token ?? req.nextUrl.searchParams.get('token');

        if (!token || typeof token !== 'string') {
            return NextResponse.json(
                { success: false, error: 'Token criptográfico de aceptación ausente.' },
                { status: 400 }
            );
        }

        const verification: TokenVerification = verifyAcceptanceToken(token);

        if (!verification.valid) {
            return NextResponse.json(
                {
                    success: false,
                    reason: verification.reason,
                    code: verification.code,
                    error:
                        verification.reason === 'EXPIRED'
                            ? 'La ventana de exclusividad SLA ha vencido.'
                            : 'Token de aceptación inválido o firma manipulada.',
                },
                { status: verification.status }
            );
        }

        const payload: AcceptancePayload = verification.payload;
        const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://productoraear.com';

        // Rama B2B 2PC multi-proveedor
        if (payload.orderId && payload.lineId) {
            const existingOrder = await getB2bOrder(payload.orderId);
            if (!existingOrder) {
                return NextResponse.json(
                    { success: false, error: `Pedido B2B ${payload.orderId} no encontrado.` },
                    { status: 404 }
                );
            }

            if (
                existingOrder.status === 'PAID_ESCROW' ||
                existingOrder.status === 'CONTRACT_ISSUED' ||
                existingOrder.status === 'CANCELLED'
            ) {
                return NextResponse.json(
                    {
                        success: false,
                        code: 'B2B_ORDER_LOCKED',
                        reason: 'B2B_ORDER_LOCKED',
                        orderStatus: existingOrder.status,
                        error: `El expediente B2B ${payload.orderId} está bloqueado en estado ${existingOrder.status} y no admite mutaciones.`,
                    },
                    { status: 409 }
                );
            }

            const targetBefore = existingOrder.lines.find((l) => l.id === payload.lineId);
            if (!targetBefore) {
                return NextResponse.json(
                    { success: false, error: `Partida B2B ${payload.lineId} no encontrada.` },
                    { status: 404 }
                );
            }

            if (targetBefore.providerId !== payload.providerId) {
                return NextResponse.json(
                    {
                        success: false,
                        code: 'PROVIDER_SUPERSEDED',
                        reason: 'PROVIDER_SUPERSEDED',
                        error: 'Autorización obsoleta: la partida ya fue reasignada a otro proveedor en Buy Box.',
                    },
                    { status: 409 }
                );
            }

            if (targetBefore.status !== 'PENDING' && targetBefore.status !== 'CONFIRMED') {
                return NextResponse.json(
                    {
                        success: false,
                        code: 'B2B_LINE_NOT_PENDING',
                        reason: 'B2B_LINE_NOT_PENDING',
                        error: `No se puede confirmar una partida en estado ${targetBefore.status}.`,
                    },
                    { status: 409 }
                );
            }

            const updatedOrder = await acknowledgeAndPersistB2bLine({
                orderId: payload.orderId,
                lineId: payload.lineId,
                channel: 'PORTAL',
                command: 'OK',
            });

            if (!updatedOrder) {
                return NextResponse.json(
                    { success: false, error: `Pedido B2B ${payload.orderId} no encontrado.` },
                    { status: 404 }
                );
            }

            const acceptedLine = updatedOrder.lines.find((l) => l.id === payload.lineId);
            const computedLineDeposit = computeParametricDepositEur({
                lineTotalEur: acceptedLine?.priceEur ?? 0,
                customDepositEur:
                    acceptedLine?.customDepositEur ??
                    (acceptedLine?.customDepositPct ? null : acceptedLine?.depositEur),
                customDepositPct: acceptedLine?.customDepositPct,
            });
            const lineDepositEur =
                typeof acceptedLine?.depositEur === 'number'
                    ? Math.max(computedLineDeposit, acceptedLine.depositEur)
                    : computedLineDeposit;

            const totalDepositEur = Math.max(
                DEPOSITO_STRIPE_EUR,
                Math.round(
                    updatedOrder.lines.reduce(
                        (acc, l) => acc + (l.depositEur ?? DEPOSITO_STRIPE_EUR),
                        0
                    ) * 100
                ) / 100
            );

            let allConfirmed = false;
            try {
                assertContractIssuable(updatedOrder);
                allConfirmed = true;
            } catch {
                allConfirmed = false;
            }

            let checkoutUrl: string | null = null;
            if (allConfirmed) {
                const existingCheckoutUrl = updatedOrder.checkoutUrl ?? existingOrder.checkoutUrl ?? null;
                if (existingCheckoutUrl) {
                    checkoutUrl = existingCheckoutUrl;
                } else {
                    checkoutUrl = `${baseUrl}/checkout/presupuesto?format=B2B&deposit=${totalDepositEur}&requestId=${encodeURIComponent(updatedOrder.requestId ?? payload.orderId)}`;
                    let stripeSessionId: string | null = null;
                    try {
                        const stripeSession = await createCheckoutSession({
                            amount: totalDepositEur,
                            concept: `Escrow B2B 2PC (${updatedOrder.requestId ?? payload.orderId})`,
                            metadata: {
                                tipo: 'B2B_FESTIVAL_2PC_ESCROW',
                                b2bOrderId: payload.orderId,
                                requestId: updatedOrder.requestId ?? payload.requestId,
                                totalEstimado: String(updatedOrder.totalEur ?? totalDepositEur),
                                depositEur: String(totalDepositEur),
                                source: 'booking_accept_b2b',
                            },
                        });
                        if (stripeSession?.url) {
                            checkoutUrl = stripeSession.url;
                            stripeSessionId = stripeSession.id;
                        }
                    } catch (stripeErr) {
                        console.warn(
                            '[booking/accept][B2B] Fallback Stripe Checkout:',
                            stripeErr instanceof Error ? stripeErr.message : String(stripeErr)
                        );
                    }
                    await saveB2bCheckoutSession({
                        orderId: updatedOrder.id ?? payload.orderId,
                        checkoutUrl,
                        stripeSessionId,
                    });
                }
            }

            fireAndForgetN8n('call-center-intake', {
                source: 'booking_acceptance_b2b',
                action: allConfirmed ? 'B2B_ALL_LINES_CONFIRMED' : 'B2B_LINE_CONFIRMED_PARTIAL',
                orderId: payload.orderId,
                lineId: payload.lineId,
                providerId: payload.providerId,
                allConfirmed,
                depositAmountEur: lineDepositEur,
                totalDepositEur,
                checkoutUrl,
            });

            return NextResponse.json(
                {
                    success: true,
                    status: BOOKING_STATUS_ACCEPTED,
                    mode: 'B2B_2PC',
                    orderId: payload.orderId,
                    lineId: payload.lineId,
                    requestId: payload.requestId,
                    providerId: payload.providerId,
                    depositAmountEur: allConfirmed ? totalDepositEur : lineDepositEur,
                    allConfirmed,
                    orderStatus: updatedOrder.status,
                    checkoutUrl,
                    acceptedAt: acceptedLine?.acceptedAt ?? new Date().toISOString(),
                    message: allConfirmed
                        ? 'Todas las partidas del pedido B2B están confirmadas. Contrato y fianza desbloqueados.'
                        : 'Partida confirmada ("OK"). Pendiente de confirmación del resto de proveedores del expediente.',
                },
                { status: 200 }
            );
        }

        // Rama solicitud unitaria
        const existing = await getBookingRequest(payload.requestId);
        if (existing && existing.providerId !== payload.providerId) {
            return NextResponse.json(
                {
                    success: false,
                    code: 'PROVIDER_SUPERSEDED',
                    reason: 'PROVIDER_SUPERSEDED',
                    error: 'Autorización obsoleta: la solicitud ya fue asignada a otro proveedor en Buy Box.',
                },
                { status: 409 }
            );
        }

        if (existing && existing.status === 'REJECTED_BY_PROVIDER') {
            return NextResponse.json(
                {
                    success: false,
                    code: 'BOOKING_REJECTED',
                    reason: 'BOOKING_REJECTED',
                    error: 'La solicitud ya fue rechazada y no admite confirmación.',
                },
                { status: 409 }
            );
        }

        const depositAmountEur = existing
            ? computeParametricDepositEur({
                  lineTotalEur: existing.budgetEur,
                  customDepositEur: existing.depositEur,
              })
            : DEPOSITO_STRIPE_EUR;

        if (
            existing &&
            (existing.status === BOOKING_STATUS_ACCEPTED || existing.status === 'FIANZA_STRIPE_LOCKED') &&
            existing.checkoutUrl
        ) {
            return NextResponse.json({
                success: true,
                status: BOOKING_STATUS_ACCEPTED,
                requestId: payload.requestId,
                providerId: payload.providerId,
                depositAmountEur: Math.max(DEPOSITO_STRIPE_EUR, existing.depositEur),
                checkoutUrl: existing.checkoutUrl,
                acceptedAt: existing.acceptedAt ?? new Date().toISOString(),
                message: 'Bolo ya aceptado previamente. Utilice el enlace de pago generado.',
            });
        }

        let checkoutUrl = `${baseUrl}/checkout/presupuesto?format=Fianza&deposit=${depositAmountEur}&requestId=${encodeURIComponent(payload.requestId)}`;
        let stripeSessionId: string | null = null;

        try {
            const stripeSession = await createCheckoutSession({
                amount: depositAmountEur,
                concept: `Depósito de Reserva y Bloqueo de Fecha (${payload.requestId})`,
                metadata: {
                    requestId: payload.requestId,
                    providerId: payload.providerId,
                    status: BOOKING_STATUS_ACCEPTED,
                    depositEur: String(depositAmountEur),
                    source: 'booking_accept_flow',
                },
            });

            if (stripeSession?.url) {
                checkoutUrl = stripeSession.url;
                stripeSessionId = stripeSession.id;
            }
        } catch (stripeErr) {
            console.warn(
                '[booking/accept] Fallback Stripe Checkout (modo offline/dev):',
                stripeErr instanceof Error ? stripeErr.message : String(stripeErr)
            );
        }

        const acceptedAt = new Date().toISOString();

        await markBookingRequestAccepted({
            requestId: payload.requestId,
            providerId: payload.providerId,
            depositEur: depositAmountEur,
            checkoutUrl,
            stripeSessionId,
            acceptedAt,
        });

        fireAndForgetN8n('stripe-price-lock', {
            event: 'PROVIDER_ACCEPTED',
            status: BOOKING_STATUS_ACCEPTED,
            requestId: payload.requestId,
            providerId: payload.providerId,
            depositAmountEur,
            checkoutUrl,
            stripeSessionId,
            acceptedAt,
            centralita: CENTRALITA_EAR_OS,
        });

        fireAndForgetN8n('call-center-intake', {
            source: 'booking_acceptance_flow',
            action: 'DISPATCH_CLIENT_DEPOSIT_LINK',
            status: BOOKING_STATUS_ACCEPTED,
            requestId: payload.requestId,
            providerId: payload.providerId,
            depositAmountEur,
            checkoutUrl,
            acceptedAt,
        });

        return NextResponse.json(
            {
                success: true,
                status: BOOKING_STATUS_ACCEPTED,
                requestId: payload.requestId,
                providerId: payload.providerId,
                depositAmountEur,
                checkoutUrl,
                acceptedAt,
                message: `Bolo formalmente aceptado. Depósito de ${depositAmountEur} € desbloqueado para formalización del cliente.`,
            },
            { status: 200 }
        );
    } catch (err) {
        console.error('[booking/accept][POST] Error crítico:', err instanceof Error ? err.message : String(err));
        return NextResponse.json(
            { success: false, error: 'Error interno al procesar la aceptación de la reserva.' },
            { status: 500 }
        );
    }
}
