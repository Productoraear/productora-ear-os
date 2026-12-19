import { NextRequest, NextResponse } from 'next/server';

import {
  buildEntityIcalHref,
  buildMonthAvailability,
  getMonthNameEs,
  summarizeEntityCalendar,
  toIsoDateLocal,
} from '@/lib/calendar/entity-calendar-engine';
import {
  getEntityCalendar,
  releaseEntitySlot,
  reserveEntitySlot,
  sanitizeEntitySlug,
  setEntityBlockedDates,
  setEntityDateBlock,
  setEntityExternalIcal,
  syncExternalIcalToEntity,
} from '@/lib/calendar/entity-calendar-store';
import {
  parseCalendarEntityKindParam,
  resolveCalendarEntity,
} from '@/lib/calendar/entity-registry';

import { CALENDAR_LOGISTICS_BUFFER_MINUTES } from '@/lib/calendar/entity-calendar-types'; import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot'; import { Wf06BeautySlotAlertSchema } from '@/lib/automation/n8n-workflow-contracts'; export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ kind: string; slug: string }>;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SLOT = /^\d{2}:\d{2}$/;

interface CalendarRouteTarget {
  readonly kind: ReturnType<typeof parseCalendarEntityKindParam>;
  readonly slug: string;
}

async function resolveTarget(context: RouteContext): Promise<CalendarRouteTarget | null> {
  const params = await context.params;
  const kind = parseCalendarEntityKindParam(params.kind);
  const slug = sanitizeEntitySlug(params.slug);
  if (!kind || !slug) return null;
  return { kind, slug };
}

/**
 * Autorización de escritura: solo el titular de la agenda o soporte admin.
 * El calendario público es de solo lectura; bloquear fechas ajenas es sabotaje.
 */
function canMutateEntity(req: NextRequest, slug: string): boolean {
  const adminToken = process.env.EAR_ADMIN_TOKEN?.trim();
  const provided = req.headers.get('x-ear-admin-token')?.trim();
  if (adminToken && provided && adminToken === provided) return true;

  const sessionCookie = req.cookies.get('ear_vendor_session')?.value;
  if (sessionCookie) {
    try {
      const parsed = JSON.parse(sessionCookie) as { vendorSlug?: unknown };
      if (typeof parsed.vendorSlug === 'string' && parsed.vendorSlug.trim().toLowerCase() === slug) {
        return true;
      }
    } catch {
      // Cookie corrupta: se ignora y se evalúa el resto de reglas.
    }
  }

  // Entorno no productivo: se permite para pruebas locales/automatizadas.
  return process.env.NODE_ENV !== 'production' && process.env.EAR_CALENDAR_ALLOW_ANON_WRITE !== '0';
}

