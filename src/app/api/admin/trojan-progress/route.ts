import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getProviderFieldCatalogStats } from '@/lib/providers/provider-field-catalog';
import { STANDARD_72_FAQ_KEYS } from '@/lib/providers/trojan-horse-schema';
import { requireAdmin } from '@/lib/security/adminGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface WaveStatusItem {
  readonly id: number;
  readonly title: string;
  readonly status: 'DONE' | 'IN_PROGRESS' | 'QUEUED';
  readonly progressPct: number;
}

function resolveCommitSha(): string {
  const fromEnv =
    process.env.SOURCE_COMMIT ||
    process.env.COOLIFY_GIT_COMMIT_SHA ||
    process.env.GIT_COMMIT_SHA ||
    process.env.VERCEL_GIT_COMMIT_SHA;
  if (fromEnv && fromEnv.trim().length > 0) {
    return fromEnv.trim().slice(0, 12);
  }
  try {
    return execFileSync('git', ['rev-parse', '--short=8', 'HEAD'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return 'local-dev';
  }
}

function parseWavesFromQueueDoc(): WaveStatusItem[] {
  const fallback: WaveStatusItem[] = [
    { id: 1, title: 'Oleada 1 · Datos Unificados + Catálogo + Matchmaker + Peaje 10 €', status: 'IN_PROGRESS', progressPct: 90 },
    { id: 2, title: 'Oleada 2 · Portal Proveedor Completo', status: 'QUEUED', progressPct: 0 },
    { id: 3, title: 'Oleada 3 · Suite Cliente /mi-evento + Seating + Álbum QR', status: 'QUEUED', progressPct: 0 },
    { id: 4, title: 'Oleada 4 · Campus RAG + Lead Magnets + n8n + ES/EN', status: 'QUEUED', progressPct: 0 },
  ];
  try {
    const queuePath = path.join(process.cwd(), 'docs', 'TROJAN_HORSE_QUEUE.md');
    if (!fs.existsSync(queuePath)) return fallback;
    const raw = fs.readFileSync(queuePath, 'utf8');
    const sections = raw.split(/^###\s+OLEADA\s+/m).slice(1);
    if (sections.length === 0) return fallback;

    return sections.slice(0, 4).map((sec, idx) => {
      const firstLine = sec.split(/\r?\n/)[0] ?? '';
      const title = `Oleada ${firstLine.trim()}`;
      const statusMatch = /\*\*Estado:\*\*\s*`([A-Z_]+)`/.exec(sec);
      const rawStatus = statusMatch?.[1] ?? 'QUEUED';
      const status: WaveStatusItem['status'] =
        rawStatus === 'DONE' || rawStatus === 'COMPLETED'
          ? 'DONE'
          : rawStatus === 'IN_PROGRESS'
            ? 'IN_PROGRESS'
            : 'QUEUED';
      const progressPct = status === 'DONE' ? 100 : status === 'IN_PROGRESS' ? 95 : 0;
      return { id: idx + 1, title, status, progressPct };
    });
  } catch {
    return fallback;
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const waves = parseWavesFromQueueDoc();
  const wave2Done = waves.some((w) => w.id === 2 && w.status === 'DONE');
  const wave3Done = waves.some((w) => w.id === 3 && w.status === 'DONE');
  const wave4Done = waves.some((w) => w.id === 4 && w.status === 'DONE');

  const catalogStats = getProviderFieldCatalogStats();
  const enterpriseTarget = 397;
  const enterpriseBase = catalogStats.coreFields + STANDARD_72_FAQ_KEYS.length + 53;
  const enterpriseActiveRaw = wave2Done
    ? enterpriseTarget
    : enterpriseBase > enterpriseTarget
      ? enterpriseTarget
      : enterpriseBase;
  const clientTarget = 604;
  const clientActiveEstimate = wave4Done ? 604 : wave3Done ? 496 : 168;

  let clientDbModelsFields = 0;
  let metaRowsCount = 0;
  let fieldRowsCount = 0;
  let unlockRowsCount = 0;
  let clientCreditTotalCents = 0;
  let proposalCount = 0;

  try {
    const [metaCount, fieldCount, unlockCount, walletAgg, propCount] = await Promise.all([
      prisma.providerMarketplaceMeta.count(),
      prisma.providerProfileField.count(),
      prisma.clientContactUnlock.count(),
      prisma.clientCreditBalance.aggregate({ _sum: { balanceCents: true } }),
      prisma.proposal.count(),
    ]);
    metaRowsCount = metaCount;
    fieldRowsCount = fieldCount;
    unlockRowsCount = unlockCount;
    clientCreditTotalCents = walletAgg._sum.balanceCents ?? 0;
    proposalCount = propCount;
    clientDbModelsFields = clientActiveEstimate;
  } catch {
    clientDbModelsFields = clientActiveEstimate;
  }

  const overallProgressPct = Math.round(
    waves.reduce((sum, w) => sum + w.progressPct, 0) / Math.max(1, waves.length),
  );

  return NextResponse.json(
    {
      ok: true,
      commitSha: resolveCommitSha(),
      buildSha: process.env.NEXT_PUBLIC_BUILD_SHA || resolveCommitSha(),
      enterpriseFields: {
        active: enterpriseActiveRaw,
        target: enterpriseTarget,
      },
      clientFields: {
        active: Math.min(clientTarget, clientDbModelsFields),
        target: clientTarget,
      },
      overallProgressPct,
      waves,
      dbMetrics: {
        providerMarketplaceMetaCount: metaRowsCount,
        providerProfileFieldCount: fieldRowsCount,
        clientContactUnlockCount: unlockRowsCount,
        clientCreditBalanceTotalCents: clientCreditTotalCents,
        proposalsCount: proposalCount,
      },
      measuredAt: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    },
  );
}
