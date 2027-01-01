'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  FilePlus2,
  PenLine,
  Plus,
  Printer,
  RotateCcw,
  X,
} from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';
import {
  RentalPrintableDocumentModal,
  type PrintableDocumentData,
} from '@/components/admin/almacen/RentalPrintableDocumentModal';
import { DigitalSignatureModal } from '@/features/contracts/ui/DigitalSignatureModal';

export interface OrderLineDto {
  readonly id: string;
  readonly resourceType: string;
  readonly transactionType: string;
  readonly status: string;
  readonly statusHistory: Array<{ status: string; at: string; actor?: string; note?: string }>;
  readonly position: number;
  readonly addedDuringDelivery: boolean;
  readonly itemId: string | null;
  readonly itemName: string;
  readonly quantity: number;
  readonly rentalDays: number;
  readonly unitPriceCents: number;
  readonly unitInternalCostCents: number;
  readonly unitExternalCostCents: number;
  readonly linePriceCents: number;
  readonly free: boolean;
  readonly notes: string | null;
}

export interface ProfitLayerDto {
  readonly revenueCents: number;
  readonly externalCostCents: number;
  readonly internalCostCents: number;
  readonly totalCostCents: number;
  readonly marginCents: number;
  readonly marginBps: number;
}

export interface UtilizationBucketDto {
  readonly lineCount: number;
  readonly totalUnits: number;
  readonly activeUnits: number;
  readonly completedUnits: number;
  readonly utilizationBps: number;
  readonly revenueCents: number;
}

export interface OrderItemDto {
  readonly id: string;
  readonly orderNumber: string;
  readonly status: string;
  readonly uiBucket: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly rentalDays: number;
  readonly projectId: string | null;
  readonly project: { id: string; projectNumber: string; name: string; color: string } | null;
  readonly customerName: string;
  readonly customerNif: string | null;
  readonly subTotalCents: number;
  readonly discountCents: number;
  readonly taxesCents: number;
  readonly netCents: number;
  readonly grossCents: number;
  readonly taxKind: string;
  readonly lines: OrderLineDto[];
  readonly profitability: {
    readonly virtual: ProfitLayerDto;
    readonly prevista: ProfitLayerDto;
    readonly real: ProfitLayerDto;
    readonly byGroup: Array<{
      resourceType: string;
      virtual: ProfitLayerDto;
      prevista: ProfitLayerDto;
      real: ProfitLayerDto;
    }>;
  };
  readonly utilizationStats: {
    readonly item: UtilizationBucketDto;
    readonly space: UtilizationBucketDto;
    readonly vehicle: UtilizationBucketDto;
    readonly personnel: UtilizationBucketDto;
    readonly service: UtilizationBucketDto;
  };
}

export interface OrdersOverviewData {
  readonly tenantId: string;
  readonly orders: OrderItemDto[];
  readonly bucketCounts: Record<string, number>;
  readonly summary: {
    readonly totalOrders: number;
    readonly virtualRevenueCents: number;
    readonly previstaMarginCents: number;
    readonly realMarginCents: number;
  };
}

export interface SalesDocLineDto {
  readonly id?: string;
  readonly itemName: string;
  readonly resourceType?: string;
  readonly quantity: number;
  readonly rentalDays?: number;
  readonly unitPriceCents: number;
  readonly linePriceCents: number;
  readonly notes?: string | null;
}

export interface SalesDocsOverviewData {
  readonly tenantId: string;
  readonly quotes: Array<{
    id: string;
    quoteNumber: string;
    versionNumber: number;
    status: string;
    operativeStatus: string;
    issueDate: string | Date;
    customerName: string;
    customerNif: string | null;
    orderId: string | null;
    subTotalCents: number;
    discountCents: number;
    taxesCents: number;
    netCents: number;
    grossCents: number;
    notes: string | null;
    lines: SalesDocLineDto[];
  }>;
  readonly proformas: Array<{
    id: string;
    proformaNumber: string;
    status: string;
    operativeStatus: string;
    issueDate: string | Date;
    customerName: string;
    customerNif: string | null;
    orderId: string | null;
    subTotalCents: number;
    discountCents: number;
    taxesCents: number;
    netCents: number;
    grossCents: number;
    notes: string | null;
    lines: SalesDocLineDto[];
  }>;
  readonly contracts: Array<{
    id: string;
    contractNumber: string;
    status: string;
    operativeStatus: string;
    signed: boolean;
    signedAt: string | Date | null;
    signerName: string | null;
    signatureDataUrl: string | null;
    signatureHash: string | null;
    customerName: string;
    customerNif: string | null;
    orderId: string | null;
    contractDate: string | Date;
    grossCents: number;
    termsText: string | null;
    notes: string | null;
    lines: SalesDocLineDto[];
  }>;
  readonly creditNotes: Array<{
    id: string;
    creditNoteNumber: string;
    status: string;
    issueDate: string | Date;
    customerName: string;
    customerNif: string | null;
    subTotalCents: number;
    taxesCents: number;
    netCents: number;
    grossCents: number;
    reason: string | null;
    verifactuStatus: string;
    lines: SalesDocLineDto[];
  }>;
  readonly invoices: Array<{
    id: string;
    docNumber: string;
    series: string;
    status: string;
    paymentStatus: string;
    computedPaymentStatus?: string;
    issuedAt: string | Date;
    customerName: string;
    customerNif: string | null;
    netCents: number;
    taxCents: number;
    grossCents: number;
    totalPaidCents: number;
    lines: SalesDocLineDto[];
  }>;
}

const BUCKETS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'ALL', label: 'Todos' },
  { id: 'draft', label: 'Borrador' },
  { id: 'reserved', label: 'Reservado' },
  { id: 'prepared', label: 'Preparado' },
  { id: 'in_use', label: 'En uso' },
  { id: 'returned', label: 'Devuelto' },
  { id: 'completed', label: 'Completado' },
  { id: 'cancelled', label: 'Cancelado' },
];

