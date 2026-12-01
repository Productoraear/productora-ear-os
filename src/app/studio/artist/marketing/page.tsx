/**
 * CAREER OS · MARKETING / CAMPAÑAS (W53_T19). Server Component, skeletons.
 * Datos reales de `Campaign` (INV-20); 0 filas = source honesto (AF-1). SmartLink
 * de tracking por campaña. Presupuesto en céntimos (INV-02). Cero `any`.
 */
import { Suspense } from 'react';
import { Megaphone, Plus, Radio, Target, TrendingUp, Wallet } from 'lucide-react';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import { prisma } from '@/lib/prisma';
import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  Card,
  CareerSkeleton,
  EmptyInline,
  FIELD_CLASS,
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

const MARKETING_PATH = '/studio/artist/marketing';

const CHANNEL_LABELS: Readonly<Record<string, string>> = {
  ORGANIC: 'Orgánico',
  EMAIL: 'Email',
  PAID_SOCIAL: 'Social de pago',
  RADIO: 'Radio',
  PRESS: 'Prensa',
  TICKETING: 'Ticketing',
};
const STATUS_LABELS: Readonly<Record<string, string>> = {
  PLANNED: 'Planificada',
  ACTIVE: 'Activa',
  PAUSED: 'Pausada',
  FINISHED: 'Finalizada',
};
const STATUS_TONE: Readonly<Record<string, string>> = {
  ACTIVE: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
  PLANNED: 'border-white/10 bg-white/5 text-white/50',
  PAUSED: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
  FINISHED: 'border-blue-500/20 bg-blue-500/10 text-blue-400',
};

interface CampaignRow {
  readonly id: string;
  readonly name: string;
  readonly channel: string;
  readonly status: string;
  readonly startsAt: string | null;
  readonly endsAt: string | null;
  readonly budgetCents: number;
  readonly spendCents: number;
  readonly resultCount: number;
}

