import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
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
    claimBookingRequestAcceptanceAtomically,
    computeParametricDepositEur,
    getB2bOrder,
    getBookingRequest,
    markBookingRequestAccepted,
    saveB2bCheckoutSession,
} from '@/lib/booking/b2b-orchestration';
import { createCheckoutSession } from '@/lib/payments';
import { isOwnEarStripeEligible } from '@/lib/payments/stripe-checkout-whitelist';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';
import { setEntityDateBlock } from '@/lib/calendar/entity-calendar-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BOOKING_STATUS_ACCEPTED = 'ACCEPTED_BY_PROVIDER' as const;

function isEzkertzaProvider(providerId: string, providerName?: string): boolean {
    const idLower = providerId.toLowerCase();
    const nameLower = (providerName ?? '').toLowerCase();
    return (
        idLower === 'restaurante-ezkertza-berria' ||
        idLower.includes('ezkertza') ||
        idLower.includes('otzarreta') ||
        nameLower.includes('ezkertza') ||
        nameLower.includes('otzarreta')
    );
}

interface ProviderSignatureInput {
    sha256: string;
    timestamp: string;
    mode: 'manual' | 'pre-authorized';
    dataUrl?: string;
}

interface StoredProviderSignature {
    sha256: string;
    timestamp: string;
    mode: 'manual' | 'pre-authorized';
}

const AcceptBodySchema = z.object({
    token: z.string().trim().min(1).optional(),
    notes: z.string().max(1000).optional(),
    providerSignature: z
        .object({
            sha256: z.string().trim().min(1).max(128),
            timestamp: z.string().trim().min(1).max(64),
            mode: z.enum(['manual', 'pre-authorized']),
            dataUrl: z.string().optional(),
        })
        .optional(),
});

function sanitizeProviderSignature(raw: unknown): StoredProviderSignature | null {
    if (typeof raw !== 'object' || raw === null) return null;
    const candidate = raw as Partial<ProviderSignatureInput>;
    const sha256 = typeof candidate.sha256 === 'string' ? candidate.sha256.trim() : '';
    const timestamp = typeof candidate.timestamp === 'string' ? candidate.timestamp.trim() : '';
    const mode = candidate.mode;
    if (!sha256 || !timestamp) return null;
    if (mode !== 'manual' && mode !== 'pre-authorized') return null;
    return {
        sha256: sha256.slice(0, 128),
        timestamp: timestamp.slice(0, 64),
        mode,
    };
}

function getAcceptedSignaturesStore(): Map<string, StoredProviderSignature> {
    const g = globalThis as unknown as {
        __earAcceptedProviderSignatures?: Map<string, StoredProviderSignature>;
    };
    if (!g.__earAcceptedProviderSignatures) {
        g.__earAcceptedProviderSignatures = new Map<string, StoredProviderSignature>();
    }
    return g.__earAcceptedProviderSignatures;
}

function saveProviderSignature(key: string, signature: StoredProviderSignature | null): void {
    if (!signature) return;
    getAcceptedSignaturesStore().set(key, signature);
}

