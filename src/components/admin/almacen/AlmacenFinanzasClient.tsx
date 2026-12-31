'use client';

import React, { useState } from 'react';
import {
  Building2,
  Download,
  FileCheck2,
  Landmark,
  Lock,
  Printer,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';
import {
  RentalPrintableDocumentModal,
  type PrintableDocumentData,
} from '@/components/admin/almacen/RentalPrintableDocumentModal';

export interface FinanceOverviewData {
  tenantId: string;
  taxProfiles: Array<{
    id: string;
    taxKind: string;
    taxName: string;
    rateBps: number;
    ratePercentLabel: string;
    isDefault: boolean;
  }>;
  fiscalSettings: {
    legalName: string;
    nif: string;
    vat: string | null;
    fiscalAddress: string;
    paperSize: string;
    unitSystem: string;
  } | null;
  accounts: Array<{
    id: string;
    name: string;
    iban: string | null;
    isOpen: boolean;
    balanceCents: number;
  }>;
  documents: Array<{
    id: string;
    series: string;
    docNumber: string;
    customerName: string;
    netCents: number;
    taxCents: number;
    retentionCents: number;
    grossCents: number;
    totalPaidCents?: number;
    paymentStatus?: string;
    status: string;
    verifactuStatus: string;
    issuedAt: string;
  }>;
  payments: Array<{
    id: string;
    amountCents: number;
    method: string;
    paidAt: string;
    reference: string | null;
    treasuryAccount: { name: string } | null;
    fiscalDocument: { docNumber: string; series: string } | null;
  }>;
  periodLock: {
    lockedUntil: string;
    lockedByEmail: string | null;
    notes: string | null;
  } | null;
  verifactuQueueCount: number;
  totals: {
    totalTreasuryCents: number;
    validatedGrossCents: number;
  };
}

export interface PortalConfigClientDto {
  tenantId: string;
  visibleSections: Record<string, boolean>;
  onlinePaymentsEnabled: boolean;
  digitalSignatureEnabled: boolean;
  digitalWaybillEnabled: boolean;
  brandAccentHex: string;
  welcomeHeadline: string | null;
}

type TabKey = 'documentos' | 'impuestos' | 'tesoreria' | 'sepa' | 'portal';

function eur(cents: number): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
  }).format((cents || 0) / 100);
}

const DOC_SERIES = ['F', 'R', 'T', 'P', 'PF', 'CN', 'SCN', 'CT'] as const;

