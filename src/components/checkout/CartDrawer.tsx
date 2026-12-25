'use client';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * CART-DRAWER MULTIVARIABLE S-CLASS (SLIDE-OVER ACCESIBLE · CLS 0.000 · ZERO-FLOAT)
 * ════════════════════════════════════════════════════════════════════════════
 * Permite añadir complementos técnicos (Sonorización Bose F1, Iluminación LED,
 * Microfonía inalámbrica) en 1 clic con aritmética estricta en céntimos enteros:
 *   · Total = Math.round(baseCents + sum(addonCents))
 *   · Reserva Edwin Agudelo = Math.round(Total * 0.50)
 *   · Fianza Catálogo Terceros = 10000 céntimos (100,00 € fijos SSOT)
 *   · Cierre directo con Stripe Checkout inyectando metadata completo.
 *   · Salida visible a Centralita Oficial (wa.me/34693693048).
 * ════════════════════════════════════════════════════════════════════════════
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CreditCard,
  Loader2,
  Lock,
  MessageCircle,
  Mic,
  Plus,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { CENTRALITA_EAR_OS, DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';
import { SUPLEMENTO_RIDER_ELITE } from '@/lib/pricing/logistics';

export interface CartDrawerAddon {
  readonly id: 'bose-f1' | 'led-lighting' | 'wireless-mics';
  readonly label: string;
  readonly subtitle: string;
  /** Precio en céntimos enteros (zero floats). */
  readonly priceCents: number;
}

export const CART_DRAWER_ADDONS: readonly CartDrawerAddon[] = Object.freeze([
  {
    id: 'bose-f1',
    label: 'Sonorización Profesional Bose F1',
    subtitle: 'Line Array calibrado sonido profesional calibrado (< 75 dB SPL · Ley 37/2003)',
    priceCents: Math.round(SUPLEMENTO_RIDER_ELITE * 100), // 150,00 € -> 15000 céntimos
  },
  {
    id: 'led-lighting',
    label: 'Iluminación de pista / Focos LED',
    subtitle: 'Uplighting cálido perimetral + control DMX de pista',
    priceCents: 12000, // 120,00 €
  },
  {
    id: 'wireless-mics',
    label: 'Microfonía inalámbrica adicional',
    subtitle: 'Pareja UHF Shure para ceremonias, lecturas y discursos',
    priceCents: 8000, // 80,00 €
  },
]);

export interface CartExtraServiceItem {
  readonly id: string;
  readonly label: string;
  /** Precio en céntimos enteros (zero floats). */
  readonly priceCents: number;
}

export interface CartDrawerTotals {
  readonly baseCents: number;
  readonly addonsCents: number;
  readonly extraItemsCents: number;
  readonly totalCents: number;
  readonly edwinReserveCents: number;
  readonly thirdPartyDepositCents: number;
  readonly chargeNowCents: number;
  readonly remainingBalanceCents: number;
}

/**
 * Suma de partidas modulares adicionales en céntimos enteros (P0-1: zero floats IEEE-754).
 */
export function computeMultiServiceTotalsCents(
  items: readonly { readonly priceCents: number }[],
): number {
  return items.reduce(
    (sum, item) =>
      sum + (Number.isFinite(item.priceCents) ? Math.max(0, Math.round(item.priceCents)) : 0),
    0,
  );
}

/**
 * Motor financiero puro en céntimos enteros (P0-1: cero floats IEEE-754).
 */
export function computeCartDrawerTotals(
  baseCents: number,
  selectedAddonIds: readonly string[],
  isEdwinAgudelo: boolean,
  extraItemsCents = 0,
): CartDrawerTotals {
  const safeBaseCents = Number.isFinite(baseCents) ? Math.max(0, Math.round(baseCents)) : 0;
  const safeExtraCents = Number.isFinite(extraItemsCents)
    ? Math.max(0, Math.round(extraItemsCents))
    : 0;
  const addonsCents = CART_DRAWER_ADDONS.reduce(
    (sum, addon) => (selectedAddonIds.includes(addon.id) ? sum + Math.round(addon.priceCents) : sum),
    0,
  );
  const totalCents = Math.round(safeBaseCents + addonsCents + safeExtraCents);
  const edwinReserveCents = Math.round(totalCents * 0.5);
  const thirdPartyDepositCents = Math.round(DEPOSITO_STRIPE_EUR * 100); // 10000 céntimos (100,00 €)
  const chargeNowCents =
    totalCents <= 0
      ? 0
      : isEdwinAgudelo
        ? edwinReserveCents
        : Math.min(totalCents, thirdPartyDepositCents);
  const remainingBalanceCents = Math.max(0, totalCents - chargeNowCents);

  return {
    baseCents: safeBaseCents,
    addonsCents,
    extraItemsCents: safeExtraCents,
    totalCents,
    edwinReserveCents,
    thirdPartyDepositCents,
    chargeNowCents,
    remainingBalanceCents,
  };
}

function formatCents(cents: number): string {
  return `${(Math.round(cents) / 100).toFixed(2).replace('.', ',')} €`;
}

export interface CartDrawerProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  /** Importe base cotizado (servicios + filtros + logística) en céntimos enteros. */
  readonly baseCents: number;
  readonly serviceName: string;
  readonly formatId: string;
  readonly occasion: string;
  readonly province: string;
  readonly pax: number;
  readonly sha256Token: string;
  readonly isEdwinAgudelo: boolean;
  readonly ultraFiltersCount?: number;
  readonly extraItems?: readonly CartExtraServiceItem[];
}

