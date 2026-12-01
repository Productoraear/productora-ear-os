/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · DEPARTAMENTO AUDIENCIA / FANS: DEMOGRAFÍA, BASE Y SEGMENTACIÓN
 * ════════════════════════════════════════════════════════════════════════════
 * Server Component con skeletons (Suspense streaming, geometría fija).
 *
 * Contrato:
 *   1. DATOS REALES: la base de fans lee de `FanContact` (select quirúrgico,
 *      INV-20) y los KPIs de `MetricSnapshot` (followers / tickets_sold en la
 *      ventana de 30 días). 0 filas NO fabrica audiencia: badge DEMO visible.
 *   2. ESTADO HONESTO (AF-1): `probed` / `source` / `mode` / `checkedAt`. La
 *      sonda de BD falla → `source: "unavailable"`, jamás un verde por defecto.
 *   3. RGPD (Ley 3/2018): el único segmento accionable es el de filas con
 *      consentimiento `granted`; `unknown` y `revoked` se declaran fuera de
 *      cualquier acción de contacto. Ninguna tabla de edad/género inventada.
 *   4. CERO INVENTIVA: país y ciudad proceden de las columnas reales. Los
 *      campos que el modelo no captura se declaran ausentes, no se estiman.
 *   5. Cero `any`, fondo #030305, un acento (#ecb613), cero emojis (INV-21).
 * ════════════════════════════════════════════════════════════════════════════
 */
import type { ReactNode } from 'react';
import { Suspense } from 'react';
import { CalendarClock, Globe2, Mail, MapPin, ShieldCheck, Tags, Users } from 'lucide-react';

import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  type FanConsent,
  type FanContactRow,
  safeTags,
  demographicsOf,
  segmentFans,
  countryLabel,
} from '@/lib/career/fans';

export const dynamic = 'force-dynamic';

const WINDOW_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const CONSENT_LABELS: Readonly<Record<FanConsent, string>> = {
  unknown: 'Sin validar',
  granted: 'Consentido',
  revoked: 'Revocado',
};

const SOURCE_LABELS: Readonly<Record<string, string>> = {
  whatsapp: 'WhatsApp',
  web: 'Web',
  gig: 'Directo',
  csv: 'CSV',
  manual: 'Manual',
};

const CONSENT_TONE: Readonly<Record<FanConsent, string>> = {
  granted: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
  revoked: 'border-red-500/20 bg-red-500/10 text-red-400',
  unknown: 'border-white/10 bg-white/5 text-white/50',
};

function consentLabel(consent: FanConsent): string {
  return CONSENT_LABELS[consent];
}

function sourceLabel(source: string): string {
  const normalized = source.trim().toLowerCase();
  return SOURCE_LABELS[normalized] ?? source;
}

function formatDateOnly(iso: string): string {
  const date = new Date(iso);
  return `${date.getDate().toString().padStart(2, '0')}/${(date.getMonth() + 1)
    .toString()
    .padStart(2, '0')}/${date.getFullYear()}`;
}

function formatCount(value: number): string {
  return Math.trunc(value).toLocaleString('es-ES');
}

function formatRelativeDay(iso: string): string {
  const date = new Date(iso);
  return (
    formatDateOnly(iso) +
    ` ${date.getHours().toString().padStart(2, '0')}:${date
      .getMinutes()
      .toString()
      .padStart(2, '0')}`
  );
}

type FansSource = 'live' | 'demo' | 'unavailable';

interface FansPayload {
  readonly probed: boolean;
  readonly source: FansSource;
  readonly mode: 'REAL' | 'SIMULADO';
  readonly checkedAt: string;
  readonly artistId: string;
  readonly totalContacts: number;
  readonly grantedContacts: number;
  readonly followers30d: number | null;
  readonly ticketsSold30d: number | null;
  readonly contacts: readonly FanContactRowWithId[];
}

/** Fila de contacto con su id (espejo del select quirúrgico del FanContact). */
interface FanContactRowWithId extends FanContactRow {
  readonly id: string;
}

