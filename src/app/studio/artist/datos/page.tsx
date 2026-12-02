/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · DATOS Y RGPD · DATA TAKEOUT (W53_T27)
 * ════════════════════════════════════════════════════════════════════════════
 * Server Component: generador y descargador de paquetes de datos del artista
 * (catálogo, métricas, fans y contratos) en CSV y JSON vía el endpoint seguro
 * `/api/career/export` (streaming con límites por sección).
 *
 *   1. ESTADO HONESTO (AF-1): los contadores son conteos REALES de la BD
 *      (`count` quirúrgico por artista, INV-20). Fallo de sonda → no se
 *      declara ningún total (source=unavailable).
 *   2. PORTABILIDAD RGPD (Art. 20): el paquete incluye los datos personales
 *      de la base de fans porque el artista es su controlador; el fichero es
 *      la única salida (INV-14: cero volcado a logs/URLs).
 *   3. DESCARGA SEGURA: los enlaces apuntan al endpoint con identity en
 *      servidor (SEC-1/SEC-3); el navegador descarga un attachment.
 *   4. Cero `any`, fondo #030305, un acento (#ecb613), cero emojis (INV-21).
 * ════════════════════════════════════════════════════════════════════════════
 */
import { Suspense } from 'react';
import { AlertTriangle, Database, Download, FileJson, FileSpreadsheet } from 'lucide-react';

import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import { SCOPE_LABELS, type ExportFormat, type ExportScope } from '@/lib/career/export';
import {
  Card,
  CareerSkeleton,
  EmptyInline,
  KpiHint,
  KpiLabel,
  KpiValue,
  SectionCard,
  StatusBadge,
  type SourceState,
} from '../components/CareerPage';

export const dynamic = 'force-dynamic';

const EXPORT_ENDPOINT = '/api/career/export';

interface DataCounts {
  readonly releases: number;
  readonly tracks: number;
  readonly metrics: number;
  readonly fans: number;
  readonly contracts: number;
}

interface DatosPayload {
  readonly probed: boolean;
  readonly source: SourceState;
  readonly mode: 'REAL' | 'SIMULADO';
  readonly checkedAt: string;
  readonly counts: DataCounts;
}

async function buildPayload(artistId: string): Promise<DatosPayload> {
  const now = new Date();
  let probed = true;
  let counts: DataCounts = { releases: 0, tracks: 0, metrics: 0, fans: 0, contracts: 0 };
  try {
    const [releases, tracks, metrics, fans, contracts] = await Promise.all([
      prisma.release.count({ where: { artistId } }),
      prisma.track.count({ where: { release: { artistId } } }),
      prisma.metricSnapshot.count({ where: { artistId } }),
      prisma.fanContact.count({ where: { artistId } }),
      prisma.contract.count({ where: { artistId } }),
    ]);
    counts = { releases, tracks, metrics, fans, contracts };
  } catch {
    probed = false;
  }
  const source: SourceState = probed ? 'live' : 'unavailable';
  return {
    probed,
    source,
    mode: source === 'live' ? 'REAL' : 'SIMULADO',
    checkedAt: now.toISOString(),
    counts,
  };
}

/** Filas de catálogo = releases × tracks (el export aplana por track). */
function catalogRows(counts: DataCounts): number {
  return counts.tracks;
}

/** Descarga con formato y alcance concretos (attachment del endpoint). */
function downloadUrl(scope: ExportScope, format: ExportFormat): string {
  return `${EXPORT_ENDPOINT}?format=${format}&scope=${scope}`;
}

