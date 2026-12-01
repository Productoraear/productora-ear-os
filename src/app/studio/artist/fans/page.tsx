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
import {
  CalendarClock,
  Globe2,
  Mail,
  MapPin,
  PencilLine,
  Plus,
  ShieldCheck,
  Tags,
  Trash2,
  UploadCloud,
  Users,
} from 'lucide-react';

import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  type FanConsent,
  type FanContactRow,
  demographicsOf,
  segmentFans,
  countryLabel,
} from '@/lib/career/fans';
import {
  createFanAction,
  updateFanAction,
  unsubscribeFanAction,
  deleteFanAction,
  importFansAction,
} from './actions';
import {
  listFans,
  FAN_SOURCES,
  type FanContactView,
} from '@/lib/career/fan-crud';

export const dynamic = 'force-dynamic';

const WINDOW_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE_TAKE = 50;

/** Ruta de esta vista (objetivo de filtros y de las server actions). */
const FANS_PATH = '/studio/artist/fans';

/** Clase de input canónica del panel (fondo #030305, un acento #ecb613). */
const FIELD_CLASS =
  'w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white/80 placeholder:text-white/30 outline-none focus:border-[#ecb613]/50';

/** Orígenes del departamento (SSOT de fan-crud, sin inventar plataformas). */
const SOURCE_OPTIONS: readonly string[] = FAN_SOURCES;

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

/** Filtros de la lista, derivados de `searchParams` y revalidados por Zod. */
interface FansFilter {
  readonly consent?: string;
  readonly source?: string;
  readonly city?: string;
  readonly q?: string;
  readonly page?: number;
  readonly take?: number;
}

/** Slice paginado de la base, servido por `listFans` (select quirúrgico). */
interface FanTable {
  readonly ok: boolean;
  readonly views: readonly FanContactView[];
  readonly total: number;
  readonly page: number;
  readonly take: number;
  readonly pages: number;
}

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
  readonly table: FanTable;
}

/** Fila de contacto con su id (espejo del select quirúrgico del FanContact). */
interface FanContactRowWithId extends FanContactRow {
  readonly id: string;
}

async function buildFansPayload(artistId: string, filter: FansFilter): Promise<FansPayload> {
  const now = new Date();
  const startDate = new Date(now.getTime() - WINDOW_DAYS * DAY_MS);

  let probed = true;
  let contacts: FanContactRowWithId[] = [];
  let table: FanTable = { ok: false, views: [], total: 0, page: 1, take: PAGE_TAKE, pages: 1 };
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

    const tableResult = await listFans(artistId, {
      page: filter.page ?? 1,
      take: filter.take ?? PAGE_TAKE,
      consent: filter.consent,
      source: filter.source,
      city: filter.city,
      q: filter.q,
    });
    if (tableResult.ok && tableResult.views !== undefined) {
      table = {
        ok: true,
        views: tableResult.views,
        total: tableResult.total ?? 0,
        page: tableResult.page ?? 1,
        take: tableResult.take ?? PAGE_TAKE,
        pages: tableResult.pages ?? 1,
      };
    }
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
    table,
  };
}
/** Estado de feedback de una acción (query params error/notice). */
interface PageMeta {
  readonly error?: string;
  readonly notice?: string;
}

// ── Vista principal ─────────────────────────────────────────────────────────

