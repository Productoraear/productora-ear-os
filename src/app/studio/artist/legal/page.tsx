/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · LEGAL Y CONTRATOS (W53_T22) · Server Component, skeletons
 * ════════════════════════════════════════════════════════════════════════════
 * Gestor de estados de firma sobre las filas REALES de `Contract` (INV-20):
 *
 *   1. ESTADO HONESTO (AF-1): `probed` / `source` / `mode` / `checkedAt`. La
 *      sonda de BD falla → `source:"unavailable"`, jamás verde por defecto.
 *   2. WORKFLOW DE FIRMA: la transición de estado se valida en servidor contra
 *      la máquina de estados canónica (`contracts.ts`) y se persiste con
 *      `updateContractStatusAction` (SEC-1 default-deny + owner check).
 *   3. CLASES DISCOGRÁFICO / EDITORIAL: derivadas de forma determinista del
 *      título (`classifyContractKind`); es información informática observable,
 *      no una opinión legal (JUR-1).
 *   4. VERIFICABILIDAD: cada contrato expone su sello SHA-256 si el documento
 *      está persistido; sin documento se declara ausente, no se simula firma.
 *   5. Cero `any`, fondo #030305, un acento (#ecb613), cero emojis (INV-21).
 * ════════════════════════════════════════════════════════════════════════════
 */
import { Suspense } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileSignature,
  Scale,
  Stamp,
} from 'lucide-react';

import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  CONTRACT_KIND_LABELS,
  CONTRACT_KIND_TONE,
  CONTRACT_STATUS_FLOW,
  CONTRACT_STATUS_LABELS,
  CONTRACT_STATUS_TONE,
  classifyContractKind,
  isKnownContractStatus,
  isTerminalContractStatus,
  nextAllowedStatuses,
  summarizeContracts,
  type CareerContractKind,
  type CareerContractStatus,
  type ContractsSummary,
} from '@/lib/career/contracts';
import { updateContractStatusAction } from './actions';
import {
  Card,
  CareerSkeleton,
  EmptyInline,
  KpiHint,
  KpiLabel,
  KpiValue,
  SectionCard,
  StatusBadge,
  formatCents,
  formatDateOnly,
  type SourceState,
} from '../components/CareerPage';

export const dynamic = 'force-dynamic';

/** Fila de contrato lista para la vista (select quirúrgico, INV-20). */
interface ContractRowView {
  readonly id: string;
  readonly title: string;
  readonly counterparty: string | null;
  readonly status: string;
  readonly kind: CareerContractKind;
  readonly amountCents: number;
  readonly signedAt: string | null;
  readonly expiresAt: string | null;
  readonly documentSha256: string | null;
  readonly notes: string | null;
}

interface LegalPayload {
  readonly probed: boolean;
  readonly source: SourceState;
  readonly mode: 'REAL' | 'SIMULADO';
  readonly checkedAt: string;
  readonly rows: readonly ContractRowView[];
  readonly summary: ContractsSummary;
}