export async function GET(req: NextRequest, context: RouteContext) {
  const target = await resolveTarget(context);
  if (!target || !target.kind) {
    return NextResponse.json(
      { ok: false, error: 'Entidad de calendario inválida (kind/slug).' },
      { status: 400 },
    );
  }

  try {
    const entity = resolveCalendarEntity(target.kind, target.slug);
    const record = await getEntityCalendar(entity.kind, entity.slug, entity.displayName);
    try {
      await syncExternalIcalToEntity(entity.kind, entity.slug, {
        displayName: entity.displayName,
      });
    } catch {
      // Fail-open: un fallo de red del feed externo nunca rompe el calendario.
    }

    const today = new Date();
    const todayIso = toIsoDateLocal(today);
    let year = today.getFullYear();
    let monthIndex = today.getMonth();

    const monthParam = new URL(req.url).searchParams.get('month');
    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      const [rawYear, rawMonth] = monthParam.split('-');
      const parsedYear = Number(rawYear);
      const parsedMonth = Number(rawMonth) - 1;
      if (Number.isFinite(parsedYear) && parsedMonth >= 0 && parsedMonth <= 11) {
        year = parsedYear;
        monthIndex = parsedMonth;
      }
    }

    return NextResponse.json(
      {
        ok: true,
        entity: {
          kind: entity.kind,
          slug: entity.slug,
          displayName: entity.displayName,
          source: entity.source,
          category: entity.category,
        },
        summary: summarizeEntityCalendar(record, todayIso),
        month: {
          year,
          monthIndex,
          monthName: getMonthNameEs(monthIndex),
          days: buildMonthAvailability(record, year, monthIndex, todayIso),
        },
        blockedDates: record.blockedDates,
        confirmedDates: record.confirmedDates,
        reservedSlots: record.reservedSlots,
        icalUrl: buildEntityIcalHref(entity.kind, entity.slug),
        externalIcalUrl: record.externalIcalUrl,
        updatedAt: record.updatedAt,
        today: todayIso,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error: unknown) {
    console.error('[CALENDAR_GET_ERROR]', error);
    return NextResponse.json({ ok: false, error: 'Error interno del calendario.' }, { status: 500 });
  }
}

interface ParsedMutation {
  readonly action: 'block' | 'unblock' | 'replace' | 'reserve' | 'release' | 'extend_30m' | 'ical'; readonly reason?: string | null; readonly waitlistFlexible?: boolean; readonly clientPhone?: string | null;
  readonly date: string | null;
  readonly dates: readonly string[];
  readonly timeSlot: string | null;
  readonly icalUrl: string | null;
}

/** Validación estricta del cuerpo de mutación (OWASP ASVS L3). */
function parseMutation(raw: unknown): ParsedMutation | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;
  const action = typeof body.action === 'string' ? body.action : '';
  const date = typeof body.date === 'string' && ISO_DATE.test(body.date) ? body.date : null;
  const timeSlot =
    typeof body.timeSlot === 'string' && SLOT.test(body.timeSlot) ? body.timeSlot : null;
  const dates = Array.isArray(body.dates)
    ? body.dates.filter((value): value is string => typeof value === 'string' && ISO_DATE.test(value)).slice(0, 400)
    : [];
  const icalUrl = typeof body.icalUrl === 'string' ? body.icalUrl.slice(0, 500) : null; const reason = typeof body.reason === 'string' ? body.reason.slice(0, 80) : null; const waitlistFlexible = body.waitlistFlexible === true; const clientPhone = typeof body.clientPhone === 'string' ? body.clientPhone.trim().slice(0, 32) : null;

  switch (action) {
    case 'block':
    case 'unblock':
      return date ? { action, date, dates: [], timeSlot: null, icalUrl: null } : null;
    case 'replace':
      return { action, date: null, dates, timeSlot: null, icalUrl: null };
    case 'reserve':
    case 'release':
    case 'release': return date && timeSlot ? { action, date, dates: [], timeSlot, icalUrl: null, reason, waitlistFlexible, clientPhone } : null; case 'extend_30m': return date && timeSlot ? { action, date, dates: [], timeSlot, icalUrl: null, reason, waitlistFlexible, clientPhone } : null;
    case 'ical':
      return { action, date: null, dates: [], timeSlot: null, icalUrl };
    default:
      return null;
  }
}