export function AlmacenFinanzasClient({
  initialData,
  initialPortalConfig,
  apiBase = '/api/admin/almacen/finanzas',
  portalConfigApi = '/api/admin/almacen/portal-config',
  showAdminNav = true,
  readOnlyFinance = false,
}: {
  initialData: FinanceOverviewData;
  initialPortalConfig: PortalConfigClientDto;
  apiBase?: string;
  portalConfigApi?: string;
  showAdminNav?: boolean;
  readOnlyFinance?: boolean;
}) {
  const [data, setData] = useState<FinanceOverviewData>(initialData);
  const [portalCfg, setPortalCfg] = useState<PortalConfigClientDto>(initialPortalConfig);
  const [tab, setTab] = useState<TabKey>('documentos');
  const [printDoc, setPrintDoc] = useState<PrintableDocumentData | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [sepaXmlPreview, setSepaXmlPreview] = useState<string>('');

  const [docForm, setDocForm] = useState({
    series: 'F',
    customerName: '',
    customerNif: '',
    netEur: '1000',
    taxKind: 'IVA_21',
    retentionKind: 'NONE',
  });

  const [settingsForm, setSettingsForm] = useState({
    legalName: initialData.fiscalSettings?.legalName ?? 'Productora EAR',
    nif: initialData.fiscalSettings?.nif ?? '',
    vat: initialData.fiscalSettings?.vat ?? '',
    fiscalAddress: initialData.fiscalSettings?.fiscalAddress ?? '',
  });

  const [acctForm, setAcctForm] = useState({
    name: '',
    iban: '',
    balanceEur: '0',
  });

  const [payForm, setPayForm] = useState({
    treasuryAccountId: initialData.accounts[0]?.id ?? '',
    fiscalDocumentId: initialData.documents[0]?.id ?? '',
    amountEur: '100',
    method: 'TRANSFER',
    reference: '',
  });

  const [lockDate, setLockDate] = useState(
    initialData.periodLock?.lockedUntil.slice(0, 10) ?? '2026-12-31',
  );

  const [sepaForm, setSepaForm] = useState({
    type: 'pain.008',
    initiatorName: initialData.fiscalSettings?.legalName ?? 'Productora EAR',
    initiatorIban: initialData.accounts[0]?.iban ?? 'ES9121000418450200051332',
    executionDate: '2027-01-20',
    counterpartyName: 'Cliente Demo SL',
    counterpartyIban: 'ES6621000418401234567891',
    amountEur: '250.00',
    remittanceInfo: 'Remesa alquiler equipos',
  });

  const refresh = async () => {
    setBusy(true);
    try {
      const res = await fetch(apiBase, { signal: AbortSignal.timeout(8000) });
      const json = (await res.json()) as { ok?: boolean } & FinanceOverviewData;
      if (res.ok && json.ok) setData(json);
    } catch {
      setFeedback({ kind: 'err', text: 'No se pudo actualizar Finanzas.' });
    } finally {
      setBusy(false);
    }
  };

  const postAction = async (action: string, payload: unknown, okMsg: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(apiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, data: payload }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; errorCode?: string; xml?: string };
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'err', text: json.message ?? json.errorCode ?? 'Error en la operación fiscal.' });
        return;
      }
      if (json.xml) setSepaXmlPreview(json.xml);
      setFeedback({ kind: 'ok', text: okMsg });
      await refresh();
    } catch {
      setFeedback({ kind: 'err', text: 'Error de conexión.' });
    } finally {
      setBusy(false);
    }
  };

  const patchAction = async (action: string, id: string, okMsg: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(apiBase, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; errorCode?: string };
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'err', text: json.message ?? json.errorCode ?? 'No se pudo completar.' });
        return;
      }
      setFeedback({ kind: 'ok', text: okMsg });
      await refresh();
    } catch {
      setFeedback({ kind: 'err', text: 'Error de conexión.' });
    } finally {
      setBusy(false);
    }
  };

  const savePortalConfig = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(portalConfigApi, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visibleSections: portalCfg.visibleSections,
          onlinePaymentsEnabled: portalCfg.onlinePaymentsEnabled,
          digitalSignatureEnabled: portalCfg.digitalSignatureEnabled,
          digitalWaybillEnabled: portalCfg.digitalWaybillEnabled,
          welcomeHeadline: portalCfg.welcomeHeadline,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json()) as { ok?: boolean; config?: PortalConfigClientDto; message?: string };
      if (!res.ok || !json.ok || !json.config) {
        setFeedback({ kind: 'err', text: json.message ?? 'No se pudo guardar la configuración.' });
        return;
      }
      setPortalCfg(json.config);
      setFeedback({ kind: 'ok', text: 'Configuración del portal cliente guardada.' });
    } catch {
      setFeedback({ kind: 'err', text: 'Error de conexión.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 bg-[#F9F9F9] text-[#050609]">
      <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
              Fiscalidad y tesorería · {data.tenantId}
            </p>
            <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.03em] text-[#050609]">
              Finanzas, impuestos, SEPA y portal cliente
            </h1>
            <p className="mt-1 text-sm text-[#52565E]">
              Series documentales, cierre contable, remesas SEPA y envío desacoplado VeriFactu / Facturae.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 font-mono text-xs uppercase hover:border-[#E5412D] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} /> Actualizar
          </button>
        </div>

        {showAdminNav ? <AlmacenSubNav active="finanzas" /> : null}

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Saldo tesorería', value: eur(data.totals.totalTreasuryCents) },
            { label: 'Facturado validado', value: eur(data.totals.validatedGrossCents) },
            { label: 'Cola VeriFactu', value: String(data.verifactuQueueCount) },
            { label: 'Cierre fiscal', value: data.periodLock ? data.periodLock.lockedUntil.slice(0, 10) : 'Abierto' },
          ].map((k) => (
            <div key={k.label} className="rounded-none border border-black/10 bg-[#F9F9F9] p-3">
              <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#52565E]">{k.label}</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#050609]">{k.value}</div>
            </div>
          ))}
        </div>
      </div>

      {feedback ? (
        <div
          role="status"
          className={`rounded-[2px] border px-4 py-2.5 font-mono text-xs ${
            feedback.kind === 'ok'
              ? 'border-emerald-700/30 bg-emerald-50 text-emerald-800'
              : 'border-red-700/30 bg-red-50 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'documentos', label: `Series y facturas (${data.documents.length})`, icon: FileCheck2 },
            { id: 'impuestos', label: `Empresa e impuestos (${data.taxProfiles.length})`, icon: Building2 },
            { id: 'tesoreria', label: `Tesorería y pagos (${data.accounts.length})`, icon: Landmark },
            { id: 'sepa', label: 'Remesas SEPA XML', icon: Download },
            { id: 'portal', label: 'Portal cliente', icon: Settings },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-[2px] border px-3 py-2 font-mono text-xs uppercase cursor-pointer ${
                active
                  ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]'
                  : 'border-black/15 bg-[#FFFFFF] text-[#52565E] hover:border-[#E5412D]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'documentos' ? (
        <div className="grid gap-4 lg:grid-cols-3">
          {!readOnlyFinance ? (
            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void postAction(
                    'fiscal_document',
                    {
                      series: docForm.series,
                      customerName: docForm.customerName,
                      customerNif: docForm.customerNif || null,
                      netCents: Math.round((Number(docForm.netEur || '0') || 0) * 100),
                      taxKind: docForm.taxKind,
                      retentionKind: docForm.retentionKind,
                    },
                    'Documento fiscal creado en borrador.',
                  );
                  setDocForm((s) => ({ ...s, customerName: '', customerNif: '' }));
                }}
                className="rounded-none border border-black/10 bg-[#FFFFFF] p-4 space-y-3"
              >
                <h2 className="font-mono text-xs uppercase tracking-[0.08em]">Emitir documento</h2>
                <select
                  value={docForm.series}
                  onChange={(e) => setDocForm((s) => ({ ...s, series: e.target.value }))}
                  className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-xs"
                >
                  {DOC_SERIES.map((sr) => (
                    <option key={sr} value={sr}>
                      Serie {sr}
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Cliente / razón social"
                  value={docForm.customerName}
                  onChange={(e) => setDocForm((s) => ({ ...s, customerName: e.target.value }))}
                  className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
                />
                <input
                  placeholder="NIF / CIF (opcional)"
                  value={docForm.customerNif}
                  onChange={(e) => setDocForm((s) => ({ ...s, customerNif: e.target.value }))}
                  className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.01"
                    value={docForm.netEur}
                    onChange={(e) => setDocForm((s) => ({ ...s, netEur: e.target.value }))}
                    placeholder="Base €"
                    className="w-full rounded-[2px] border border-black/15 px-2 py-1.5 text-xs"
                  />
                  <select
                    value={docForm.taxKind}
                    onChange={(e) => setDocForm((s) => ({ ...s, taxKind: e.target.value }))}
                    className="w-full rounded-[2px] border border-black/15 px-2 py-1.5 text-xs"
                  >
                    {data.taxProfiles.filter((t) => !t.taxKind.startsWith('RET_')).map((t) => (
                      <option key={t.taxKind} value={t.taxKind}>
                        {t.taxName}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-xs uppercase text-[#FFFFFF] cursor-pointer"
                >
                  Crear borrador
                </button>
              </form>

              <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-4 space-y-2">
                <h3 className="flex items-center gap-1.5 font-mono text-xs uppercase">
                  <Lock className="h-3.5 w-3.5 text-[#E5412D]" /> Cierre de periodo fiscal
                </h3>
                <input
                  type="date"
                  value={lockDate}
                  onChange={(e) => setLockDate(e.target.value)}
                  className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    void postAction('period_lock', { lockedUntil: lockDate }, `Periodo cerrado hasta ${lockDate}.`)
                  }
                  className="w-full rounded-[2px] border border-[#050609] px-3 py-1.5 font-mono text-xs uppercase hover:bg-[#050609] hover:text-[#FFFFFF] cursor-pointer"
                >
                  Aplicar cierre
                </button>
              </div>
            </div>
          ) : null}

          <div className={`${readOnlyFinance ? 'lg:col-span-3' : 'lg:col-span-2'} rounded-none border border-black/10 bg-[#FFFFFF] overflow-x-auto`}>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono uppercase text-[10px] text-[#52565E]">
                <tr>
                  <th className="p-3">N.º</th>
                  <th className="p-3">Cliente</th>
                  <th className="p-3 text-right">Total</th>
                  <th className="p-3">Cobro</th>
                  <th className="p-3">Estado</th>
                  <th className="p-3">VeriFactu</th>
                  <th className="p-3">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {data.documents.map((d) => (
                  <tr key={d.id}>
                    <td className="p-3 font-mono font-semibold">{d.docNumber}</td>
                    <td className="p-3">{d.customerName}</td>
                    <td className="p-3 text-right font-mono">{eur(d.grossCents)}</td>
                    <td className="p-3 font-mono text-[10px] uppercase">{d.paymentStatus ?? 'unpaid'}</td>
                    <td className="p-3 font-mono text-[10px]">{d.status}</td>
                    <td className="p-3 font-mono text-[10px]">{d.verifactuStatus}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1.5">
                        {!readOnlyFinance && d.status === 'DRAFT' ? (
                          <button
                            type="button"
                            onClick={() =>
                              void patchAction('validate_document', d.id, `${d.docNumber} validada y encolada en VeriFactu.`)
                            }
                            className="rounded-[2px] bg-[#E5412D] px-2 py-1 font-mono text-[10px] uppercase text-[#FFFFFF] cursor-pointer"
                          >
                            Validar
                          </button>
                        ) : null}
                        {!readOnlyFinance && d.status === 'VALIDATED' && d.series !== 'R' ? (
                          <button
                            type="button"
                            onClick={() =>
                              void patchAction('rectify_document', d.id, `Rectificativa serie R emitida para ${d.docNumber}.`)
                            }
                            className="rounded-[2px] border border-[#050609] px-2 py-1 font-mono text-[10px] uppercase cursor-pointer"
                          >
                            Rectificar (R)
                          </button>
                        ) : null}
                        {!readOnlyFinance && d.status !== 'VOIDED' && d.status !== 'RECTIFIED' ? (
                          <button
                            type="button"
                            onClick={() =>
                              void patchAction('void_document', d.id, `${d.docNumber} anulada.`)
                            }
                            className="rounded-[2px] border border-[#E5412D]/40 px-2 py-1 font-mono text-[10px] uppercase text-[#C9301F] cursor-pointer"
                          >
                            Anular
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() =>
                            setPrintDoc({
                              kindLabel: `Documento fiscal (${d.series})`,
                              number: d.docNumber,
                              issuedAt: d.issuedAt,
                              statusLabel: d.paymentStatus ?? d.status,
                              customerName: d.customerName,
                              subTotalCents: d.netCents,
                              taxesCents: d.taxCents,
                              netCents: d.netCents,
                              grossCents: d.grossCents,
                              lines: [],
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px] uppercase cursor-pointer"
                        >
                          <Printer className="h-3 w-3" /> A4
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === 'impuestos' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void postAction(
                'settings',
                {
                  legalName: settingsForm.legalName,
                  nif: settingsForm.nif,
                  vat: settingsForm.vat || null,
                  fiscalAddress: settingsForm.fiscalAddress,
                  paperSize: 'A4',
                  unitSystem: 'METRIC',
                },
                'Datos fiscales guardados.',
              );
            }}
            className="rounded-none border border-black/10 bg-[#FFFFFF] p-5 space-y-3"
          >
            <h2 className="font-mono text-xs uppercase tracking-[0.08em]">Datos fiscales de empresa</h2>
            <input
              required
              placeholder="Razón social"
              value={settingsForm.legalName}
              onChange={(e) => setSettingsForm((s) => ({ ...s, legalName: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="NIF / CIF"
                value={settingsForm.nif}
                onChange={(e) => setSettingsForm((s) => ({ ...s, nif: e.target.value }))}
                className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
              />
              <input
                placeholder="VAT intracomunitario"
                value={settingsForm.vat}
                onChange={(e) => setSettingsForm((s) => ({ ...s, vat: e.target.value }))}
                className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
              />
            </div>
            <input
              required
              placeholder="Dirección fiscal completa"
              value={settingsForm.fiscalAddress}
              onChange={(e) => setSettingsForm((s) => ({ ...s, fiscalAddress: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
            />
            {!readOnlyFinance ? (
              <button
                type="submit"
                disabled={busy}
                className="rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-xs uppercase text-[#FFFFFF] cursor-pointer"
              >
                Guardar empresa
              </button>
            ) : null}
          </form>

          <div className="rounded-none border border-black/10 bg-[#FFFFFF] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono uppercase text-[10px] text-[#52565E]">
                <tr>
                  <th className="p-3">Código</th>
                  <th className="p-3">Nombre</th>
                  <th className="p-3 text-right">Tipo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {data.taxProfiles.map((t) => (
                  <tr key={t.id}>
                    <td className="p-3 font-mono">{t.taxKind}</td>
                    <td className="p-3">{t.taxName}</td>
                    <td className="p-3 text-right font-mono font-semibold">{t.ratePercentLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === 'tesoreria' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            {!readOnlyFinance ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void postAction(
                    'treasury_account',
                    {
                      name: acctForm.name,
                      iban: acctForm.iban || null,
                      balanceCents: Math.round((Number(acctForm.balanceEur || '0') || 0) * 100),
                      isOpen: true,
                    },
                    'Cuenta de tesorería creada.',
                  );
                  setAcctForm({ name: '', iban: '', balanceEur: '0' });
                }}
                className="rounded-none border border-black/10 bg-[#FFFFFF] p-4 space-y-3"
              >
                <h2 className="font-mono text-xs uppercase tracking-[0.08em]">Nueva cuenta bancaria / caja</h2>
                <input
                  required
                  placeholder="Nombre de cuenta"
                  value={acctForm.name}
                  onChange={(e) => setAcctForm((s) => ({ ...s, name: e.target.value }))}
                  className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
                />
                <input
                  placeholder="IBAN (opcional)"
                  value={acctForm.iban}
                  onChange={(e) => setAcctForm((s) => ({ ...s, iban: e.target.value }))}
                  className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  value={acctForm.balanceEur}
                  onChange={(e) => setAcctForm((s) => ({ ...s, balanceEur: e.target.value }))}
                  placeholder="Saldo inicial €"
                  className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-xs uppercase text-[#FFFFFF] cursor-pointer"
                >
                  Añadir cuenta
                </button>
              </form>
            ) : null}

            <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-4 space-y-2">
              {data.accounts.map((a) => (
                <div key={a.id} className="flex items-center justify-between border-b border-black/10 pb-2 text-xs">
                  <div>
                    <div className="font-medium">{a.name}</div>
                    <div className="font-mono text-[10px] text-[#52565E]">{a.iban ?? 'Caja sin IBAN'}</div>
                  </div>
                  <div className="font-mono font-semibold">{eur(a.balanceCents)}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {!readOnlyFinance ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void postAction(
                    'payment_link',
                    {
                      treasuryAccountId: payForm.treasuryAccountId || null,
                      fiscalDocumentId: payForm.fiscalDocumentId || null,
                      amountCents: Math.round((Number(payForm.amountEur || '0') || 0) * 100),
                      method: payForm.method,
                      reference: payForm.reference || null,
                    },
                    'Cobro registrado y saldo actualizado.',
                  );
                }}
                className="rounded-none border border-black/10 bg-[#FFFFFF] p-4 space-y-3"
              >
                <h2 className="font-mono text-xs uppercase tracking-[0.08em]">Registrar cobro</h2>
                <select
                  value={payForm.treasuryAccountId}
                  onChange={(e) => setPayForm((s) => ({ ...s, treasuryAccountId: e.target.value }))}
                  className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-xs"
                >
                  <option value="">Sin cuenta asignada</option>
                  {data.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.01"
                    value={payForm.amountEur}
                    onChange={(e) => setPayForm((s) => ({ ...s, amountEur: e.target.value }))}
                    className="w-full rounded-[2px] border border-black/15 px-2 py-1.5 text-xs"
                  />
                  <select
                    value={payForm.method}
                    onChange={(e) => setPayForm((s) => ({ ...s, method: e.target.value }))}
                    className="w-full rounded-[2px] border border-black/15 px-2 py-1.5 text-xs"
                  >
                    {['TRANSFER', 'CARD', 'SEPA', 'CASH', 'BIZUM'].map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="rounded-[2px] bg-[#050609] px-4 py-2 font-mono text-xs uppercase text-[#FFFFFF] cursor-pointer"
                >
                  Registrar cobro
                </button>
              </form>
            ) : null}

            <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-4 space-y-2 text-xs">
              {data.payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between border-b border-black/10 pb-2">
                  <div>
                    <div className="font-mono">{p.method} · {p.treasuryAccount?.name ?? 'General'}</div>
                    <div className="font-mono text-[10px] text-[#52565E]">{p.paidAt.slice(0, 10)}</div>
                  </div>
                  <div className="font-mono font-semibold text-emerald-800">{eur(p.amountCents)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'sepa' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void postAction(
                'sepa_xml',
                {
                  type: sepaForm.type,
                  initiatorName: sepaForm.initiatorName,
                  initiatorIban: sepaForm.initiatorIban,
                  executionDate: sepaForm.executionDate,
                  transactions: [
                    {
                      id: `TX-${Date.now().toString().slice(-6)}`,
                      counterpartyName: sepaForm.counterpartyName,
                      iban: sepaForm.counterpartyIban,
                      amountCents: Math.round((Number(sepaForm.amountEur || '0') || 0) * 100),
                      remittanceInfo: sepaForm.remittanceInfo,
                    },
                  ],
                },
                `XML SEPA ${sepaForm.type} generado correctamente.`,
              );
            }}
            className="rounded-none border border-black/10 bg-[#FFFFFF] p-5 space-y-3"
          >
            <h2 className="font-mono text-xs uppercase tracking-[0.08em]">Generador XML SEPA (ISO 20022)</h2>
            <select
              value={sepaForm.type}
              onChange={(e) => setSepaForm((s) => ({ ...s, type: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-xs"
            >
              <option value="pain.008">pain.008 · Adeudo directo</option>
              <option value="pain.001">pain.001 · Transferencia</option>
            </select>
            <input
              required
              placeholder="IBAN ordenante"
              value={sepaForm.initiatorIban}
              onChange={(e) => setSepaForm((s) => ({ ...s, initiatorIban: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-xs font-mono"
            />
            <input
              required
              placeholder="Contraparte"
              value={sepaForm.counterpartyName}
              onChange={(e) => setSepaForm((s) => ({ ...s, counterpartyName: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-xs"
            />
            <input
              required
              placeholder="IBAN contraparte"
              value={sepaForm.counterpartyIban}
              onChange={(e) => setSepaForm((s) => ({ ...s, counterpartyIban: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-xs font-mono"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.01"
                value={sepaForm.amountEur}
                onChange={(e) => setSepaForm((s) => ({ ...s, amountEur: e.target.value }))}
                className="w-full rounded-[2px] border border-black/15 px-2 py-1.5 text-xs"
              />
              <input
                type="date"
                value={sepaForm.executionDate}
                onChange={(e) => setSepaForm((s) => ({ ...s, executionDate: e.target.value }))}
                className="w-full rounded-[2px] border border-black/15 px-2 py-1.5 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-xs uppercase text-[#FFFFFF] cursor-pointer"
            >
              Generar XML SEPA
            </button>
          </form>

          <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-4">
            <div className="font-mono text-[10px] uppercase text-[#52565E] mb-2">Vista previa XML</div>
            <pre className="max-h-80 overflow-auto rounded-[2px] border border-black/10 bg-[#F9F9F9] p-3 font-mono text-[10px] text-[#050609]">
              {sepaXmlPreview || 'Pulsa "Generar XML SEPA" para previsualizar el fichero.'}
            </pre>
          </div>
        </div>
      ) : null}

      {tab === 'portal' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-5 space-y-4">
            <h2 className="font-mono text-xs uppercase tracking-[0.08em]">Secciones visibles del portal</h2>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(portalCfg.visibleSections).map(([sec, enabled]) => (
                <label key={sec} className="flex items-center gap-2 rounded-[2px] border border-black/10 px-3 py-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(enabled)}
                    onChange={(e) =>
                      setPortalCfg((prev) => ({
                        ...prev,
                        visibleSections: { ...prev.visibleSections, [sec]: e.target.checked },
                      }))
                    }
                    className="accent-[#E5412D]"
                  />
                  <span>{sec}</span>
                </label>
              ))}
            </div>

            <div className="space-y-2 border-t border-black/10 pt-3 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={portalCfg.onlinePaymentsEnabled}
                  onChange={(e) => setPortalCfg((p) => ({ ...p, onlinePaymentsEnabled: e.target.checked }))}
                  className="accent-[#E5412D]"
                />
                <span>Pagos online habilitados</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={portalCfg.digitalSignatureEnabled}
                  onChange={(e) => setPortalCfg((p) => ({ ...p, digitalSignatureEnabled: e.target.checked }))}
                  className="accent-[#E5412D]"
                />
                <span>Firma digital de documentos</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={portalCfg.digitalWaybillEnabled}
                  onChange={(e) => setPortalCfg((p) => ({ ...p, digitalWaybillEnabled: e.target.checked }))}
                  className="accent-[#E5412D]"
                />
                <span>Albarán digital con checklist</span>
              </label>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void savePortalConfig()}
              className="rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-xs uppercase text-[#FFFFFF] cursor-pointer"
            >
              Guardar configuración
            </button>
          </div>

          <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-5 space-y-3">
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#E5412D]">
              Vista previa de portal
            </div>
            <div className="rounded-none border border-black/10 bg-[#F9F9F9] p-4 space-y-3">
              <div className="text-base font-semibold text-[#050609]">
                {portalCfg.welcomeHeadline || 'Espacio operativo y documental'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(portalCfg.visibleSections)
                  .filter(([, v]) => v)
                  .map(([sec]) => (
                    <span key={sec} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-1 font-mono text-[10px]">
                      {sec}
                    </span>
                  ))}
              </div>
              <div className="flex flex-wrap gap-2 font-mono text-[10px] text-[#52565E]">
                <span>Pagos online: {portalCfg.onlinePaymentsEnabled ? 'ON' : 'OFF'}</span>
                <span>Firma: {portalCfg.digitalSignatureEnabled ? 'ON' : 'OFF'}</span>
                <span>Albarán digital: {portalCfg.digitalWaybillEnabled ? 'ON' : 'OFF'}</span>
              </div>
            </div>
          </div>
        </div>
      ) : null}
      {printDoc ? (
        <RentalPrintableDocumentModal
          doc={printDoc}
          companyName={data.fiscalSettings?.legalName ?? 'Productora EAR'}
          onClose={() => setPrintDoc(null)}
        />
      ) : null}
    </div>
  );
}