async function buildPayload(artistId: string): Promise<LegalPayload> {
  const now = new Date();
  let probed = true;
  let rows: ContractRowView[] = [];
  try {
    const found = await prisma.contract.findMany({
      where: { artistId },
      select: {
        id: true,
        title: true,
        counterparty: true,
        status: true,
        amountCents: true,
        signedAt: true,
        expiresAt: true,
        documentSha256: true,
        notes: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    rows = found.map((row) => ({
      id: row.id,
      title: row.title,
      counterparty: row.counterparty,
      status: row.status,
      kind: classifyContractKind(row.title),
      amountCents: row.amountCents,
      signedAt: row.signedAt === null ? null : row.signedAt.toISOString(),
      expiresAt: row.expiresAt === null ? null : row.expiresAt.toISOString(),
      documentSha256: row.documentSha256,
      notes: row.notes,
    }));
  } catch {
    probed = false;
  }
  const source: SourceState = probed ? (rows.length > 0 ? 'live' : 'demo') : 'unavailable';
  return {
    probed,
    source,
    mode: source === 'live' ? 'REAL' : 'SIMULADO',
    checkedAt: now.toISOString(),
    rows,
    summary: summarizeContracts(rows),
  };
}

/** Feedback de una acción (query params error/notice, patrón del panel). */
interface PageMeta {
  readonly error?: string;
  readonly notice?: string;
}

async function LegalSection({ meta }: { meta: PageMeta }) {
  const artistId = resolveOwnerArtistId();

  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">Legal y Contratos</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          CAREER_OWNER_ARTIST_ID no está configurada: sin identidad de artista no
          se declara ningún contrato. No se simula cartera contractual
          (source=unavailable).
        </p>
      </div>
    );
  }

  const payload = await buildPayload(artistId);
  const disabled = !payload.probed;

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black uppercase italic tracking-tighter">
            Legal y Contratos
          </h1>
          <p className="mt-1 text-xs text-white/40">
            Gestor de estados de firma · {payload.checkedAt.slice(0, 16).replace('T', ' ')} UTC
          </p>
        </div>
        <StatusBadge source={payload.source} />
      </header>

      {meta.error !== undefined && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-xs leading-relaxed text-red-400">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            No se pudo completar la operación (código{' '}
            <span className="font-mono">{meta.error}</span>): revisa la transición de
            estado y reinténtalo. No se declara un éxito (AF-1).
          </span>
        </div>
      )}

      {payload.source === 'demo' && (
        <div className="rounded-2xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-4 text-xs leading-relaxed text-[#ecb613]">
          Sin contratos declarados: el gestor de firma no fabrica filas (source=demo).
        </div>
      )}

      {/* KPIs de la cartera contractual real. */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card icon={<Scale size={18} />}>
          <KpiLabel>Contratos</KpiLabel>
          <KpiValue>{disabled ? '—' : String(payload.summary.total)}</KpiValue>
          <KpiHint>filas reales de Contract</KpiHint>
        </Card>
        <Card icon={<Stamp size={18} />}>
          <KpiLabel>Firmados</KpiLabel>
          <KpiValue>{disabled ? '—' : String(payload.summary.signedCount)}</KpiValue>
          <KpiHint>con firma sellada o en vigor</KpiHint>
        </Card>
        <Card icon={<FileSignature size={18} />}>
          <KpiLabel>Pendientes de firma</KpiLabel>
          <KpiValue>{disabled ? '—' : String(payload.summary.pendingSignatureCount)}</KpiValue>
          <KpiHint>borrador o enviado sin firmar</KpiHint>
        </Card>
        <Card icon={<CheckCircle2 size={18} />}>
          <KpiLabel>Cartera firmada</KpiLabel>
          <KpiValue>{disabled ? '—' : formatCents(payload.summary.signedAmountCents)}</KpiValue>
          <KpiHint>de {formatCents(payload.summary.totalAmountCents)} declarados</KpiHint>
        </Card>
      </div>

      {/* Workflow de estados de firma (máquina canónica visible). */}
      <SectionCard
        icon={<ArrowRight size={16} />}
        title="Workflow de estados de firma"
        footer="Transiciones permitidas por la máquina canónica: DRAFT → SENT → SIGNED → ACTIVE → CLOSED. CANCELLED solo desde DRAFT/SENT (cancelar un contrato firmado exige proceso legal, JUR-1)."
      >
        <div className="flex flex-wrap items-center gap-2">
          {CONTRACT_STATUS_FLOW.map((status, index) => (
            <div key={status} className="flex items-center gap-2">
              {index > 0 && <ArrowRight size={12} className="text-white/25" aria-hidden="true" />}
              <span
                className={`rounded-full border px-3 py-1.5 font-mono text-[10px] font-black uppercase tracking-widest ${CONTRACT_STATUS_TONE[status]}`}
              >
                {CONTRACT_STATUS_LABELS[status]}
                <span className="ml-2 text-white/50">{payload.summary.counts[status]}</span>
              </span>
            </div>
          ))}
          <span
            className={`ml-2 rounded-full border px-3 py-1.5 font-mono text-[10px] font-black uppercase tracking-widest ${CONTRACT_STATUS_TONE.CANCELLED}`}
          >
            {CONTRACT_STATUS_LABELS.CANCELLED}{' '}
            <span className="text-white/50">{payload.summary.counts.CANCELLED}</span>
          </span>
        </div>
        {payload.summary.unknownStatuses > 0 && (
          <p className="mt-3 text-[10px] leading-relaxed text-amber-400/80">
            {payload.summary.unknownStatuses} fila(s) con un estado fuera del enum: se
            cuentan aparte, no se reasignan (AF-5).
          </p>
        )}
      </SectionCard>

      {/* Cartera real de contratos con gestor de firma. */}
      <SectionCard
        icon={<Scale size={16} />}
        title={`Contratos declarados (${payload.rows.length})`}
        footer="La clase (discográfico / editorial / actuación) se deriva del título de forma determinista: clasificación informática, no opinión legal. El sello SHA-256 solo aparece si el documento está persistido."
      >
        {!payload.probed ? (
          <EmptyInline message="La sonda de base de datos falló: no se declara la cartera." />
        ) : payload.rows.length === 0 ? (
          <EmptyInline message="Sin contratos declarados para este artista." />
        ) : (
          <div className="space-y-4">
            {payload.rows.map((row) => (
              <article key={row.id} className="rounded-2xl border border-white/5 bg-white/[0.02] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="truncate text-sm font-black uppercase tracking-tight">
                        {row.title}
                      </h4>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[8px] font-black uppercase tracking-widest ${CONTRACT_KIND_TONE[row.kind]}`}
                      >
                        {CONTRACT_KIND_LABELS[row.kind]}
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] text-white/40">
                      {row.counterparty ?? 'Contraparte sin declarar'}
                      {' · '}
                      {formatCents(row.amountCents)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-1 font-mono text-[9px] font-black uppercase tracking-widest ${
                      isKnownContractStatus(row.status)
                        ? CONTRACT_STATUS_TONE[row.status as CareerContractStatus]
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                    }`}
                  >
                    {isKnownContractStatus(row.status)
                      ? CONTRACT_STATUS_LABELS[row.status as CareerContractStatus]
                      : row.status}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[10px] text-white/40">
                  <span>
                    Firma: {row.signedAt === null ? 'sin sellar' : formatDateOnly(row.signedAt)}
                  </span>
                  <span>
                    Vence: {row.expiresAt === null ? 'sin plazo' : formatDateOnly(row.expiresAt)}
                  </span>
                  <span>
                    Documento:{' '}
                    {row.documentSha256 === null ? (
                      'no persistido'
                    ) : (
                      <span className="font-mono text-[#ecb613]/80">
                        sha256:{row.documentSha256.slice(0, 12)}
                      </span>
                    )}
                  </span>
                </div>

                {row.notes !== null && row.notes.trim().length > 0 && (
                  <p className="mt-2 text-[10px] leading-relaxed text-white/35">{row.notes}</p>
                )}

                {isKnownContractStatus(row.status) &&
                  !isTerminalContractStatus(row.status as CareerContractStatus) &&
                  nextAllowedStatuses(row.status as CareerContractStatus).length > 0 && (
                    <form
                      action={updateContractStatusAction}
                      className="mt-3 flex flex-wrap items-center gap-2"
                    >
                      <input type="hidden" name="id" value={row.id} />
                      <input type="hidden" name="currentStatus" value={row.status} />
                      <select
                        name="nextStatus"
                        aria-label={`Próximo estado de ${row.title}`}
                        className="w-auto rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[10px] font-bold text-white/80 outline-none focus:border-[#ecb613]/50"
                      >
                        {nextAllowedStatuses(row.status as CareerContractStatus).map((next) => (
                          <option key={next} value={next} className="bg-[#0a0a0f]">
                            {CONTRACT_STATUS_LABELS[next]}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#ecb613] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#030305] transition hover:bg-[#f5c933]"
                      >
                        <ArrowRight size={11} aria-hidden="true" />
                        Registrar avance
                      </button>
                    </form>
                  )}

              </article>
            ))}
          </div>
        )}
      </SectionCard>

    </div>
  );
}

// ── Página con skeleton (geometría fija, INV-18) ───────────────────────────

export default async function LegalPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const read = (key: string): string | undefined => {
    const value = sp[key];
    return typeof value === 'string' && value !== '' ? value : undefined;
  };
  const meta: PageMeta = { error: read('error'), notice: read('notice') };

  return (
    <Suspense fallback={<CareerSkeleton />}>
      <LegalSection meta={meta} />
    </Suspense>
  );
}


