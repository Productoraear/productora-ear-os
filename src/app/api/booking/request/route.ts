import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { z } from 'zod';
import { CENTRALITA_EAR_OS, MAX_TOTAL_ESTIMADO_EUR } from '@/lib/constants/ear-os-ssot';
import {
    ACCEPTANCE_SLA_MS,
    signAcceptanceToken,
} from '@/lib/booking/acceptance-token';
import {
    CASCADE_GUARANTEE_PROMISE,
    DEFAULT_PROVIDER_DEPOSIT_PCT,
    MAX_PROVIDER_DEPOSIT_PCT,
    MIN_PROVIDER_DEPOSIT_PCT,
    computeDepositCentsByPct,
    computeParametricDepositEur,
    dispatchTwoHourCascade,
    listBookingRequests,
    recordBookingRequest,
    type TwoHourCascadePlan,
} from '@/lib/booking/b2b-orchestration';
import { loadPublicProviderProfile } from '@/lib/providers/provider-profile-store';
import { eurToCents } from '@/lib/ssot-v15/02-contracts/money.contract';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ─── Tipos ──────────────────────────────────────────────────────────────────────

const ALLOWED_DIETARY_TAGS = [
    'celiaco',
    'vegano',
    'vegetariano',
    'sin_lactosa',
    'alergia_grave',
    'menu_infantil',
] as const;

type DietaryTag = (typeof ALLOWED_DIETARY_TAGS)[number];

const ALLOWED_DIETARY_SET: ReadonlySet<string> = new Set(ALLOWED_DIETARY_TAGS);

interface BookingRequest {
    providerId: string;
    providerName: string;
    category: string;
    eventDate: string;
    eventLocation: string;
    guests: number;
    childrenCount: number;
    menuName?: string;
    dietaryTags: readonly DietaryTag[];
    budgetEur: number;
    customDepositEur?: number;
    customDepositPct?: number;
    clientName: string;
    clientPhone: string;
    notes?: string;
    /* ── Precisión operativa que exige la ficha del proveedor ── */
    startTime?: string;
    durationHours?: number;
    eventType?: string;
    venueAddress?: string;
    city?: string;
}

interface BookingRequestResponse {
    requestId: string;
    status: 'PENDING_PROVIDER';
    acceptWindowHours: number;
    depositPct: number;
    depositCents: number;
    depositEur: number;
    acceptUrl: string | null;
    oneClickPayUrl: string | null;
    cascade: TwoHourCascadePlan;
    message: string;
}

const ACCEPT_WINDOW_HOURS = 2;
const MAX_CHILDREN_COUNT = 500;
const MAX_MENU_NAME_LENGTH = 120;
const MAX_DIETARY_TAGS = 10;
const PHONE_REGEX = /^\+?\d{9,15}$/;
const CustomDepositEurSchema = z.number().finite().positive();
const CustomDepositPctSchema = z.number().finite().min(MIN_PROVIDER_DEPOSIT_PCT).max(MAX_PROVIDER_DEPOSIT_PCT);

interface ValidationResult {
    valid: boolean;
    errors: string[];
    data: BookingRequest | null;
}

// ─── Validación server-side (anti-XSS OWASP + reglas de negocio) ────────────────

function hasAngleBrackets(value: string): boolean {
    return value.includes('<') || value.includes('>');
}

function isValidIsoFuture(dateStr: string): boolean {
    const ms = Date.parse(dateStr);
    return !Number.isNaN(ms) && ms > Date.now();
}

