/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · MERCH: STOCK, TALLAS Y MÁRGENES (W53_T23) · Server Component
 * ════════════════════════════════════════════════════════════════════════════
 * Panel de control del inventario del artista sobre el ledger JSON declarado
 * (`./ledger.ts`, `.data/career_merch_ledger_<artistId>.json`):
 *
 *   1. ESTADO HONESTO (AF-1/AF-2): `probed` / `source` / `mode` / `checkedAt`
 *      más `status` del ledger (OK | MISSING | CORRUPT | IO_ERROR). Un ledger
 *      corrupto se declara `source:"unavailable"`, jamás un verde por defecto.
 *   2. DOMINIO PURO: márgenes y valoraciones viven en `src/lib/career/merch.ts`
 *      (céntimos enteros + puntos base; prohibido Float, INV-02).
 *   3. TALLAS Y STOCK: cada producto declara variantes (S/M/L/...) con stock
 *      entero; el ajuste de stock y el alta pasan por Zod fail-closed y por
 *      server actions (SEC-1 default-deny + owner check en servidor).
 *   4. CERO INVENTIVA: sin productos → source=demo; no se fabrican artículos.
 *   5. Cero `any`, fondo #030305, un acento (#ecb613), cero emojis (INV-21).
 * ════════════════════════════════════════════════════════════════════════════
 */
import { Suspense } from 'react';
import {
  AlertTriangle,
  Boxes,
  Layers,
  Package,
  Percent,
  Plus,
  Ruler,
  Trash2,
} from 'lucide-react';

import { resolveOwnerArtistId } from '@/app/api/artist/career/metrics/route';
import {
  LOW_STOCK_THRESHOLD,
  MERCH_KIND_LABELS,
  hasLowStock,
  inventoryTotals,
  marginBp,
  unitMarginCents,
  type InventoryTotals,
  type MerchKind,
  type MerchProduct,
} from '@/lib/career/merch';
import { readMerchLedger, type MerchLedgerStatus } from './ledger';
import {
  adjustStockAction,
  createMerchProductAction,
  deleteMerchProductAction,
} from './actions';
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
  type SourceState,
} from '../components/CareerPage';

export const dynamic = 'force-dynamic';

interface MerchPayload {
  readonly probed: boolean;
  readonly source: SourceState;
  readonly mode: 'REAL' | 'SIMULADO';
  readonly checkedAt: string;
  readonly status: MerchLedgerStatus;
  readonly products: readonly MerchProduct[];
  readonly totals: InventoryTotals;
}

async function buildPayload(artistId: string): Promise<MerchPayload> {
  const now = new Date();
  const ledger = await readMerchLedger(artistId);
  const source: SourceState =
    !ledger.ok || ledger.status === 'CORRUPT'
      ? 'unavailable'
      : ledger.products.length > 0
        ? 'live'
        : 'demo';
  return {
    probed: ledger.ok,
    source,
    mode: source === 'live' ? 'REAL' : 'SIMULADO',
    checkedAt: now.toISOString(),
    status: ledger.status,
    products: ledger.products,
    totals: inventoryTotals(ledger.products),
  };
}

/** % desde puntos base (10 000 = 100,00) con aritmética entera de presentación. */
function formatBpPercent(bp: number): string {
  const scaled = bp / 100;
  const whole = Math.floor(scaled);
  const decimals = Math.round((scaled - whole) * 100);
  return `${whole},${decimals.toString().padStart(2, '0')} %`;
}

/** Etiqueta con clase CSS del tipo físico/digital. */
function kindBadgeClass(kind: MerchKind): string {
  return kind === 'PHYSICAL'
    ? 'border-white/10 bg-white/5 text-white/50'
    : 'border-sky-400/30 bg-sky-400/10 text-sky-300';
}

/** Feedback de una acción (query params error/notice, patrón del panel). */
interface PageMeta {
  readonly error?: string;
  readonly notice?: string;
}

const STORAGE_HINT =
  'Persistencia declarada: ledger JSON por artista (.data/career_merch_ledger_*). ' +
  'El schema físico no expone un modelo de merch: esto es una capa honesta y ' +
  'etiquetada (storage:json-ledger), nunca una tabla de PostgreSQL simulada.';