async function FansSection({ filter, meta }: { filter: FansFilter; meta: PageMeta }) {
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

  const payload = await buildFansPayload(artistId, filter);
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

      {meta.error !== undefined && (
        <div className="rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-xs leading-relaxed text-red-400">
          No se pudo completar la operación (código <span className="font-mono">{meta.error}</span>):
          revisa los datos y reinténtalo. El estado de la base no se declara como
          éxito (AF-1).
        </div>
      )}
      {meta.notice !== undefined && <NoticeBanner notice={meta.notice} />}

      {/* Alta manual + importación CSV con consentimiento RGPD explícito. */}
      <div className="grid gap-8 lg:grid-cols-2">
        <SectionCard
          icon={<Plus size={16} />}
          title="Nuevo contacto"
          footer="Sin opt-in RGPD marcado, el alta nace sin consentimiento (unknown): nada se contacta a ciegas."
        >
          <form action={createFanAction} className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <input name="displayName" placeholder="Nombre / alias" className={FIELD_CLASS} />
            <input name="email" type="email" placeholder="Email" className={FIELD_CLASS} />
            <input name="phone" placeholder="Teléfono" className={FIELD_CLASS} />
            <input name="city" placeholder="Ciudad" className={FIELD_CLASS} />
            <input name="country" defaultValue="ES" placeholder="País (ISO)" className={FIELD_CLASS} />
            <input name="tags" placeholder="Etiquetas (separadas por coma)" className={FIELD_CLASS} />
            <label className="col-span-2 flex items-center gap-2 text-[10px] text-white/50 md:col-span-3">
              <input
                type="checkbox"
                name="consentGranted"
                className="h-4 w-4 accent-[#ecb613]"
              />
              Tengo consentimiento RGPD explícito para enviarle información (opt-in).
            </label>
            <button
              type="submit"
              className="col-span-2 mt-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#ecb613] px-4 py-2 text-[11px] font-black uppercase tracking-wider text-[#030305] transition hover:bg-[#f5c933] md:col-span-3"
            >
              <Plus size={13} aria-hidden="true" /> Dar de alta
            </button>
          </form>
        </SectionCard>

        <SectionCard
          icon={<UploadCloud size={16} />}
          title="Importar CSV"
          footer="Columnas: nombre*, email, telefono, ciudad, pais, tags (separadas por |), opt_in. Sin columna opt_in el import nace unknown."
        >
          <form action={importFansAction} className="space-y-3">
            <textarea
              name="csv"
              rows={5}
              placeholder={'nombre,email,ciudad,pais,tags,opt_in\nAna García,ana@ejemplo.es,Madrid,ES,fiel|fan,si'}
              className={`${FIELD_CLASS} h-28 w-full resize-y`}
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#ecb613] px-4 py-2 text-[11px] font-black uppercase tracking-wider text-[#030305] transition hover:bg-[#f5c933]"
            >
              <UploadCloud size={13} aria-hidden="true" /> Importar filas
            </button>
          </form>
        </SectionCard>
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

      {/* Base de datos de seguidores / compradores (paginada y filtrable). */}
      <SectionCard
        icon={<Users size={16} />}
        title={`Base de fans (${payload.table.views.length} mostradas de ${payload.table.total} en este filtro)`}
        footer="Los datos provienen de FanContact: nada se genera sintéticamente. Dar de baja conserva la fila para auditoría RGPD; eliminar la borra definitivamente."
      >
        {!payload.table.ok ? (
          <EmptyInline message="La sonda de lista falló: no se declara la base." />
        ) : (
          <>
            <FilterBar filter={filter} />
            {payload.table.views.length === 0 ? (
              <EmptyInline message="Ningún contacto coincide con el filtro actual (base declarada)." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] text-left">
                  <thead>
                    <tr className="border-b border-white/5 text-[9px] font-black uppercase tracking-widest text-white/30">
                      <th className="px-4 py-2.5">Contacto</th>
                      <th className="px-4 py-2.5">Ubicación</th>
                      <th className="px-4 py-2.5">Consentimiento</th>
                      <th className="px-4 py-2.5">Origen</th>
                      <th className="px-4 py-2.5">Última actividad</th>
                      <th className="px-4 py-2.5">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {payload.table.views.map((contact) => (
                      <FanRow key={contact.id} contact={contact} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pagination table={payload.table} filter={filter} />
          </>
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

/** Etiqueta de campo de filtro. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[9px] font-black uppercase tracking-widest text-white/40">{label}</span>
      {children}
    </label>
  );
}

/** Banda de filtros por consentimiento / canal / ciudad / búsqueda (GET). */
function FilterBar({ filter }: { filter: FansFilter }) {
  return (
    <form action={FANS_PATH} method="get" className="mb-4 flex flex-wrap items-end gap-3">
      <Field label="Consentimiento">
        <select name="consent" defaultValue={filter.consent ?? ''} className={FIELD_CLASS}>
          <option value="">Todos</option>
          <option value="unknown">Sin validar</option>
          <option value="granted">Consentido</option>
          <option value="revoked">Revocado</option>
        </select>
      </Field>
      <Field label="Origen">
        <select name="source" defaultValue={filter.source ?? ''} className={FIELD_CLASS}>
          <option value="">Todos</option>
          {SOURCE_OPTIONS.map((source) => (
            <option key={source} value={source}>
              {sourceLabel(source)}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Ciudad">
        <input name="city" defaultValue={filter.city ?? ''} className={FIELD_CLASS} />
      </Field>
      <Field label="Búsqueda">
        <input name="q" defaultValue={filter.q ?? ''} className={FIELD_CLASS} />
      </Field>
      <button
        type="submit"
        className="rounded-lg bg-white/10 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-white/70 transition hover:bg-white/15"
      >
        Filtrar
      </button>
    </form>
  );
}

/** Enlace a una página de la lista conservando los filtros activos. */
function buildListHref(page: number, filter: FansFilter): string {
  const params = new URLSearchParams();
  if (page > 1) params.set('page', String(page));
  if (filter.consent !== undefined) params.set('consent', filter.consent);
  if (filter.source !== undefined) params.set('source', filter.source);
  if (filter.city !== undefined && filter.city !== '') params.set('city', filter.city);
  if (filter.q !== undefined && filter.q !== '') params.set('q', filter.q);
  const query = params.toString();
  return query === '' ? FANS_PATH : `${FANS_PATH}?${query}`;
}

/** Controles de paginación de la base. */
function Pagination({ table, filter }: { table: FanTable; filter: FansFilter }) {
  const prevDisabled = table.page <= 1;
  const nextDisabled = table.page >= table.pages;
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-4">
      <p className="text-[10px] text-white/35">
        {table.total} contactos · página {table.page} de {table.pages}
      </p>
      <div className="flex gap-2">
        <a
          href={buildListHref(Math.max(1, table.page - 1), filter)}
          aria-disabled={prevDisabled}
          className={`rounded-lg bg-white/10 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-white/70 transition hover:bg-white/15 ${
            prevDisabled ? 'pointer-events-none opacity-30' : ''
          }`}
        >
          Anterior
        </a>
        <a
          href={buildListHref(Math.min(table.pages, table.page + 1), filter)}
          aria-disabled={nextDisabled}
          className={`rounded-lg bg-white/10 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-white/70 transition hover:bg-white/15 ${
            nextDisabled ? 'pointer-events-none opacity-30' : ''
          }`}
        >
          Siguiente
        </a>
      </div>
    </div>
  );
}

/** Bandeja de aviso de éxito (importador u operación). */
function NoticeBanner({ notice }: { notice: string }) {
  const parts = notice.split(':');
  if (parts[0] === 'importe' && parts.length >= 4) {
    return (
      <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4 text-xs leading-relaxed text-emerald-400">
        Importación terminada: {parts[1]} altas, {parts[2]} actualizadas, {parts[3]} rechazadas.
        Las filas sin opt_in se guardaron sin consentimiento (unknown).
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4 text-xs leading-relaxed text-emerald-400">
      Operación completada correctamente.
    </div>
  );
}

// __INSERT_ROW__

/** Fila de la base con edición, baja y borrado (server actions, RGPD). */
function FanRow({ contact }: { contact: FanContactView }) {
  const revoked = contact.consent === 'revoked';
  return (
    <tr className="text-[11px]">
      <td className="max-w-[220px] px-4 py-2.5">
        <p className="truncate font-bold text-white/80">{contact.displayName ?? 'Sin nombre'}</p>
        {contact.email !== null && (
          <p className="flex items-center gap-1 truncate font-mono text-[9px] text-white/35">
            <Mail size={9} aria-hidden="true" />
            {contact.email}
          </p>
        )}
        {contact.tags.length > 0 && (
          <p className="mt-1 flex flex-wrap gap-1">
            {contact.tags.map((tag) => (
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
      <td className="px-4 py-2.5 text-white/50">{sourceLabel(contact.source)}</td>
      <td className="px-4 py-2.5 font-mono text-[10px] text-white/40">
        {contact.lastSeenAt === null ? 'Sin actividad' : formatRelativeDay(contact.lastSeenAt)}
      </td>
      <td className="px-4 py-2.5">
        <div className="flex flex-col items-start gap-2">
          <details className="w-full">
            <summary className="flex cursor-pointer items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-white/50 transition hover:text-white/80">
              <PencilLine size={11} aria-hidden="true" /> Editar
            </summary>
            <form action={updateFanAction} className="mt-2 grid grid-cols-2 gap-2">
              <input type="hidden" name="id" value={contact.id} />
              <input
                name="displayName"
                defaultValue={contact.displayName ?? ''}
                placeholder="Nombre"
                className={FIELD_CLASS}
              />
              <input
                name="email"
                defaultValue={contact.email ?? ''}
                placeholder="Email"
                className={FIELD_CLASS}
              />
              <input
                name="phone"
                defaultValue={contact.phone ?? ''}
                placeholder="Teléfono"
                className={FIELD_CLASS}
              />
              <input
                name="city"
                defaultValue={contact.city ?? ''}
                placeholder="Ciudad"
                className={FIELD_CLASS}
              />
              <input
                name="tags"
                defaultValue={contact.tags.join(', ')}
                placeholder="Etiquetas"
                className={`${FIELD_CLASS} col-span-2`}
              />
              <select
                name="consent"
                defaultValue={contact.consent}
                className={`${FIELD_CLASS} col-span-2`}
              >
                <option value="unknown">Sin validar</option>
                <option value="granted">Consentido</option>
                <option value="revoked">Revocado</option>
              </select>
              <button
                type="submit"
                className="col-span-2 rounded-lg bg-[#ecb613] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#030305] transition hover:bg-[#f5c933]"
              >
                Guardar cambios
              </button>
            </form>
          </details>
          <div className="flex items-center gap-2">
            <form action={unsubscribeFanAction}>
              <input type="hidden" name="id" value={contact.id} />
              <button
                type="submit"
                disabled={revoked}
                className="rounded-md border border-white/10 px-2 py-1 text-[9px] font-black uppercase tracking-wider text-white/60 transition hover:text-white/90 disabled:cursor-not-allowed disabled:opacity-30"
              >
                Dar de baja
              </button>
            </form>
            <form action={deleteFanAction}>
              <input type="hidden" name="id" value={contact.id} />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-md border border-red-500/20 px-2 py-1 text-[9px] font-black uppercase tracking-wider text-red-400 transition hover:bg-red-500/10"
              >
                <Trash2 size={10} aria-hidden="true" /> Eliminar
              </button>
            </form>
          </div>
        </div>
      </td>
    </tr>
  );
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

export default async function FansPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const read = (key: string): string | undefined => {
    const value = sp[key];
    return typeof value === 'string' && value !== '' ? value : undefined;
  };
  const pageRaw = read('page');
  const pageNumber = pageRaw === undefined ? undefined : Number.parseInt(pageRaw, 10);
  const normalizedPage =
    Number.isInteger(pageNumber) && (pageNumber ?? 0) >= 1 ? pageNumber : undefined;
  const filter: FansFilter = {
    consent: read('consent'),
    source: read('source'),
    city: read('city'),
    q: read('q'),
    page: normalizedPage,
    take: PAGE_TAKE,
  };
  const meta: PageMeta = { error: read('error'), notice: read('notice') };

  return (
    <Suspense fallback={<FansSkeleton />}>
      <FansSection filter={filter} meta={meta} />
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