function FormatButton({
  scope,
  format,
  label,
  icon,
}: {
  scope: ExportScope;
  format: ExportFormat;
  label: string;
  icon: 'csv' | 'json';
}) {
  const Icon = icon === 'csv' ? FileSpreadsheet : FileJson;
  return (
    <a
      href={downloadUrl(scope, format)}
      download
      className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-[9px] font-black uppercase tracking-wider text-white/60 transition hover:bg-[#ecb613]/15 hover:text-[#ecb613]"
    >
      <Icon size={11} aria-hidden="true" />
      {label}
    </a>
  );
}

async function DatosSection() {
  const artistId = resolveOwnerArtistId();
  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">Datos y RGPD</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          CAREER_OWNER_ARTIST_ID no está configurada: no se genera ningún paquete
          (source=unavailable).
        </p>
      </div>
    );
  }

  const payload = await buildPayload(artistId);
  const disabled = !payload.probed || payload.source === 'unavailable';

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black uppercase italic tracking-tighter">
            Datos y RGPD
          </h1>
          <p className="mt-1 text-xs text-white/40">
            Data takeout del artista · {payload.checkedAt.slice(0, 16).replace('T', ' ')} UTC
          </p>
        </div>
        <StatusBadge source={payload.source} />
      </header>

      {payload.source === 'unavailable' && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-xs leading-relaxed text-red-400">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            La sonda de base de datos falló: no se declaran contadores ni paquetes
            (source=unavailable). Se reintenta automáticamente.
          </span>
        </div>
      )}

      {/* Resumen de volúmenes por sección (conteos reales, INV-20). */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <Card icon={<Database size={18} />}>
          <KpiValue>{disabled ? '—' : String(payload.counts.releases)}</KpiValue>
          <KpiLabel>Releases</KpiLabel>
          <KpiHint>tabla Release</KpiHint>
        </Card>
        <Card icon={<Database size={18} />}>
          <KpiValue>{disabled ? '—' : String(payload.counts.tracks)}</KpiValue>
          <KpiLabel>Tracks</KpiLabel>
          <KpiHint>tabla Track</KpiHint>
        </Card>
        <Card icon={<Database size={18} />}>
          <KpiValue>{disabled ? '—' : String(payload.counts.metrics)}</KpiValue>
          <KpiLabel>Métricas</KpiLabel>
          <KpiHint>tabla MetricSnapshot</KpiHint>
        </Card>
        <Card icon={<Database size={18} />}>
          <KpiValue>{disabled ? '—' : String(payload.counts.fans)}</KpiValue>
          <KpiLabel>Fans</KpiLabel>
          <KpiHint>tabla FanContact</KpiHint>
        </Card>
        <Card icon={<Database size={18} />}>
          <KpiValue>{disabled ? '—' : String(payload.counts.contracts)}</KpiValue>
          <KpiLabel>Contratos</KpiLabel>
          <KpiHint>tabla Contract</KpiHint>
        </Card>
      </div>

      {/* Paquete completo (RGPD Art. 20): todo en un solo fichero. */}
      <SectionCard
        icon={<Download size={16} />}
        title="Paquete completo"
        footer="Catálogo + métricas + fans + contratos en un único fichero (scope=all). Streaming seguro con límites por sección."
      >
        {disabled ? (
          <EmptyInline message="La sonda de base de datos falló: no se genera el paquete." />
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black uppercase tracking-tight">Todo el historial</p>
              <p className="text-[10px] text-white/35">
                {payload.counts.releases} releases · {payload.counts.tracks} tracks ·{' '}
                {payload.counts.metrics} métricas · {payload.counts.fans} fans ·{' '}
                {payload.counts.contracts} contratos
              </p>
            </div>
            <div className="flex items-center gap-2">
              <FormatButton scope="all" format="csv" label="CSV" icon="csv" />
              <FormatButton scope="all" format="json" label="JSON" icon="json" />
            </div>
          </div>
        )}
      </SectionCard>

      {/* Paquetes por sección (catálogo, métricas, fans, contratos). */}
      <SectionCard
        icon={<FileSpreadsheet size={16} />}
        title="Paquetes por sección"
        footer="Cada descarga es un attachment del endpoint seguro /api/career/export con identidad resuelta en servidor (SEC-3)."
      >
        {disabled ? (
          <EmptyInline message="La sonda de base de datos falló: no se generan paquetes." />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            <ScopePackageCard
              scope="catalog"
              rows={catalogRows(payload.counts)}
              detail={`${payload.counts.releases} releases · ${payload.counts.tracks} tracks`}
            />
            <ScopePackageCard
              scope="metrics"
              rows={payload.counts.metrics}
              detail="serie temporal"
            />
            <ScopePackageCard
              scope="fans"
              rows={payload.counts.fans}
              detail="datos personales del controlador"
            />
            <ScopePackageCard
              scope="contracts"
              rows={payload.counts.contracts}
              detail="importes en céntimos"
            />
          </div>
        )}
      </SectionCard>

      {/* Aviso RGPD honesto. */}
      <SectionCard
        icon={<FileJson size={16} />}
        title="Portabilidad y retención"
        footer="RGPD Art. 20 (portabilidad) y LOPDGDD: los ficheros se generan bajo demanda y no se conservan en el servidor (streaming, no almacenamiento)."
      >
        <p className="text-xs leading-relaxed text-white/45">
          El paquete de fans incluye email y teléfono porque el artista es el controlador de su
          base. Los datos personales salen únicamente en el fichero descargado: jamás se vuelcan a
          logs, URLs ni payloads de terceros (INV-14). Los importes viajan en céntimos enteros
          (INV-02) y las columnas vacías declaran dato ausente (AF-5), nunca un valor inventado.
        </p>
      </SectionCard>
    </div>
  );
}

/** Tarjeta de una sección con sus formatos de descarga. */
function ScopePackageCard({
  scope,
  rows,
  detail,
}: {
  scope: Exclude<ExportScope, 'all'>;
  rows: number;
  detail: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/5 bg-white/[0.02] p-4">
      <div className="min-w-0">
        <p className="text-xs font-black uppercase tracking-tight">{SCOPE_LABELS[scope]}</p>
        <p className="mt-1 font-mono text-[9px] text-white/30">
          {rows} fila{rows === 1 ? '' : 's'} · {detail}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <FormatButton scope={scope} format="csv" label="CSV" icon="csv" />
        <FormatButton scope={scope} format="json" label="JSON" icon="json" />
      </div>
    </div>
  );
}

// ── Página con skeleton (geometría fija, INV-18) ───────────────────────────

export default async function DatosPage() {
  return (
    <Suspense fallback={<CareerSkeleton />}>
      <DatosSection />
    </Suspense>
  );
}