function validateBookingRequest(raw: unknown): ValidationResult {
    if (typeof raw !== 'object' || raw === null) {
        return { valid: false, errors: ['body'], data: null };
    }

    const body = raw as Record<string, unknown>;
    const errors: string[] = [];

    const readString = (key: string, field: string, required: boolean): string | null => {
        const value = body[key];
        if (value === undefined || value === null) {
            if (required) errors.push(field);
            return null;
        }
        if (typeof value !== 'string') {
            errors.push(field);
            return null;
        }
        const trimmed = value.trim();
        if (required && trimmed.length === 0) {
            errors.push(field);
            return null;
        }
        if (hasAngleBrackets(trimmed)) {
            errors.push(field);
            return null;
        }
        return trimmed;
    };

    const providerId = readString('providerId', 'providerId', true);
    const providerName = readString('providerName', 'providerName', true);
    const category = readString('category', 'category', true);
    const eventDate = readString('eventDate', 'eventDate', true);
    const eventLocation = readString('eventLocation', 'eventLocation', true);
    const clientName = readString('clientName', 'clientName', true);
    const clientPhone = readString('clientPhone', 'clientPhone', true);
    const notes = readString('notes', 'notes', false);

    /** Campos operativos opcionales: si llegan mal, se descartan (no se inventan). */
    const readOptionalText = (key: string): string | undefined => {
        const value = body[key];
        if (typeof value !== 'string') return undefined;
        const trimmed = value.trim();
        if (trimmed.length === 0 || hasAngleBrackets(trimmed)) return undefined;
        return trimmed.slice(0, 400);
    };
    const readOptionalNumber = (key: string): number | undefined => {
        const value = body[key];
        if (typeof value === 'number' && Number.isFinite(value)) return value;
        if (typeof value === 'string' && /^\d{1,6}(?:[.,]\d{1,2})?$/.test(value)) {
            return Number(value.replace(',', '.'));
        }
        return undefined;
    };

    const startTimeRaw = readOptionalText('startTime');
    const startTime =
        startTimeRaw !== undefined && /^([01]\d|2[0-3]):[0-5]\d$/.test(startTimeRaw)
            ? startTimeRaw
            : undefined;
    const durationHoursRaw = readOptionalNumber('durationHours');
    const durationHours =
        durationHoursRaw !== undefined && durationHoursRaw > 0 && durationHoursRaw <= 24
            ? durationHoursRaw
            : undefined;

    if (eventDate !== null && !isValidIsoFuture(eventDate)) {
        errors.push('eventDate');
    }

    const guests = body.guests;
    if (typeof guests !== 'number' || !Number.isInteger(guests) || guests < 1 || guests > 5000) {
        errors.push('guests');
    }

    let childrenCount = 0;
    if (body.childrenCount !== undefined && body.childrenCount !== null && body.childrenCount !== '') {
        const rawChildren =
            typeof body.childrenCount === 'number'
                ? body.childrenCount
                : typeof body.childrenCount === 'string' && /^\d{1,4}$/.test(body.childrenCount.trim())
                  ? Number(body.childrenCount.trim())
                  : Number.NaN;
        if (!Number.isInteger(rawChildren) || rawChildren < 0 || rawChildren > MAX_CHILDREN_COUNT) {
            errors.push('childrenCount');
        } else {
            childrenCount = rawChildren;
        }
    }

    let menuName: string | undefined;
    if (body.menuName !== undefined && body.menuName !== null) {
        if (typeof body.menuName !== 'string') {
            errors.push('menuName');
        } else {
            const sanitizedMenu = body.menuName
                .split('<').join('')
                .split('>').join('')
                .trim()
                .slice(0, MAX_MENU_NAME_LENGTH);
            if (sanitizedMenu.length > 0) {
                menuName = sanitizedMenu;
            }
        }
    }

    const dietaryTags: DietaryTag[] = [];
    if (body.dietaryTags !== undefined && body.dietaryTags !== null) {
        if (!Array.isArray(body.dietaryTags) || body.dietaryTags.length > MAX_DIETARY_TAGS) {
            errors.push('dietaryTags');
        } else {
            const seen = new Set<DietaryTag>();
            let invalidTag = false;
            for (const item of body.dietaryTags) {
                if (typeof item !== 'string') {
                    invalidTag = true;
                    break;
                }
                const cleaned = item.split('<').join('').split('>').join('').trim().toLowerCase();
                if (!ALLOWED_DIETARY_SET.has(cleaned)) {
                    invalidTag = true;
                    break;
                }
                const tag = cleaned as DietaryTag;
                if (!seen.has(tag)) {
                    seen.add(tag);
                    dietaryTags.push(tag);
                }
            }
            if (invalidTag) {
                errors.push('dietaryTags');
            }
        }
    }

    const budgetEur = body.budgetEur;
    if (typeof budgetEur !== 'number' || !Number.isFinite(budgetEur) || budgetEur <= 0) {
        errors.push('budgetEur');
    }

    let normalizedPhone: string | null = null;
    if (clientPhone !== null) {
        const compact = clientPhone.replace(/\s+/g, '');
        if (!PHONE_REGEX.test(compact)) {
            errors.push('clientPhone');
        } else {
            normalizedPhone = compact;
        }
    }

    let customDepositEur: number | undefined;
    if (body.customDepositEur !== undefined && body.customDepositEur !== null) {
        const rawCustomEur = readOptionalNumber('customDepositEur');
        const parsedEur = CustomDepositEurSchema.safeParse(rawCustomEur);
        if (!parsedEur.success) {
            errors.push('customDepositEur');
        } else {
            customDepositEur = parsedEur.data;
        }
    }

    let customDepositPct: number | undefined;
    if (body.customDepositPct !== undefined && body.customDepositPct !== null) {
        const rawCustomPct = readOptionalNumber('customDepositPct');
        const parsedPct = CustomDepositPctSchema.safeParse(rawCustomPct);
        if (!parsedPct.success) {
            errors.push('customDepositPct');
        } else {
            customDepositPct = parsedPct.data;
        }
    }

    if (errors.length > 0) {
        return { valid: false, errors: Array.from(new Set(errors)), data: null };
    }

    const data: BookingRequest = {
        providerId: providerId as string,
        providerName: providerName as string,
        category: category as string,
        eventDate: eventDate as string,
        eventLocation: eventLocation as string,
        guests: guests as number,
        childrenCount,
        menuName,
        dietaryTags,
        budgetEur: budgetEur as number,
        customDepositEur,
        customDepositPct,
        clientName: clientName as string,
        clientPhone: normalizedPhone as string,
        notes: notes && notes.length > 0 ? notes : undefined,
        startTime,
        durationHours,
        eventType: readOptionalText('eventType'),
        venueAddress: readOptionalText('venueAddress'),
        city: readOptionalText('city'),
    };

    return { valid: true, errors: [], data };
}