const RESOURCE_TYPES: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'item', label: 'Artículo' },
  { value: 'kit', label: 'Kit / Pack' },
  { value: 'space', label: 'Espacio' },
  { value: 'vehicle', label: 'Vehículo' },
  { value: 'personnel', label: 'Personal' },
  { value: 'service', label: 'Servicio' },
  { value: 'custom', label: 'Concepto libre' },
  { value: 'additional_cost', label: 'Coste adicional' },
  { value: 'section', label: 'Sección' },
  { value: 'type_group', label: 'Agrupador' },
];

const LINE_STATUSES: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'draft', label: 'Borrador' },
  { value: 'reserved', label: 'Reservado' },
  { value: 'prepared', label: 'Preparado' },
  { value: 'picked_up', label: 'Entregado' },
  { value: 'sold', label: 'Vendido' },
  { value: 'returned', label: 'Devuelto' },
  { value: 'checked_in', label: 'Revisado' },
  { value: 'cancelled', label: 'Cancelado' },
  { value: 'lost', label: 'Perdido' },
];

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  unpaid: 'Pendiente',
  partially_paid: 'Pago parcial',
  paid: 'Pagada',
  overpaid: 'Sobrepagada',
  overdue: 'Vencida',
  voided: 'Anulada',
};

function fmtEur(cents: number): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
  }).format((cents || 0) / 100);
}

function fmtPct(bps: number): string {
  return `${(bps / 100).toFixed(1).replace('.', ',')} %`;
}

function fmtDate(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
}

