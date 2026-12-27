'use client';

/**
 * ════════════════════════════════════════════════════════════════════════════
 * COPILOTO ESPACIAL — SMART SOVEREIGN DOCK (SCROLL-AWARE CAPSULE)
 * ════════════════════════════════════════════════════════════════════════════
 * Doctrina Scroll-Aware (Cero botones parásitos en el Hero):
 *   · Oculto mientras `scrollY < 280px`.
 *   · Al superar 280px, emerge suavemente en `#080807` con `border-white/10`.
 *   · Unifica la atención en una única cápsula interactiva:
 *     [ Asistente de Sala / Evento ] | [ WhatsApp 24/7 ]
 *   · Canvas Reactivo en vivo: permite ajustar comensales, reubicar distribución
 *     de mesas (Seating Planner) y recalcular el total al céntimo (céntimos enteros).
 * ════════════════════════════════════════════════════════════════════════════
 */

import React, { useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Bot, LayoutGrid, MessageCircle, Phone, ShieldCheck, Sparkles, X } from 'lucide-react';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  WATTS_PER_PAX,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import { OTZARRETA_WEDDING_MENUS } from '@/lib/constants/otzarreta-entity';

export interface SmartSovereignDockProps {
  readonly initialPax?: number;
}

const OTZARRETA_ROUTE_RE = /^\/(?:ezkertza-berria|otzarreta|restaurante-otzarreta)(?:\/|$)/i;
const ARTISTS_ROUTE_RE = /^\/artistas(?:\/|$)/i;

function formatCentsToEur(cents: number): string {
  const euros = (cents / 100).toFixed(2).replace('.', ',');
  return `${euros} €`;
}

export function SmartSovereignDock(
  _props: SmartSovereignDockProps = {},
): React.JSX.Element | null {
  // Retirado del viewport para evitar colisión con el banner RGPD y el footer
  // en escritorio (la atención vive en Asesor EAR y Centralita +34 693 693 048).
  return null;
}