function fieldValue(formData: FormData, name: string): string | undefined {
  const raw = formData.get(name);
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function parseCents(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

/** Alta de campaña (server action inline). Sin identidad de artista aborta (SEC-4). */
async function createCampaignAction(formData: FormData): Promise<void> {
  const artistId = resolveOwnerArtistId();
  const name = fieldValue(formData, 'name');
  const channel = fieldValue(formData, 'channel') ?? 'ORGANIC';
  const budgetCents = parseCents(fieldValue(formData, 'budgetCents'));
  if (artistId === null || name === undefined || budgetCents === null) {
    redirect(`${MARKETING_PATH}?error=PAYLOAD_INVALID`);
    return;
  }
  await prisma.campaign.create({
    data: { artistId, name, channel: channel as never, budgetCents, status: 'PLANNED' },
  });
  revalidatePath(MARKETING_PATH);
}

async function buildPayload(artistId: string): Promise<{
  probed: boolean;
  source: SourceState;
  mode: 'REAL' | 'SIMULADO';
  checkedAt: string;
  campaigns: CampaignRow[];
}> {
  const now = new Date();
  let probed = true;
  let campaigns: CampaignRow[] = [];
  try {
    const rows = await prisma.campaign.findMany({
      where: { artistId },
      select: {
        id: true,
        name: true,
        channel: true,
        status: true,
        startsAt: true,
        endsAt: true,
        budgetCents: true,
        spendCents: true,
        resultCount: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    campaigns = rows.map((row) => ({
      id: row.id,
      name: row.name,
      channel: row.channel,
      status: row.status,
      startsAt: row.startsAt === null ? null : row.startsAt.toISOString(),
      endsAt: row.endsAt === null ? null : row.endsAt.toISOString(),
      budgetCents: row.budgetCents,
      spendCents: row.spendCents,
      resultCount: row.resultCount,
    }));
  } catch {
    probed = false;
  }
  const source: SourceState = probed ? (campaigns.length > 0 ? 'live' : 'demo') : 'unavailable';
  return {
    probed,
    source,
    mode: source === 'live' ? 'REAL' : 'SIMULADO',
    checkedAt: now.toISOString(),
    campaigns,
  };
}
async function MarketingSection({ error }: { error?: string }) {
  const artistId = resolveOwnerArtistId();
  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">Marketing y Campañas</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          CAREER_OWNER_ARTIST_ID no está configurada: no se declara ninguna campaña ni un
          presupuesto simulado (source=unavailable).
        </p>
      </div>
    );
  }

  const payload = await buildPayload(artistId);
  const disabled = !payload.probed;
  const activeCount = payload.campaigns.filter((campaign) => campaign.status === 'ACTIVE').length;
  const totalBudget = payload.campaigns.reduce((sum, campaign) => sum + campaign.budgetCents, 0);
  const totalSpend = payload.campaigns.reduce((sum, campaign) => sum + campaign.spendCents, 0);
  const totalResult = payload.campaigns.reduce((sum, campaign) => sum + campaign.resultCount, 0);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black uppercase italic tracking-tighter">Marketing y Campañas</h1>
          <p className="mt-1 text-xs text-white/40">
            Lanzamientos, SmartLinks y presupuesto publicitario tipado ·
            {payload.checkedAt.slice(0, 16).replace('T', ' ')} UTC
          </p>
        </div>
        <StatusBadge source={payload.source} />
      </header>

      {error !== undefined && (
        <div className="rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-xs leading-relaxed text-red-400">
          Operación rechazada (código <span className="font-mono">{error}</span>): revisa nombre y
          presupuesto en céntimos válidos.
        </div>
      )}
      {payload.source === 'demo' && (
        <div className="rounded-2xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-4 text-xs leading-relaxed text-[#ecb613]">
          Sin campañas registradas: no se generan cifras de presupuesto (source=demo).
        </div>
      )}

      <SectionCard icon={<Megaphone size={16} />} title="Nueva campaña">
        <form action={createCampaignAction} className="grid gap-3 md:grid-cols-4">
          <input name="name" placeholder="Nombre de la campaña" className={FIELD_CLASS} />
          <select name="channel" className={FIELD_CLASS} defaultValue="ORGANIC">
            {Object.entries(CHANNEL_LABELS).map(([value, label]) => (
              <option key={value} value={value} className="bg-[#050507]">
                {label}
              </option>
            ))}
          </select>
          <input
            name="budgetCents"
            type="number"
            min={0}
            step={1}
            placeholder="Presupuesto (céntimos)"
            className={FIELD_CLASS}
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#ecb613] px-4 py-2 text-[11px] font-black uppercase tracking-wider text-[#030305] transition hover:bg-[#f5c933]"
          >
            <Plus size={13} aria-hidden="true" /> Crear
          </button>
        </form>
      </SectionCard>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card icon={<TrendingUp size={18} />}>
          <KpiLabel>Activas</KpiLabel>
          <KpiValue>{disabled ? '—' : String(activeCount)}</KpiValue>
          <KpiHint>campañas en curso</KpiHint>
        </Card>
        <Card icon={<Wallet size={18} />}>
          <KpiLabel>Presupuesto</KpiLabel>
          <KpiValue>{disabled ? '—' : formatCents(totalBudget)}</KpiValue>
          <KpiHint>céntimos de Campaign</KpiHint>
        </Card>
        <Card icon={<Target size={18} />}>
          <KpiLabel>Gasto</KpiLabel>
          <KpiValue>{disabled ? '—' : formatCents(totalSpend)}</KpiValue>
          <KpiHint>invertido y contabilizado</KpiHint>
        </Card>
        <Card icon={<Radio size={18} />}>
          <KpiLabel>Resultado</KpiLabel>
          <KpiValue>{disabled ? '—' : String(totalResult)}</KpiValue>
          <KpiHint>resultCount real</KpiHint>
        </Card>
      </div>
<SectionCard
        icon={<Megaphone size={16} />}
        title={`Campañas (${payload.campaigns.length})`}
        footer="SmartLink: ruta interna de tracking por campaña. El resultado mostrado es resultCount real, no clics inventados."
      >
        {!payload.probed ? (
          <EmptyInline message="La sonda de base de datos falló: no se declara la lista." />
        ) : payload.campaigns.length === 0 ? (
          <EmptyInline message="Ninguna campaña coincide: base declarada y vacía." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left">
              <thead>
                <tr className="border-b border-white/5 text-[9px] font-black uppercase tracking-widest text-white/30">
                  <th className="px-5 py-2.5">Campaña</th>
                  <th className="px-5 py-2.5">Canal</th>
                  <th className="px-5 py-2.5">Estado</th>
                  <th className="px-5 py-2.5">SmartLink</th>
                  <th className="px-5 py-2.5">Presupuesto vs gasto</th>
                  <th className="px-5 py-2.5">Resultado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {payload.campaigns.map((campaign) => {
                  const spendRatio =
                    campaign.budgetCents > 0
                      ? Math.min(100, Math.round((campaign.spendCents / campaign.budgetCents) * 100))
                      : 0;
                  return (
                    <tr key={campaign.id} className="text-[11px]">
                      <td className="max-w-[220px] px-5 py-3">
                        <p className="truncate font-bold text-white/80">{campaign.name}</p>
                        <p className="mt-0.5 font-mono text-[9px] text-white/30">
                          {formatDateOnly(campaign.startsAt)} · {formatDateOnly(campaign.endsAt)}
                        </p>
                      </td>
                      <td className="px-5 py-3 text-white/60">
                        {CHANNEL_LABELS[campaign.channel] ?? campaign.channel}
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[8px] font-black uppercase tracking-widest ${
                            STATUS_TONE[campaign.status] ?? STATUS_TONE.PLANNED
                          }`}
                        >
                          {STATUS_LABELS[campaign.status] ?? campaign.status}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <code className="rounded bg-white/[0.05] px-2 py-1 font-mono text-[9px] text-[#ecb613]">
                          /studio/artist/marketing/{campaign.id}
                        </code>
                      </td>
                      <td className="min-w-[180px] px-5 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-28 overflow-hidden rounded-full bg-white/[0.04]">
                            <div
                              className="h-full rounded-full bg-[#ecb613]/70"
                              style={{ width: `${spendRatio}%` }}
                            />
                          </div>
                          <span className="font-mono text-[9px] text-white/40">{spendRatio}%</span>
                        </div>
                        <p className="mt-1 font-mono text-[9px] text-white/30">
                          {formatCents(campaign.spendCents)} de {formatCents(campaign.budgetCents)}
                        </p>
                      </td>
                      <td className="px-5 py-3 font-mono text-white/50">{campaign.resultCount}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
export default async function MarketingPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const error = typeof sp.error === 'string' ? sp.error : undefined;
  return (
    <Suspense fallback={<CareerSkeleton />}>
      <MarketingSection error={error} />
    </Suspense>
  );
}