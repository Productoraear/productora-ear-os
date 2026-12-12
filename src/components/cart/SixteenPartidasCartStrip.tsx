'use client';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * SIXTEEN PARTIDAS CART STRIP — CARRITO RESILIENTE DE 16 SERVICIOS
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva del CEO (2026-11-29): sostener 16 partidas concurrentes de 16
 * proveedores en el carrito móvil sin perder ítems, sin perder céntimos y sin
 * pisar el CTA flotante de WhatsApp.
 *
 * Cómo lo sostiene:
 *  · Usa el `CartProvider` REAL (`@/components/checkout/CartContext`): su
 *    aritmética de céntimos enteros y su split Hare-Niemeyer, sin duplicar nada.
 *  · El catálogo vive en `./sixteen-partidas` (una cifra, un sitio).
 *  · La convivencia con el dock y el CTA se declara desde `./cart-layout-guard`.
 *
 * ESTADO DE MONTAJE (AF-1 · honestidad primero): este componente todavía NO está
 * montado en ninguna ruta. Su punto natural es `/checkout`
 * (`src/app/(public)/checkout/page.tsx`), que queda FUERA del perímetro
 * autorizado de esta tarea (`src/app/**` exige autoridad del CEO). Está
 * compilado, tipado contra el provider real y ejercitado por el arnés; decir que
 * ya está en producción sería fachada, así que se declara.
 * ════════════════════════════════════════════════════════════════════════════
 */

import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, MonitorSmartphone, RotateCcw, Undo2 } from 'lucide-react';
import { useCart } from '@/components/checkout/CartContext';
import {
  SIXTEEN_PARTIDAS,
  buildSixteenPartidasCartPayload,
  sixteenPartidasProviderCount,
  sixteenPartidasSubtotalCents,
} from './sixteen-partidas';
import { stackInvariantHolds } from './cart-layout-guard';

const EUR = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export interface SixteenPartidasCartStripProps {
  /** Ancho útil de medida; por defecto, el viewport móvil de la directiva. */
  readonly measuredWidthPx?: number;
}

export function SixteenPartidasCartStrip({ measuredWidthPx = 375 }: SixteenPartidasCartStripProps) {
  const { items, addItem, clearCart, subtotalCents, depositCents, pendingBalanceCents, lastRemovedItem, undoRemove } =
    useCart();
  const [loadedOnce, setLoadedOnce] = useState(false);

  const target = useMemo(
    () => ({
      count: SIXTEEN_PARTIDAS.length,
      providers: sixteenPartidasProviderCount(),
      subtotalCents: sixteenPartidasSubtotalCents(),
    }),
    [],
  );

  const loadAllPartidas = () => {
    for (const partida of buildSixteenPartidasCartPayload()) addItem(partida);
    setLoadedOnce(true);
  };

  const stackOk = stackInvariantHolds();

  return (
    <section
      data-testid="sixteen-partidas-strip"
      aria-label="Carrito de 16 partidas concurrentes"
      className="space-y-3 rounded-card border border-[#1E1E26] bg-[#08080C] p-4 shadow-inset-hairline"
    >
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#C9C4B8]">
        <span className="font-mono text-[9px] uppercase tracking-[0.25em] text-[#ecb613]">
          Carrito resiliente · {target.count} partidas
        </span>
        <span className="flex items-center gap-1.5 tabular-nums">
          <MonitorSmartphone size={13} aria-hidden="true" /> {measuredWidthPx} px
        </span>
        <span className="tabular-nums">{target.providers} proveedores distintos</span>
        <span className="tabular-nums">objetivo {EUR.format(target.subtotalCents / 100)} €</span>
      </header>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs sm:grid-cols-4">
        <div>
          <dt className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#8E8A80]">Ítems</dt>
          <dd data-testid="cart-item-count" className="font-syne text-lg font-black tabular-nums text-[#F4F1EA]">
            {items.length}
          </dd>
        </div>
        <div>
          <dt className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#8E8A80]">Subtotal céntimos</dt>
          <dd data-testid="cart-subtotal-cents" className="font-syne text-lg font-black tabular-nums text-[#F4F1EA]">
            {subtotalCents}
          </dd>
        </div>
        <div>
          <dt className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#8E8A80]">Fianza Reserva Garantizada</dt>
          <dd data-testid="cart-deposit-cents" className="font-syne text-lg font-black tabular-nums text-[#57d99a]">
            {EUR.format(depositCents / 100)} €
          </dd>
        </div>
        <div>
          <dt className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#8E8A80]">Restante en evento</dt>
          <dd className="font-syne text-lg font-black tabular-nums text-[#F4F1EA]">
            {EUR.format(pendingBalanceCents / 100)} €
          </dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={loadAllPartidas}
          data-testid="sixteen-partidas-load"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#ecb613]/50 px-4 text-xs font-semibold text-[#ecb613] transition-colors duration-150 ease-out hover:border-[#ecb613] hover:bg-[#ecb613]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ecb613] focus-visible:ring-offset-2 focus-visible:ring-offset-[#030305]"
        >
          {loadedOnce ? <Check size={13} aria-hidden="true" /> : null}
          Cargar las {target.count} partidas
        </button>
        <button
          type="button"
          onClick={clearCart}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/[0.14] px-4 text-xs font-semibold text-[#C9C4B8] transition-colors duration-150 ease-out hover:border-white/40 hover:text-[#F4F1EA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#030305]"
        >
          <RotateCcw size={13} strokeWidth={1.75} aria-hidden="true" /> Vaciar
        </button>

        <span
          data-testid="cart-stack-invariant"
          className={`ml-auto inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider ${
            stackOk ? 'text-[#57d99a]' : 'text-[#FF2B44]'
          }`}
        >
          {stackOk ? <Check size={12} aria-hidden="true" /> : <AlertTriangle size={12} aria-hidden="true" />}
          {stackOk ? 'CTA WhatsApp sobre el dock' : 'Apilamiento invertido'}
        </span>
      </div>

      {lastRemovedItem !== null ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#ecb613]/30 bg-[#ecb613]/[0.06] p-2.5 text-xs text-[#ecb613]">
          <span className="truncate font-mono">«{lastRemovedItem.name}» eliminado</span>
          <button
            type="button"
            onClick={undoRemove}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#ecb613]/50 px-2 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors hover:bg-[#ecb613]/10"
          >
            <Undo2 size={11} aria-hidden="true" /> Deshacer
          </button>
          <span className="font-mono text-[10px] text-[#8E8A80]">
            el ítem se conserva íntegro: resiliencia, no borrado
          </span>
        </div>
      ) : null}

      <ul className="grid gap-1.5 sm:grid-cols-2">
        {SIXTEEN_PARTIDAS.map((partida) => {
          const inCart = items.some((item) => item.id === partida.id);
          return (
            <li
              key={partida.id}
              data-partida-id={partida.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.06] px-2.5 py-1.5 text-[11px]"
            >
              <span className="truncate text-[#C9C4B8]">{partida.name}</span>
              <span
                className={`font-mono text-[10px] uppercase tracking-wider ${
                  inCart ? 'text-[#57d99a]' : 'text-[#6F6B62]'
                }`}
              >
                {inCart ? 'en carrito' : 'pendiente'}
              </span>
            </li>
          );
        })}
      </ul>

    </section>
  );
}

export default SixteenPartidasCartStrip;
