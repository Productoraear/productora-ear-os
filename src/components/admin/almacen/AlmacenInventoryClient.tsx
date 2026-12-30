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
import type { InventoryItemWithMetrics } from '@/lib/inventory/almacen-service';

interface AlmacenInventoryClientProps {
  initialItems: InventoryItemWithMetrics[];
}

type FilterPill = 'ALL' | 'AVAILABLE' | 'INCIDENT' | 'LOW_STOCK' | 'SERIALIZED' | 'BULK';
type ViewTab = 'INVENTORY' | 'AMORTIZACION';

function formatEur(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '—';
  return `${(cents / 100).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

export function AlmacenInventoryClient({ initialItems }: AlmacenInventoryClientProps) {
  const [items, setItems] = useState<InventoryItemWithMetrics[]>(initialItems);
  const [query, setQuery] = useState('');
  const [filterPill, setFilterPill] = useState<FilterPill>('ALL');
  const [viewTab, setViewTab] = useState<ViewTab>('INVENTORY');
  const [qrPreview, setQrPreview] = useState<{ item: InventoryItemWithMetrics; dataUrl: string } | null>(null);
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
      LOW_STOCK: items.filter((i) => i.minStock > 0 && i.quantityTotal - i.openIncidentsQty < i.minStock).length,
      SERIALIZED: items.filter((i) => i.isSerialized).length,
      BULK: items.filter((i) => !i.isSerialized).length,
    };
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filterPill === 'AVAILABLE' && !(item.isAvailable && item.openIncidentsQty === 0)) return false;
      if (filterPill === 'INCIDENT' && item.openIncidentsQty === 0) return false;
      if (filterPill === 'LOW_STOCK' && !(item.minStock > 0 && item.quantityTotal - item.openIncidentsQty < item.minStock)) return false;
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
    let costCents = 0;
    let accumulatedCents = 0;
    let netBookCents = 0;
    let monthlyCents = 0;
    for (const item of filtered) {
      if (item.depreciation) {
        costCents += item.depreciation.costCents;
        accumulatedCents += item.depreciation.accumulatedDepreciationCents;
        netBookCents += item.depreciation.netBookValueCents;
        monthlyCents += item.depreciation.monthlyDepreciationCents;
      }
    }
    return { costCents, accumulatedCents, netBookCents, monthlyCents };
  }, [filtered]);

  async function refreshItems() {
    const res = await fetch('/api/admin/almacen/items', { cache: 'no-store' });
    const data = await res.json();
    if (data?.ok && Array.isArray(data.items)) {
      setItems(data.items);
    }
  }

  async function openQrModal(item: InventoryItemWithMetrics) {
    const payload = item.qrCode || `EAR-EQ-${item.serialNumber}`;
    const dataUrl = await QRCode.toDataURL(payload, { width: 320, margin: 2 });
    setQrPreview({ item, dataUrl });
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

  return (
    <div className="space-y-6 p-4 sm:p-6">
      {/* Header + Nav sub-tabs */}
      <div className="flex flex-col gap-4 border-b border-zinc-800 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#FFEEC8]">
            RFC-OPS-1 · Almacén Soberano (0 €/mes)
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            Almacén QR, Inventario & Amortización
          </h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href="/admin/almacen"
              className="rounded border border-[#FFEEC8]/50 bg-[#FFEEC8]/10 px-3 py-1.5 font-mono text-xs text-[#FFEEC8]"
            >
              Inventario QR
            </Link>
            <Link
              href="/admin/almacen/kits"
              className="rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-300 hover:border-zinc-500"
            >
              Kits & Packs
            </Link>
            <Link
              href="/admin/almacen/conflictos"
              className="rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-300 hover:border-zinc-500"
            >
              Conflictos & Subalquileres
            </Link>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void startCameraScanner()}
            className="inline-flex min-h-[40px] items-center gap-2 rounded border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:border-[#FFEEC8]/50 cursor-pointer"
          >
            <Camera className="h-4 w-4 text-[#FFEEC8]" />
            Escanear QR
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded bg-[#E5412D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#c93624] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Nuevo equipo
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between rounded border px-4 py-2.5 text-sm ${
            feedback.kind === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-red-500/40 bg-red-500/10 text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Pills + View Toggle + Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {pills.map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilterPill(pill.id)}
              className={`rounded px-3 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                filterPill === pill.id
                  ? 'bg-[#FFEEC8] font-semibold text-black'
                  : 'border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded border border-zinc-800 bg-zinc-950 p-0.5 font-mono text-xs">
            <button
              type="button"
              onClick={() => setViewTab('INVENTORY')}
              className={`rounded px-2.5 py-1 cursor-pointer ${viewTab === 'INVENTORY' ? 'bg-zinc-800 text-white' : 'text-zinc-400'}`}
            >
              Operativa
            </button>
            <button
              type="button"
              onClick={() => setViewTab('AMORTIZACION')}
              className={`rounded px-2.5 py-1 cursor-pointer ${viewTab === 'AMORTIZACION' ? 'bg-zinc-800 text-white' : 'text-zinc-400'}`}
            >
              Amortización / Costes
            </button>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar modelo, SKU, serie, QR..."
              className="h-9 w-60 rounded border border-zinc-800 bg-zinc-950 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#FFEEC8] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-zinc-800 bg-[#0d0d10]">
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead className="border-b border-zinc-800 bg-zinc-950 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
            {viewTab === 'INVENTORY' ? (
              <tr>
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
          <tbody className="divide-y divide-zinc-800/70">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-zinc-400">
                  <Package className="mx-auto mb-2 h-6 w-6 text-zinc-600" />
                  Sin equipos que coincidan. Pulsa <strong>Nuevo equipo</strong> para registrar tu inventario propio.
                </td>
              </tr>
            ) : viewTab === 'INVENTORY' ? (
              filtered.map((item) => (
                <tr key={item.id} className="hover:bg-zinc-900/60">
                  <td className="px-4 py-3">
                    <div className="font-medium text-white">{item.modelName}</div>
                    <div className="font-mono text-[11px] text-zinc-400">
                      SN: {item.serialNumber} {item.sku ? `· SKU: ${item.sku}` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-[11px] text-zinc-300">{item.category}</span>
                    <div className="text-[11px] text-zinc-500">
                      {item.isSerialized ? 'Serializado' : 'Bulk'}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono">
                    <span className="text-white">{item.quantityTotal - item.openIncidentsQty}</span>
                    <span className="text-zinc-500"> / {item.quantityTotal}</span>
                    {item.openIncidentsQty > 0 && (
                      <span className="ml-1.5 inline-flex items-center gap-1 rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] text-red-300">
                        <AlertTriangle className="h-3 w-3" /> -{item.openIncidentsQty}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-300">
                    -{item.bufferBeforeHours}h / +{item.bufferAfterHours}h
                  </td>
                  <td className="px-4 py-3 font-mono text-[#FFEEC8]">{formatEur(item.dailyRateCents)}</td>
                  <td className="px-4 py-3">
                    {item.openIncidentsQty > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                        <Wrench className="h-3 w-3" /> INCIDENCIA
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> {item.condition}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void openQrModal(item)}
                      className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-mono text-[11px] text-zinc-200 hover:border-[#FFEEC8] cursor-pointer"
                    >
                      <QrCode className="h-3.5 w-3.5 text-[#FFEEC8]" />
                      QR
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              filtered.map((item) => (
                <tr key={item.id} className="hover:bg-zinc-900/60 font-mono">
                  <td className="px-4 py-3 font-sans">
                    <div className="font-medium text-white">{item.modelName}</div>
                    <div className="font-mono text-[11px] text-zinc-500">{item.serialNumber}</div>
                  </td>
                  <td className="px-4 py-3 text-zinc-300">{item.usefulLifeMonths ?? '—'} meses</td>
                  <td className="px-4 py-3 text-white">{formatEur(item.costCents)}</td>
                  <td className="px-4 py-3 text-[#FFEEC8]">
                    {formatEur(item.depreciation?.monthlyDepreciationCents)}
                  </td>
                  <td className="px-4 py-3 text-zinc-300">
                    {formatEur(item.depreciation?.accumulatedDepreciationCents)}
                  </td>
                  <td className="px-4 py-3 text-emerald-300">
                    {formatEur(item.depreciation?.netBookValueCents)}
                  </td>
                  <td className="px-4 py-3 text-zinc-400">{formatEur(item.residualValueCents)}</td>
                </tr>
              ))
            )}
          </tbody>
          {viewTab === 'AMORTIZACION' && filtered.length > 0 && (
            <tfoot className="border-t border-zinc-700 bg-zinc-950 font-mono text-xs text-white">
              <tr>
                <td colSpan={2} className="px-4 py-3 text-zinc-400">
                  TOTALES ({filtered.length} equipos)
                </td>
                <td className="px-4 py-3">{formatEur(totals.costCents)}</td>
                <td className="px-4 py-3 text-[#FFEEC8]">{formatEur(totals.monthlyCents)}</td>
                <td className="px-4 py-3">{formatEur(totals.accumulatedCents)}</td>
                <td className="px-4 py-3 text-emerald-300">{formatEur(totals.netBookCents)}</td>
                <td className="px-4 py-3">—</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Modal Crear Equipo */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form
            onSubmit={handleCreateItem}
            className="w-full max-w-xl space-y-4 rounded-lg border border-zinc-700 bg-[#0d0d10] p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Registrar equipo</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs text-zinc-300">
                Modelo *
                <input required value={modelName} onChange={(e) => setModelName(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white" />
              </label>
              <label className="text-xs text-zinc-300">
                Número de serie *
                <input required value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white font-mono" />
              </label>
              <label className="text-xs text-zinc-300">
                SKU (opcional)
                <input value={sku} onChange={(e) => setSku(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white font-mono" />
              </label>
              <label className="text-xs text-zinc-300">
                Categoría
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white">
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
              <label className="text-xs text-zinc-300">
                Cantidad total
                <input type="number" min={1} value={quantityTotal} onChange={(e) => setQuantityTotal(Number(e.target.value))} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white font-mono" />
              </label>
              <label className="text-xs text-zinc-300">
                Stock mínimo
                <input type="number" min={0} value={minStock} onChange={(e) => setMinStock(Number(e.target.value))} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white font-mono" />
              </label>
              <label className="text-xs text-zinc-300">
                Buffer antes (h)
                <input type="number" min={0} value={bufferBeforeHours} onChange={(e) => setBufferBeforeHours(Number(e.target.value))} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white font-mono" />
              </label>
              <label className="text-xs text-zinc-300">
                Buffer después (h)
                <input type="number" min={0} value={bufferAfterHours} onChange={(e) => setBufferAfterHours(Number(e.target.value))} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white font-mono" />
              </label>
              <label className="text-xs text-zinc-300">
                Tarifa día (€)
                <input value={dailyRateEur} onChange={(e) => setDailyRateEur(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white font-mono" />
              </label>
              <label className="text-xs text-zinc-300">
                Coste compra (€)
                <input value={costEur} onChange={(e) => setCostEur(e.target.value)} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white font-mono" />
              </label>
              <label className="text-xs text-zinc-300">
                Vida útil (meses)
                <input type="number" min={1} value={usefulLifeMonths} onChange={(e) => setUsefulLifeMonths(Number(e.target.value))} className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white font-mono" />
              </label>
              <label className="mt-5 flex items-center gap-2 text-xs text-zinc-300">
                <input type="checkbox" checked={isSerialized} onChange={(e) => setIsSerialized(e.target.checked)} />
                Control serializado / QR individual
              </label>
              <label className="text-xs text-zinc-300 sm:col-span-2">
                Accesorios (separados por comas)
                <input value={accessoriesText} onChange={(e) => setAccessoriesText(e.target.value)} placeholder="Cable PowerCON, Funda acolchada, Soporte" className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white" />
              </label>
              <label className="text-xs text-zinc-300 sm:col-span-2">
                Equipos alternativos (separados por comas)
                <input value={alternativesText} onChange={(e) => setAlternativesText(e.target.value)} placeholder="EV Evolve 50, LD Maui 28 G3" className="mt-1 h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 text-white" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="rounded border border-zinc-700 px-4 py-2 text-xs text-zinc-300 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={saving} className="rounded bg-[#E5412D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#c93624] cursor-pointer">
                {saving ? 'Guardando...' : 'Guardar con QR'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal QR Imprimible */}
      {qrPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm rounded-lg border border-zinc-700 bg-white p-6 text-center text-black">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-600">
              Productora EAR · Etiqueta de Activo
            </p>
            <h3 className="mt-1 text-base font-bold">{qrPreview.item.modelName}</h3>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrPreview.dataUrl} alt={`QR ${qrPreview.item.qrCode ?? qrPreview.item.serialNumber}`} className="mx-auto my-3 h-52 w-52" />
            <p className="font-mono text-xs font-semibold">{qrPreview.item.qrCode ?? qrPreview.item.serialNumber}</p>
            <p className="font-mono text-[11px] text-zinc-500">SN: {qrPreview.item.serialNumber} · {qrPreview.item.category}</p>
            <div className="mt-5 flex justify-center gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded bg-black px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                Imprimir etiqueta
              </button>
              <button
                type="button"
                onClick={() => setQrPreview(null)}
                className="rounded border border-zinc-300 px-4 py-2 text-xs font-medium text-zinc-700 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Lector QR Cámara + Fallback */}
      {showScanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
          <div className="w-full max-w-md space-y-3 rounded-lg border border-zinc-700 bg-[#0d0d10] p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Lector QR / Código de Barras</h3>
              <button type="button" onClick={stopCameraScanner} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <video ref={videoRef} playsInline muted className="h-56 w-full rounded bg-black object-cover" />
            {scanResult && <p className="font-mono text-xs text-[#FFEEC8]">{scanResult}</p>}
            <input
              type="text"
              placeholder="Fallback manual / lector USB (EAR-EQ-...)"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setQuery((e.target as HTMLInputElement).value);
                  stopCameraScanner();
                }
              }}
              className="h-9 w-full rounded border border-zinc-700 bg-zinc-950 px-3 font-mono text-xs text-white"
            />
          </div>
        </div>
      )}
    </div>
  );
}