function parseEurosToCents(val: string): number {
  const n = Number(val.replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
}

type MainTab = 'orders' | 'deliveries' | 'returns' | 'lines' | 'docs';
type DocSubTab = 'quotes' | 'proformas' | 'contracts' | 'creditNotes' | 'invoices';

export function AlmacenTrabajosClient({
  initialOrders,
  initialDocs,
  projects = [],
  ordersApiBase = '/api/admin/almacen/trabajos',
  docsApiBase = '/api/admin/almacen/documentos',
  embeddedInPortal = false,
  digitalSignatureEnabled = true,
  visibleDocTabs,
  companyName = 'Productora EAR',
}: {
  readonly initialOrders: OrdersOverviewData;
  readonly initialDocs: SalesDocsOverviewData;
  readonly projects?: ReadonlyArray<{ id: string; projectNumber: string; name: string }>;
  readonly ordersApiBase?: string;
  readonly docsApiBase?: string;
  readonly embeddedInPortal?: boolean;
  readonly digitalSignatureEnabled?: boolean;
  readonly visibleDocTabs?: ReadonlyArray<DocSubTab>;
  readonly companyName?: string;
}): React.JSX.Element {
  const [ordersData, setOrdersData] = useState<OrdersOverviewData>(initialOrders);
  const [docsData, setDocsData] = useState<SalesDocsOverviewData>(initialDocs);
  const [mainTab, setMainTab] = useState<MainTab>('orders');
  const allowedDocTabs: ReadonlyArray<DocSubTab> = visibleDocTabs ?? [
    'quotes',
    'proformas',
    'contracts',
    'creditNotes',
    'invoices',
  ];
  const [docTab, setDocTab] = useState<DocSubTab>(allowedDocTabs[0] ?? 'quotes');
  const [bucketFilter, setBucketFilter] = useState<string>('ALL');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(initialOrders.orders[0]?.id ?? null);
  const [profitLayer, setProfitLayer] = useState<'virtual' | 'prevista' | 'real'>('virtual');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [signModalOpen, setSignModalOpen] = useState(false);
  const [printDoc, setPrintDoc] = useState<PrintableDocumentData | null>(null);

  // Form nuevo trabajo
  const [orderForm, setOrderForm] = useState({
    customerName: '',
    customerNif: '',
    projectId: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    discountEuros: '0',
    notes: '',
  });

  // Form nueva línea
  const [lineForm, setLineForm] = useState({
    resourceType: 'item',
    transactionType: 'rental',
    itemName: '',
    quantity: '1',
    unitPriceEuros: '120',
    unitInternalCostEuros: '30',
    unitExternalCostEuros: '0',
  });

  // Form documento comercial rápido
  const [docForm, setDocForm] = useState({
    kind: 'quote' as 'quote' | 'proforma' | 'contract' | 'credit_note',
    customerName: '',
    customerNif: '',
    itemName: 'Producción audiovisual completa',
    amountEuros: '1000',
    reason: '',
  });

  // Firma manuscrita de contrato
  const [signingContractId, setSigningContractId] = useState<string | null>(null);
  const [signerName, setSignerName] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const selectedOrder = useMemo(
    () => ordersData.orders.find((o) => o.id === selectedOrderId) ?? ordersData.orders[0] ?? null,
    [ordersData.orders, selectedOrderId],
  );

  const filteredOrders = useMemo(() => {
    let base = ordersData.orders;
    if (mainTab === 'deliveries') {
      base = base.filter((o) => ['reserved', 'prepared'].includes(o.uiBucket));
    } else if (mainTab === 'returns') {
      base = base.filter((o) => ['in_use', 'returned'].includes(o.uiBucket));
    }
    if (bucketFilter !== 'ALL') {
      base = base.filter((o) => o.uiBucket === bucketFilter);
    }
    return base;
  }, [ordersData.orders, mainTab, bucketFilter]);

  async function reloadAll(): Promise<void> {
    const [oRes, dRes] = await Promise.all([
      fetch(ordersApiBase, { cache: 'no-store', signal: AbortSignal.timeout(8000) }),
      fetch(docsApiBase, { cache: 'no-store', signal: AbortSignal.timeout(8000) }),
    ]);
    if (oRes.ok) {
      const oJson = await oRes.json();
      if (oJson.ok) {
        setOrdersData({
          tenantId: oJson.tenantId,
          orders: oJson.orders ?? [],
          bucketCounts: oJson.bucketCounts ?? {},
          summary: oJson.summary,
        });
      }
    }
    if (dRes.ok) {
      const dJson = await dRes.json();
      if (dJson.ok) {
        setDocsData({
          tenantId: dJson.tenantId,
          quotes: dJson.quotes ?? [],
          proformas: dJson.proformas ?? [],
          contracts: dJson.contracts ?? [],
          creditNotes: dJson.creditNotes ?? [],
          invoices: dJson.invoices ?? [],
        });
      }
    }
  }

  async function handleCreateOrder(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(ordersApiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          action: 'order',
          data: {
            customerName: orderForm.customerName,
            customerNif: orderForm.customerNif || null,
            projectId: orderForm.projectId || null,
            startDate: orderForm.startDate,
            endDate: orderForm.endDate,
            discountCents: parseEurosToCents(orderForm.discountEuros),
            notes: orderForm.notes || null,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'error', text: json.message ?? 'No se pudo crear el trabajo.' });
        return;
      }
      setOrderForm((p) => ({ ...p, customerName: '', customerNif: '', notes: '' }));
      await reloadAll();
      if (json.item?.id) setSelectedOrderId(json.item.id);
      setFeedback({ kind: 'ok', text: `Trabajo ${json.item?.orderNumber ?? ''} creado.` });
    } finally {
      setSaving(false);
    }
  }

  async function handleAddLine(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!selectedOrder || !lineForm.itemName.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(ordersApiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          action: 'line',
          data: {
            orderId: selectedOrder.id,
            resourceType: lineForm.resourceType,
            transactionType: lineForm.transactionType,
            itemName: lineForm.itemName.trim(),
            quantity: Math.max(1, Number(lineForm.quantity) || 1),
            unitPriceCents: parseEurosToCents(lineForm.unitPriceEuros),
            unitInternalCostCents: parseEurosToCents(lineForm.unitInternalCostEuros),
            unitExternalCostCents: parseEurosToCents(lineForm.unitExternalCostEuros),
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'error', text: json.message ?? 'No se pudo añadir la línea.' });
        return;
      }
      setLineForm((p) => ({ ...p, itemName: '' }));
      await reloadAll();
      setFeedback({ kind: 'ok', text: 'Línea añadida y rentabilidad recalculada.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleLineStatus(lineId: string, status: string): Promise<void> {
    const res = await fetch(ordersApiBase, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ action: 'transition_line', data: { lineId, status } }),
    });
    if (res.ok) await reloadAll();
  }

  async function handleOrderAction(orderId: string, action: 'reserve' | 'unreserve' | 'cancel' | 'archive'): Promise<void> {
    const res = await fetch(ordersApiBase, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ action, id: orderId }),
    });
    if (res.ok) {
      await reloadAll();
      setFeedback({ kind: 'ok', text: 'Estado del trabajo actualizado.' });
    }
  }

  async function handleCreateDoc(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (embeddedInPortal) return;
    setSaving(true);
    setFeedback(null);
    const amountCents = parseEurosToCents(docForm.amountEuros);
    const customerName = docForm.customerName.trim() || selectedOrder?.customerName || '';
    if (!customerName) {
      setFeedback({ kind: 'error', text: 'Indica el nombre del cliente.' });
      setSaving(false);
      return;
    }

    let payload: Record<string, unknown>;
    if (docForm.kind === 'quote' || docForm.kind === 'proforma') {
      payload = {
        action: docForm.kind,
        data: {
          customerName,
          customerNif: docForm.customerNif || null,
          orderId: selectedOrder?.id ?? null,
          projectId: selectedOrder?.projectId ?? null,
          lines: [
            {
              resourceType: 'service',
              transactionType: 'rental',
              itemName: docForm.itemName || 'Servicio audiovisual',
              quantity: 1,
              rentalDays: 1,
              unitPriceCents: amountCents,
            },
          ],
        },
      };
    } else if (docForm.kind === 'contract') {
      payload = {
        action: 'contract',
        data: {
          customerName,
          customerNif: docForm.customerNif || null,
          orderId: selectedOrder?.id ?? null,
          projectId: selectedOrder?.projectId ?? null,
          grossCents: amountCents,
        },
      };
    } else {
      payload = {
        action: 'credit_note',
        data: {
          customerName,
          customerNif: docForm.customerNif || null,
          orderId: selectedOrder?.id ?? null,
          projectId: selectedOrder?.projectId ?? null,
          netCents: amountCents,
          reason: docForm.reason || 'Ajuste comercial',
        },
      };
    }

    try {
      const res = await fetch(docsApiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ kind: 'error', text: json.message ?? 'No se pudo emitir el documento.' });
        return;
      }
      await reloadAll();
      setMainTab('docs');
      setDocTab(
        docForm.kind === 'quote'
          ? 'quotes'
          : docForm.kind === 'proforma'
            ? 'proformas'
            : docForm.kind === 'contract'
              ? 'contracts'
              : 'creditNotes',
      );
      setFeedback({ kind: 'ok', text: 'Documento comercial creado.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleDocPatch(action: string, id: string, extra?: Record<string, unknown>): Promise<void> {
    setFeedback(null);
    const res = await fetch(docsApiBase, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ action, id, ...(extra ? { data: extra } : {}) }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setFeedback({ kind: 'error', text: json.message ?? 'Acción no disponible.' });
      return;
    }
    await reloadAll();
    setFeedback({ kind: 'ok', text: 'Documento actualizado.' });
  }

  function startDraw(e: React.PointerEvent<HTMLCanvasElement>): void {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.strokeStyle = '#050609';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    drawingRef.current = true;
  }

  function moveDraw(e: React.PointerEvent<HTMLCanvasElement>): void {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  }

  function endDraw(): void {
    drawingRef.current = false;
  }

  function clearCanvas(): void {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  async function submitContractSignature(): Promise<void> {
    if (!signingContractId || !canvasRef.current || signerName.trim().length < 2) return;
    const signatureDataUrl = canvasRef.current.toDataURL('image/png');
    await handleDocPatch('contract_sign', signingContractId, {
      id: signingContractId,
      signerName: signerName.trim(),
      signatureDataUrl,
    });
    setSigningContractId(null);
    setSignerName('');
  }

  const activeLayer = selectedOrder ? selectedOrder.profitability[profitLayer] : null;

  return (
    <div className={embeddedInPortal ? 'space-y-6' : 'min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]'}>
      <div className={embeddedInPortal ? 'space-y-6' : 'mx-auto max-w-7xl space-y-6'}>
        {!embeddedInPortal ? (
          <header className="border-b border-black/10 pb-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">
                  Operativa Comercial & Documental
                </p>
                <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
                  <Briefcase strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
                  Trabajos & Documentos
                </h1>
              </div>
              <p className="max-w-md text-[14px] text-[#52565E]">
                Control de líneas, entregas, devoluciones, rentabilidad en 3 capas y documentos listos para imprimir o firmar.
              </p>
            </div>
            <AlmacenSubNav active="trabajos" />
          </header>
        ) : null}

        {feedback ? (
          <div
            className={`flex items-center justify-between rounded-[2px] border px-4 py-2.5 text-[13px] ${
              feedback.kind === 'ok'
                ? 'border-[#050609]/20 bg-[#F9F9F9] text-[#050609]'
                : 'border-[#E5412D]/40 bg-[#E5412D]/10 text-[#C9301F]'
            }`}
          >
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
              <X strokeWidth={1.5} className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {/* KPIs globales */}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Trabajos</p>
            <p className="mt-2 font-mono text-[26px] font-semibold">{ordersData.summary.totalOrders}</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Ingreso estimado</p>
            <p className="mt-2 font-mono text-[26px] font-semibold">{fmtEur(ordersData.summary.virtualRevenueCents)}</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Margen previsto</p>
            <p className="mt-2 font-mono text-[26px] font-semibold">{fmtEur(ordersData.summary.previstaMarginCents)}</p>
          </div>
          <div className="border border-black/10 bg-[#F9F9F9] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">Margen real</p>
            <p className="mt-2 font-mono text-[26px] font-semibold text-[#E5412D]">
              {fmtEur(ordersData.summary.realMarginCents)}
            </p>
          </div>
        </section>

        {/* Navegación principal */}
        <div className="flex flex-wrap gap-2 border-b border-black/10 pb-3">
          {([
            ['orders', 'Trabajos'],
            ['deliveries', 'Entregas'],
            ['returns', 'Devoluciones'],
            ['lines', 'Líneas y Rentabilidad'],
            ['docs', 'Documentos de Venta'],
          ] as Array<[MainTab, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMainTab(id)}
              className={`cursor-pointer rounded-[2px] border px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.06em] ${
                mainTab === id
                  ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]'
                  : 'border-black/15 bg-[#FFFFFF] text-[#52565E] hover:border-[#E5412D]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mainTab !== 'docs' ? (
          <div className="space-y-6">
            {/* Alta rápida de trabajo */}
            <form onSubmit={handleCreateOrder} className="grid gap-3 border border-black/15 bg-[#FFFFFF] p-4 sm:grid-cols-6">
              <input
                required
                value={orderForm.customerName}
                onChange={(e) => setOrderForm((p) => ({ ...p, customerName: e.target.value }))}
                placeholder="Cliente"
                className="rounded-[2px] border border-black/15 px-3 py-2 text-[13px] sm:col-span-2"
              />
              <select
                value={orderForm.projectId}
                onChange={(e) => setOrderForm((p) => ({ ...p, projectId: e.target.value }))}
                className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 text-[13px]"
              >
                <option value="">Sin proyecto</option>
                {projects.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.projectNumber} · {pr.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={orderForm.startDate}
                onChange={(e) => setOrderForm((p) => ({ ...p, startDate: e.target.value }))}
                className="rounded-[2px] border border-black/15 px-2.5 py-2 font-mono text-[12px]"
              />
              <input
                type="date"
                value={orderForm.endDate}
                onChange={(e) => setOrderForm((p) => ({ ...p, endDate: e.target.value }))}
                className="rounded-[2px] border border-black/15 px-2.5 py-2 font-mono text-[12px]"
              />
              <button
                type="submit"
                disabled={saving}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[2px] bg-[#E5412D] px-3 py-2 font-mono text-[11px] uppercase tracking-[0.08em] text-[#FFFFFF] hover:bg-[#c83422] disabled:opacity-50"
              >
                <Plus strokeWidth={1.5} className="h-3.5 w-3.5" />
                Nuevo trabajo
              </button>
            </form>

            {/* Filtros 7 buckets */}
            <div className="flex flex-wrap gap-1.5">
              {BUCKETS.map((b) => {
                const count = b.id === 'ALL' ? ordersData.orders.length : (ordersData.bucketCounts[b.id] ?? 0);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBucketFilter(b.id)}
                    className={`cursor-pointer rounded-[2px] border px-2.5 py-1 font-mono text-[11px] uppercase ${
                      bucketFilter === b.id
                        ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]'
                        : 'border-black/15 bg-[#FFFFFF] text-[#52565E]'
                    }`}
                  >
                    {b.label} ({count})
                  </button>
                );
              })}
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Listado */}
              <div className="space-y-2 lg:col-span-5">
                {filteredOrders.length === 0 ? (
                  <div className="border border-black/10 bg-[#F9F9F9] p-6 text-center text-[13px] text-[#52565E]">
                    Sin trabajos en esta vista.
                  </div>
                ) : (
                  filteredOrders.map((o) => {
                    const active = selectedOrder?.id === o.id;
                    return (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => setSelectedOrderId(o.id)}
                        className={`block w-full cursor-pointer border p-4 text-left transition-colors ${
                          active
                            ? 'border-[#050609] bg-[#F9F9F9]'
                            : 'border-black/10 bg-[#FFFFFF] hover:border-[#E5412D]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-mono text-[11px] text-[#E5412D]">{o.orderNumber}</p>
                            <p className="text-[15px] font-semibold text-[#050609]">{o.customerName}</p>
                            {o.project ? (
                              <p className="text-[11px] text-[#52565E]">
                                {o.project.projectNumber} · {o.project.name}
                              </p>
                            ) : null}
                          </div>
                          <span className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-0.5 font-mono text-[10px] uppercase">
                            {o.uiBucket}
                          </span>
                        </div>
                        <div className="mt-3 flex items-center justify-between font-mono text-[11px] text-[#52565E]">
                          <span>
                            {fmtDate(o.startDate)} → {fmtDate(o.endDate)}
                          </span>
                          <span className="font-semibold text-[#050609]">{fmtEur(o.grossCents)}</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Panel de detalle */}
              <div className="space-y-5 lg:col-span-7">
                {selectedOrder ? (
                  <>
                    <section className="space-y-4 border border-black/15 bg-[#FFFFFF] p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
                            {selectedOrder.orderNumber} · Estado: {selectedOrder.status}
                          </p>
                          <h2 className="mt-0.5 text-[22px] font-semibold tracking-[-0.02em]">
                            {selectedOrder.customerName}
                          </h2>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleOrderAction(selectedOrder.id, 'reserve')}
                            className="cursor-pointer rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-1 font-mono text-[10px] uppercase hover:border-[#050609]"
                          >
                            Reservar
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleOrderAction(selectedOrder.id, 'unreserve')}
                            className="cursor-pointer rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-1 font-mono text-[10px] uppercase hover:border-[#050609]"
                          >
                            Liberar
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleOrderAction(selectedOrder.id, 'cancel')}
                            className="cursor-pointer rounded-[2px] border border-[#E5412D]/40 bg-[#FFFFFF] px-2.5 py-1 font-mono text-[10px] uppercase text-[#C9301F]"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleOrderAction(selectedOrder.id, 'archive')}
                            className="cursor-pointer rounded-[2px] border border-black/15 bg-[#F9F9F9] px-2.5 py-1 font-mono text-[10px] uppercase text-[#52565E]"
                          >
                            Archivar
                          </button>
                        </div>
                      </div>

                      {/* Rentabilidad en 3 capas */}
                      <div className="space-y-3 border-t border-black/10 pt-4">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#52565E]">
                            Rentabilidad en 3 capas
                          </span>
                          <div className="flex gap-1">
                            {(['virtual', 'prevista', 'real'] as const).map((layer) => (
                              <button
                                key={layer}
                                type="button"
                                onClick={() => setProfitLayer(layer)}
                                className={`cursor-pointer rounded-[2px] border px-2.5 py-1 font-mono text-[10px] uppercase ${
                                  profitLayer === layer
                                    ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]'
                                    : 'border-black/15 bg-[#FFFFFF] text-[#52565E]'
                                }`}
                              >
                                {layer}
                              </button>
                            ))}
                          </div>
                        </div>
                        {activeLayer ? (
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <div className="border border-black/10 bg-[#F9F9F9] p-3">
                              <p className="font-mono text-[10px] uppercase text-[#52565E]">Ingresos</p>
                              <p className="mt-1 font-mono text-[16px] font-semibold">{fmtEur(activeLayer.revenueCents)}</p>
                            </div>
                            <div className="border border-black/10 bg-[#F9F9F9] p-3">
                              <p className="font-mono text-[10px] uppercase text-[#52565E]">Coste ext.</p>
                              <p className="mt-1 font-mono text-[16px] font-semibold">{fmtEur(activeLayer.externalCostCents)}</p>
                            </div>
                            <div className="border border-black/10 bg-[#F9F9F9] p-3">
                              <p className="font-mono text-[10px] uppercase text-[#52565E]">Coste int.</p>
                              <p className="mt-1 font-mono text-[16px] font-semibold">{fmtEur(activeLayer.internalCostCents)}</p>
                            </div>
                            <div className="border border-[#E5412D]/30 bg-[#FFFFFF] p-3">
                              <p className="font-mono text-[10px] uppercase text-[#E5412D]">Margen ({fmtPct(activeLayer.marginBps)})</p>
                              <p className="mt-1 font-mono text-[16px] font-semibold text-[#E5412D]">
                                {fmtEur(activeLayer.marginCents)}
                              </p>
                            </div>
                          </div>
                        ) : null}
                      </div>

                      {/* Utilización por recurso */}
                      <div className="grid grid-cols-2 gap-2 border-t border-black/10 pt-4 sm:grid-cols-5">
                        {([
                          ['item', 'Material'],
                          ['space', 'Espacios'],
                          ['vehicle', 'Flota'],
                          ['personnel', 'Personal'],
                          ['service', 'Servicios'],
                        ] as const).map(([key, label]) => {
                          const s = selectedOrder.utilizationStats[key];
                          const pct = Math.min(100, Math.round(s.utilizationBps / 100));
                          return (
                            <div key={key} className="border border-black/10 bg-[#F9F9F9] p-2.5">
                              <p className="font-mono text-[10px] uppercase text-[#52565E]">{label}</p>
                              <p className="mt-0.5 font-mono text-[13px] font-semibold">{s.totalUnits} ud.</p>
                              <div className="mt-1.5 h-1.5 w-full bg-black/10">
                                <div className="h-full bg-[#E5412D]" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    {/* Líneas polimórficas */}
                    <section className="space-y-3 border border-black/15 bg-[#FFFFFF] p-5">
                      <h3 className="font-mono text-[11px] uppercase tracking-[0.12em]">
                        Líneas del trabajo ({selectedOrder.lines.length})
                      </h3>

                      <form onSubmit={handleAddLine} className="grid gap-2 sm:grid-cols-6">
                        <select
                          value={lineForm.resourceType}
                          onChange={(e) => setLineForm((p) => ({ ...p, resourceType: e.target.value }))}
                          className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2 py-1.5 text-[12px]"
                        >
                          {RESOURCE_TYPES.map((rt) => (
                            <option key={rt.value} value={rt.value}>
                              {rt.label}
                            </option>
                          ))}
                        </select>
                        <input
                          required
                          value={lineForm.itemName}
                          onChange={(e) => setLineForm((p) => ({ ...p, itemName: e.target.value }))}
                          placeholder="Concepto / Equipo"
                          className="rounded-[2px] border border-black/15 px-2.5 py-1.5 text-[12px] sm:col-span-2"
                        />
                        <input
                          type="number"
                          min={1}
                          value={lineForm.quantity}
                          onChange={(e) => setLineForm((p) => ({ ...p, quantity: e.target.value }))}
                          placeholder="Cant."
                          className="rounded-[2px] border border-black/15 px-2 py-1.5 font-mono text-[12px]"
                        />
                        <input
                          value={lineForm.unitPriceEuros}
                          onChange={(e) => setLineForm((p) => ({ ...p, unitPriceEuros: e.target.value }))}
                          placeholder="€ venta"
                          className="rounded-[2px] border border-black/15 px-2 py-1.5 font-mono text-[12px]"
                        />
                        <button
                          type="submit"
                          disabled={saving}
                          className="cursor-pointer rounded-[2px] bg-[#050609] px-3 py-1.5 font-mono text-[10px] uppercase text-[#FFFFFF] hover:bg-[#E5412D]"
                        >
                          Añadir
                        </button>
                      </form>

                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-[12px]">
                          <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
                            <tr>
                              <th className="px-2 py-2">Concepto</th>
                              <th className="px-2 py-2">Tipo</th>
                              <th className="px-2 py-2 text-right">Cant.</th>
                              <th className="px-2 py-2 text-right">Importe</th>
                              <th className="px-2 py-2">Estado línea</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedOrder.lines.map((l) => (
                              <tr key={l.id} className="border-b border-black/10">
                                <td className="px-2 py-2">
                                  <p className="font-medium text-[#050609]">{l.itemName}</p>
                                  <p className="font-mono text-[10px] text-[#52565E]">
                                    Historial: {l.statusHistory.length} cambio(s)
                                  </p>
                                </td>
                                <td className="px-2 py-2 font-mono text-[10px] uppercase text-[#52565E]">
                                  {l.resourceType}
                                </td>
                                <td className="px-2 py-2 text-right font-mono">{l.quantity}</td>
                                <td className="px-2 py-2 text-right font-mono font-medium">{fmtEur(l.linePriceCents)}</td>
                                <td className="px-2 py-2">
                                  <select
                                    aria-label={`Estado de línea ${l.itemName}`}
                                    value={l.status}
                                    onChange={(e) => void handleLineStatus(l.id, e.target.value)}
                                    className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-1.5 py-1 font-mono text-[10px]"
                                  >
                                    {LINE_STATUSES.map((st) => (
                                      <option key={st.value} value={st.value}>
                                        {st.label}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  </>
                ) : (
                  <div className="border border-black/10 bg-[#F9F9F9] p-10 text-center text-[14px] text-[#52565E]">
                    Crea o selecciona un trabajo para gestionar líneas, entregas y rentabilidad en 3 capas.
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* DOCUMENTOS DE VENTA */
          <div className="space-y-6">
            {!embeddedInPortal ? (
              <form onSubmit={handleCreateDoc} className="grid gap-3 border border-black/15 bg-[#F9F9F9] p-4 sm:grid-cols-6">
                <select
                  value={docForm.kind}
                  onChange={(e) => setDocForm((p) => ({ ...p, kind: e.target.value as typeof docForm.kind }))}
                  className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]"
                >
                  <option value="quote">Presupuesto</option>
                  <option value="proforma">Proforma</option>
                  <option value="contract">Contrato</option>
                  <option value="credit_note">Abono</option>
                </select>
                <input
                  value={docForm.customerName}
                  onChange={(e) => setDocForm((p) => ({ ...p, customerName: e.target.value }))}
                  placeholder={selectedOrder?.customerName || 'Cliente'}
                  className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]"
                />
                <input
                  value={docForm.itemName}
                  onChange={(e) => setDocForm((p) => ({ ...p, itemName: e.target.value }))}
                  placeholder="Concepto principal"
                  className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px] sm:col-span-2"
                />
                <input
                  value={docForm.amountEuros}
                  onChange={(e) => setDocForm((p) => ({ ...p, amountEuros: e.target.value }))}
                  placeholder="Importe €"
                  className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 font-mono text-[12px]"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[2px] bg-[#E5412D] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF] hover:bg-[#c83422]"
                >
                  <FilePlus2 strokeWidth={1.5} className="h-3.5 w-3.5" />
                  Emitir
                </button>
              </form>
            ) : null}

            <div className="flex flex-wrap gap-1.5">
              {allowedDocTabs.map((t) => {
                const labelMap: Record<DocSubTab, string> = {
                  quotes: `Presupuestos (${docsData.quotes.length})`,
                  proformas: `Proformas (${docsData.proformas.length})`,
                  contracts: `Contratos (${docsData.contracts.length})`,
                  creditNotes: `Abonos (${docsData.creditNotes.length})`,
                  invoices: `Facturas (${docsData.invoices.length})`,
                };
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setDocTab(t)}
                    className={`cursor-pointer rounded-[2px] border px-3 py-1.5 font-mono text-[11px] uppercase ${
                      docTab === t
                        ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]'
                        : 'border-black/15 bg-[#FFFFFF] text-[#52565E]'
                    }`}
                  >
                    {labelMap[t]}
                  </button>
                );
              })}
            </div>

            {docTab === 'quotes' ? (
              <div className="overflow-x-auto border border-black/15">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
                    <tr>
                      <th className="px-4 py-2.5">N.º / Versión</th>
                      <th className="px-4 py-2.5">Cliente</th>
                      <th className="px-4 py-2.5">Estado comercial</th>
                      <th className="px-4 py-2.5 text-right">Total</th>
                      <th className="px-4 py-2.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {docsData.quotes.map((q) => (
                      <tr key={q.id} className="border-b border-black/10">
                        <td className="px-4 py-2.5 font-mono">
                          {q.quoteNumber} <span className="text-[#E5412D]">v{q.versionNumber}</span>
                        </td>
                        <td className="px-4 py-2.5">{q.customerName}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] uppercase">{q.operativeStatus}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold">{fmtEur(q.grossCents)}</td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {!embeddedInPortal ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleDocPatch('quote_revision', q.id)}
                                  className="cursor-pointer rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px] uppercase"
                                >
                                  Nueva v{q.versionNumber + 1}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDocPatch('quote_to_proforma', q.id)}
                                  className="cursor-pointer rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px] uppercase"
                                >
                                  → Proforma
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDocPatch('quote_to_invoice', q.id)}
                                  className="cursor-pointer rounded-[2px] border border-[#050609] bg-[#050609] px-2 py-1 font-mono text-[10px] uppercase text-[#FFFFFF]"
                                >
                                  → Factura
                                </button>
                              </>
                            ) : q.operativeStatus === 'pending' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleDocPatch('quote_confirm', q.id, {
                                    id: q.id,
                                    operativeStatus: 'confirmed',
                                  })
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#E5412D] px-2 py-1 font-mono text-[10px] uppercase text-[#FFFFFF]"
                              >
                                <CheckCircle2 strokeWidth={1.5} className="h-3 w-3" />
                                Confirmar
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() =>
                                setPrintDoc({
                                  kindLabel: `Presupuesto v${q.versionNumber}`,
                                  number: q.quoteNumber,
                                  issuedAt: String(q.issueDate),
                                  statusLabel: q.operativeStatus,
                                  customerName: q.customerName,
                                  customerNif: q.customerNif,
                                  subTotalCents: q.subTotalCents,
                                  discountCents: q.discountCents,
                                  taxesCents: q.taxesCents,
                                  netCents: q.netCents,
                                  grossCents: q.grossCents,
                                  notes: q.notes,
                                  lines: q.lines,
                                })
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px] uppercase"
                            >
                              <Printer strokeWidth={1.5} className="h-3 w-3" />
                              A4
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {docTab === 'proformas' ? (
              <div className="overflow-x-auto border border-black/15">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
                    <tr>
                      <th className="px-4 py-2.5">Número</th>
                      <th className="px-4 py-2.5">Cliente</th>
                      <th className="px-4 py-2.5">Estado</th>
                      <th className="px-4 py-2.5 text-right">Total</th>
                      <th className="px-4 py-2.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {docsData.proformas.map((pf) => (
                      <tr key={pf.id} className="border-b border-black/10">
                        <td className="px-4 py-2.5 font-mono">{pf.proformaNumber}</td>
                        <td className="px-4 py-2.5">{pf.customerName}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] uppercase">{pf.operativeStatus}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold">{fmtEur(pf.grossCents)}</td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex gap-1.5">
                            {!embeddedInPortal ? (
                              <button
                                type="button"
                                onClick={() => void handleDocPatch('proforma_to_invoice', pf.id)}
                                className="cursor-pointer rounded-[2px] border border-[#050609] bg-[#050609] px-2 py-1 font-mono text-[10px] uppercase text-[#FFFFFF]"
                              >
                                → Factura
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() =>
                                setPrintDoc({
                                  kindLabel: 'Factura Proforma',
                                  number: pf.proformaNumber,
                                  issuedAt: String(pf.issueDate),
                                  statusLabel: pf.operativeStatus,
                                  customerName: pf.customerName,
                                  customerNif: pf.customerNif,
                                  subTotalCents: pf.subTotalCents,
                                  discountCents: pf.discountCents,
                                  taxesCents: pf.taxesCents,
                                  netCents: pf.netCents,
                                  grossCents: pf.grossCents,
                                  notes: pf.notes,
                                  lines: pf.lines,
                                })
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px] uppercase"
                            >
                              <Printer strokeWidth={1.5} className="h-3 w-3" />
                              A4
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {docTab === 'contracts' ? (
              <div className="space-y-4">
                <div className="overflow-x-auto border border-black/15">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
                      <tr>
                        <th className="px-4 py-2.5">Número</th>
                        <th className="px-4 py-2.5">Cliente</th>
                        <th className="px-4 py-2.5">Firma</th>
                        <th className="px-4 py-2.5 text-right">Importe</th>
                        <th className="px-4 py-2.5 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {docsData.contracts.map((c) => (
                        <tr key={c.id} className="border-b border-black/10">
                          <td className="px-4 py-2.5 font-mono">{c.contractNumber}</td>
                          <td className="px-4 py-2.5">{c.customerName}</td>
                          <td className="px-4 py-2.5 font-mono text-[11px] uppercase">
                            {c.signed ? `Firmado · ${c.signerName ?? ''}` : c.operativeStatus}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold">{fmtEur(c.grossCents)}</td>
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex gap-1.5">
                              {!c.signed && digitalSignatureEnabled && c.status !== 'voided' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSigningContractId(c.id);
                                    setSignerName(c.customerName);
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#E5412D] px-2 py-1 font-mono text-[10px] uppercase text-[#FFFFFF]"
                                >
                                  <PenLine strokeWidth={1.5} className="h-3 w-3" />
                                  Firmar
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() =>
                                  setPrintDoc({
                                    kindLabel: 'Contrato de Alquiler',
                                    number: c.contractNumber,
                                    issuedAt: String(c.contractDate),
                                    statusLabel: c.signed ? 'firmado' : c.operativeStatus,
                                    customerName: c.customerName,
                                    customerNif: c.customerNif,
                                    subTotalCents: c.grossCents,
                                    taxesCents: 0,
                                    netCents: c.grossCents,
                                    grossCents: c.grossCents,
                                    termsText: c.termsText,
                                    notes: c.notes,
                                    signatureDataUrl: c.signatureDataUrl,
                                    signerName: c.signerName,
                                    signedAt: c.signedAt ? String(c.signedAt) : null,
                                    signatureHash: c.signatureHash,
                                    lines: c.lines,
                                  })
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px] uppercase"
                              >
                                <Printer strokeWidth={1.5} className="h-3 w-3" />
                                A4
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {signingContractId ? (
                  <div className="space-y-3 border border-[#050609] bg-[#F9F9F9] p-5">
                    <div className="flex items-center justify-between">
                      <h3 className="font-mono text-[11px] uppercase tracking-[0.12em]">Firma manuscrita digital</h3>
                      <button type="button" onClick={() => setSigningContractId(null)} className="cursor-pointer">
                        <X strokeWidth={1.5} className="h-4 w-4" />
                      </button>
                    </div>
                    <input
                      value={signerName}
                      onChange={(e) => setSignerName(e.target.value)}
                      placeholder="Nombre completo del firmante"
                      className="w-full max-w-sm rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 text-[13px]"
                    />
                    <canvas
                      ref={canvasRef}
                      width={520}
                      height={160}
                      onPointerDown={startDraw}
                      onPointerMove={moveDraw}
                      onPointerUp={endDraw}
                      onPointerLeave={endDraw}
                      className="w-full max-w-lg touch-none border border-black/25 bg-[#FFFFFF]"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={clearCanvas}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-1.5 font-mono text-[10px] uppercase"
                      >
                        <RotateCcw strokeWidth={1.5} className="h-3 w-3" />
                        Limpiar
                      </button>
                      <button
                        type="button"
                        onClick={() => void submitContractSignature()}
                        className="cursor-pointer rounded-[2px] bg-[#050609] px-4 py-1.5 font-mono text-[10px] uppercase text-[#FFFFFF] hover:bg-[#E5412D]"
                      >
                        Confirmar y sellar firma
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {docTab === 'creditNotes' ? (
              <div className="overflow-x-auto border border-black/15">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
                    <tr>
                      <th className="px-4 py-2.5">Número</th>
                      <th className="px-4 py-2.5">Cliente</th>
                      <th className="px-4 py-2.5">Estado</th>
                      <th className="px-4 py-2.5 text-right">Total</th>
                      <th className="px-4 py-2.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {docsData.creditNotes.map((cn) => (
                      <tr key={cn.id} className="border-b border-black/10">
                        <td className="px-4 py-2.5 font-mono">{cn.creditNoteNumber}</td>
                        <td className="px-4 py-2.5">{cn.customerName}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] uppercase">{cn.status}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold">{fmtEur(cn.grossCents)}</td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex gap-1.5">
                            {!embeddedInPortal && cn.status === 'draft' ? (
                              <button
                                type="button"
                                onClick={() => void handleDocPatch('credit_note_validate', cn.id)}
                                className="cursor-pointer rounded-[2px] bg-[#050609] px-2 py-1 font-mono text-[10px] uppercase text-[#FFFFFF]"
                              >
                                Validar
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() =>
                                setPrintDoc({
                                  kindLabel: 'Abono / Nota de crédito',
                                  number: cn.creditNoteNumber,
                                  issuedAt: String(cn.issueDate),
                                  statusLabel: cn.status,
                                  customerName: cn.customerName,
                                  customerNif: cn.customerNif,
                                  subTotalCents: cn.subTotalCents,
                                  taxesCents: cn.taxesCents,
                                  netCents: cn.netCents,
                                  grossCents: cn.grossCents,
                                  notes: cn.reason,
                                  lines: cn.lines,
                                })
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px] uppercase"
                            >
                              <Printer strokeWidth={1.5} className="h-3 w-3" />
                              A4
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {docTab === 'invoices' ? (
              <div className="overflow-x-auto border border-black/15">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead className="border-b border-black/15 bg-[#F9F9F9] font-mono text-[10px] uppercase text-[#52565E]">
                    <tr>
                      <th className="px-4 py-2.5">Número</th>
                      <th className="px-4 py-2.5">Cliente</th>
                      <th className="px-4 py-2.5">Cobro</th>
                      <th className="px-4 py-2.5 text-right">Total</th>
                      <th className="px-4 py-2.5 text-right">Imprimir</th>
                    </tr>
                  </thead>
                  <tbody>
                    {docsData.invoices.map((inv) => {
                      const ps = inv.computedPaymentStatus ?? inv.paymentStatus;
                      return (
                        <tr key={inv.id} className="border-b border-black/10">
                          <td className="px-4 py-2.5 font-mono">{inv.docNumber}</td>
                          <td className="px-4 py-2.5">{inv.customerName}</td>
                          <td className="px-4 py-2.5 font-mono text-[11px] uppercase">
                            <span
                              className={`rounded-[2px] border px-2 py-0.5 ${
                                ps === 'paid'
                                  ? 'border-[#050609]/30 bg-[#F9F9F9] text-[#050609]'
                                  : ps === 'overdue' || ps === 'voided'
                                    ? 'border-[#E5412D]/40 bg-[#E5412D]/10 text-[#C9301F]'
                                    : 'border-black/15 bg-[#FFFFFF] text-[#52565E]'
                              }`}
                            >
                              {PAYMENT_STATUS_LABELS[ps] ?? ps}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold">{fmtEur(inv.grossCents)}</td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setPrintDoc({
                                  kindLabel: `Factura (${inv.series})`,
                                  number: inv.docNumber,
                                  issuedAt: String(inv.issuedAt),
                                  statusLabel: PAYMENT_STATUS_LABELS[ps] ?? ps,
                                  customerName: inv.customerName,
                                  customerNif: inv.customerNif,
                                  subTotalCents: inv.netCents,
                                  taxesCents: inv.taxCents,
                                  netCents: inv.netCents,
                                  grossCents: inv.grossCents,
                                  lines: inv.lines,
                                })
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-black/15 px-2 py-1 font-mono text-[10px] uppercase"
                            >
                              <Printer strokeWidth={1.5} className="h-3 w-3" />
                              A4
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {printDoc ? (
        <RentalPrintableDocumentModal
          doc={printDoc}
          companyName={companyName}
          onClose={() => setPrintDoc(null)}
        />
      ) : null}

      <div className="flex justify-end px-4 pb-6">
        <button
          type="button"
          onClick={() => setSignModalOpen(true)}
          className="cursor-pointer rounded-[2px] border border-black/15 bg-[#FFFFFF] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#050609] hover:border-[#E5412D] hover:text-[#E5412D]"
        >
          Firmar contrato manuscrito
        </button>
      </div>

      <DigitalSignatureModal
        isOpen={signModalOpen}
        onClose={() => setSignModalOpen(false)}
        quoteHash={selectedOrder?.orderNumber ?? selectedOrder?.id ?? 'ERP-CONTRACT'}
        serviceName={selectedOrder ? `Trabajo ${selectedOrder.orderNumber} · ${selectedOrder.customerName}` : 'Contrato ERP Productora EAR'}
        totalAmount={(selectedOrder?.grossCents ?? 0) / 100}
        eventDate={new Date().toISOString().slice(0, 10)}
      />
    </div>
  );
}
