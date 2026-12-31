'use client';

import React, { useMemo, useState } from 'react';
import {
  Archive,
  FileSpreadsheet,
  PackagePlus,
  RefreshCw,
  ShoppingCart,
  Wrench,
} from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface PurchasingOverviewData {
  tenantId: string;
  orders: Array<{
    id: string;
    code: string;
    type: string;
    supplierName: string;
    equipmentId: string | null;
    quantity: number;
    sourceIncidentId: string | null;
    status: string;
    approvedNetCents: number;
    approvedGrossCents: number;
    receivedAt: string | null;
    notes: string | null;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    supplierName: string;
    netCents: number;
    taxCents: number;
    grossCents: number;
    dueDate: string;
    status: string;
    paymentStatus: string;
    purchaseOrder: { id: string; code: string; type: string } | null;
  }>;
  disposals: Array<{
    id: string;
    quantity: number;
    reason: string;
    proceedsCents: number;
    netBookValueAtDisposalCents: number;
    disposalResultCents: number;
    disposedAt: string;
    equipment: { id: string; modelName: string; sku: string | null; serialNumber: string };
  }>;
  equipment: Array<{
    id: string;
    modelName: string;
    sku: string | null;
    serialNumber: string;
    quantityTotal: number;
    consignedUnits: number;
    netBookValueCents: number;
    condition: string;
  }>;
  openIncidents: Array<{
    id: string;
    code: string;
    description: string;
    estimatedCostCents: number | null;
    equipment: { id: string; modelName: string; sku: string | null };
  }>;
  statusCounts: Record<string, number>;
  totals: {
    totalApprovedNetCents: number;
    totalApprovedGrossCents: number;
    pendingInvoicesGrossCents: number;
    totalConsignedUnits: number;
    netDisposalResultCents: number;
  };
}

type TabKey = 'pedidos' | 'facturas' | 'consignas' | 'bajas';

function eur(cents: number): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
  }).format((cents || 0) / 100);
}

const ORDER_TYPES = [
  'SUBRENTAL',
  'STOCK_PURCHASE',
  'RESALE_PURCHASE',
  'CONSUMABLE',
  'TECHNICIAN',
  'TRANSPORT',
  'REPAIR',
  'CONSIGNMENT',
] as const;

const ORDER_STATUSES = [
  'DRAFT',
  'BLOCKED',
  'APPROVED',
  'PENDING',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'COMPLETED',
  'CANCELLED',
] as const;