async function MerchSection({ meta }: { meta: PageMeta }) {
  const artistId = resolveOwnerArtistId();

  if (artistId === null) {
    return (
      <div className="rounded-3xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-8">
        <h1 className="text-2xl font-black uppercase italic tracking-tighter">Merch</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
          CAREER_OWNER_ARTIST_ID no está configurada: sin identidad de artista no
          se declara ningún inventario. No se simula stock (source=unavailable).
        </p>
      </div>
    );
  }

  const payload = await buildPayload(artistId);
  const disabled = !payload.probed || payload.source === 'unavailable';
  const totals = payload.totals;

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black uppercase italic tracking-tighter">
            Merch
          </h1>
          <p className="mt-1 text-xs text-white/40">
            Stock, tallas y márgenes unitarios ·{' '}
            {payload.checkedAt.slice(0, 16).replace('T', ' ')} UTC · ledger:{' '}
            {payload.status}
          </p>
        </div>
        <StatusBadge source={payload.source} />
      </header>

      {meta.error !== undefined && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-xs leading-relaxed text-red-400">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            No se pudo completar la operación (código{' '}
            <span className="font-mono">{meta.error}</span>): revisa los datos y
            reinténtalo. No se declara un éxito (AF-1).
          </span>
        </div>
      )}

      {payload.source === 'demo' && (
        <div className="rounded-2xl border border-[#ecb613]/20 bg-[#ecb613]/5 p-4 text-xs leading-relaxed text-[#ecb613]">
          Sin productos declarados en el ledger: el control de stock no fabrica
          artículos (source=demo). Alta el primer producto abajo.
        </div>
      )}
      {payload.source === 'unavailable' && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-500/25 bg-red-500/5 p-4 text-xs leading-relaxed text-red-400">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            {payload.status === 'CORRUPT'
              ? 'El ledger existe pero no valida su esquema: no se interpreta a medias. '
              : 'El ledger no se pudo leer: '}
            (status={payload.status}, source=unavailable).
          </span>
        </div>
      )}

      {/* KPIs del inventario (sumas exactas en céntimos / puntos base). */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card icon={<Package size={18} />}>
          <KpiLabel>Productos</KpiLabel>
          <KpiValue>{disabled ? '—' : String(totals.products)}</KpiValue>
          <KpiHint>referencias en el ledger</KpiHint>
        </Card>
        <Card icon={<Boxes size={18} />}>
          <KpiLabel>Unidades</KpiLabel>
          <KpiValue>{disabled ? '—' : String(totals.totalUnits)}</KpiValue>
          <KpiHint>Σ tallas · stock entero</KpiHint>
        </Card>
        <Card icon={<Ruler size={18} />}>
          <KpiLabel>Valor a coste</KpiLabel>
          <KpiValue>{disabled ? '—' : formatCents(totals.stockValueCents)}</KpiValue>
          <KpiHint>Σ unidades × coste</KpiHint>
        </Card>
        <Card icon={<Layers size={18} />}>
          <KpiLabel>Valor retail</KpiLabel>
          <KpiValue>{disabled ? '—' : formatCents(totals.retailValueCents)}</KpiValue>
          <KpiHint>Σ unidades × precio</KpiHint>
        </Card>
        <Card icon={<Percent size={18} />}>
          <KpiLabel>Margen ponderado</KpiLabel>
          <KpiValue>{disabled ? '—' : formatBpPercent(totals.weightedMarginBp)}</KpiValue>
          <KpiHint>sobre el retail (bp enteros)</KpiHint>
        </Card>
        <Card icon={<Percent size={18} />}>
          <KpiLabel>Margen potencial</KpiLabel>
          <KpiValue>{disabled ? '—' : formatCents(totals.potentialMarginCents)}</KpiValue>
          <KpiHint>si se vende todo el stock</KpiHint>
        </Card>
        <Card icon={<Ruler size={18} />}>
          <KpiLabel>Variantes de talla</KpiLabel>
          <KpiValue>{disabled ? '—' : String(totals.variants)}</KpiValue>
          <KpiHint>filas físicas de talla</KpiHint>
        </Card>
        <Card icon={<AlertTriangle size={18} />}>
          <KpiLabel>Umbral bajo stock</KpiLabel>
          <KpiValue>{LOW_STOCK_THRESHOLD}</KpiValue>
          <KpiHint>unidades o menos = alerta</KpiHint>
        </Card>
      </div>

      {/* Alta de producto: contrato Zod fail-closed desde el formulario. */}
      <SectionCard
        icon={<Plus size={16} />}
        title="Nuevo producto"
        footer="Coste y precio en euros exactos al céntimo (34,99 ✓ · 34,995 ✗). 'Precio bajo coste' y 'talla duplicada' se rechazan en el boundary Zod."
      >
        <form action={createMerchProductAction} className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <input
            name="name"
            required
            placeholder="Nombre del producto"
            aria-label="Nombre del producto"
            className={`${FIELD_CLASS} col-span-2`}
          />
          <input name="sku" required placeholder="SKU" aria-label="SKU" className={FIELD_CLASS} />
          <select name="kind" defaultValue="PHYSICAL" aria-label="Tipo de producto" className={FIELD_CLASS}>
            <option value="PHYSICAL">Físico</option>
            <option value="DIGITAL">Digital</option>
          </select>
          <input
            name="unitCostEuros"
            required
            placeholder="Coste unitario (€)"
            aria-label="Coste unitario en euros"
            className={FIELD_CLASS}
          />
          <input
            name="unitPriceEuros"
            required
            placeholder="Precio unitario (€)"
            aria-label="Precio unitario en euros"
            className={FIELD_CLASS}
          />
          <textarea
            name="variantsCsv"
            placeholder="Tallas y stock: S:10, M:8, L:0"
            aria-label="Tallas y stock"
            rows={2}
            className={`${FIELD_CLASS} col-span-2 font-mono`}
          />
          <button
            type="submit"
            className="col-span-2 inline-flex items-center justify-center gap-2 rounded-lg bg-[#ecb613] px-4 py-2.5 text-[10px] font-black uppercase tracking-wider text-[#030305] transition hover:bg-[#f5c933] md:col-span-4"
          >
            <Plus size={12} aria-hidden="true" />
            Crear producto
          </button>
        </form>
      </SectionCard>

      {/* Inventario real: stack de productos con tallas y márgenes. */}
      <SectionCard
        icon={<Package size={16} />}
        title={`Inventario (${payload.products.length})`}
        footer={STORAGE_HINT}
      >
        {disabled ? (
          <EmptyInline message="El ledger no responde: no se declara inventario." />
        ) : payload.products.length === 0 ? (
          <EmptyInline message="Sin productos en el ledger de este artista." />
        ) : (
          <div className="space-y-4">
            {payload.products.map((product) => (
              <article
                key={product.id}
                className="rounded-2xl border border-white/5 bg-white/[0.02] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="truncate text-sm font-black uppercase tracking-tight">
                        {product.name}
                      </h4>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[8px] font-black uppercase tracking-widest ${kindBadgeClass(product.kind)}`}
                      >
                        {MERCH_KIND_LABELS[product.kind]}
                      </span>
                      {hasLowStock(product) && (
                        <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[8px] font-black uppercase tracking-widest text-amber-400">
                          Bajo stock
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-mono text-[9px] text-white/35">SKU {product.sku}</p>
                  </div>
                  <div className="text-right font-mono text-[10px]">
                    <p className="text-white/40">
                      Coste <span className="text-white/70">{formatCents(product.unitCostCents)}</span>
                    </p>
                    <p className="text-white/40">
                      Precio <span className="text-[#ecb613]">{formatCents(product.unitPriceCents)}</span>
                    </p>
                    <p className="mt-1 font-black text-white/80">
                      Margen {formatCents(unitMarginCents(product))}{' '}
                      <span className="text-[#ecb613]">({formatBpPercent(marginBp(product))})</span>
                    </p>
                  </div>
                </div>

                {/* Variantes de talla con ajuste de stock. */}
                {product.variants.length === 0 ? (
                  <p className="mt-3 text-[10px] text-white/35">
                    Sin variantes de talla declaradas.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {product.variants.map((variant) => {
                      const low = variant.stock <= LOW_STOCK_THRESHOLD;
                      return (
                        <div
                          key={variant.size}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2"
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-10 font-mono text-[10px] font-black uppercase text-white/70">
                              {variant.size}
                            </span>
                            <span
                              className={`font-mono text-[10px] ${
                                low ? 'font-black text-amber-400' : 'text-white/60'
                              }`}
                            >
                              {variant.stock} ud.
                            </span>
                            {low && (
                              <span className="rounded border border-amber-500/20 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-widest text-amber-400">
                                {variant.stock === 0 ? 'Agotada' : 'Baja'}
                              </span>
                            )}
                          </div>
                          <form action={adjustStockAction} className="flex items-center gap-2">
                            <input type="hidden" name="id" value={product.id} />
                            <input type="hidden" name="size" value={variant.size} />
                            <input
                              name="stock"
                              type="number"
                              min={0}
                              max={1000000}
                              defaultValue={variant.stock}
                              aria-label={`Stock de talla ${variant.size}`}
                              className="w-20 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 font-mono text-[10px] text-white/80 outline-none focus:border-[#ecb613]/50"
                            />
                            <button
                              type="submit"
                              className="rounded-md bg-white/10 px-2 py-1 text-[9px] font-black uppercase tracking-wider text-white/70 transition hover:bg-white/15"
                            >
                              Aplicar
                            </button>
                          </form>
                        </div>
                      );
                    })}

                  </div>
                )}

                {/* Retirada del producto del ledger (acción humana manual). */}
                <form action={deleteMerchProductAction} className="mt-3 flex justify-end">
                  <input type="hidden" name="id" value={product.id} />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-md border border-red-500/20 px-2 py-1 text-[9px] font-black uppercase tracking-wider text-red-400 transition hover:bg-red-500/10"
                  >
                    <Trash2 size={10} aria-hidden="true" /> Retirar
                  </button>
                </form>

              </article>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

// ── Página con skeleton (geometría fija, INV-18) ───────────────────────────

export default async function MerchPage({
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
      <MerchSection meta={meta} />
    </Suspense>
  );
}