async function buildFansPayload(artistId: string): Promise<FansPayload> {
  const now = new Date();
  const startDate = new Date(now.getTime() - WINDOW_DAYS * DAY_MS);

  let probed = true;
  let contacts: FanContactRowWithId[] = [];
  let totalContacts = 0;
  let grantedContacts = 0;
  let followersAgg: { _sum: { value: number | null } } | null = null;
  let ticketsAgg: { _sum: { value: number | null } } | null = null;

  try {
    const rows = await prisma.fanContact.findMany({
      where: { artistId },
      select: {
        id: true,
        displayName: true,
        email: true,
        country: true,
        city: true,
        consent: true,
        source: true,
        tags: true,
        lastSeenAt: true,
        createdAt: true,
      },
      orderBy: { lastSeenAt: 'desc' },
      take: 500,
    });
    contacts = rows.map((row) => ({
      id: row.id,
      displayName: row.displayName,
      email: row.email,
      country: row.country,
      city: row.city,
      consent: row.consent,
      source: row.source,
      tags: row.tags,
      lastSeenAt: row.lastSeenAt,
      createdAt: row.createdAt,
    }));

    const [consentGroups, followersResult, ticketsResult] = await Promise.all([
      prisma.fanContact.groupBy({
        by: ['consent'],
        where: { artistId },
        _count: { _all: true },
      }),
      prisma.metricSnapshot.aggregate({
        where: { artistId, metric: 'followers', capturedAt: { gte: startDate } },
        _sum: { value: true },
      }),
      prisma.metricSnapshot.aggregate({
        where: { artistId, metric: 'tickets_sold', capturedAt: { gte: startDate } },
        _sum: { value: true },
      }),
    ]);

    const granted = consentGroups.find((group) => group.consent === 'granted');
    totalContacts = consentGroups.reduce((sum, group) => sum + group._count._all, 0);
    grantedContacts = granted?._count._all ?? 0;
    followersAgg = followersResult;
    ticketsAgg = ticketsResult;
  } catch {
    probed = false;
  }

  const source: FansSource = probed
    ? contacts.length + totalContacts > 0
      ? 'live'
      : 'demo'
    : 'unavailable';

  return {
    probed,
    source,
    mode: source === 'live' ? 'REAL' : 'SIMULADO',
    checkedAt: now.toISOString(),
    artistId,
    totalContacts,
    grantedContacts,
    followers30d: followersAgg?._sum.value ?? null,
    ticketsSold30d: ticketsAgg?._sum.value ?? null,
    contacts,
  };
}
// ── Vista principal ─────────────────────────────────────────────────────────

