'use client';

/**
 * 💶 PANEL · CAJA, COBROS Y REPARTO (datos vivos de tesorería y afiliados)
 * ───────────────────────────────────────────────────────────────────────────
 * Lee `/api/admin/treasury` (depósitos cobrados y split 80/10/10 en céntimos) y
 * `/api/admin/affiliates` (red de colaboradores). Si la caja no responde, se
 * dice: «Sin conexión con la caja». Cero cifras inventadas.
 */

import React, { useCallback } from 'react';
import { RefreshCcw, Wallet } from 'lucide-react';
import { useLiveJson, asArray, asRecord, num, str } from './useLiveJson';
import { eurFromCents, humanDate } from './cockpit-preferences';
import { Metric, PanelStatus, RowShell } from './PanelPrimitives';

interface DepositRow {
  readonly id: string;
  readonly client: string;
  readonly service: string;
  readonly amountCents: number;
  readonly status: string;
  readonly date: string;
}

interface FinanceModel {
  readonly totalCents: number;
  readonly count: number;
  readonly artistCents: number;
  readonly earOsCents: number;
  readonly vimumeCents: number;
  readonly deposits: readonly DepositRow[];
  readonly affiliates: number;
}

const EMPTY_FINANCE: FinanceModel = {
  totalCents: 0,
  count: 0,
  artistCents: 0,
  earOsCents: 0,
  vimumeCents: 0,
  deposits: [],
  affiliates: 0,
};

function extractFinance(body: unknown): FinanceModel | null {
  const root = asRecord(body);
  const data = asRecord(root?.data) ?? root;
  if (!data) return null;

  const metrics = asRecord(data.metrics);
  const transactions = asArray(data.transactions);

  return {
    totalCents: Math.round(num(metrics?.totalDepositsAmount) * 100),
    count: Math.trunc(num(metrics?.totalDepositsCount, transactions.length)),
    artistCents: Math.round(num(metrics?.artistSplit) * 100),
    earOsCents: Math.round(num(metrics?.earOsSplit) * 100),
    vimumeCents: Math.round(num(metrics?.vimumeSplit) * 100),
    deposits: transactions.slice(0, 8).map((raw, index) => {
      const row = asRecord(raw) ?? {};
      return {
        id: str(row.id, `dep-${index}`),
        client: str(row.client, 'Cliente sin declarar'),
        service: str(row.service, 'Servicio sin declarar'),
        amountCents: Math.round(num(row.deposit) * 100),
        status: str(row.status, 'Pendiente'),
        date: str(row.date, ''),
      };
    }),
    affiliates: 0,
  };
}

function extractAffiliates(body: unknown): number | null {
  const root = asRecord(body);
  return Math.trunc(num(root?.total, asArray(root?.data).length));
}

export default function FinancePanel({ enabled }: { enabled: boolean }) {
  const treasury = useLiveJson<FinanceModel>('/api/admin/treasury', extractFinance, enabled);
  const affiliates = useLiveJson<number>('/api/admin/affiliates', extractAffiliates, enabled);

  const refresh = useCallback(() => {
    treasury.refresh();
    affiliates.refresh();
  }, [affiliates, treasury]);

  const model = treasury.data ?? EMPTY_FINANCE;
  const showNumbers = treasury.status === 'LIVE' || treasury.status === 'EMPTY';

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PanelStatus probe={treasury} what="la caja" />
        <button
          type="button"
          onClick={refresh}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-[11px] font-semibold text-zinc-300 hover:bg-white/10"
        >
          <RefreshCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Actualizar
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Metric
          label="Cobrado en depósitos"
          value={showNumbers ? eurFromCents(model.totalCents) : '—'}
          tone="emerald"
          hint={showNumbers ? `${model.count} cobros registrados` : 'Sin conexión con la caja'}
        />
        <Metric
          label="Colaboradores activos"
          value={affiliates.status === 'LIVE' ? String(affiliates.data ?? 0) : '—'}
          hint={affiliates.status === 'LIVE' ? 'Red de afiliados' : 'Sin conexión'}
        />
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Metric
          label="80% Artista"
          value={showNumbers ? eurFromCents(model.artistCents) : '—'}
        />
        <Metric label="10% EAR OS" value={showNumbers ? eurFromCents(model.earOsCents) : '—'} tone="gold" />
        <Metric label="10% VIMUME" value={showNumbers ? eurFromCents(model.vimumeCents) : '—'} tone="cyan" />
      </div>

      <div className="flex flex-col gap-1.5">
        <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Últimos cobros</p>
        {model.deposits.length === 0 ? (
          <PanelStatus probe={treasury.status === 'LIVE' ? { status: 'EMPTY', data: null, message: null } : treasury} what="la caja" />
        ) : (
          model.deposits.map((row) => (
            <RowShell key={row.id}>
              <div className="flex min-w-0 items-center gap-2">
                <Wallet className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">{row.client}</p>
                  <p className="truncate text-[10px] text-zinc-500">
                    {row.service} · {humanDate(row.date)}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs font-bold tabular-nums text-emerald-400">{eurFromCents(row.amountCents)}</p>
                <p className="text-[10px] text-zinc-500">{row.status}</p>
              </div>
            </RowShell>
          ))
        )}
      </div>
    </div>
  );
}