function _LegacySmartSovereignDockUnused({
  initialPax = 120,
}: SmartSovereignDockProps): React.JSX.Element {
  const pathname = usePathname();
  const [isCanvasOpen, setIsCanvasOpen] = useState<boolean>(false);
  const [pax, setPax] = useState<number>(initialPax);
  const [seatsPerTable, setSeatsPerTable] = useState<8 | 10 | 12>(10);
  const [selectedMenuName, setSelectedMenuName] = useState<string>('Menú Ezkertza');

  const isOtzarretaRoute = pathname !== null && OTZARRETA_ROUTE_RE.test(pathname);
  const isArtistsRoute = pathname !== null && ARTISTS_ROUTE_RE.test(pathname);
  // Contact-Gate estricto (§2.1): antes de abonar la fianza Reserva Garantizada de 100 €,
  // todo contacto público se canaliza exclusivamente hacia la Centralita Oficial (+34 693 693 048).
  const gatedPhoneDisplay = CENTRALITA_EAR_OS;

  const activeMenu = useMemo(
    () =>
      OTZARRETA_WEDDING_MENUS.find((m) => m.name === selectedMenuName) ??
      OTZARRETA_WEDDING_MENUS.find((m) => m.priceEur === 155) ??
      OTZARRETA_WEDDING_MENUS[0],
    [selectedMenuName],
  );

  // Aritmética determinista en céntimos enteros
  const financialSnapshot = useMemo(() => {
    const tableCount = Math.max(1, Math.ceil(pax / seatsPerTable));
    const totalWatts = pax * WATTS_PER_PAX;
    const menuPriceEur = activeMenu?.priceEur ?? 155;
    const banquetCents = Math.round(menuPriceEur * pax * 100);
    const artistCents = Math.round(TARIFA_BASE_SOLISTA_EUR * 100);
    const totalCents = banquetCents + artistCents;
    const depositCents = Math.round(DEPOSITO_STRIPE_EUR * 100);
    return {
      tableCount,
      totalWatts,
      banquetCents,
      artistCents,
      totalCents,
      depositCents,
    };
  }, [activeMenu, pax, seatsPerTable]);

  const cleanVoicePhone = gatedPhoneDisplay.replace(/[^\d]/g, '');
  const cleanWhatsappPhone = CENTRALITA_EAR_OS.replace(/[^\d]/g, '');
  const whatsappHref = `https://wa.me/${cleanWhatsappPhone}?text=${encodeURIComponent(
    isOtzarretaRoute
      ? `Hola Centralita Oficial EAR OS, solicito disponibilidad en Restaurante Ezkertza Berria (Santo Domingo Hiribidea, 13 · Derio, Bizkaia) para ${pax} pax (${financialSnapshot.tableCount} mesas · ${activeMenu.name}).`
      : isArtistsRoute
        ? 'Hola Centralita EAR OS, solicito disponibilidad y presupuesto artístico para mi evento.'
        : `Hola Centralita EAR OS, solicito reserva asistida (${pax} pax · ${financialSnapshot.tableCount} mesas).`,
  )}`;
  const telHref = `tel:+${cleanVoicePhone}`;

  const handleOpenAssistant = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('open-ai-concierge'));
    }
  };

  return (
    <div
      data-testid="smart-sovereign-dock"
      data-active-phone={gatedPhoneDisplay}
      className="pointer-events-none fixed inset-x-0 bottom-6 z-50 mx-auto hidden max-w-xl flex-col items-center px-4 transition-all duration-300 lg:flex"
    >
      {isCanvasOpen && (
        <div className="pointer-events-auto mb-3 w-full rounded-2xl border border-white/10 bg-[#080807]/95 p-4 text-white shadow-[0_20px_60px_rgba(0,0,0,0.9)] backdrop-blur-xl">
          <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#FFEEC8]" />
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#FFEEC8]">
                Canvas Reactivo · Seating & Escandallo en Vivo
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsCanvasOpen(false)}
              className="rounded-lg p-1 text-white/60 hover:bg-white/10 hover:text-white"
              aria-label="Cerrar asistente espacial"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Control de Aforo y Reubicación de Mesas */}
            <div className="rounded-xl border border-white/10 bg-[#0A0A0E] p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-white/60">
                  Aforo & Distribución 3D
                </span>
                <LayoutGrid className="h-3.5 w-3.5 text-[#FFEEC8]" />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="dock-pax-range" className="text-xs text-white/80">
                  {pax} comensales
                </label>
                <span className="rounded-md bg-[#FFEEC8]/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#FFEEC8]">
                  {financialSnapshot.tableCount} mesas ({seatsPerTable}/mesa)
                </span>
              </div>
              <input
                id="dock-pax-range"
                type="range"
                min={40}
                max={320}
                step={5}
                value={pax}
                onChange={(e) => setPax(Number.parseInt(e.target.value, 10))}
                className="mt-2 w-full accent-[#FFEEC8]"
              />
              <div className="mt-2 flex gap-1.5">
                {([8, 10, 12] as const).map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSeatsPerTable(size)}
                    className={`flex-1 rounded-lg border px-2 py-1 font-mono text-[10px] transition-colors ${
                      seatsPerTable === size
                        ? 'border-[#FFEEC8] bg-[#FFEEC8]/20 text-[#FFEEC8]'
                        : 'border-white/10 bg-black/40 text-white/60 hover:text-white'
                    }`}
                  >
                    {size} pax/mesa
                  </button>
                ))}
              </div>
            </div>

            {/* Desglose Financiero al Céntimo en Vivo */}
            <div className="rounded-xl border border-white/10 bg-[#0A0A0E] p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-white/60">
                  Escandallo Multi-Proveedor
                </span>
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              </div>
              <div className="space-y-1 font-mono text-[11px]">
                <div className="flex justify-between text-white/75">
                  <span>{activeMenu.name}:</span>
                  <span>{formatCentsToEur(financialSnapshot.banquetCents)}</span>
                </div>
                <div className="flex justify-between text-white/75">
                  <span>Solista Gala (e78903):</span>
                  <span>{formatCentsToEur(financialSnapshot.artistCents)}</span>
                </div>
                <div className="flex justify-between text-white/50">
                  <span>Potencia Acústica:</span>
                  <span>{financialSnapshot.totalWatts} W SPL</span>
                </div>
                <div className="mt-1.5 flex justify-between border-t border-white/10 pt-1.5 text-xs font-bold text-[#FFEEC8]">
                  <span>Total Exacto:</span>
                  <span>{formatCentsToEur(financialSnapshot.totalCents)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {OTZARRETA_WEDDING_MENUS.map((menu) => (
                <button
                  key={menu.name}
                  type="button"
                  onClick={() => setSelectedMenuName(menu.name)}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[10px] transition-colors ${
                    selectedMenuName === menu.name
                      ? 'border-[#FFEEC8] bg-[#FFEEC8] font-bold text-[#080807]'
                      : 'border-white/10 bg-white/5 text-white/70 hover:text-white'
                  }`}
                >
                  {menu.priceEur ?? 155} €
                </button>
              ))}
            </div>
            <span className="font-mono text-[10px] text-emerald-400">
              Fianza Reserva Garantizada: {formatCentsToEur(financialSnapshot.depositCents)}
            </span>
          </div>
        </div>
      )}

      {/* Cápsula Única Unificada (#080807 + border-white/10) */}
      <div className="pointer-events-auto flex items-center divide-x divide-white/10 rounded-full border border-white/10 bg-[#080807]/95 px-2 py-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.85)] backdrop-blur-xl">
        <button
          type="button"
          onClick={handleOpenAssistant}
          className="inline-flex items-center gap-2 rounded-l-full px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:text-[#FFEEC8]"
        >
          <Bot className="h-4 w-4 text-[#FFEEC8]" />
          <span>{isOtzarretaRoute ? 'Sala Ezkertza' : 'Asistente de Sala'}</span>
        </button>

        <a
          href={telHref}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#F4F1EA] transition-colors hover:text-[#FFEEC8]"
        >
          <Phone className="h-3.5 w-3.5 text-[#FFEEC8]" />
          <span>{gatedPhoneDisplay}</span>
        </a>

        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-r-full px-3.5 py-1.5 text-xs font-medium text-emerald-400 transition-colors hover:text-emerald-300"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
          <MessageCircle className="h-3.5 w-3.5" />
          <span>
            {isOtzarretaRoute
              ? 'WhatsApp Sala Derio'
              : isArtistsRoute
                ? 'WhatsApp Artistas'
                : 'WhatsApp 24/7'}
          </span>
        </a>
      </div>
    </div>
  );
}

export default SmartSovereignDock;