function buildRequestId(providerId: string, eventDate: string, clientPhone: string): string {
    return (
        'REQ-' +
        createHash('sha256').update(providerId + eventDate + clientPhone).digest('hex').slice(0, 12).toUpperCase()
    );
}

// ─── Consulta persistente para Radar en Vivo (sin PII telefónica) ─────────────

export async function GET(req: NextRequest): Promise<NextResponse> {
    const rawLimit = Number(req.nextUrl.searchParams.get('limit') ?? '20');
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, Math.floor(rawLimit)) : 20;
    const records = await listBookingRequests(limit);

    const bookings = records.map((item) => ({
        id: item.id,
        requestId: item.requestId,
        clientName: item.clientName,
        clientPhone: CENTRALITA_EAR_OS,
        providerName: item.providerName,
        providerId: item.providerId,
        eventDate: item.eventDate,
        location: item.eventLocation,
        budgetEur: item.budgetEur,
        depositEur: item.depositEur,
        status: item.status,
        createdAt: item.createdAt,
        expiresAt: item.expiresAt,
    }));

    return NextResponse.json({ ok: true, bookings });
}

// ─── Endpoint: Request-to-Book (sin cobro — el cobro ocurre tras aceptación) ────

export async function POST(req: NextRequest): Promise<NextResponse> {
    try {
        let raw: unknown;
        try {
            raw = await req.json();
        } catch {
            return NextResponse.json(
                { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'JSON inválido en el cuerpo de la solicitud.' },
                { status: 400 }
            );
        }

        const result = validateBookingRequest(raw);

        if (!result.valid || result.data === null) {
            return NextResponse.json(
                { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'Campos inválidos.', invalidFields: result.errors },
                { status: 400 }
            );
        }

        const data = result.data;
        if (data.budgetEur > MAX_TOTAL_ESTIMADO_EUR) {
            return NextResponse.json(
                {
                    ok: false,
                    errorCode: 'OUT_OF_BOUNDS_QUOTE',
                    error: `El presupuesto supera el máximo operativo (${MAX_TOTAL_ESTIMADO_EUR} €).`,
                },
                { status: 400 }
            );
        }
    const requestId = buildRequestId(data.providerId, data.eventDate, data.clientPhone);

    // Resolver `tar.anticipo_pct` desde la ficha pública del proveedor si no viene explícito
    let resolvedDepositPct = data.customDepositPct ?? DEFAULT_PROVIDER_DEPOSIT_PCT;
    if (data.customDepositPct === undefined) {
        try {
            const sections = await loadPublicProviderProfile(data.providerId, data.category);
            for (const sec of sections) {
                for (const field of sec.fields) {
                    if (field.key === 'tar.anticipo_pct') {
                        const parsed = Number(field.value.replace(',', '.').replace('%', '').trim());
                        if (Number.isFinite(parsed) && parsed >= MIN_PROVIDER_DEPOSIT_PCT && parsed <= MAX_PROVIDER_DEPOSIT_PCT) {
                            resolvedDepositPct = parsed;
                        }
                    }
                }
            }
        } catch {
            resolvedDepositPct = DEFAULT_PROVIDER_DEPOSIT_PCT;
        }
    }

    const totalCents = eurToCents(data.budgetEur);
    let depositCents: number;
    let depositEur: number;
    try {
        if (data.customDepositEur !== undefined && data.customDepositPct === undefined) {
            depositEur = computeParametricDepositEur({
                lineTotalEur: data.budgetEur,
                customDepositEur: data.customDepositEur,
            });
            depositCents = eurToCents(depositEur);
        } else {
            depositCents = computeDepositCentsByPct({
                totalCents,
                depositPct: resolvedDepositPct,
            });
            depositEur = depositCents / 100;
        }
    } catch (calcError: unknown) {
        const msg = calcError instanceof Error ? calcError.message : 'Error de cálculo de señal';
        const code = msg.startsWith('DEPOSIT_EXCEEDS_TOTAL') ? 'DEPOSIT_EXCEEDS_TOTAL' : 'INVALID_DEPOSIT_PCT';
        return NextResponse.json(
            { ok: false, errorCode: code, error: msg },
            { status: 400 }
        );
    }

    const nowMs = Date.now();
    const createdAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + ACCEPT_WINDOW_HOURS * 60 * 60 * 1000).toISOString();
    const acceptanceToken = signAcceptanceToken({
        requestId,
        providerId: data.providerId,
        timestamp: nowMs,
        slaMs: ACCEPTANCE_SLA_MS,
    });
    const baseUrl = (process.env.NEXT_PUBLIC_BASE_URL || req.nextUrl.origin || 'https://productoraear.com').replace(
        /\/+$/,
        ''
    );
    const acceptUrl = acceptanceToken
        ? `${baseUrl}/booking/accept?token=${encodeURIComponent(acceptanceToken)}`
        : null;

    const cascade = await dispatchTwoHourCascade({
        requestId,
        primaryProviderId: data.providerId,
        primaryProviderName: data.providerName,
        category: data.category,
        province: data.city ?? data.eventLocation,
        eventDate: data.eventDate,
        eventLocation: data.eventLocation,
        guests: data.guests,
        totalCents,
        depositPct: resolvedDepositPct,
        depositCents,
        clientName: data.clientName,
        clientPhone: data.clientPhone,
        baseUrl,
    });

    await recordBookingRequest({
        id: requestId,
        requestId,
        providerId: data.providerId,
        providerName: data.providerName,
        category: data.category,
        eventDate: data.eventDate,
        eventLocation: data.eventLocation,
        guests: data.guests,
        budgetEur: data.budgetEur,
        depositPct: resolvedDepositPct,
        depositCents,
        depositEur,
        clientName: data.clientName,
        clientPhone: data.clientPhone,
        notes: data.notes,
        startTime: data.startTime,
        durationHours: data.durationHours,
        eventType: data.eventType,
        venueAddress: data.venueAddress,
        city: data.city,
        status: 'PENDIENTE_PROVEEDOR',
        createdAt,
        expiresAt,
        excludeProviderIds: [data.providerId],
        cascade,
        oneClickPayUrl: cascade.oneClickPayUrl,
    });

    // Despacho no bloqueante adicional a n8n (call-center-intake) con los metadatos de solicitud.
    fireAndForgetN8n('call-center-intake', {
        kind: 'request_to_book',
        requestId,
        providerId: data.providerId,
        providerName: data.providerName,
        category: data.category,
        eventDate: data.eventDate,
        eventLocation: data.eventLocation,
        guests: data.guests,
        childrenCount: data.childrenCount,
        menuName: data.menuName ?? null,
        dietaryTags: data.dietaryTags,
        budgetEur: data.budgetEur,
        depositPct: resolvedDepositPct,
        depositCents,
        depositEur,
        clientName: data.clientName,
        clientPhone: data.clientPhone,
        notes: data.notes ?? null,
        startTime: data.startTime ?? null,
        durationHours: data.durationHours ?? null,
        eventType: data.eventType ?? null,
        venueAddress: data.venueAddress ?? null,
        city: data.city ?? null,
        acceptWindowHours: ACCEPT_WINDOW_HOURS,
        acceptUrl,
        oneClickPayUrl: cascade.oneClickPayUrl,
        cascade,
    });

    const response: BookingRequestResponse = {
        requestId,
        status: 'PENDING_PROVIDER',
        acceptWindowHours: ACCEPT_WINDOW_HOURS,
        depositPct: resolvedDepositPct,
        depositCents,
        depositEur,
        acceptUrl,
        oneClickPayUrl: cascade.oneClickPayUrl,
        cascade,
        message: CASCADE_GUARANTEE_PROMISE,
    };

    return NextResponse.json(response, { status: 202 });
    } catch (error: unknown) {
        const errObj = error as { code?: string } | null;
        if (errObj?.code === 'P2002') {
            return NextResponse.json(
                { ok: false, errorCode: 'RESERVATION_CONFLICT', error: 'Ya existe una solicitud activa para esa fecha y proveedor.' },
                { status: 409 }
            );
        }
        console.error('[booking/request][POST] Error:', error instanceof Error ? error.message : 'UNKNOWN');
        return NextResponse.json(
            { ok: false, errorCode: 'BOOKING_REQUEST_INTERNAL_ERROR', error: 'Error interno registrando solicitud de reserva.' },
            { status: 500 }
        );
    }
}
