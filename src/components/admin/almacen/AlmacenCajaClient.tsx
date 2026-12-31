'use client';

import React, { useState } from 'react';
import { Banknote, Plus, X } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface TreasuryAdvancedData {
  readonly tenantId: string;
  readonly accounts: Array<{ id: string; name: string; accountType: string; balanceCents: number }>;
  readonly paymentMethods: Array<{ id: string; name: string; methodType: string; isDefault: boolean }>;
  readonly ledgerAccounts: Array<{ id: string; code: string; name: string; accountClass: string }>;
  readonly cashSessions: Array<{
    id: string;
    status: string;
    openingBalanceCents: number;
    expectedClosingCents: number;
    countedClosingCents: number | null;
    discrepancyCents: number | null;
    openedAt: string;
    closedAt: string | null;
    treasuryAccount: { name: string };
  }>;
  readonly forecast: {
    readonly currentCashCents: number;
    readonly buckets: Array<{ days: number; inflowsCents: number; outflowsCents: number; netCents: number }>;
  };
}

function fmtEur(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '—';
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

export function AlmacenCajaClient({
  initialData,
  apiBase = '/api/admin/almacen/tesoreria',
  embeddedInPortal = false,
}: {
  readonly initialData: TreasuryAdvancedData;
  readonly apiBase?: string;
  readonly embeddedInPortal?: boolean;
}): React.JSX.Element {
  const [data, setData] = useState<TreasuryAdvancedData>(initialData);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [acctId, setAcctId] = useState(initialData.accounts[0]?.id ?? '');
  const [openEur, setOpenEur] = useState('200');
  const [pmName, setPmName] = useState('');
  const [laCode, setLaCode] = useState('');
  const [laName, setLaName] = useState('');

  async function reload(): Promise<void> {
    const res = await fetch(apiBase, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const json = await res.json();
      if (json.ok) {
        setData({
          tenantId: json.tenantId,
          accounts: json.accounts ?? [],
          paymentMethods: json.paymentMethods ?? [],
          ledgerAccounts: json.ledgerAccounts ?? [],
          cashSessions: json.cashSessions ?? [],
          forecast: json.forecast,
        });
      }
    }
  }

  async function handleOpen(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!acctId) return;
    const res = await fetch(apiBase, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        action: 'open_cash',
        data: { treasuryAccountId: acctId, openingBalanceCents: Math.max(0, Math.round((Number(openEur.replace(',', '.')) || 0) * 100)) },
      }),
    });
    if (res.ok) { await reload(); setFeedback({ kind: 'ok', text: 'Sesión de caja abierta.' }); }
  }

  async function handleClose(id: string, expectedCents: number): Promise<void> {
    const res = await fetch(apiBase, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ data: { id, cashInCents: 0, cashOutCents: 0, countedClosingCents: expectedCents } }),
    });
    if (res.ok) { await reload(); setFeedback({ kind: 'ok', text: 'Arqueo de caja cerrado sin descuadre.' }); }
  }

  return (
    <div className={embeddedInPortal ? 'space-y-6' : 'min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]'}>
      <div className={embeddedInPortal ? 'space-y-6' : 'mx-auto max-w-7xl space-y-6'}>
        {!embeddedInPortal ? (
          <header className="border-b border-black/10 pb-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Tesorería & Contabilidad</p>
            <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
              <Banknote strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
              Caja, Métodos & Cuentas Contables
            </h1>
            <AlmacenSubNav active="caja" />
          </header>
        ) : null}

        {feedback ? (
          <div className="flex items-center justify-between border border-black/15 bg-[#F9F9F9] px-4 py-2.5 text-[13px]">
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="h-4 w-4" /></button>
          </div>
        ) : null}

        <form onSubmit={handleOpen} className="flex flex-wrap gap-3 border border-black/15 bg-[#F9F9F9] p-4">
          <select value={acctId} onChange={(e) => setAcctId(e.target.value)} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 text-[12px]">
            {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({fmtEur(a.balanceCents)})</option>)}
          </select>
          <input value={openEur} onChange={(e) => setOpenEur(e.target.value)} placeholder="Fondo inicial €" className="w-36 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 font-mono text-[12px]" />
          <button type="submit" className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">
            <Plus className="h-3.5 w-3.5" /> Abrir caja
          </button>
        </form>

        <div className="overflow-x-auto border border-black/15">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
              <tr><th className="px-4 py-2.5">Cuenta</th><th className="px-4 py-2.5">Estado</th><th className="px-4 py-2.5 text-right">Apertura</th><th className="px-4 py-2.5 text-right">Esperado</th><th className="px-4 py-2.5 text-right">Descuadre</th><th className="px-4 py-2.5 text-right">Acción</th></tr>
            </thead>
            <tbody>
              {data.cashSessions.map((c) => (
                <tr key={c.id} className="border-b border-black/10">
                  <td className="px-4 py-2.5">{c.treasuryAccount.name}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] uppercase">{c.status}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{fmtEur(c.openingBalanceCents)}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{fmtEur(c.expectedClosingCents)}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{fmtEur(c.discrepancyCents)}</td>
                  <td className="px-4 py-2.5 text-right">
                    {c.status === 'open' ? (
                      <button type="button" onClick={() => void handleClose(c.id, c.expectedClosingCents)} className="cursor-pointer rounded-[2px] bg-[#050609] px-2.5 py-1 font-mono text-[10px] uppercase text-[#FFFFFF]">Cerrar arqueo</button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="border border-black/15 p-5 space-y-3">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.12em]">Métodos de pago ({data.paymentMethods.length})</h2>
            <ul className="space-y-1.5 text-[13px]">
              {data.paymentMethods.map((pm) => (
                <li key={pm.id} className="flex justify-between border-b border-black/5 py-1">
                  <span>{pm.name}</span>
                  <span className="font-mono text-[10px] uppercase text-[#52565E]">{pm.methodType}</span>
                </li>
              ))}
            </ul>
            {!embeddedInPortal ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!pmName.trim()) return;
                  const res = await fetch(apiBase, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ action: 'payment_method', data: { name: pmName.trim(), methodType: 'other' } }) });
                  if (res.ok) { setPmName(''); await reload(); }
                }}
                className="flex gap-2 pt-2"
              >
                <input value={pmName} onChange={(e) => setPmName(e.target.value)} placeholder="Nuevo método" className="flex-1 rounded-[2px] border border-black/15 px-2.5 py-1.5 text-[12px]" />
                <button type="submit" className="cursor-pointer rounded-[2px] bg-[#050609] px-3 py-1.5 font-mono text-[10px] uppercase text-[#FFFFFF]">Añadir</button>
              </form>
            ) : null}
          </div>

          <div className="border border-black/15 p-5 space-y-3">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.12em]">Plan contable ({data.ledgerAccounts.length})</h2>
            <ul className="space-y-1.5 text-[13px]">
              {data.ledgerAccounts.map((la) => (
                <li key={la.id} className="flex justify-between border-b border-black/5 py-1">
                  <span><strong className="font-mono">{la.code}</strong> · {la.name}</span>
                  <span className="font-mono text-[10px] uppercase text-[#52565E]">{la.accountClass}</span>
                </li>
              ))}
            </ul>
            {!embeddedInPortal ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!laCode.trim() || !laName.trim()) return;
                  const res = await fetch(apiBase, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ action: 'ledger_account', data: { code: laCode.trim(), name: laName.trim(), accountClass: 'income' } }) });
                  if (res.ok) { setLaCode(''); setLaName(''); await reload(); }
                }}
                className="flex gap-2 pt-2"
              >
                <input value={laCode} onChange={(e) => setLaCode(e.target.value)} placeholder="Código" className="w-24 rounded-[2px] border border-black/15 px-2.5 py-1.5 font-mono text-[12px]" />
                <input value={laName} onChange={(e) => setLaName(e.target.value)} placeholder="Nombre cuenta" className="flex-1 rounded-[2px] border border-black/15 px-2.5 py-1.5 text-[12px]" />
                <button type="submit" className="cursor-pointer rounded-[2px] bg-[#050609] px-3 py-1.5 font-mono text-[10px] uppercase text-[#FFFFFF]">Añadir</button>
              </form>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
