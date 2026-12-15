import { NextResponse } from 'next/server';
import { z } from 'zod';
import { fireAndForgetN8n } from '@/lib/services/n8n-dispatcher';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Telemetría real de pings GPS para seguimiento "Día D".
 * Fuente de verdad única: PostgreSQL 16 (`LiveTelemetryPing`).
 * Cero almacén volátil en `globalThis`.
 */

const TELEMETRY_STATUSES = [
  'EN_RUTA',
  'EN_RECINTO',
  'MONTAJE',
  'LISTO',
  'EN_VIVO',
  'FINALIZADO',
] as const;

type TelemetryStatus = (typeof TELEMETRY_STATUSES)[number];

type TelemetryPing = {
  lat: number;
  lng: number;
  accuracy: number;
  status: TelemetryStatus;
  at: string;
};

const ID_PATTERN = /^[A-Z0-9-]{4,40}$/;
const LIVE_WINDOW_MS = 120_000;
const READ_LIMIT = 200;
const RETENTION_DAYS = 30;

const TelemetryPingSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  accuracy: z.number().finite().min(0),
  status: z.enum(TELEMETRY_STATUSES),
  at: z.string().trim().min(1).optional(),
});

function isTelemetryStatus(value: unknown): value is TelemetryStatus {
  return typeof value === 'string' && (TELEMETRY_STATUSES as readonly string[]).includes(value);
}

function isLive(last: TelemetryPing | null): boolean {
  if (last === null) return false;
  const ts = new Date(last.at).getTime();
  if (!Number.isFinite(ts)) return false;
  return Date.now() - ts < LIVE_WINDOW_MS;
}

function rowToPing(row: {
  lat: number;
  lng: number;
  accuracy: number;
  status: string;
  capturedAt: Date;
}): TelemetryPing {
  return {
    lat: row.lat,
    lng: row.lng,
    accuracy: row.accuracy,
    status: isTelemetryStatus(row.status) ? row.status : 'EN_RUTA',
    at: row.capturedAt.toISOString(),
  };
}

function describeError(reason: unknown): string {
  if (reason instanceof Error) return reason.message.slice(0, 180);
  return String(reason).slice(0, 180);
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const resolvedParams = await params;
  const id = resolvedParams.id;

  if (!ID_PATTERN.test(id)) {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'invalid_id' },
      { status: 400 },
    );
  }

  const token = process.env.TELEMETRY_PROVIDER_TOKEN;
  if (!token) {
    return NextResponse.json(
      { ok: false, errorCode: 'TELEMETRY_DISABLED', error: 'telemetry_disabled' },
      { status: 503 },
    );
  }

  const providedToken = req.headers.get('x-ear-provider-token');
  if (!providedToken || providedToken !== token) {
    return NextResponse.json(
      { ok: false, errorCode: 'UNAUTHORIZED', error: 'unauthorized' },
      { status: 401 },
    );
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'invalid_body' },
      { status: 400 },
    );
  }

  const parsed = TelemetryPingSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: 'INVALID_PAYLOAD',
        error: 'invalid_payload',
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const ping: TelemetryPing = {
    lat: parsed.data.lat,
    lng: parsed.data.lng,
    accuracy: parsed.data.accuracy,
    status: parsed.data.status,
    at: parsed.data.at ?? new Date().toISOString(),
  };

  const parsedCapturedAt = new Date(ping.at);
  const capturedAt = Number.isFinite(parsedCapturedAt.getTime()) ? parsedCapturedAt : new Date();

  let hadEnRuta = false;
  try {
    const previous = await prisma.liveTelemetryPing.findFirst({
      where: { missionId: id, status: 'EN_RUTA' },
      select: { id: true },
    });
    hadEnRuta = previous !== null;
  } catch (reason) {
    console.error(`[telemetry] Pre-lectura fallida para ${id}: ${describeError(reason)}`);
  }

  try {
    const [, total] = await prisma.$transaction([
      prisma.liveTelemetryPing.create({
        data: {
          missionId: id,
          lat: ping.lat,
          lng: ping.lng,
          accuracy: ping.accuracy,
          status: ping.status,
          source: 'live',
          capturedAt,
        },
        select: { id: true },
      }),
      prisma.liveTelemetryPing.count({ where: { missionId: id } }),
    ]);

    if (ping.status === 'FINALIZADO' || (ping.status === 'EN_RUTA' && !hadEnRuta)) {
      fireAndForgetN8n('call-center-intake', { kind: 'telemetry', id, status: ping.status });
    }

    void prisma.liveTelemetryPing
      .deleteMany({
        where: {
          capturedAt: { lt: new Date(Date.now() - RETENTION_DAYS * 86_400_000) },
        },
      })
      .catch(() => undefined);

    return NextResponse.json(
      {
        id,
        ok: true,
        count: total,
        status: ping.status,
        persisted: true,
        probed: true,
        source: 'live',
        mode: 'REAL',
        checkedAt: new Date().toISOString(),
      },
      { status: 202 },
    );
  } catch (reason) {
    console.error(`[telemetry] Persistencia fallida para ${id}: ${describeError(reason)}`);
    return NextResponse.json(
      {
        id,
        ok: false,
        errorCode: 'TELEMETRY_STORAGE_UNAVAILABLE',
        error: 'PostgreSQL no confirmó la escritura de telemetría.',
        persisted: false,
        probed: true,
        source: 'live',
        mode: 'REAL',
        checkedAt: new Date().toISOString(),
      },
      { status: 503 },
    );
  }
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const resolvedParams = await params;
  const id = resolvedParams.id;

  if (!ID_PATTERN.test(id)) {
    return NextResponse.json(
      { ok: false, errorCode: 'INVALID_PAYLOAD', error: 'invalid_id' },
      { status: 400 },
    );
  }

  const checkedAt = new Date().toISOString();

  try {
    const [rows, count] = await prisma.$transaction([
      prisma.liveTelemetryPing.findMany({
        where: { missionId: id },
        orderBy: { capturedAt: 'desc' },
        take: READ_LIMIT,
        select: { lat: true, lng: true, accuracy: true, status: true, capturedAt: true },
      }),
      prisma.liveTelemetryPing.count({ where: { missionId: id } }),
    ]);

    const firstRow = rows.at(0);
    const last: TelemetryPing | null = firstRow === undefined ? null : rowToPing(firstRow);

    return NextResponse.json({
      ok: true,
      id,
      last,
      count,
      live: isLive(last),
      persisted: true,
      probed: true,
      source: 'live',
      mode: 'REAL',
      checkedAt,
    });
  } catch (reason) {
    console.error(`[telemetry] Lectura persistida fallida para ${id}: ${describeError(reason)}`);
    return NextResponse.json(
      {
        id,
        ok: false,
        errorCode: 'TELEMETRY_STORAGE_UNAVAILABLE',
        error: 'PostgreSQL no respondió al consultar la telemetría.',
        persisted: false,
        probed: true,
        source: 'live',
        mode: 'REAL',
        checkedAt,
      },
      { status: 503 },
    );
  }
}