function getProviderSignature(key: string): StoredProviderSignature | null {
    return getAcceptedSignaturesStore().get(key) ?? null;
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

        const proposal = persisted
            ? {
                  requestId: persisted.requestId,
                  providerId: persisted.providerId,
                  providerName: persisted.providerName,
                  category: persisted.category,
                  clientName: persisted.clientName,
                  clientPhone: persisted.clientPhone,
                  eventDate: persisted.eventDate,
                  eventLocation: persisted.eventLocation,
                  startTime: persisted.startTime ?? null,
                  durationHours: persisted.durationHours ?? null,
                  eventType: persisted.eventType ?? null,
                  venueAddress: persisted.venueAddress ?? null,
                  city: persisted.city ?? null,
                  guests: persisted.guests,
                  childrenCount: 0,
                  menuName: null,
                  dietaryTags: [] as readonly string[],
                  notes: persisted.notes ?? null,
                  seatingPlanToken: null,
                  budgetEur: persisted.budgetEur,
                  depositEur: persisted.depositEur,
              }
            : null;

        return NextResponse.json({
            success: true,
            valid: true,
            mode: 'SINGLE_BOOKING',
            status: alreadyAccepted ? BOOKING_STATUS_ACCEPTED : 'PENDING_ACCEPTANCE',
            payload,
            proposal,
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
            { ok: false, success: false, errorCode: 'BOOKING_ACCEPT_GET_ERROR', error: 'Error interno al verificar la invitación.' },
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

        const parsedBody = AcceptBodySchema.safeParse(bodyRaw);
        if (!parsedBody.success) {
            return NextResponse.json(
                {
                    ok: false,
                    success: false,
                    errorCode: 'INVALID_PAYLOAD',
                    error: 'Datos de aceptación inválidos.',
                    details: parsedBody.error.flatten().fieldErrors,
                },
                { status: 400 }
            );
        }

        const body = parsedBody.data;
        const token = body.token ?? req.nextUrl.searchParams.get('token');
        const providerSignature = sanitizeProviderSignature(body.providerSignature);

        if (!token || typeof token !== 'string') {
            return NextResponse.json(
                { ok: false, success: false, errorCode: 'INVALID_PAYLOAD', error: 'Token criptográfico de aceptación ausente.' },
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
                providerId: payload.providerId,
            });

            if (!updatedOrder) {
                return NextResponse.json(
                    { success: false, error: `Pedido B2B ${payload.orderId} no encontrado.` },
                    { status: 404 }
                );
            }

            const b2bSigKey = `${payload.orderId}:${payload.lineId}`;
            saveProviderSignature(b2bSigKey, providerSignature);
            const effectiveB2bSignature = providerSignature ?? getProviderSignature(b2bSigKey);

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
                    const b2bEligible =
                        updatedOrder.lines.length > 0 &&
                        updatedOrder.lines.every((line) =>
                            isOwnEarStripeEligible({
                                id: line.providerId,
                                slug: line.providerId,
                                providerId: line.providerId,
                                providerName: line.providerName,
                                category: line.category,
                            })
                        );
                    if (b2bEligible) {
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
                                    providerSigned: effectiveB2bSignature ? 'true' : 'false',
                                    providerSignatureSha256: effectiveB2bSignature ? effectiveB2bSignature.sha256 : '',
                                    providerSignatureMode: effectiveB2bSignature ? effectiveB2bSignature.mode : '',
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
                    } else {
                        checkoutUrl = null;
                    }
                    if (checkoutUrl) {
                        await saveB2bCheckoutSession({
                            orderId: updatedOrder.id ?? payload.orderId,
                            checkoutUrl,
                            stripeSessionId,
                        });
                    }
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
                    providerSigned: Boolean(effectiveB2bSignature),
                    providerSignatureSha256: effectiveB2bSignature?.sha256 ?? null,
                    providerSignatureMode: effectiveB2bSignature?.mode ?? null,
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
            (existing.status === BOOKING_STATUS_ACCEPTED || existing.status === 'FIANZA_STRIPE_LOCKED')
        ) {
            return NextResponse.json(
                {
                    success: false,
                    code: 'BOOKING_ALREADY_ACCEPTED',
                    reason: 'BOOKING_ALREADY_ACCEPTED',
                    error: 'Esta solicitud ya fue aceptada previamente.',
                },
                { status: 409 }
            );
        }

        saveProviderSignature(payload.requestId, providerSignature);
        const effectiveSignature = providerSignature ?? getProviderSignature(payload.requestId);

        const acceptedAt = new Date().toISOString();
        const fallbackCheckoutUrl = `${baseUrl}/checkout/presupuesto?format=Fianza&deposit=${depositAmountEur}&requestId=${encodeURIComponent(payload.requestId)}`;

        // Reclamo atómico Serializable ANTES de emitir enlace de pago (1 ganador 200, N-1 409).
        await claimBookingRequestAcceptanceAtomically({
            requestId: payload.requestId,
            providerId: payload.providerId,
            depositEur: depositAmountEur,
            checkoutUrl: fallbackCheckoutUrl,
            acceptedAt,
        });

        const eventDateRaw = existing?.eventDate ?? '';
        const eventIsoDate = eventDateRaw.slice(0, 10);
        let calendarBlocked = false;

        if (
            isEzkertzaProvider(payload.providerId, existing?.providerName) &&
            /^\d{4}-\d{2}-\d{2}$/.test(eventIsoDate)
        ) {
            const blockedRecord = await setEntityDateBlock(
                'finca',
                'restaurante-ezkertza-berria',
                eventIsoDate,
                true,
                'Restaurante Ezkertza Berria'
            );
            calendarBlocked = Boolean(blockedRecord);
        }

        let checkoutUrl: string | null = fallbackCheckoutUrl;
        let stripeSessionId: string | null = null;

        const providerStripeEligible = isOwnEarStripeEligible({
            id: payload.providerId,
            slug: payload.providerId,
            providerId: payload.providerId,
            providerName: existing?.providerName ?? payload.providerId,
            category: existing?.category,
        });

        if (providerStripeEligible) {
        try {
            const stripeSession = await createCheckoutSession({
                amount: depositAmountEur,
                concept: `Fianza Deducible de Reserva (${payload.requestId})`,
                metadata: {
                    requestId: payload.requestId,
                    providerId: payload.providerId,
                    status: BOOKING_STATUS_ACCEPTED,
                    depositEur: String(depositAmountEur),
                    clientName: existing?.clientName ?? '',
                    eventDate: eventIsoDate,
                    guests: String(existing?.guests ?? 0),
                    childrenCount: '0',
                    menuName: '',
                    dietaryTags: '',
                    providerSigned: effectiveSignature ? 'true' : 'false',
                    providerSignatureSha256: effectiveSignature ? effectiveSignature.sha256 : '',
                    providerSignatureMode: effectiveSignature ? effectiveSignature.mode : '',
                    source: 'booking_accept_flow',
                },
            });

            if (stripeSession?.url) {
                checkoutUrl = stripeSession.url;
                stripeSessionId = stripeSession.id;
                await markBookingRequestAccepted({
                    requestId: payload.requestId,
                    providerId: payload.providerId,
                    depositEur: depositAmountEur,
                    checkoutUrl,
                    stripeSessionId,
                    acceptedAt,
                });
            }
        } catch (stripeErr) {
            console.warn(
                '[booking/accept] Fallback Stripe Checkout (modo offline/dev):',
                stripeErr instanceof Error ? stripeErr.message : String(stripeErr)
            );
        }
        } else {
            checkoutUrl = null;
        }

        fireAndForgetN8n('stripe-price-lock', {
            event: 'PROVIDER_ACCEPTED',
            status: BOOKING_STATUS_ACCEPTED,
            requestId: payload.requestId,
            providerId: payload.providerId,
            depositAmountEur,
            checkoutUrl,
            stripeSessionId,
            acceptedAt,
            calendarBlocked,
            eventDate: eventIsoDate || null,
            centralita: CENTRALITA_EAR_OS,
        });

        fireAndForgetN8n('call-center-intake', {
            source: 'booking_acceptance_flow',
            action: 'DISPATCH_CLIENT_DEPOSIT_LINK',
            status: BOOKING_STATUS_ACCEPTED,
            requestId: payload.requestId,
            providerId: payload.providerId,
            providerName: existing?.providerName ?? null,
            clientName: existing?.clientName ?? null,
            clientPhone: existing?.clientPhone ?? null,
            eventDate: eventIsoDate || null,
            guests: existing?.guests ?? null,
            childrenCount: 0,
            menuName: null,
            dietaryTags: [],
            depositAmountEur,
            checkoutUrl,
            calendarBlocked,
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
                calendarBlocked,
                providerSigned: Boolean(effectiveSignature),
                providerSignatureSha256: effectiveSignature?.sha256 ?? null,
                providerSignatureMode: effectiveSignature?.mode ?? null,
                acceptedAt,
                message: `Reserva confirmada. Enlace de fianza deducible (${depositAmountEur} €) listo para el cliente.`,
            },
            { status: 200 }
        );
    } catch (err: unknown) {
        const errObj = err as { code?: string; message?: string } | null;
        const msg = errObj?.message ?? '';
        if (
            errObj?.code === 'P2002' ||
            errObj?.code === 'P2034' ||
            msg.startsWith('B2B_LINE_ALREADY_CONFIRMED') ||
            msg.startsWith('B2B_LINE_CONFLICT') ||
            msg.startsWith('B2B_ORDER_LOCKED') ||
            msg.startsWith('BOOKING_CONFLICT')
        ) {
            return NextResponse.json(
                { ok: false, success: false, errorCode: 'RESERVATION_CONFLICT', error: 'Conflicto de reserva duplicada o ya confirmada.' },
                { status: 409 }
            );
        }
        if (errObj?.code === 'P2025') {
            return NextResponse.json(
                { ok: false, success: false, errorCode: 'BOOKING_NOT_FOUND', error: 'Solicitud de reserva no encontrada.' },
                { status: 404 }
            );
        }
        console.error('[booking/accept][POST] Error crítico:', err instanceof Error ? err.message : String(err));
        return NextResponse.json(
            { ok: false, success: false, errorCode: 'BOOKING_ACCEPT_INTERNAL_ERROR', error: 'Error interno al procesar la aceptación de la reserva.' },
            { status: 500 }
        );
    }
}