export async function POST(req: NextRequest, context: RouteContext) {
  const target = await resolveTarget(context);
  if (!target || !target.kind) {
    return NextResponse.json(
      { ok: false, error: 'Entidad de calendario inválida (kind/slug).' },
      { status: 400 },
    );
  }

  const { kind, slug } = target;

  if (!canMutateEntity(req, slug)) {
    return NextResponse.json(
      { ok: false, error: 'No autorizado para modificar el calendario de otra entidad.' },
      { status: 403 },
    );
  }

  try {
    const rawBody: unknown = await req.json().catch(() => null);
    const payload = parseMutation(rawBody);
    if (!payload) {
      return NextResponse.json(
        { ok: false, error: 'Cuerpo de mutación inválido o fecha fuera de formato.' },
        { status: 400 },
      );
    }

    const entity = resolveCalendarEntity(kind, slug);

    if (payload.action === 'block' || payload.action === 'unblock') {
      const record = await setEntityDateBlock(
        kind,
        entity.slug,
        payload.date ?? '',
        payload.action === 'block',
        entity.displayName,
      );
      if (!record) {
        return NextResponse.json({ ok: false, error: 'Fecha inválida.' }, { status: 400 });
      }
      return NextResponse.json({
        ok: true,
        action: payload.action,
        date: payload.date,
        blockedDates: record.blockedDates,
        updatedAt: record.updatedAt,
      });
    }

    if (payload.action === 'replace') {
      const record = await setEntityBlockedDates(kind, entity.slug, payload.dates, entity.displayName);
      return NextResponse.json({
        ok: true,
        action: 'replace',
        blockedDates: record.blockedDates,
        updatedAt: record.updatedAt,
      });
    }

    if (payload.action === 'reserve' || payload.action === 'release') {
      const outcome =
        payload.action === 'reserve'
          ? await reserveEntitySlot(
              kind,
              entity.slug,
              payload.date ?? '',
              payload.timeSlot ?? '',
              entity.displayName,
            )
          : await releaseEntitySlot(kind, entity.slug, payload.date ?? '', payload.timeSlot ?? '');
      if (payload.action === 'release' && payload.reason === 'finished_early' && outcome.success) {
        const webhookUrl = (process.env.N8N_WHATSAPP_WEBHOOK_URL ?? process.env.N8N_WEBHOOK_URL)?.trim();
        if (webhookUrl) {
          const parsedAlert = Wf06BeautySlotAlertSchema.safeParse({
            workflowId: 'WF-06',
            executionId: `exec_cal_${Date.now()}`,
            emittedAt: new Date().toISOString(),
            event: 'SLOT_RELEASED_EARLY',
            entityKind: kind,
            entitySlug: entity.slug,
            date: payload.date ?? '',
            timeSlot: payload.timeSlot ?? '',
            deltaMinutes: 0,
            recipientRole: 'waitlist_next',
            recipientPhone: (payload.clientPhone && /^\+[1-9]\d{6,14}$/.test(payload.clientPhone)) ? payload.clientPhone : CENTRALITA_EAR_OS.replace(/\s+/g, ''),
            centralitaUrl: `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}`,
            requiresHuman: true,
          });
          if (parsedAlert.success) {
            try { await fetch(webhookUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(process.env.N8N_DISPATCH_SECRET ? { 'x-n8n-dispatch-secret': process.env.N8N_DISPATCH_SECRET } : {}) }, body: JSON.stringify(parsedAlert.data), signal: AbortSignal.timeout(8000) }); } catch { /* fail-open en local/red */ }
          }
        }
      }
      return NextResponse.json( { ok: outcome.success, ...outcome, waitlistFlexible: payload.waitlistFlexible ?? false, }, { status: outcome.success ? 201 : 409 }, ); } if (payload.action === 'extend_30m') { const webhookUrl = (process.env.N8N_WHATSAPP_WEBHOOK_URL ?? process.env.N8N_WEBHOOK_URL)?.trim(); if (webhookUrl) { const parsedAlert = Wf06BeautySlotAlertSchema.safeParse({ workflowId: 'WF-06', executionId: `exec_cal_${Date.now()}`, emittedAt: new Date().toISOString(), event: 'SLOT_EXTENDED_30M', entityKind: kind, entitySlug: entity.slug, date: payload.date ?? '', timeSlot: payload.timeSlot ?? '', deltaMinutes: CALENDAR_LOGISTICS_BUFFER_MINUTES, recipientRole: 'next_appointment', recipientPhone: (payload.clientPhone && /^\+[1-9]\d{6,14}$/.test(payload.clientPhone)) ? payload.clientPhone : CENTRALITA_EAR_OS.replace(/\s+/g, ''), centralitaUrl: `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}`, requiresHuman: true, }); if (parsedAlert.success) { try { await fetch(webhookUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(process.env.N8N_DISPATCH_SECRET ? { 'x-n8n-dispatch-secret': process.env.N8N_DISPATCH_SECRET } : {}) }, body: JSON.stringify(parsedAlert.data), signal: AbortSignal.timeout(8000), }); } catch { /* fail-open en local/red */ } } } return NextResponse.json({ ok: true, action: 'extend_30m', date: payload.date, timeSlot: payload.timeSlot, deltaMinutes: CALENDAR_LOGISTICS_BUFFER_MINUTES, });
    }

    const record = await setEntityExternalIcal(kind, entity.slug, payload.icalUrl, entity.displayName);
    const syncOutcome = record.externalIcalUrl
      ? await syncExternalIcalToEntity(kind, entity.slug, {
          force: true,
          displayName: entity.displayName,
        })
      : null;
    return NextResponse.json({
      ok: true,
      action: 'ical',
      externalIcalUrl: record.externalIcalUrl,
      blockedDates: record.blockedDates,
      syncedExternalDates: syncOutcome?.externalDates.length ?? 0,
      updatedAt: record.updatedAt,
    });
  } catch (error: unknown) {
    console.error('[CALENDAR_POST_ERROR]', error);
    return NextResponse.json({ ok: false, error: 'Error interno del calendario.' }, { status: 500 });
  }
}