export function AlmacenComprasClient({
  initialData,
  apiBase = '/api/admin/almacen/compras',
  showAdminNav = true,
}: {
  initialData: PurchasingOverviewData;
  apiBase?: string;
  showAdminNav?: boolean;
}) {
  const [data, setData] = useState<PurchasingOverviewData>(initialData);
  const [tab, setTab] = useState<TabKey>('pedidos');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [orderForm, setOrderForm] = useState({
    type: 'STOCK_PURCHASE',
    supplierName: '',
    equipmentId: initialData.equipment[0]?.id ?? '',
    quantity: '1',
    netEur: '0',
    notes: '',
  });

  const [invForm, setInvForm] = useState({
    invoiceNumber: '',
    supplierName: '',
    netEur: '100',
    taxEur: '21',
    dueDate: '2027-02-15',
  });

  const [dispForm, setDispForm] = useState({
    equipmentId: initialData.equipment[0]?.id ?? '',
    quantity: '1',
    reason: 'SOLD',
    proceedsEur: '0',
    notes: '',
  });

  const refresh = async () => {
    setBusy(true);
    try {
      const res = await fetch(apiBase, { signal: AbortSignal.timeout(8000) });
      const json = (await res.json()) as { ok?: boolean } & PurchasingOverviewData;
      if (res.ok && json.ok) setData(json);
    } catch {
      setFeedback({ kind: 'err', text: 'No se pudo actualizar Compras.' });
    } finally {
      setBusy(false);
    }
  };

  const mutate = async (method: 'POST' | 'PATCH', entity: string, payload: unknown, okMsg: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(apiBase, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity, data: payload }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; errorCode?: string };
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'err', text: json.message ?? json.errorCode ?? 'Error en la operación.' });
        return;
      }
      setFeedback({ kind: 'ok', text: okMsg });
      await refresh();
    } catch {
      setFeedback({ kind: 'err', text: 'Error de conexión. Inténtalo de nuevo.' });
    } finally {
      setBusy(false);
    }
  };

  const filteredOrders = useMemo(
    () => (statusFilter === 'ALL' ? data.orders : data.orders.filter((o) => o.status === statusFilter)),
    [data.orders, statusFilter],
  );

  const filteredGrossCents = useMemo(
    () => filteredOrders.reduce((sum, o) => sum + o.approvedGrossCents, 0),
    [filteredOrders],
  );

  return (
    <div className="space-y-6 bg-[#F9F9F9] text-[#050609]">
      <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
              Compras y activos · {data.tenantId}
            </p>
            <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.03em] text-[#050609]">
              Pedidos, facturas, consignas y bajas
            </h1>
            <p className="mt-1 text-sm text-[#52565E]">
              Actualización de stock al recibir pedidos, control de facturas de proveedor y cálculo de bajas contables.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 font-mono text-xs uppercase text-[#050609] hover:border-[#E5412D] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        {showAdminNav ? <AlmacenSubNav active="compras" /> : null}

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Compras comprometidas', value: eur(data.totals.totalApprovedGrossCents) },
            { label: 'Facturas pendientes pago', value: eur(data.totals.pendingInvoicesGrossCents) },
            { label: 'Unidades en consigna', value: String(data.totals.totalConsignedUnits) },
            { label: 'Resultado neto bajas', value: eur(data.totals.netDisposalResultCents) },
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
            { id: 'pedidos', label: `Pedidos (${data.orders.length})`, icon: ShoppingCart },
            { id: 'facturas', label: `Facturas proveedor (${data.invoices.length})`, icon: FileSpreadsheet },
            { id: 'consignas', label: `Consignas (${data.totals.totalConsignedUnits})`, icon: PackagePlus },
            { id: 'bajas', label: `Bajas (${data.disposals.length})`, icon: Archive },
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
                  : 'border-black/15 bg-[#FFFFFF] text-[#52565E] hover:border-[#E5412D] hover:text-[#050609]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'pedidos' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`rounded-[2px] border px-2.5 py-1 font-mono text-[10px] uppercase cursor-pointer ${
                statusFilter === 'ALL'
                  ? 'border-[#E5412D] bg-[#E5412D] text-[#FFFFFF]'
                  : 'border-black/15 bg-[#FFFFFF] text-[#52565E]'
              }`}
            >
              Todos ({data.orders.length})
            </button>
            {ORDER_STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-[2px] border px-2.5 py-1 font-mono text-[10px] uppercase cursor-pointer ${
                  statusFilter === st
                    ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]'
                    : 'border-black/10 bg-[#FFFFFF] text-[#52565E]'
                }`}
              >
                {st} ({data.statusCounts[st] ?? 0})
              </button>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const net = Math.round((Number(orderForm.netEur || '0') || 0) * 100);
                  void mutate(
                    'POST',
                    'order',
                    {
                      type: orderForm.type,
                      supplierName: orderForm.supplierName,
                      equipmentId: orderForm.equipmentId || null,
                      quantity: Math.max(1, Number(orderForm.quantity) || 1),
                      approvedNetCents: net,
                      approvedGrossCents: Math.round((net * 121) / 100),
                      notes: orderForm.notes || null,
                    },
                    'Pedido de compra registrado.',
                  );
                  setOrderForm((s) => ({ ...s, supplierName: '', notes: '' }));
                }}
                className="rounded-none border border-black/10 bg-[#FFFFFF] p-4 space-y-3"
              >
                <h2 className="font-mono text-xs uppercase tracking-[0.08em]">Nuevo pedido</h2>
                <select
                  value={orderForm.type}
                  onChange={(e) => setOrderForm((s) => ({ ...s, type: e.target.value }))}
                  className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-xs"
                >
                  {ORDER_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Proveedor"
                  value={orderForm.supplierName}
                  onChange={(e) => setOrderForm((s) => ({ ...s, supplierName: e.target.value }))}
                  className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
                />
                <select
                  value={orderForm.equipmentId}
                  onChange={(e) => setOrderForm((s) => ({ ...s, equipmentId: e.target.value }))}
                  className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-xs"
                >
                  <option value="">Sin equipo vinculado</option>
                  {data.equipment.map((eq) => (
                    <option key={eq.id} value={eq.id}>
                      {eq.modelName} ({eq.quantityTotal} ud.)
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="1"
                    value={orderForm.quantity}
                    onChange={(e) => setOrderForm((s) => ({ ...s, quantity: e.target.value }))}
                    placeholder="Cant."
                    className="w-full rounded-[2px] border border-black/15 px-2 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={orderForm.netEur}
                    onChange={(e) => setOrderForm((s) => ({ ...s, netEur: e.target.value }))}
                    placeholder="Neto €"
                    className="w-full rounded-[2px] border border-black/15 px-2 py-1.5 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-xs uppercase text-[#FFFFFF] cursor-pointer"
                >
                  Crear pedido
                </button>
              </form>

              {data.openIncidents.length > 0 ? (
                <div className="rounded-none border border-black/10 bg-[#FFFFFF] p-4 space-y-2">
                  <h3 className="flex items-center gap-1.5 font-mono text-[11px] uppercase text-[#E5412D]">
                    <Wrench className="h-3.5 w-3.5" /> Convertir desde parte de daños
                  </h3>
                  {data.openIncidents.slice(0, 4).map((inc) => (
                    <div key={inc.id} className="flex items-center justify-between gap-2 border-t border-black/10 pt-2 text-xs">
                      <div className="min-w-0">
                        <div className="truncate font-medium">{inc.equipment.modelName}</div>
                        <div className="font-mono text-[10px] text-[#52565E]">{inc.code}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void mutate(
                            'POST',
                            'order_from_incident',
                            { incidentId: inc.id, supplierName: 'Servicio técnico oficial' },
                            `Pedido de reparación creado desde ${inc.code}.`,
                          )
                        }
                        className="shrink-0 rounded-[2px] border border-[#050609] px-2 py-1 font-mono text-[10px] uppercase hover:bg-[#050609] hover:text-[#FFFFFF] cursor-pointer"
                      >
                        Pedir reparación
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="lg:col-span-2 rounded-none border border-black/10 bg-[#FFFFFF] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono uppercase text-[10px] text-[#52565E]">
                  <tr>
                    <th className="p-3">Código / Tipo</th>
                    <th className="p-3">Proveedor</th>
                    <th className="p-3 text-right">Cant.</th>
                    <th className="p-3 text-right">Bruto</th>
                    <th className="p-3">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10">
                  {filteredOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="p-3">
                        <div className="font-mono font-semibold">{o.code}</div>
                        <div className="font-mono text-[10px] text-[#52565E]">{o.type}</div>
                      </td>
                      <td className="p-3">{o.supplierName}</td>
                      <td className="p-3 text-right font-mono">{o.quantity}</td>
                      <td className="p-3 text-right font-mono">{eur(o.approvedGrossCents)}</td>
                      <td className="p-3">
                        <select
                          aria-label="Cambiar estado de pedido"
                          value={o.status}
                          onChange={(e) =>
                            void mutate('PATCH', 'order', { id: o.id, status: e.target.value }, `Pedido ${o.code} actualizado.`)
                          }
                          className="rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px]"
                        >
                          {ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t border-black/15 bg-[#F9F9F9] font-mono text-xs">
                  <tr>
                    <td colSpan={3} className="p-3 text-[#52565E]">
                      Total ({filteredOrders.length} pedidos)
                    </td>
                    <td className="p-3 text-right font-semibold">{eur(filteredGrossCents)}</td>
                    <td className="p-3" />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'facturas' ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const net = Math.round((Number(invForm.netEur || '0') || 0) * 100);
              const tax = Math.round((Number(invForm.taxEur || '0') || 0) * 100);
              void mutate(
                'POST',
                'invoice',
                {
                  invoiceNumber: invForm.invoiceNumber,
                  supplierName: invForm.supplierName,
                  netCents: net,
                  taxCents: tax,
                  grossCents: net + tax,
                  dueDate: invForm.dueDate,
                },
                'Factura de proveedor registrada.',
              );
              setInvForm((s) => ({ ...s, invoiceNumber: '', supplierName: '' }));
            }}
            className="rounded-none border border-black/10 bg-[#FFFFFF] p-4 space-y-3"
          >
            <h2 className="font-mono text-xs uppercase tracking-[0.08em]">Nueva factura proveedor</h2>
            <input
              required
              placeholder="N.º de factura"
              value={invForm.invoiceNumber}
              onChange={(e) => setInvForm((s) => ({ ...s, invoiceNumber: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Proveedor"
              value={invForm.supplierName}
              onChange={(e) => setInvForm((s) => ({ ...s, supplierName: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.01"
                value={invForm.netEur}
                onChange={(e) => setInvForm((s) => ({ ...s, netEur: e.target.value }))}
                placeholder="Neto €"
                className="w-full rounded-[2px] border border-black/15 px-2 py-1.5 text-xs"
              />
              <input
                type="number"
                step="0.01"
                value={invForm.taxEur}
                onChange={(e) => setInvForm((s) => ({ ...s, taxEur: e.target.value }))}
                placeholder="Impuestos €"
                className="w-full rounded-[2px] border border-black/15 px-2 py-1.5 text-xs"
              />
            </div>
            <input
              type="date"
              value={invForm.dueDate}
              onChange={(e) => setInvForm((s) => ({ ...s, dueDate: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-xs uppercase text-[#FFFFFF] cursor-pointer"
            >
              Guardar factura
            </button>
          </form>

          <div className="lg:col-span-2 rounded-none border border-black/10 bg-[#FFFFFF] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono uppercase text-[10px] text-[#52565E]">
                <tr>
                  <th className="p-3">N.º Factura</th>
                  <th className="p-3">Proveedor</th>
                  <th className="p-3 text-right">Bruto</th>
                  <th className="p-3">Estado</th>
                  <th className="p-3">Pago</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {data.invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="p-3 font-mono font-semibold">{inv.invoiceNumber}</td>
                    <td className="p-3">{inv.supplierName}</td>
                    <td className="p-3 text-right font-mono">{eur(inv.grossCents)}</td>
                    <td className="p-3">
                      <select
                        value={inv.status}
                        aria-label="Cambiar estado de factura"
                        onChange={(e) =>
                          void mutate('PATCH', 'invoice', { id: inv.id, status: e.target.value }, 'Estado de factura actualizado.')
                        }
                        className="rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px]"
                      >
                        {['DRAFT', 'VALIDATED', 'CANCELLED'].map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3">
                      <select
                        value={inv.paymentStatus}
                        aria-label="Cambiar estado de pago"
                        onChange={(e) =>
                          void mutate('PATCH', 'invoice', { id: inv.id, paymentStatus: e.target.value }, 'Pago actualizado.')
                        }
                        className="rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px]"
                      >
                        {['PENDING', 'SCHEDULED', 'PAID'].map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === 'consignas' ? (
        <div className="rounded-none border border-black/10 bg-[#FFFFFF] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono uppercase text-[10px] text-[#52565E]">
              <tr>
                <th className="p-3">Equipo</th>
                <th className="p-3 text-right">Stock total</th>
                <th className="p-3 text-right">Consigna</th>
                <th className="p-3 text-right">Ajustar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/10">
              {data.equipment.map((eq) => (
                <tr key={eq.id}>
                  <td className="p-3 font-medium">{eq.modelName}</td>
                  <td className="p-3 text-right font-mono">{eq.quantityTotal}</td>
                  <td className="p-3 text-right font-mono font-semibold">{eq.consignedUnits}</td>
                  <td className="p-3 text-right">
                    <div className="inline-flex gap-1">
                      <button
                        type="button"
                        onClick={() => void mutate('PATCH', 'consignment', { equipmentId: eq.id, deltaUnits: 1 }, 'Consigna incrementada.')}
                        className="rounded-[2px] border border-black/15 px-2 py-0.5 font-mono text-xs hover:border-[#E5412D] cursor-pointer"
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        disabled={eq.consignedUnits <= 0}
                        onClick={() => void mutate('PATCH', 'consignment', { equipmentId: eq.id, deltaUnits: -1 }, 'Consigna reducida.')}
                        className="rounded-[2px] border border-black/15 px-2 py-0.5 font-mono text-xs disabled:opacity-40 cursor-pointer"
                      >
                        -1
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {tab === 'bajas' ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void mutate(
                'POST',
                'disposal',
                {
                  equipmentId: dispForm.equipmentId || data.equipment[0]?.id,
                  quantity: Math.max(1, Number(dispForm.quantity) || 1),
                  reason: dispForm.reason,
                  proceedsCents: Math.round((Number(dispForm.proceedsEur || '0') || 0) * 100),
                  notes: dispForm.notes || null,
                },
                'Baja de equipo registrada con resultado contable.',
              );
            }}
            className="rounded-none border border-black/10 bg-[#FFFFFF] p-4 space-y-3"
          >
            <h2 className="font-mono text-xs uppercase tracking-[0.08em]">Registrar baja de equipo</h2>
            <select
              value={dispForm.equipmentId || data.equipment[0]?.id || ''}
              onChange={(e) => setDispForm((s) => ({ ...s, equipmentId: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-xs"
            >
              {data.equipment.map((eq) => (
                <option key={eq.id} value={eq.id}>
                  {eq.modelName} ({eq.quantityTotal} ud. · VNC {eur(eq.netBookValueCents)})
                </option>
              ))}
            </select>
            <select
              value={dispForm.reason}
              onChange={(e) => setDispForm((s) => ({ ...s, reason: e.target.value }))}
              className="w-full rounded-[2px] border border-black/15 px-3 py-2 text-xs"
            >
              <option value="SOLD">Venta</option>
              <option value="SCRAPPED">Chatarra / desguace</option>
              <option value="LOST">Pérdida</option>
              <option value="STOLEN">Robo</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="1"
                value={dispForm.quantity}
                onChange={(e) => setDispForm((s) => ({ ...s, quantity: e.target.value }))}
                className="w-full rounded-[2px] border border-black/15 px-2 py-1.5 text-xs"
              />
              <input
                type="number"
                step="0.01"
                min="0"
                value={dispForm.proceedsEur}
                onChange={(e) => setDispForm((s) => ({ ...s, proceedsEur: e.target.value }))}
                placeholder="Ingreso €"
                className="w-full rounded-[2px] border border-black/15 px-2 py-1.5 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy || data.equipment.length === 0}
              className="w-full rounded-[2px] bg-[#E5412D] px-4 py-2 font-mono text-xs uppercase text-[#FFFFFF] cursor-pointer"
            >
              Ejecutar baja
            </button>
          </form>

          <div className="lg:col-span-2 rounded-none border border-black/10 bg-[#FFFFFF] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono uppercase text-[10px] text-[#52565E]">
                <tr>
                  <th className="p-3">Equipo</th>
                  <th className="p-3">Motivo</th>
                  <th className="p-3 text-right">Ingreso</th>
                  <th className="p-3 text-right">Valor libro</th>
                  <th className="p-3 text-right">Resultado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {data.disposals.map((d) => (
                  <tr key={d.id}>
                    <td className="p-3 font-medium">
                      {d.equipment.modelName} × {d.quantity}
                    </td>
                    <td className="p-3 font-mono text-[10px]">{d.reason}</td>
                    <td className="p-3 text-right font-mono">{eur(d.proceedsCents)}</td>
                    <td className="p-3 text-right font-mono">{eur(d.netBookValueAtDisposalCents)}</td>
                    <td className={`p-3 text-right font-mono font-semibold ${d.disposalResultCents < 0 ? 'text-[#E5412D]' : 'text-emerald-800'}`}>
                      {eur(d.disposalResultCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
