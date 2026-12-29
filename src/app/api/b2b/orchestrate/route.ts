import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
    B2B_ACCEPTANCE_SLA_MS,
    signAcceptanceToken,
} from '@/lib/booking/acceptance-token';
import {
    assertContractIssuable,
    createMultiProviderOrder,
    failoverAndPersistB2bLine,
    getB2bOrder,
    isLineSlaExpired,
} from '@/lib/booking/b2b-orchestration';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';
import { requireAdmin } from '@/lib/security/adminGuard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const LineSchema = z.object({
    id: z.string().min(1).max(100).optional(),
    category: z.string().min(1).max(60),
    providerId: z.string().min(1).max(100),
    providerName: z.string().max(160).optional(),
    providerAsin: z.string().max(40).optional(),
    destinationText: z.string().max(160).optional(),
    priceEur: z.number().finite().nonnegative(),
    customDepositEur: z.number().finite().positive().nullable().optional(),
    customDepositPct: z.number().finite().positive().max(100).nullable().optional(),
    ackCode: z.string().min(2).max(32).optional(),
});

const OrchestratePostSchema = z.object({
    requestId: z.string().min(3).max(80).optional(),
    title: z.string().min(2).max(200),
    eventDate: z.string().min(8).max(40),
    eventLocation: z.string().min(2).max(200),
    destinationCity: z.string().min(2).max(120),
    guestCount: z.number().int().positive().max(50000).optional(),
    clientName: z.string().max(160).optional(),
    clientEmail: z.string().email().optional(),
    clientPhone: z.string().max(32).optional(),
    lines: z.array(LineSchema).min(1).max(25),
});

export async function GET(req: NextRequest): Promise<NextResponse> {
    const auth = await requireAdmin(req);
    if (!auth.ok) return auth.response;
    const orderId = req.nextUrl.searchParams.get('orderId')?.trim();
    if (!orderId) {
        return NextResponse.json(
            { ok: false, error: 'Parámetro orderId obligatorio.' },
            { status: 400 }
        );
    }

    let order = await getB2bOrder(orderId);
    if (!order) {
        return NextResponse.json(
            { ok: false, error: `Pedido B2B ${orderId} no encontrado.` },
            { status: 404 }
        );
    }

    const nowMs = Date.now();
    const expiredLineIds = order.lines
        .filter((l) => l.status === 'PENDING' && isLineSlaExpired({ slaExpiresAt: l.slaExpiresAt, nowMs }))
        .map((l) => l.id);

    const autoFailover = req.nextUrl.searchParams.get('autoFailover') === '1';
    if (autoFailover && expiredLineIds.length > 0 && order.id) {
        const targetOrderId = order.id;
        for (const lineId of expiredLineIds) {
            const res = await failoverAndPersistB2bLine({
                orderId: targetOrderId,
                lineId,
                reason: 'SLA_EXPIRED',
                actor: 'SYSTEM_SLA_SWEEP',
            });
            if (res.order) {
                order = res.order;
            }
        }
    }

    let issuable = false;
    try {
        assertContractIssuable(order);
        issuable = true;
    } catch {
        issuable = false;
    }

    return NextResponse.json({
        ok: true,
        order,
        issuable,
        expiredLineIds,
    });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
    const auth = await requireAdmin(req);
    if (!auth.ok) return auth.response;
    let raw: unknown;
    try {
        raw = await req.json();
    } catch {
        return NextResponse.json({ ok: false, error: 'JSON inválido.' }, { status: 400 });
    }

    const parsed = OrchestratePostSchema.safeParse(raw);
    if (!parsed.success) {
        return NextResponse.json(
            {
                ok: false,
                error: 'Payload B2B inválido.',
                issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
            },
            { status: 422 }
        );
    }

    const order = await createMultiProviderOrder(parsed.data);
    const now = Date.now();

    const tokens = order.lines.map((line) => ({
        lineId: line.id,
        providerId: line.providerId,
        ackCode: line.ackCode,
        depositEur: line.depositEur,
        token: signAcceptanceToken({
            requestId: order.requestId ?? order.id ?? 'B2B',
            providerId: line.providerId,
            timestamp: now,
            slaMs: B2B_ACCEPTANCE_SLA_MS,
            orderId: order.id,
            lineId: line.id,
        }),
    }));

    fireAndForgetN8n('b2b-quote', {
        event: 'B2B_2PC_ORDER_CREATED',
        orderId: order.id,
        requestId: order.requestId,
        destinationCity: order.destinationCity,
        totalEur: order.totalEur,
        depositTotalEur: order.depositTotalEur,
        lineCount: order.lines.length,
    });

    return NextResponse.json(
        {
            ok: true,
            order,
            issuable: false,
            slaMs: B2B_ACCEPTANCE_SLA_MS,
            tokens,
        },
        { status: 201 }
    );
}
