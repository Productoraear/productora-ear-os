'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Package,
  Plus,
  Printer,
  QrCode,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';
import type { InventoryItemWithMetrics } from '@/lib/inventory/almacen-service';

interface AlmacenInventoryClientProps {
  initialItems: InventoryItemWithMetrics[];
}

type FilterPill = 'ALL' | 'AVAILABLE' | 'INCIDENT' | 'LOW_STOCK' | 'SERIALIZED' | 'BULK';
type ViewTab = 'INVENTORY' | 'AMORTIZACION';
type PrintFormat = 'A4' | 'THERMAL';

function formatEur(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '—';
  return `${(cents / 100).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

export function AlmacenInventoryClient({ initialItems }: AlmacenInventoryClientProps) {
  const [items, setItems] = useState<InventoryItemWithMetrics[]>(initialItems);
  const [query, setQuery] = useState('');
  const [filterPill, setFilterPill] = useState<FilterPill>('ALL');
  const [viewTab, setViewTab] = useState<ViewTab>('INVENTORY');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeItem, setActiveItem] = useState<InventoryItemWithMetrics | null>(null);
  const [qrPreview, setQrPreview] = useState<{ item: InventoryItemWithMetrics; dataUrl: string } | null>(null);
  const [batchQrSheet, setBatchQrSheet] = useState<
    Array<{ item: InventoryItemWithMetrics; dataUrl: string }> | null
  >(null);
  const [printFormat, setPrintFormat] = useState<PrintFormat>('A4');
  const [showCreate, setShowCreate] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [scanResult, setScanResult] = useState<string>('');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Create form state
  const [modelName, setModelName] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('SOUND_PA');
  const [isSerialized, setIsSerialized] = useState(true);
  const [quantityTotal, setQuantityTotal] = useState(1);
  const [minStock, setMinStock] = useState(0);
  const [bufferBeforeHours, setBufferBeforeHours] = useState(12);
  const [bufferAfterHours, setBufferAfterHours] = useState(12);
  const [dailyRateEur, setDailyRateEur] = useState('80');
  const [costEur, setCostEur] = useState('1200');
  const [usefulLifeMonths, setUsefulLifeMonths] = useState(60);
  const [alternativesText, setAlternativesText] = useState('');
  const [accessoriesText, setAccessoriesText] = useState('');

  const counts = useMemo(() => {
    return {
      ALL: items.length,
      AVAILABLE: items.filter((i) => i.isAvailable && i.openIncidentsQty === 0).length,
      INCIDENT: items.filter((i) => i.openIncidentsQty > 0).length,
      LOW_STOCK: items.filter((i) => i.minStock > 0 && i.quantityTotal - i.openIncidentsQty <= i.minStock).length,
      SERIALIZED: items.filter((i) => i.isSerialized).length,
      BULK: items.filter((i) => !i.isSerialized).length,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filterPill === 'AVAILABLE' && !(item.isAvailable && item.openIncidentsQty === 0)) return false;
      if (filterPill === 'INCIDENT' && item.openIncidentsQty === 0) return false;
      if (filterPill === 'LOW_STOCK' && !(item.minStock > 0 && item.quantityTotal - item.openIncidentsQty <= item.minStock)) return false;
      if (filterPill === 'SERIALIZED' && !item.isSerialized) return false;
      if (filterPill === 'BULK' && item.isSerialized) return false;
      if (!q) return true;
      return (
        item.modelName.toLowerCase().includes(q) ||
        item.serialNumber.toLowerCase().includes(q) ||
        (item.sku ?? '').toLowerCase().includes(q) ||
        (item.qrCode ?? '').toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [items, query, filterPill]);

  const totals = useMemo(() => {
    let totalUnits = 0;
    let availableUnits = 0;
    let dailyCatalogCents = 0;
    let costCents = 0;
    let accumulatedCents = 0;
    let netBookCents = 0;
    let monthlyCents = 0;
    for (const item of filtered) {
      totalUnits += item.quantityTotal;
      availableUnits += Math.max(0, item.quantityTotal - item.openIncidentsQty);
      dailyCatalogCents += item.dailyRateCents * item.quantityTotal;
      if (item.depreciation) {
        costCents += item.depreciation.costCents;
        accumulatedCents += item.depreciation.accumulatedDepreciationCents;
        netBookCents += item.depreciation.netBookValueCents;
        monthlyCents += item.depreciation.monthlyDepreciationCents;
      }
    }
    return {
      totalUnits,
      availableUnits,
      dailyCatalogCents,
      costCents,
      accumulatedCents,
      netBookCents,
      monthlyCents,
    };
  }, [filtered]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAllFiltered() {
    if (filtered.length > 0 && filtered.every((i) => selectedIds.has(i.id))) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((i) => i.id)));
    }
  }

  async function refreshItems() {
    const res = await fetch('/api/admin/almacen/items', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    const data = await res.json();
    if (data?.ok && Array.isArray(data.items)) {
      setItems(data.items);
      if (activeItem) {
        const updated = data.items.find((i: InventoryItemWithMetrics) => i.id === activeItem.id) ?? null;
        setActiveItem(updated);
      }
    }
  }

  async function openQrModal(item: InventoryItemWithMetrics) {
    const payload = item.qrCode || `EAR-EQ-${item.serialNumber}`;
    const dataUrl = await QRCode.toDataURL(payload, { width: 320, margin: 2 });
    setQrPreview({ item, dataUrl });
  }

  async function openBatchQrModal() {
    const target = selectedIds.size > 0 ? items.filter((i) => selectedIds.has(i.id)) : filtered;
    if (target.length === 0) return;
    const generated = await Promise.all(
      target.map(async (item) => {
        const payload = item.qrCode || `EAR-EQ-${item.serialNumber}`;
        const dataUrl = await QRCode.toDataURL(payload, { width: 220, margin: 1 });
        return { item, dataUrl };
      }),
    );
    setBatchQrSheet(generated);
  }

  async function handleCreateItem(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const parseCents = (raw: string) => {
        const n = Number(raw.replace(',', '.').trim());
        return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : 0;
      };
      const res = await fetch('/api/admin/almacen/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modelName,
          serialNumber,
          sku: sku.trim() || undefined,
          category,
          isSerialized,
          quantityTotal: Number(quantityTotal) || 1,
          minStock: Number(minStock) || 0,
          bufferBeforeHours: Number(bufferBeforeHours) || 0,
          bufferAfterHours: Number(bufferAfterHours) || 0,
          dailyRateCents: parseCents(dailyRateEur),
          costCents: costEur.trim() ? parseCents(costEur) : undefined,
          usefulLifeMonths: Number(usefulLifeMonths) || 60,
          accessories: accessoriesText.split(',').map((s) => s.trim()).filter(Boolean),
          alternatives: alternativesText.split(',').map((s) => s.trim()).filter(Boolean),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setFeedback({ kind: 'err', text: data?.message || data?.errorCode || 'No se pudo crear el equipo.' });
      } else {
        setFeedback({ kind: 'ok', text: `Equipo "${modelName}" añadido con código QR.` });
        setShowCreate(false);
        setModelName('');
        setSerialNumber('');
        setSku('');
        await refreshItems();
      }
    } catch {
      setFeedback({ kind: 'err', text: 'Error de red creando equipo.' });
    } finally {
      setSaving(false);
    }
  }

  async function startCameraScanner() {
    setShowScanner(true);
    setScanResult('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const BD = (window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (el: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
        };
      }).BarcodeDetector;
      if (BD) {
        const detector = new BD({ formats: ['qr_code', 'code_128', 'ean_13'] });
        const tick = async () => {
          if (!streamRef.current || !videoRef.current) return;
          try {
            const hits = await detector.detect(videoRef.current);
            if (hits[0]?.rawValue) {
              setScanResult(hits[0].rawValue);
              setQuery(hits[0].rawValue);
              stopCameraScanner();
              return;
            }
          } catch {
            // continue polling
          }
          window.setTimeout(tick, 450);
        };
        void tick();
      } else {
        setScanResult('Tu navegador no soporta BarcodeDetector; introduce o pega el código QR manualmente.');
      }
    } catch {
      setScanResult('Cámara no disponible. Introduce o escanea con lector USB en el campo manual.');
    }
  }

  function stopCameraScanner() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setShowScanner(false);
  }

  const pills: Array<{ id: FilterPill; label: string }> = [
    { id: 'ALL', label: `Todos ${counts.ALL}` },
    { id: 'AVAILABLE', label: `Disponibles ${counts.AVAILABLE}` },
    { id: 'INCIDENT', label: `Con incidencia ${counts.INCIDENT}` },
    { id: 'LOW_STOCK', label: `Stock bajo ${counts.LOW_STOCK}` },
    { id: 'SERIALIZED', label: `Serializados ${counts.SERIALIZED}` },
    { id: 'BULK', label: `Bulk ${counts.BULK}` },
  ];

  const allFilteredSelected = filtered.length > 0 && filtered.every((i) => selectedIds.has(i.id));

  return (
    <div className="space-y-6 p-4 sm:p-6">
      {/* Header + Nav sub-tabs */}
      <div className="flex flex-col gap-4 border-b border-black/10 pb-5 lg:flex-row lg:items-end lg:justify-between print:hidden">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#E5412D]">
            Sala de Almacén · Operación Propia
          </p>
          <h2 className="mt-1 font-sans font-semibold text-2xl sm:text-3xl font-normal uppercase tracking-[-0.02em] text-[#050609]">
            Almacén QR, Inventario & Amortización
          </h2>
          <AlmacenSubNav active="inventario" />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void openBatchQrModal()}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 py-2 text-xs font-medium text-[#050609] hover:border-[#E5412D]/40 cursor-pointer"
          >
            <Printer className="h-4 w-4 text-[#E5412D]" />
            Imprimir QR lote ({selectedIds.size > 0 ? selectedIds.size : filtered.length})
          </button>
          <button
            type="button"
            onClick={() => void startCameraScanner()}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 py-2 text-xs font-medium text-[#050609] hover:border-[#E5412D]/40 cursor-pointer"
          >
            <Camera className="h-4 w-4 text-[#E5412D]" />
            Escanear QR
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#c93624] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Nuevo equipo
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between rounded border px-4 py-2.5 text-sm print:hidden ${
            feedback.kind === 'ok'
              ? 'border-emerald-500/40 bg-emerald-50 text-emerald-800'
              : 'border-red-500/40 bg-red-50 text-red-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Pills + View Toggle + Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between print:hidden">
        <div className="flex flex-wrap gap-1.5">
          {pills.map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilterPill(pill.id)}
              className={`rounded px-3 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                filterPill === pill.id
                  ? 'bg-[#050609] font-semibold text-[#FFFFFF]'
                  : 'border border-black/15 bg-[#FFFFFF] text-[#050609] hover:border-[#E5412D]'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-[2px] border border-black/10 bg-[#F9F9F9] p-0.5 font-mono text-xs">
            <button
              type="button"
              onClick={() => setViewTab('INVENTORY')}
              className={`rounded px-2.5 py-1 cursor-pointer ${viewTab === 'INVENTORY' ? 'bg-[#EFEFEF] text-[#050609]' : 'text-[#52565E]'}`}
            >
              Operativa
            </button>
            <button
              type="button"
              onClick={() => setViewTab('AMORTIZACION')}
              className={`rounded px-2.5 py-1 cursor-pointer ${viewTab === 'AMORTIZACION' ? 'bg-[#EFEFEF] text-[#050609]' : 'text-[#52565E]'}`}
            >
              Amortización / Costes
            </button>
            <Link href="/admin/almacen/transferencias" className="rounded px-2.5 py-1 text-[#52565E] hover:text-[#E5412D]">
              Serializados / Bultos / Entradas / Recuentos
            </Link>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#52565E]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar modelo, SKU, serie, QR..."
              className="h-9 w-60 rounded-[2px] border border-black/10 bg-[#F9F9F9] pl-8 pr-3 text-xs text-[#050609] placeholder:text-[#52565E] focus:border-[#E5412D] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Main Split: Table + Right Detail Panel (Filmo 02.png parity) */}
      <div className={`grid gap-4 print:hidden ${activeItem ? 'xl:grid-cols-[1fr_360px]' : 'grid-cols-1'}`}>
        <div className="overflow-x-auto rounded-none border border-black/10 bg-[#FFFFFF]">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b border-black/10 bg-[#F9F9F9] font-mono text-[11px] uppercase tracking-wider text-[#52565E]">
              {viewTab === 'INVENTORY' ? (
                <tr>
                  <th className="w-10 px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar todos"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                    />
                  </th>
                  <th className="px-4 py-3">Equipo</th>
                  <th className="px-4 py-3">Categoría / Tipo</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Buffers</th>
                  <th className="px-4 py-3">Tarifa/día</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">QR</th>
                </tr>
              ) : (
                <tr>
                  <th className="w-10 px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar todos"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                    />
                  </th>
                  <th className="px-4 py-3">Equipo</th>
                  <th className="px-4 py-3">Vida útil</th>
                  <th className="px-4 py-3">Coste compra</th>
                  <th className="px-4 py-3">Amort. mensual</th>
                  <th className="px-4 py-3">Amort. acumulada</th>
                  <th className="px-4 py-3">Valor neto</th>
                  <th className="px-4 py-3">Residual</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-black/10">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-[#52565E]">
                    <Package className="mx-auto mb-2 h-6 w-6 text-[#52565E]" />
                    Sin equipos que coincidan. Pulsa <strong>Nuevo equipo</strong> para registrar tu inventario propio.
                  </td>
                </tr>
              ) : viewTab === 'INVENTORY' ? (
                filtered.map((item) => {
                  const isActive = activeItem?.id === item.id;
                  return (
                    <tr
                      key={item.id}
                      onClick={() => setActiveItem(item)}
                      className={`cursor-pointer transition-colors ${isActive ? 'bg-[#FFEEC8]/30' : 'hover:bg-[#F9F9F9]'}`}
                    >
                      <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar ${item.modelName}`}
                          checked={selectedIds.has(item.id)}
                          onChange={() => toggleSelect(item.id)}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#050609]">{item.modelName}</div>
                        <div className="font-mono text-[11px] text-[#52565E]">
                          SN: {item.serialNumber} {item.sku ? `· SKU: ${item.sku}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono text-[11px] text-[#050609]/90">{item.category}</span>
                        <div className="text-[11px] text-[#52565E]">
                          {item.isSerialized ? 'Serializado' : 'Bulk'}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        <span className="text-[#050609]">{Math.max(0, item.quantityTotal - item.openIncidentsQty)}</span>
                        <span className="text-[#52565E]"> / {item.quantityTotal}</span>
                        {item.openIncidentsQty > 0 && (
                          <span className="ml-1.5 inline-flex items-center gap-1 rounded-[2px] bg-red-50 px-1.5 py-0.5 text-[10px] text-red-700">
                            <AlertTriangle className="h-3 w-3" /> -{item.openIncidentsQty}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[#050609]/90">
                        -{item.bufferBeforeHours}h / +{item.bufferAfterHours}h
                      </td>
                      <td className="px-4 py-3 font-mono text-[#E5412D]">{formatEur(item.dailyRateCents)}</td>
                      <td className="px-4 py-3">
                        {item.openIncidentsQty > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-[2px] bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] text-amber-800">
                            <Wrench className="h-3 w-3" /> INCIDENCIA
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-[2px] bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" /> {item.condition}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => void openQrModal(item)}
                          className="inline-flex items-center gap-1 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2.5 py-1 font-mono text-[11px] text-[#050609] hover:border-[#E5412D] cursor-pointer"
                        >
                          <QrCode className="h-3.5 w-3.5 text-[#E5412D]" />
                          QR
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                filtered.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => setActiveItem(item)}
                    className="cursor-pointer font-mono hover:bg-[#F9F9F9]"
                  >
                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar ${item.modelName}`}
                        checked={selectedIds.has(item.id)}
                        onChange={() => toggleSelect(item.id)}
                      />
                    </td>
                    <td className="px-4 py-3 font-sans">
                      <div className="font-medium text-[#050609]">{item.modelName}</div>
                      <div className="font-mono text-[11px] text-[#52565E]">{item.serialNumber}</div>
                    </td>
                    <td className="px-4 py-3 text-[#050609]/90">{item.usefulLifeMonths ?? '—'} meses</td>
                    <td className="px-4 py-3 text-[#050609]">{formatEur(item.costCents)}</td>
                    <td className="px-4 py-3 text-[#E5412D]">
                      {formatEur(item.depreciation?.monthlyDepreciationCents)}
                    </td>
                    <td className="px-4 py-3 text-[#050609]/90">
                      {formatEur(item.depreciation?.accumulatedDepreciationCents)}
                    </td>
                    <td className="px-4 py-3 text-emerald-700">
                      {formatEur(item.depreciation?.netBookValueCents)}
                    </td>
                    <td className="px-4 py-3 text-[#52565E]">{formatEur(item.residualValueCents)}</td>
                  </tr>
                ))
              )}
            </tbody>
            {filtered.length > 0 && (
              <tfoot className="border-t border-black/10 bg-[#F9F9F9] font-mono text-xs text-[#050609]">
                {viewTab === 'INVENTORY' ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-3 text-[#52565E]">
                      TOTALES ({filtered.length} referencias)
                    </td>
                    <td className="px-4 py-3">
                      {totals.availableUnits} / {totals.totalUnits} uds
                    </td>
                    <td className="px-4 py-3 text-[#52565E]">—</td>
                    <td className="px-4 py-3 text-[#E5412D]">{formatEur(totals.dailyCatalogCents)}/día</td>
                    <td colSpan={2} className="px-4 py-3 text-right text-[#52565E]">
                      Catálogo total bruto
                    </td>
                  </tr>
                ) : (
                  <tr>
                    <td colSpan={3} className="px-4 py-3 text-[#52565E]">
                      TOTALES ({filtered.length} equipos)
                    </td>
                    <td className="px-4 py-3">{formatEur(totals.costCents)}</td>
                    <td className="px-4 py-3 text-[#E5412D]">{formatEur(totals.monthlyCents)}</td>
                    <td className="px-4 py-3">{formatEur(totals.accumulatedCents)}</td>
                    <td className="px-4 py-3 text-emerald-700">{formatEur(totals.netBookCents)}</td>
                    <td className="px-4 py-3">—</td>
                  </tr>
                )}
              </tfoot>
            )}
          </table>
        </div>

        {/* Right Detail Panel (Filmo 02.png parity) */}
        {activeItem && (
          <aside className="space-y-4 rounded-none border border-black/10 bg-[#FFFFFF] p-4 text-xs">
            <div className="flex items-start justify-between gap-2 border-b border-black/10 pb-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#E5412D]">
                  {activeItem.category} · {activeItem.isSerialized ? 'SERIALIZADO' : 'BULK'}
                </p>
                <h2 className="mt-0.5 text-base font-bold text-[#050609]">{activeItem.modelName}</h2>
                <p className="font-mono text-[11px] text-[#52565E]">
                  {activeItem.sku ?? 'SIN SKU'} · {activeItem.qrCode ?? activeItem.serialNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                aria-label="Cerrar ficha"
                className="text-[#52565E] hover:text-[#050609] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
              <div className="rounded-[2px] bg-[#F9F9F9] p-2.5">
                <span className="block text-[#52565E]">Stock operativo</span>
                <span className="text-sm font-bold text-[#050609]">
                  {Math.max(0, activeItem.quantityTotal - activeItem.openIncidentsQty)} / {activeItem.quantityTotal}
                </span>
              </div>
              <div className="rounded-[2px] bg-[#F9F9F9] p-2.5">
                <span className="block text-[#52565E]">Tarifa día</span>
                <span className="text-sm font-bold text-[#E5412D]">{formatEur(activeItem.dailyRateCents)}</span>
              </div>
              <div className="rounded-[2px] bg-[#F9F9F9] p-2.5">
                <span className="block text-[#52565E]">Peso / Potencia</span>
                <span className="text-[#050609]">
                  {activeItem.weightKg ?? '—'} kg · {activeItem.powerWatts ?? '—'} W
                </span>
              </div>
              <div className="rounded-[2px] bg-[#F9F9F9] p-2.5">
                <span className="block text-[#52565E]">Buffers</span>
                <span className="text-[#050609]">
                  -{activeItem.bufferBeforeHours}h / +{activeItem.bufferAfterHours}h
                </span>
              </div>
            </div>

            <div className="space-y-1.5 border-t border-black/10 pt-3">
              <h3 className="font-mono text-[10px] uppercase tracking-wider text-[#52565E]">
                Accesorios incluidos ({activeItem.accessories.length})
              </h3>
              {activeItem.accessories.length === 0 ? (
                <p className="text-[#52565E]">Sin accesorios declarados.</p>
              ) : (
                <ul className="space-y-1 text-[#050609]/90">
                  {activeItem.accessories.map((acc) => (
                    <li key={acc} className="rounded-[2px] bg-[#F9F9F9] px-2 py-1">
                      • {acc}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-1.5 border-t border-black/10 pt-3">
              <h3 className="font-mono text-[10px] uppercase tracking-wider text-[#52565E]">
                Alternativas ({activeItem.alternatives.length})
              </h3>
              {activeItem.alternatives.length === 0 ? (
                <p className="text-[#52565E]">Sin equipos alternativos configurados.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {activeItem.alternatives.map((alt) => (
                    <span
                      key={alt}
                      className="rounded-[2px] border border-[#E5412D]/25 bg-[#FFEEC8]/30 px-2 py-0.5 font-mono text-[11px] text-[#E5412D]"
                    >
                      {alt}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5 border-t border-black/10 pt-3">
              <h3 className="font-mono text-[10px] uppercase tracking-wider text-[#52565E]">
                Checklist salida ({activeItem.checklistOut.length})
              </h3>
              <ul className="space-y-1 text-[#52565E]">
                {activeItem.checklistOut.map((c) => (
                  <li key={c}>☐ {c}</li>
                ))}
              </ul>
            </div>

            {activeItem.depreciation && (
              <div className="rounded-[2px] border border-black/10 bg-[#F9F9F9] p-3 font-mono text-[11px]">
                <div className="mb-1 text-[10px] uppercase text-[#52565E]">Amortización lineal</div>
                <div className="flex justify-between">
                  <span className="text-[#52565E]">Coste</span>
                  <span className="text-[#050609]">{formatEur(activeItem.depreciation.costCents)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52565E]">Cuota mensual</span>
                  <span className="text-[#E5412D]">
                    {formatEur(activeItem.depreciation.monthlyDepreciationCents)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52565E]">Valor neto</span>
                  <span className="text-emerald-700">
                    {formatEur(activeItem.depreciation.netBookValueCents)}
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => void openQrModal(activeItem)}
              className="flex w-full items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-3 py-2 font-semibold text-[#FFFFFF] hover:bg-[#c93624] cursor-pointer"
            >
              <QrCode className="h-4 w-4" />
              Etiqueta QR imprimible
            </button>
          </aside>
        )}
      </div>

      {/* Modal Crear Equipo */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050609]/45 p-4 print:hidden">
          <form
            onSubmit={handleCreateItem}
            className="w-full max-w-xl space-y-4 rounded-none border border-black/10 bg-[#FFFFFF] p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#050609]">Registrar equipo</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-[#52565E] hover:text-[#050609] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs text-[#050609]/90">
                Modelo *
                <input required value={modelName} onChange={(e) => setModelName(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609]" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Número de serie *
                <input required value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609] font-mono" />
              </label>
              <label className="text-xs text-[#050609]/90">
                SKU (opcional)
                <input value={sku} onChange={(e) => setSku(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609] font-mono" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Categoría
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609]">
                  <option value="SOUND_PA">SOUND_PA</option>
                  <option value="MIXER">MIXER</option>
                  <option value="MICROPHONE">MICROPHONE</option>
                  <option value="LIGHTING">LIGHTING</option>
                  <option value="CABLE">CABLE</option>
                  <option value="STAGING">STAGING</option>
                  <option value="VIDEO">VIDEO</option>
                  <option value="OTHER">OTHER</option>
                </select>
              </label>
              <label className="text-xs text-[#050609]/90">
                Cantidad total
                <input type="number" min={1} value={quantityTotal} onChange={(e) => setQuantityTotal(Number(e.target.value))} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609] font-mono" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Stock mínimo
                <input type="number" min={0} value={minStock} onChange={(e) => setMinStock(Number(e.target.value))} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609] font-mono" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Buffer antes (h)
                <input type="number" min={0} value={bufferBeforeHours} onChange={(e) => setBufferBeforeHours(Number(e.target.value))} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609] font-mono" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Buffer después (h)
                <input type="number" min={0} value={bufferAfterHours} onChange={(e) => setBufferAfterHours(Number(e.target.value))} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609] font-mono" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Tarifa día (€)
                <input value={dailyRateEur} onChange={(e) => setDailyRateEur(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609] font-mono" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Coste compra (€)
                <input value={costEur} onChange={(e) => setCostEur(e.target.value)} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609] font-mono" />
              </label>
              <label className="text-xs text-[#050609]/90">
                Vida útil (meses)
                <input type="number" min={1} value={usefulLifeMonths} onChange={(e) => setUsefulLifeMonths(Number(e.target.value))} className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609] font-mono" />
              </label>
              <label className="mt-5 flex items-center gap-2 text-xs text-[#050609]/90">
                <input type="checkbox" checked={isSerialized} onChange={(e) => setIsSerialized(e.target.checked)} />
                Control serializado / QR individual
              </label>
              <label className="text-xs text-[#050609]/90 sm:col-span-2">
                Accesorios (separados por comas)
                <input value={accessoriesText} onChange={(e) => setAccessoriesText(e.target.value)} placeholder="Cable PowerCON, Funda acolchada, Soporte" className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609]" />
              </label>
              <label className="text-xs text-[#050609]/90 sm:col-span-2">
                Equipos alternativos (separados por comas)
                <input value={alternativesText} onChange={(e) => setAlternativesText(e.target.value)} placeholder="EV Evolve 50, LD Maui 28 G3" className="mt-1 h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 text-[#050609]" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="rounded-[2px] border border-black/10 px-4 py-2 text-xs text-[#050609]/90 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={saving} className="rounded-[2px] bg-[#E5412D] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#c93624] cursor-pointer">
                {saving ? 'Guardando...' : 'Guardar con QR'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal QR Imprimible Individual */}
      {qrPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050609]/45 p-4 print:static print:bg-white">
          <div className="w-full max-w-sm rounded-none border border-black/10 bg-white p-6 text-center text-[#080807] print:border-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#52565E]">
              Productora EAR · Etiqueta de Activo
            </p>
            <h3 className="mt-1 text-base font-bold">{qrPreview.item.modelName}</h3>
            <div
              data-focus-pull-frame="true"
              data-focused="true"
              className="ear-focus-pull-frame group relative mx-auto my-3 flex h-56 w-56 items-center justify-center overflow-hidden rounded-none border border-black/10 bg-[#FFFFFF]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrPreview.dataUrl} alt={`QR ${qrPreview.item.qrCode ?? qrPreview.item.serialNumber}`} className="ear-focus-media h-52 w-52" style={{ filter: 'none' }} />
              <div aria-hidden="true" className="ear-focus-shade pointer-events-none absolute inset-0 bg-[#050609]/20 print:hidden" />
              <div
                aria-hidden="true"
                className="ear-focus-reticle pointer-events-none absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-none print:hidden"
              >
                <span className="absolute left-0 top-0 h-2.5 w-2.5 border-l border-t border-[#FFEEC8]" />
                <span className="absolute right-0 top-0 h-2.5 w-2.5 border-r border-t border-[#FFEEC8]" />
                <span className="absolute bottom-0 left-0 h-2.5 w-2.5 border-b border-l border-[#FFEEC8]" />
                <span className="absolute bottom-0 right-0 h-2.5 w-2.5 border-b border-r border-[#FFEEC8]" />
                <span className="h-1 w-1 rounded-none bg-[#FFEEC8]" />
              </div>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-2 top-2 rounded-[2px] border border-[#FFEEC8]/75 bg-[#050609]/85 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-[#FFEEC8] opacity-0 transition-opacity duration-300 group-hover:opacity-100 print:hidden"
              >
                AF LOCK
              </span>
            </div>
            <p className="font-mono text-xs font-semibold">{qrPreview.item.qrCode ?? qrPreview.item.serialNumber}</p>
            <p className="font-mono text-[11px] text-[#52565E]">SN: {qrPreview.item.serialNumber} · {qrPreview.item.category}</p>
            <div className="mt-5 flex justify-center gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#050609] px-4 py-2 text-xs font-semibold text-[#FFFFFF] cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                Imprimir etiqueta
              </button>
              <button
                type="button"
                onClick={() => setQrPreview(null)}
                className="rounded-[2px] border border-zinc-300 px-4 py-2 text-xs font-medium text-zinc-700 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal QR Imprimible en Lote (A4 / Térmica) */}
      {batchQrSheet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#050609]/45 p-4 print:static print:bg-white print:p-0">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-none border border-black/10 bg-white p-6 text-[#080807] print:max-h-none print:max-w-none print:border-0">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3 print:hidden">
              <div>
                <h2 className="text-base font-bold">Hoja de Etiquetas QR ({batchQrSheet.length})</h2>
                <p className="text-xs text-[#52565E]">Elige formato A4 (cuadrícula) o térmica (50×30mm apilada).</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPrintFormat('A4')}
                  className={`rounded border px-3 py-1.5 font-mono text-xs cursor-pointer ${
                    printFormat === 'A4' ? 'border-black bg-[#050609] text-[#FFFFFF]' : 'border-zinc-300 text-zinc-700'
                  }`}
                >
                  A4
                </button>
                <button
                  type="button"
                  onClick={() => setPrintFormat('THERMAL')}
                  className={`rounded border px-3 py-1.5 font-mono text-xs cursor-pointer ${
                    printFormat === 'THERMAL' ? 'border-black bg-[#050609] text-[#FFFFFF]' : 'border-zinc-300 text-zinc-700'
                  }`}
                >
                  Térmica
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#E5412D] px-4 py-1.5 text-xs font-semibold text-[#FFFFFF] cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  Imprimir
                </button>
                <button
                  type="button"
                  onClick={() => setBatchQrSheet(null)}
                  className="rounded-[2px] border border-zinc-300 px-3 py-1.5 text-xs text-zinc-700 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
            <div
              className={
                printFormat === 'A4'
                  ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4'
                  : 'flex flex-col items-center gap-4'
              }
            >
              {batchQrSheet.map(({ item, dataUrl }) => (
                <div
                  key={item.id}
                  className={`flex flex-col items-center rounded border border-zinc-300 p-2 text-center break-inside-avoid ${
                    printFormat === 'THERMAL' ? 'w-56' : ''
                  }`}
                >
                  <span className="font-mono text-[9px] uppercase tracking-wider text-[#52565E]">
                    EAR OS · {item.category}
                  </span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={dataUrl} alt={item.modelName} className={printFormat === 'THERMAL' ? 'my-1 h-28 w-28' : 'my-1 h-24 w-24'} />
                  <span className="line-clamp-1 text-[11px] font-bold">{item.modelName}</span>
                  <span className="font-mono text-[9px] text-zinc-700">{item.qrCode ?? item.serialNumber}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal Lector QR Cámara + Fallback */}
      {showScanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050609]/45 p-4 print:hidden">
          <div className="w-full max-w-md space-y-3 rounded-none border border-black/10 bg-[#FFFFFF] p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#050609]">Lector QR / Código de Barras</h3>
              <button type="button" onClick={stopCameraScanner} className="text-[#52565E] hover:text-[#050609] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <video ref={videoRef} playsInline muted className="h-56 w-full rounded-[2px] bg-black object-cover" />
            {scanResult && <p className="font-mono text-xs text-[#E5412D]">{scanResult}</p>}
            <input
              type="text"
              placeholder="Fallback manual / lector USB (EAR-EQ-...)"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setQuery((e.target as HTMLInputElement).value);
                  stopCameraScanner();
                }
              }}
              className="h-9 w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3 font-mono text-xs text-[#050609]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