function AddonIcon({ id }: { readonly id: CartDrawerAddon['id'] }) {
  if (id === 'bose-f1') return <Volume2 size={16} aria-hidden="true" className="text-[#FFEEC8]" />;
  if (id === 'led-lighting') return <Sparkles size={16} aria-hidden="true" className="text-[#FFEEC8]" />;
  return <Mic size={16} aria-hidden="true" className="text-[#FFEEC8]" />;
}

const CENTRALITA_DIGITS = CENTRALITA_EAR_OS.replace(/\D/g, '');

export function CartDrawer({
  isOpen,
  onClose,
  baseCents,
  serviceName,
  formatId,
  occasion,
  province,
  pax,
  sha256Token,
  isEdwinAgudelo,
  ultraFiltersCount = 0,
  extraItems = [],
}: CartDrawerProps) {
  const [selectedAddons, setSelectedAddons] = useState<readonly string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkoutFeedback, setCheckoutFeedback] = useState<string | null>(null);
  const [checkoutStatus, setCheckoutStatus] = useState<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const extraItemsCents = useMemo(() => computeMultiServiceTotalsCents(extraItems), [extraItems]);

  const totals = useMemo(
    () => computeCartDrawerTotals(baseCents, selectedAddons, isEdwinAgudelo, extraItemsCents),
    [baseCents, selectedAddons, isEdwinAgudelo, extraItemsCents],
  );

  const selectedAddonObjects = useMemo(
    () => CART_DRAWER_ADDONS.filter((addon) => selectedAddons.includes(addon.id)),
    [selectedAddons],
  );

  const centralitaWaHref = useMemo(() => {
    const addonsSummary =
      selectedAddonObjects.length > 0
        ? ` · Extras: ${selectedAddonObjects.map((a) => a.label).join(', ')}`
        : '';
    const msg =
      `Hola Centralita Oficial EAR OS, quiero bloquear fecha desde /cotizador: ` +
      `${serviceName} (${occasion} · ${pax} PAX · ${province})${addonsSummary} · ` +
      `Total ${formatCents(totals.totalCents)} · ` +
      `${isEdwinAgudelo ? `Reserva 50% Edwin (${formatCents(totals.edwinReserveCents)})` : `Fianza Terceros (${formatCents(totals.thirdPartyDepositCents)})`}.`;
    return `https://wa.me/${CENTRALITA_DIGITS}?text=${encodeURIComponent(msg)}`;
  }, [serviceName, occasion, pax, province, selectedAddonObjects, totals, isEdwinAgudelo]);

  const toggleAddon = (id: CartDrawerAddon['id']) => {
    setCheckoutFeedback(null);
    setSelectedAddons((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleStripeCheckout = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setCheckoutFeedback(null);
    setCheckoutStatus(null);

    try {
      const chargeLabel = isEdwinAgudelo
        ? `Reserva 50% Edwin Agudelo (${formatCents(totals.chargeNowCents)})`
        : `Fianza Reserva Garantizada (${formatCents(totals.chargeNowCents)})`;

      const addonsList = selectedAddonObjects.map((a) => `${a.id}:${a.priceCents}`).join(',');
      const orderId = `ear_${sha256Token ? sha256Token.slice(0, 12) : Date.now().toString(36)}`;

      const res = await fetch('/api/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          amount: totals.chargeNowCents / 100,
          currency: 'EUR',
          customerEmail: 'reservas@productoraear.com',
          concept: `${chargeLabel} · ${sha256Token || '72H-LOCK'}`,
          metadata: {
            productName: `${chargeLabel} · ${serviceName}`,
            serviceName,
            description: `${serviceName} (${formatCents(totals.totalCents)}) • ${occasion} | ${pax} PAX | ${province} | Extras: ${selectedAddonObjects.map((a) => a.label).join(' + ') || 'Ninguno'} | Servicios extra: ${extraItems.length} | Hash: ${sha256Token || '72H-LOCK'}`,
            sha256Token: sha256Token || '',
            formatId,
            pax: String(pax),
            province,
            occasion,
            isEdwinAgudelo: String(isEdwinAgudelo),
            baseCents: String(totals.baseCents),
            addonsCents: String(totals.addonsCents),
            extraItemsCount: String(extraItems.length),
            extraItemsCents: String(totals.extraItemsCents),
            selectedAddons: addonsList,
            totalCents: String(totals.totalCents),
            finalTotal: String(totals.totalCents / 100),
            deposit: String(totals.chargeNowCents / 100),
            depositCents: String(totals.thirdPartyDepositCents),
            reserveCents: String(totals.edwinReserveCents),
            chargeNowCents: String(totals.chargeNowCents),
            remainingBalanceCents: String(totals.remainingBalanceCents),
            ultraFiltersCount: String(ultraFiltersCount),
            centralitaContact: `+${CENTRALITA_DIGITS}`,
          },
        }),
      });

      setCheckoutStatus(res.status);
      const data = (await res.json()) as {
        ok?: boolean;
        url?: string;
        error?: string;
        session?: { id?: string; status?: string };
      };
      if (res.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      if (res.ok && data.ok) {
        const sessionId = data.session?.id ? ` (${data.session.id})` : '';
        setCheckoutFeedback(`Sesión Stripe creada${sessionId} · Reserva Garantizada activo.`);
        return;
      }
      setCheckoutFeedback(data.error || 'No se pudo iniciar Stripe Checkout. Usa el acceso directo a Centralita.');
    } catch {
      setCheckoutFeedback('Error de conexión con la pasarela Stripe. Puedes cerrar tu fecha vía Centralita Oficial.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[75] flex justify-end bg-black/75 backdrop-blur-sm transition-opacity duration-200"
      style={{ contain: 'layout paint style' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Resumen de reserva y complementos técnicos"
        data-testid="cotizador-cart-drawer"
        className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#07070a] text-[#F4F1EA] shadow-2xl transition-transform duration-200"
      >
        {/* Cabecera */}
        <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#FFEEC8]">
              Cart-Drawer de alta gama · Reserva Garantizada
            </p>
            <h2 className="truncate text-base font-bold text-white">{serviceName}</h2>
            <p className="truncate font-mono text-[11px] text-zinc-400">
              {occasion} · {pax} PAX · {province}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de reserva"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-300 transition-colors hover:border-[#FFEEC8]/50 hover:text-white"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        {/* Cuerpo */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Servicios modulares adicionales (soporte N partidas con scroll MRAH) */}
          {extraItems.length > 0 && (
            <section
              aria-label="Partidas adicionales en carrito"
              data-testid="cart-extra-items-list"
              className="space-y-2"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                  Servicios seleccionados ({extraItems.length})
                </h3>
                <span className="font-mono text-[10px] text-[#FFEEC8] tabular-nums">
                  {formatCents(totals.extraItemsCents)}
                </span>
              </div>
              <div className="space-y-1.5 rounded-2xl border border-white/10 bg-[#0d0d14] p-2.5">
                {extraItems.map((item, idx) => (
                  <div
                    key={item.id}
                    data-testid={`cart-extra-item-${idx + 1}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-black/40 px-3 py-2 text-xs"
                  >
                    <span className="min-w-0 truncate text-zinc-200">
                      <span className="mr-1.5 font-mono text-[10px] text-[#FFEEC8]">
                        #{String(idx + 1).padStart(2, '0')}
                      </span>
                      {item.label}
                    </span>
                    <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-[#FFEEC8]">
                      {formatCents(item.priceCents)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Complementos 1-Clic */}
          <section aria-label="Complementos técnicos en 1 clic" className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                Complementos en 1 clic
              </h3>
              <span className="font-mono text-[10px] text-[#FFEEC8]">
                {selectedAddonObjects.length}/{CART_DRAWER_ADDONS.length} activos
              </span>
            </div>

            <div className="space-y-2">
              {CART_DRAWER_ADDONS.map((addon) => {
                const active = selectedAddons.includes(addon.id);
                return (
                  <button
                    key={addon.id}
                    type="button"
                    data-testid={`cart-addon-${addon.id}`}
                    aria-pressed={active}
                    onClick={() => toggleAddon(addon.id)}
                    className={`flex w-full items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors ${
                      active
                        ? 'border-[#FFEEC8] bg-[#FFEEC8]/10'
                        : 'border-white/10 bg-[#0d0d14] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-black/50">
                        <AddonIcon id={addon.id} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white">{addon.label}</p>
                        <p className="mt-0.5 text-[11px] leading-snug text-zinc-400">{addon.subtitle}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-mono text-xs font-bold tabular-nums text-[#FFEEC8]">
                        +{formatCents(addon.priceCents)}
                      </span>
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-full border ${
                          active
                            ? 'border-[#FFEEC8] bg-[#FFEEC8] text-black'
                            : 'border-white/20 text-zinc-400'
                        }`}
                      >
                        {active ? <Check size={12} aria-hidden="true" /> : <Plus size={12} aria-hidden="true" />}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Desglose Zero-Float en Céntimos */}
          <section
            aria-label="Desglose financiero en céntimos enteros"
            className="space-y-2.5 rounded-2xl border border-white/10 bg-[#0c0c12] p-4 font-mono text-xs"
          >
            <div className="flex items-center justify-between text-zinc-300">
              <span>Servicio musical y logística</span>
              <span className="tabular-nums">{formatCents(totals.baseCents)}</span>
            </div>
            {extraItems.length > 0 && (
              <div className="flex items-center justify-between text-zinc-300">
                <span>Partidas modulares ({extraItems.length})</span>
                <span className="tabular-nums text-[#FFEEC8]">+{formatCents(totals.extraItemsCents)}</span>
              </div>
            )}
            <div className="flex items-center justify-between text-zinc-300">
              <span>Complementos seleccionados</span>
              <span className="tabular-nums text-[#FFEEC8]">+{formatCents(totals.addonsCents)}</span>
            </div>
            <div className="flex items-center justify-between border-t border-white/10 pt-2.5 text-sm font-black text-white">
              <span>TOTAL COTIZADO</span>
              <span data-testid="cart-drawer-total" className="tabular-nums">
                {formatCents(totals.totalCents)}
              </span>
            </div>
            <div className="space-y-1.5 rounded-xl border border-[#FFEEC8]/25 bg-[#FFEEC8]/[0.06] p-3 text-[11px]">
              <div className="flex items-center justify-between font-bold text-[#FFEEC8]">
                <span>
                  {isEdwinAgudelo ? 'Reserva 50% Edwin Agudelo (hoy)' : 'Fianza Reserva Garantizada Terceros (hoy)'}
                </span>
                <span className="tabular-nums">{formatCents(totals.chargeNowCents)}</span>
              </div>
              <div className="flex items-center justify-between text-zinc-400">
                <span>Saldo restante antes del evento</span>
                <span className="tabular-nums">{formatCents(totals.remainingBalanceCents)}</span>
              </div>
            </div>
          </section>

          {/* Contenedor de feedback con altura mínima reservada (CLS = 0.000) */}
          <div
            className="min-h-[24px]"
            role="status"
            aria-live="polite"
            data-testid="cart-drawer-feedback"
            data-checkout-status={checkoutStatus ?? ''}
          >
            {checkoutFeedback ? (
              <p className="rounded-xl border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 px-3 py-2 text-xs text-amber-100">
                {checkoutFeedback}
              </p>
            ) : null}
          </div>
        </div>

        {/* Pie de acciones */}
        <footer className="shrink-0 space-y-2.5 border-t border-white/10 bg-[#050508] px-5 py-4">
          <button
            type="button"
            data-testid="cart-drawer-stripe-cta"
            onClick={() => void handleStripeCheckout()}
            disabled={isSubmitting}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#FFEEC8] px-4 text-xs font-black uppercase tracking-wider text-black transition-colors hover:bg-[#f7cb45] disabled:opacity-60"
          >
            {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <CreditCard size={16} />}
            <span>
              {isSubmitting
                ? 'Abriendo Stripe Checkout...'
                : `Proceder al Pago · ${formatCents(totals.chargeNowCents)}`}
            </span>
          </button>

          <a
            href={centralitaWaHref}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="cart-drawer-centralita-wa"
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#25D366]/35 bg-[#25D366]/10 px-4 text-xs font-bold text-[#25D366] transition-colors hover:bg-[#25D366]/20"
          >
            <MessageCircle size={15} aria-hidden="true" />
            <span>Atención directa Centralita ({CENTRALITA_EAR_OS})</span>
          </a>

          <div className="flex items-center justify-between pt-1 font-mono text-[10px] text-zinc-500">
            <span className="inline-flex items-center gap-1">
              <Lock size={11} className="text-[#FFEEC8]" aria-hidden="true" />
              reserva garantizada
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck size={11} className="text-emerald-400" aria-hidden="true" />
              Stripe Live
            </span>
          </div>
        </footer>
      </aside>
    </div>
  );
}

export default CartDrawer;
