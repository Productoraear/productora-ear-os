'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useCart, type CartItem } from './CartContext';
import {
  X,
  Plus,
  Minus,
  Trash2,
  Undo2,
  Lock,
  ArrowRight,
  ShieldCheck,
  Clock,
  CheckCircle2,
  Loader2,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';

interface MixedQueueItemResult {
  requestId: string;
  providerName: string;
  depositPct: number;
  depositCents: number;
  oneClickPayUrl: string | null;
  promise: string;
}

interface MixedCheckoutApiResult {
  ok: boolean;
  mode?: 'MIXED' | 'CONFIRMED_ONLY' | 'PENDING_ONLY';
  stripeCheckoutUrl?: string | null;
  pendingQueue?: MixedQueueItemResult[];
  promise?: string;
  error?: string;
}

function getItemPct(item: CartItem): number {
  return typeof item.depositPct === 'number' && Number.isFinite(item.depositPct)
    ? item.depositPct
    : 30;
}

function getItemLineCents(item: CartItem): number {
  const unitCents = item.priceCents ?? Math.round((item.unitPriceEur ?? item.priceEur ?? 0) * 100);
  return unitCents * item.quantity;
}

function getItemDepositCents(item: CartItem): number {
  const lineCents = getItemLineCents(item);
  const pct = getItemPct(item);
  return Math.min(lineCents, Math.round((lineCents * pct) / 100));
}

function formatEur(cents: number): string {
  return `${(cents / 100).toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}

export function SovereignCartDrawer() {
  const {
    isOpen,
    setIsOpen,
    items,
    confirmedItems,
    pendingItems,
    confirmedSubtotalCents,
    confirmedDepositCents,
    pendingSubtotalCents,
    pendingDepositCents,
    totalItemsCount,
    removeItem,
    updateQuantity,
    lastRemovedItem,
    undoRemove,
    subtotalCents,
  } = useCart();

  const [eventDate, setEventDate] = useState('2027-08-15');
  const [eventLocation, setEventLocation] = useState('Madrid');
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [mixedResult, setMixedResult] = useState<MixedCheckoutApiResult | null>(null);

  if (!isOpen) return null;

  const isMixed = confirmedItems.length > 0 && pendingItems.length > 0;

  const handleMixedCheckout = async () => {
    setSubmitError(null);
    setMixedResult(null);
    const name = clientName.trim() || 'Cliente EAR';
    const email = clientEmail.trim() || 'cliente@productoraear.com';
    const phone = clientPhone.trim() || '+34693693048';
    setSubmitting(true);
    try {
      const res = await fetch('/api/checkout/mixed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmedItems: confirmedItems.map((i) => ({
            id: i.id,
            name: i.name,
            category: String(i.category),
            providerId: i.providerId,
            providerSlug: i.providerSlug,
            providerName: i.providerName,
            unitPriceEur: i.unitPriceEur,
            quantity: i.quantity,
            depositPct: getItemPct(i),
          })),
          pendingItems: pendingItems.map((i) => ({
            id: i.id,
            name: i.name,
            category: String(i.category),
            providerId: i.providerId,
            providerSlug: i.providerSlug,
            providerName: i.providerName,
            unitPriceEur: i.unitPriceEur,
            quantity: i.quantity,
            depositPct: getItemPct(i),
          })),
          eventDate,
          eventLocation,
          guests: 100,
          clientName: name,
          clientEmail: email,
          clientPhone: phone,
        }),
      });
      const json = (await res.json()) as MixedCheckoutApiResult;
      if (!res.ok || !json.ok) {
        setSubmitError(json.error || 'No se pudo tramitar tu solicitud.');
        return;
      }
      setMixedResult(json);
    } catch {
      setSubmitError('Error de conexión al procesar la solicitud.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="spector-root fixed inset-0 z-[120] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-title"
    >
      <div
        className="fixed inset-0 bg-[#050609]/85 backdrop-blur-md transition-opacity"
        onClick={() => setIsOpen(false)}
      />

      <div className="fixed inset-y-0 right-0 flex w-full max-w-md pl-6 overflow-x-hidden">
        <div className="flex w-full max-w-full flex-col justify-between border-l border-white/15 bg-[#050609] p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-[#F2F2F2]">
          <div className="min-h-0 flex-1 flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-white/15">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#E5412D]" aria-hidden="true" />
                <h2
                  id="cart-title"
                  className="spector-mono text-sm font-normal tracking-[0.08em] text-[#F2F2F2] uppercase"
                >
                  Tu Evento ({totalItemsCount})
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-2 border border-white/15 bg-[#050609] text-[#ADADAD] hover:border-[#E5412D] hover:text-white transition-colors cursor-pointer"
                aria-label="Cerrar carrito de evento"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pendingItems.length > 0 && (
              <div className="my-3 border border-[#E5412D]/50 bg-[#E5412D]/10 px-3 py-2 text-[11px] leading-snug text-[#F2F2F2]">
                <p className="font-semibold">
                  No esperarás en vano: respuesta garantizada en menos de 2 horas.
                </p>
                <p className="spector-mono mt-0.5 text-[10px] text-[#F2F2F2]/80">
                  Oleada 1 (3 proveedores, 45 min) · Oleada 2 (3 siguientes, 45 min) · Centralita{' '}
                  {CENTRALITA_EAR_OS} a las 2 h.
                </p>
              </div>
            )}

            {lastRemovedItem && (
              <div className="mb-3 p-2.5 rounded-[2px] bg-amber-500/10 border border-amber-500/30 flex items-center justify-between text-xs font-mono">
                <span className="text-amber-200 truncate">
                  &ldquo;{lastRemovedItem.name}&rdquo; eliminado
                </span>
                <button
                  type="button"
                  onClick={undoRemove}
                  className="inline-flex items-center gap-1 text-white underline cursor-pointer ml-2 flex-shrink-0"
                >
                  <Undo2 className="w-3 h-3" />
                  <span>Deshacer</span>
                </button>
              </div>
            )}

            <div className="flex-1 space-y-2.5 overflow-y-auto pr-1 py-2">
              {items.length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <p className="text-zinc-400 font-mono text-xs">
                    Tu selección de evento está vacía.
                  </p>
                  <Link
                    href="/proveedores"
                    onClick={() => setIsOpen(false)}
                    className="inline-flex items-center gap-2 rounded-[2px] border border-[#FFEEC8]/50 bg-[#FFEEC8]/10 px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8] hover:bg-[#FFEEC8] hover:text-[#080807] transition-colors"
                  >
                    Explorar proveedores
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ) : (
                items.map((item) => {
                  const isConfirmed = item.availabilityStatus === 'CONFIRMED';
                  const pct = getItemPct(item);
                  const lineCents = getItemLineCents(item);
                  const depCents = getItemDepositCents(item);
                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-[2px] bg-[#11110F] border border-white/10 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span
                            className={`inline-flex items-center gap-1 text-[9px] font-mono uppercase px-1.5 py-0.5 rounded-[2px] border mb-1 ${
                              isConfirmed
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                : 'border-[#FFEEC8]/40 bg-[#FFEEC8]/10 text-[#FFEEC8]'
                            }`}
                          >
                            {isConfirmed ? (
                              <CheckCircle2 className="w-2.5 h-2.5" />
                            ) : (
                              <Clock className="w-2.5 h-2.5" />
                            )}
                            {isConfirmed
                              ? 'Propio EAR · Pago inmediato'
                              : 'Solicitud de disponibilidad · Sin cobro'}
                          </span>
                          <h3 className="text-xs font-semibold text-white leading-snug">
                            {item.name}
                          </h3>
                          {item.description && (
                            <p className="text-[11px] text-zinc-400 mt-0.5 line-clamp-1">
                              {item.description}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="text-zinc-400 hover:text-red-400 p-1 cursor-pointer"
                          aria-label={`Eliminar ${item.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-white/10 font-mono text-[11px]">
                        <div className="flex items-center gap-1.5 bg-black px-2 py-0.5 border border-white/10">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.id, -1)}
                            className="text-zinc-400 hover:text-white p-0.5 cursor-pointer"
                            aria-label="Reducir cantidad"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-bold text-white px-1">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.id, 1)}
                            className="text-zinc-400 hover:text-white p-0.5 cursor-pointer"
                            aria-label="Aumentar cantidad"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="text-right">
                          <div className="font-bold text-white">{formatEur(lineCents)}</div>
                          {isConfirmed ? (
                            <div className="text-[10px] text-[#FFEEC8]">
                              Señal {pct} %: {formatEur(depCents)}
                            </div>
                          ) : (
                            <div className="text-[10px] text-[#ADADAD]">
                              Sin pago con tarjeta · Coordinación directa
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {items.length > 0 && (
                <div className="mt-2 rounded-[2px] border border-white/10 bg-[#0D0D0B] p-3 space-y-2">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    Datos rápidos de solicitud
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="rounded-[2px] border border-white/15 bg-black px-2 py-1.5 text-[11px] text-white"
                      aria-label="Fecha del evento"
                    />
                    <input
                      type="text"
                      value={eventLocation}
                      onChange={(e) => setEventLocation(e.target.value)}
                      placeholder="Provincia / ciudad"
                      className="rounded-[2px] border border-white/15 bg-black px-2 py-1.5 text-[11px] text-white"
                      aria-label="Localidad del evento"
                    />
                  </div>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Tu nombre (opcional para calcular)"
                    className="w-full rounded-[2px] border border-white/15 bg-black px-2 py-1.5 text-[11px] text-white"
                    aria-label="Tu nombre"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="email"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                      placeholder="Email"
                      className="rounded-[2px] border border-white/15 bg-black px-2 py-1.5 text-[11px] text-white"
                      aria-label="Tu email"
                    />
                    <input
                      type="tel"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="Teléfono"
                      className="rounded-[2px] border border-white/15 bg-black px-2 py-1.5 text-[11px] text-white"
                      aria-label="Tu teléfono"
                    />
                  </div>
                </div>
              )}

              {submitError && (
                <div className="rounded-[2px] border border-red-500/40 bg-red-500/10 p-2.5 text-[11px] text-red-200">
                  {submitError}
                </div>
              )}

              {mixedResult && (
                <div className="rounded-[2px] border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-2 text-[11px]">
                  <p className="font-semibold text-emerald-200">
                    {mixedResult.promise ||
                      'No esperarás en vano: respuesta garantizada en menos de 2 horas.'}
                  </p>
                  {mixedResult.stripeCheckoutUrl && (
                    <a
                      href={mixedResult.stripeCheckoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center justify-between rounded-[2px] bg-[#FFEEC8] px-3 py-2 font-mono text-[11px] font-bold text-[#080807]"
                    >
                      <span>Abrir pago seguro Stripe</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {Array.isArray(mixedResult.pendingQueue) &&
                    mixedResult.pendingQueue.map((entry) => (
                      <div
                        key={entry.requestId}
                        className="rounded-[2px] border border-white/10 bg-black/50 p-2 space-y-1"
                      >
                        <p className="text-white font-semibold">
                          {entry.providerName} · {entry.requestId}
                        </p>
                        <p className="text-[10px] text-zinc-300">
                          Solicitud registrada sin cobro con tarjeta · Coordinación directa en &lt; 2 h.
                        </p>
                        <a
                          href={`https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent(`Hola Productora EAR, he solicitado disponibilidad sin pago para ${entry.providerName} (${entry.requestId}).`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] text-[#FFEEC8] underline"
                        >
                          Confirmar por WhatsApp ({CENTRALITA_EAR_OS})
                          <ArrowRight className="w-3 h-3" />
                        </a>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          {items.length > 0 && (
            <div className="pt-3 border-t border-white/10 space-y-2.5 font-mono">
              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between text-zinc-400">
                  <span>Presupuesto total estimado:</span>
                  <span className="text-white">{formatEur(subtotalCents)}</span>
                </div>
                {confirmedItems.length > 0 && (
                  <div className="flex justify-between text-emerald-300 font-bold">
                    <span>Propios EAR (pago hoy Stripe):</span>
                    <span>{formatEur(confirmedDepositCents)}</span>
                  </div>
                )}
                {pendingItems.length > 0 && (
                  <div className="flex justify-between text-[#FFEEC8]">
                    <span>Terceros (solicitud sin pago):</span>
                    <span>{pendingItems.length} serv.</span>
                  </div>
                )}
                {isMixed && (
                  <p className="text-[10px] text-zinc-400">
                    Propios EAR: {formatEur(confirmedSubtotalCents)} · Terceros:{' '}
                    {formatEur(pendingSubtotalCents)} (sin cobro con tarjeta)
                  </p>
                )}
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleMixedCheckout()}
                className="spector-mono w-full inline-flex items-center justify-center gap-2 py-3 bg-[#E5412D] text-white font-medium text-xs tracking-[0.08em] uppercase hover:bg-[#c93523] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
                <span>
                  {isMixed
                    ? `Pagar propios EAR (${formatEur(confirmedDepositCents)}) + Solicitar terceros sin pago`
                    : confirmedItems.length > 0
                      ? `Pagar ahora con tarjeta (${formatEur(confirmedDepositCents)})`
                      : 'Solicitar disponibilidad sin pago'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-center justify-center gap-2 text-[10px] text-zinc-400">
                <ShieldCheck className="w-3 h-3 text-emerald-400" />
                <span>Señal 100 % deducible · Atención {CENTRALITA_EAR_OS}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
