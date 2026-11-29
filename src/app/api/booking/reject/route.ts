import { NextRequest, NextResponse } from 'next/server';
import {
    B2B_ACCEPTANCE_SLA_MS,
    signAcceptanceToken,
    verifyAcceptanceToken,
} from '@/lib/booking/acceptance-token';
import {
    failoverAndPersistB2bLine,
    getB2bOrder,
    getBookingRequest,
    markBookingRequestRejected,
    resolveBuyBoxFallback,
} from '@/lib/booking/b2b-orchestration';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface RejectRequestBody {
    token?: string;
    orderId?: string;
    lineId?: string;
    requestId?: string;
    providerId?: string;
    category?: string;
    destinationText?: string;
    reason?: 'RECHAZO' | 'SLA_EXPIRED';
}

export async function POST(req: NextRequest): Promise<NextResponse> {
    try {
        let bodyRaw: unknown;
        try {
            bodyRaw = await req.json();
        } catch {
            return NextResponse.json(
                { success: false, error: 'Cuerpo JSON inválido.' },
                { status: 400 }
            );
        }

        if (typeof bodyRaw !== 'object' || bodyRaw === null) {
            return NextResponse.json(
                { success: false, error: 'El cuerpo debe ser un objeto JSON.' },
                { status: 400 }
            );
        }

        const body = bodyRaw as RejectRequestBody;
        const reason: 'RECHAZO' | 'SLA_EXPIRED' =
            body.reason === 'SLA_EXPIRED' ? 'SLA_EXPIRED' : 'RECHAZO';

        const rawToken = typeof body.token === 'string' ? body.token.trim() : '';
        let orderId = typeof body.orderId === 'string' ? body.orderId.trim() || undefined : undefined;
        let lineId = typeof body.lineId === 'string' ? body.lineId.trim() || undefined : undefined;
        let requestId = typeof body.requestId === 'string' ? body.requestId.trim() || undefined : undefined;
        let providerId = typeof body.providerId === 'string' ? body.providerId.trim() || undefined : undefined;

        if (!rawToken && !providerId) {
            return NextResponse.json(
                {
                    success: false,
                    code: 'TOKEN_OR_PROVIDER_REQUIRED',
                    reason: 'TOKEN_OR_PROVIDER_REQUIRED',
                    error: 'Se requiere token criptográfico o providerId explícito para procesar el rechazo.',
                },
                { status: 401 }
            );
        }

        if (rawToken) {
            const verification = verifyAcceptanceToken(rawToken);
            if (!verification.valid) {
                return NextResponse.json(
                    {
                        success: false,
                        reason: verification.reason,
                        code: verification.code,
                        error: 'Token de rechazo inválido o manipulado.',
                    },
                    { status: verification.status }
                );
            }
            orderId = verification.payload.orderId ?? orderId;
            lineId = verification.payload.lineId ?? lineId;
            requestId = verification.payload.requestId ?? requestId;
            providerId = verification.payload.providerId;
        }

        if (orderId && lineId) {
            const existingOrder = await getB2bOrder(orderId);
            if (!existingOrder) {
                return NextResponse.json(
                    { success: false, error: 'Pedido o línea B2B no encontrada.' },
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
                        error: `El expediente B2B ${orderId} está bloqueado en estado ${existingOrder.status} y no admite rechazos.`,
                    },
                    { status: 409 }
                );
            }

            const targetBefore = existingOrder.lines.find((l) => l.id === lineId);
            if (!targetBefore) {
                return NextResponse.json(
                    { success: false, error: 'Pedido o línea B2B no encontrada.' },
                    { status: 404 }
                );
            }

            if (!providerId || targetBefore.providerId !== providerId) {
                return NextResponse.json(
                    {
                        success: false,
                        code: 'PROVIDER_SUPERSEDED',
                        reason: 'PROVIDER_SUPERSEDED',
                        error: 'Autorización obsoleta: esta partida ya ha sido reasignada a otro proveedor.',
                    },
                    { status: 409 }
                );
            }

            if (targetBefore.status === 'CONFIRMED') {
                return NextResponse.json(
                    {
                        success: false,
                        code: 'LINE_ALREADY_CONFIRMED',
                        reason: 'LINE_ALREADY_CONFIRMED',
                        error: 'No se puede conmutar ni rechazar una partida ya confirmada.',
                    },
                    { status: 409 }
                );
            }

            if (targetBefore.status !== 'PENDING') {
                return NextResponse.json(
                    {
                        success: false,
                        code: 'B2B_LINE_NOT_PENDING',
                        reason: 'B2B_LINE_NOT_PENDING',
                        error: `La partida se encuentra en estado ${targetBefore.status} y no admite rechazo.`,
                    },
                    { status: 409 }
                );
            }

            const result = await failoverAndPersistB2bLine({
                orderId,
                lineId,
                reason,
                actor: 'PORTAL',
            });

            if (result.reason === 'NOT_FOUND') {
                return NextResponse.json(
                    { success: false, error: 'Pedido o línea B2B no encontrada.' },
                    { status: 404 }
                );
            }

            if (result.reason === 'ORDER_LOCKED') {
                return NextResponse.json(
                    {
                        success: false,
                        code: 'B2B_ORDER_LOCKED',
                        reason: 'B2B_ORDER_LOCKED',
                        error: 'El expediente B2B ya está liquidado o emitido y no admite rechazos.',
                    },
                    { status: 409 }
                );
            }

            if (result.reason === 'ALREADY_CONFIRMED') {
                return NextResponse.json(
                    {
                        success: false,
                        code: 'LINE_ALREADY_CONFIRMED',
                        error: 'No se puede conmutar ni rechazar una partida ya confirmada.',
                    },
                    { status: 409 }
                );
            }

            let nextToken: string | null = null;
            if (result.switched && result.newProviderId) {
                nextToken = signAcceptanceToken({
                    requestId: result.order?.requestId ?? orderId,
                    providerId: result.newProviderId,
                    timestamp: Date.now(),
                    slaMs: B2B_ACCEPTANCE_SLA_MS,
                    orderId,
                    lineId,
                });

                fireAndForgetN8n('call-center-intake', {
                    kind: 'buybox_failover',
                    reason,
                    orderId,
                    lineId,
                    previousProviderId: result.previousProviderId,
                    newProviderId: result.newProviderId,
                    nextTokenIssued: Boolean(nextToken),
                });
            }

            return NextResponse.json({
                success: true,
                ok: true,
                switched: result.switched,
                reason: result.reason,
                previousProviderId: result.previousProviderId,
                newProviderId: result.newProviderId,
                nextToken,
                order: result.order,
            });
        }

        if (!requestId) {
            return NextResponse.json(
                { success: false, error: 'Se requiere token, requestId o (orderId + lineId).' },
                { status: 400 }
            );
        }

        const existing = await getBookingRequest(requestId);
        if (!rawToken && !existing) {
            return NextResponse.json(
                {
                    success: false,
                    code: 'BOOKING_NOT_FOUND',
                    reason: 'BOOKING_NOT_FOUND',
                    error: `Solicitud ${requestId} no encontrada.`,
                },
                { status: 404 }
            );
        }

        if (existing && providerId && existing.providerId !== providerId) {
            return NextResponse.json(
                {
                    success: false,
                    code: 'PROVIDER_SUPERSEDED',
                    reason: 'PROVIDER_SUPERSEDED',
                    error: 'Autorización obsoleta: la solicitud ya fue asignada a otro proveedor.',
                },
                { status: 409 }
            );
        }

        if (
            existing &&
            (existing.status === 'ACCEPTED_BY_PROVIDER' || existing.status === 'FIANZA_STRIPE_LOCKED')
        ) {
            return NextResponse.json(
                {
                    success: false,
                    code: 'BOOKING_ALREADY_CONFIRMED',
                    error: 'No se puede rechazar una reserva ya confirmada por el proveedor.',
                },
                { status: 409 }
            );
        }

        if (
            existing &&
            (existing.status === 'REJECTED_BY_PROVIDER' || existing.status === 'EXPIRADO')
        ) {
            return NextResponse.json(
                {
                    success: false,
                    code: 'BOOKING_NOT_PENDING',
                    reason: 'BOOKING_NOT_PENDING',
                    error: `La solicitud ${requestId} ya se encuentra en estado ${existing.status} y no admite un nuevo rechazo.`,
                },
                { status: 409 }
            );
        }

        const prevProviderId = providerId ?? existing?.providerId ?? 'prov-unknown';
        const fallback = resolveBuyBoxFallback({
            line: {
                id: requestId,
                category: body.category ?? existing?.category ?? 'sonido',
                providerId: prevProviderId,
                status: 'REJECTED',
                destinationText:
                    body.destinationText ?? existing?.city ?? existing?.eventLocation ?? 'Madrid',
                excludeProviderIds: existing?.excludeProviderIds,
            },
            reason,
        });

        const updatedReq = await markBookingRequestRejected({
            requestId,
            providerId: prevProviderId,
            fallbackProviderId: fallback.newProviderId,
            fallbackProviderName: fallback.provider?.name ?? null,
            excludeProviderIds: fallback.excludeProviderIds,
        });

        let nextToken: string | null = null;
        if (fallback.newProviderId) {
            nextToken = signAcceptanceToken({
                requestId,
                providerId: fallback.newProviderId,
                timestamp: Date.now(),
                slaMs: B2B_ACCEPTANCE_SLA_MS,
            });

            fireAndForgetN8n('call-center-intake', {
                kind: 'buybox_failover_single',
                reason,
                requestId,
                previousProviderId: prevProviderId,
                newProviderId: fallback.newProviderId,
                newProviderName: fallback.provider?.name ?? null,
            });
        }

        return NextResponse.json({
            success: true,
            ok: true,
            switched: Boolean(fallback.newProviderId),
            previousProviderId: prevProviderId,
            newProviderId: fallback.newProviderId,
            provider: fallback.provider,
            nextToken,
            booking: updatedReq,
        });
    } catch (err) {
        console.error('[booking/reject][POST] Error:', err instanceof Error ? err.message : String(err));
        return NextResponse.json(
            { success: false, error: 'Error interno al procesar rechazo / failover Buy Box.' },
            { status: 500 }
        );
    }
}