async function FansSection() {
  const artistId = resolveOwnerArtistId();

  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">
          Audiencia y Fans
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          CAREER_OWNER_ARTIST_ID no está configurada: sin identidad de artista
          no se declara ninguna base de fans. No se simula audiencia
          (source=unavailable).
        </p>
      </div>
    );
  }

  const payload = await buildFansPayload(artistId);
  const disabled = !payload.probed;
  const demographics = demographicsOf(payload.contacts);
  const segments = segmentFans(payload.contacts);
  const followersTotal = payload.followers30d ?? 0;

  return (
    <div className="space-y-8">
      {/* Cabecera con estado honesto (AF-1). */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black uppercase italic tracking-tighter">
            Audiencia y Fans
          </h1>
          <p className="mt-1 text-xs text-white/40">
            Base de seguidores y compradores ·{' '}
            {payload.checkedAt.slice(0, 16).replace('T', ' ')} UTC
          </p>
        </div>
        <StatusBadge source={payload.source} />
      </div>

      {payload.source === 'demo' && (
        <div className="rounded-2xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-4 text-xs leading-relaxed text-[#ecb613]">
          Sin contactos registrados ni capturas en la ventana: no se generan
          cifras de audiencia. Cuando lleguen filas reales (importación CSV,
          web o altas de directo) el desglose aparecerá aquí (source=demo).
        </div>
      )}
      {disabled && (
        <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-4 text-xs leading-relaxed text-red-400">
          La sonda de base de datos falló: no se declara ningún total de
          audiencia. Se reintenta automáticamente (source=unavailable).
        </div>
      )}

      {/* KPIs consolidados del departamento. */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card icon={<Users size={18} />}>
          <p className="text-[9px] font-black uppercase tracking-widest text-white/40">
            Contactos registrados
          </p>
          <p className="mt-2 text-2xl font-black italic tracking-tighter">
            {disabled ? '—' : formatCount(payload.totalContacts)}
          </p>
          <p className="mt-1 text-[9px] text-white/30">filas reales de FanContact</p>
        </Card>
        <Card icon={<ShieldCheck size={18} />}>
          <p className="text-[9px] font-black uppercase tracking-widest text-white/40">
            Con consentimiento
          </p>
          <p className="mt-2 text-2xl font-black italic tracking-tighter text-emerald-400">
            {disabled ? '—' : formatCount(payload.grantedContacts)}
          </p>
          <p className="mt-1 text-[9px] text-white/30">
            único segmento accionable (RGPD)
          </p>
        </Card>
        <Card icon={<Globe2 size={18} />}>
          <p className="text-[9px] font-black uppercase tracking-widest text-white/40">
            Seguidores · 30 días
          </p>
          <p className="mt-2 text-2xl font-black italic tracking-tighter">
            {disabled ? '—' : formatCount(followersTotal)}
          </p>
          <p className="mt-1 text-[9px] text-white/30">
            suma entre plataformas (metric)
          </p>
        </Card>
        <Card icon={<CalendarClock size={18} />}>
          <p className="text-[9px] font-black uppercase tracking-widest text-white/40">
            Entradas vendidas · 30 días
          </p>
          <p className="mt-2 text-2xl font-black italic tracking-tighter">
            {disabled ? '—' : formatCount(payload.ticketsSold30d ?? 0)}
          </p>
          <p className="mt-1 text-[9px] text-white/30">tickets_sold (metric)</p>
        </Card>
      </div>

      {/* Desglose demográfico REAL + segmentación básica. */}
      <div className="grid gap-8 lg:grid-cols-2">
        <SectionCard
          icon={<Globe2 size={16} />}
          title="Desglose demográfico"
          footer="Edad, género y renta no se capturan en el modelo FanContact: no se estiman."
        >
          {payload.contacts.length === 0 ? (
            <EmptyInline message="Sin contactos reales: no hay países ni ciudades que desglosar." />
          ) : (
            <div className="space-y-5">
              {demographics.countries.length === 0 ? (
                <p className="text-xs text-white/35">Ningún contacto declara país.</p>
              ) : (
                <div>
                  <p className="mb-2 text-[9px] font-black uppercase tracking-widest text-white/40">
                    Países ({demographics.withCountry})
                  </p>
                  <ul className="space-y-2">
                    {demographics.countries.slice(0, 8).map((item) => (
                      <li key={item.key} className="flex items-center gap-3">
                        <span className="w-32 truncate text-[10px] font-bold uppercase tracking-wider text-white/60">
                          {countryLabel(item.key)}
                        </span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.04]">
                          <div
                            className="h-full rounded-full bg-[#ecb613]/70"
                            style={{
                              width: `${Math.max(
                                2,
                                Math.round(
                                  (item.count / demographics.countries[0].count) * 100,
                                ),
                              )}%`,
                            }}
                          />
                        </div>
                        <span className="w-10 text-right font-mono text-[10px] text-white/40">
                          {item.count}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <p className="mb-2 text-[9px] font-black uppercase tracking-widest text-white/40">
                  Ciudades ({demographics.withCity})
                </p>
                {demographics.topCities.length === 0 ? (
                  <p className="text-xs text-white/35">Ningún contacto declara ciudad.</p>
                ) : (
                  <ul className="flex flex-wrap gap-2">
                    {demographics.topCities.map((item) => (
                      <li
                        key={item.key}
                        className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[10px] font-bold text-white/60"
                      >
                        {item.key} · {item.count}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </SectionCard>

        <SectionCard
          icon={<Tags size={16} />}
          title="Segmentación básica"
          footer="Corte RGPD: solo consentimiento granted es accionable (Ley 3/2018)."
        >
          {payload.contacts.length === 0 ? (
            <EmptyInline message="Sin contactos reales: no hay segmentos que calcular." />
          ) : (
            <div className="space-y-5">
              <div>
                <p className="mb-2 text-[9px] font-black uppercase tracking-widest text-white/40">
                  Por consentimiento
                </p>
                <ul className="space-y-2">
                  {(Object.keys(segments.byConsent) as FanConsent[]).map((consent) => (
                    <li key={consent} className="flex items-center gap-3">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[9px] font-black uppercase tracking-widest ${CONSENT_TONE[consent]}`}
                      >
                        {consentLabel(consent)}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.04]">
                        <div
                          className="h-full rounded-full bg-[#ecb613]/70"
                          style={{
                            width: `${Math.max(
                              2,
                              Math.round((segments.byConsent[consent] / segments.total) * 100),
                            )}%`,
                          }}
                        />
                      </div>
                      <span className="w-10 text-right font-mono text-[10px] text-white/40">
                        {segments.byConsent[consent]}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[10px] leading-relaxed text-white/35">
                  Accionables: {segments.segmentable} · No contactables (revocado
                  o sin validar): {segments.nonSegmentable}
                </p>
              </div>

              <div>
                <p className="mb-2 text-[9px] font-black uppercase tracking-widest text-white/40">
                  Por origen
                </p>
                <ul className="flex flex-wrap gap-2">
                  {segments.bySource.map((item) => (
                    <li
                      key={item.key}
                      className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[10px] font-bold text-white/60"
                    >
                      {sourceLabel(item.key)} · {item.count}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Base de datos de seguidores / compradores. */}
      <SectionCard
        icon={<Users size={16} />}
        title={`Base de fans (${payload.contacts.length} mostradas de ${payload.totalContacts} registradas)`}
        footer="Los datos provienen de FanContact: nada se genera sintéticamente."
      >
        {payload.contacts.length === 0 ? (
          <EmptyInline message="Base vacía y declarada: ningún contacto real en la tabla." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left">
              <thead>
                <tr className="border-b border-white/5 text-[9px] font-black uppercase tracking-widest text-white/30">
                  <th className="px-4 py-2.5">Contacto</th>
                  <th className="px-4 py-2.5">Ubicación</th>
                  <th className="px-4 py-2.5">Consentimiento</th>
                  <th className="px-4 py-2.5">Origen</th>
                  <th className="px-4 py-2.5">Última actividad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {payload.contacts.map((contact) => (
                  <tr key={contact.id} className="text-[11px]">
                    <td className="max-w-[220px] px-4 py-2.5">
                      <p className="truncate font-bold text-white/80">
                        {contact.displayName ?? 'Sin nombre'}
                      </p>
                      {contact.email !== null && (
                        <p className="flex items-center gap-1 truncate font-mono text-[9px] text-white/35">
                          <Mail size={9} aria-hidden="true" />
                          {contact.email}
                        </p>
                      )}
                      {safeTags(contact.tags).length > 0 && (
                        <p className="mt-1 flex flex-wrap gap-1">
                          {safeTags(contact.tags).map((tag) => (
                            <span
                              key={tag}
                              className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider text-white/40"
                            >
                              {tag}
                            </span>
                          ))}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="flex items-center gap-1 text-white/60">
                        <MapPin size={9} className="text-white/25" aria-hidden="true" />
                        {contact.city ?? 'Sin ciudad'}
                        <span className="text-white/25">·</span>
                        {countryLabel(contact.country)}
                      </p>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[8px] font-black uppercase tracking-widest ${CONSENT_TONE[contact.consent]}`}
                      >
                        {consentLabel(contact.consent)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-white/50">
                      {sourceLabel(contact.source)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[10px] text-white/40">
                      {contact.lastSeenAt === null
                        ? 'Sin actividad'
                        : formatRelativeDay(contact.lastSeenAt.toISOString())}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
// ── Presentación ────────────────────────────────────────────────────────────

function Card({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-3xl border border-white/5 bg-white/[0.02] p-5">
      {icon !== undefined && (
        <div className="mb-4 inline-flex rounded-xl bg-white/5 p-2.5 text-[#ecb613]">
          {icon}
        </div>
      )}
      {children}
    </div>
  );
}

function SectionCard({
  icon,
  title,
  footer,
  children,
}: {
  icon: ReactNode;
  title: string;
  footer: string;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-3xl border border-white/5 bg-white/[0.02]">
      <header className="flex items-center gap-2.5 border-b border-white/5 px-5 py-4">
        <span className="text-[#ecb613]">{icon}</span>
        <h3 className="text-xs font-black uppercase tracking-wider">{title}</h3>
      </header>
      <div className="p-5">{children}</div>
      <footer className="border-t border-white/5 bg-white/[0.01] px-5 py-3 text-[9px] leading-relaxed text-white/30">
        {footer}
      </footer>
    </section>
  );
}

function EmptyInline({ message }: { message: string }) {
  return <p className="text-xs leading-relaxed text-white/35">{message}</p>;
}

/** Etiqueta de estado honesto: jamás verde por defecto (AF-5). */
function StatusBadge({ source }: { source: FansSource }) {
  if (source === 'live') {
    return (
      <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 font-mono text-[10px] font-bold text-emerald-400">
        source: live
      </span>
    );
  }
  if (source === 'demo') {
    return (
      <span className="rounded-full border border-[#ecb613]/25 bg-[#ecb613]/10 px-3 py-1 font-mono text-[10px] font-bold text-[#ecb613]">
        source: demo
      </span>
    );
  }
  return (
    <span className="rounded-full border border-red-500/20 bg-red-500/10 px-3 py-1 font-mono text-[10px] font-bold text-red-400">
      source: unavailable
    </span>
  );
}
// ── Página con skeleton (geometría fija, INV-18) ───────────────────────────

export default function FansPage() {
  return (
    <Suspense fallback={<FansSkeleton />}>
      <FansSection />
    </Suspense>
  );
}

function SkeletonBar({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-lg bg-white/[0.06] ${className}`} />;
}

function FansSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="Cargando audiencia">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBar className="h-8 w-56" />
          <SkeletonBar className="h-3 w-64" />
        </div>
        <SkeletonBar className="h-8 w-32 rounded-full" />
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="rounded-3xl border border-white/5 bg-white/[0.02] p-5">
            <SkeletonBar className="mb-4 h-10 w-10 rounded-xl" />
            <SkeletonBar className="h-3 w-28" />
            <SkeletonBar className="mt-3 h-7 w-16" />
          </div>
        ))}
      </div>
      <div className="grid gap-8 lg:grid-cols-2">
        {[0, 1].map((index) => (
          <div key={index} className="rounded-3xl border border-white/5 bg-white/[0.02] p-5">
            <SkeletonBar className="h-3 w-40" />
            <SkeletonBar className="mt-4 h-24 w-full" />
            <SkeletonBar className="mt-3 h-3 w-3/4" />
          </div>
        ))}
      </div>
      <div className="rounded-3xl border border-white/5 bg-white/[0.02] p-5">
        <SkeletonBar className="h-3 w-48" />
        <div className="mt-4 space-y-3">
          <SkeletonBar className="h-9 w-full" />
          <SkeletonBar className="h-9 w-full" />
          <SkeletonBar className="h-9 w-full" />
        </div>
      </div>
    </div>
  );
}