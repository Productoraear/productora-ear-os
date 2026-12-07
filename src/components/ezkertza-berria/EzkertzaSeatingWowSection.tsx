'use client';

import React, { useCallback, useState } from 'react';
import Link from 'next/link';
import {
  CalendarCheck,
  ChefHat,
  ExternalLink,
  LayoutGrid,
  Printer,
  Sparkles,
  Users,
} from 'lucide-react';
import SeatingPlannerPreview from '@/components/vanguardia/SeatingPlannerPreview';
import { VANGUARDIA_THEMES } from '@/components/vanguardia/vanguardia-theme';
import { RequestToBookModal } from '@/components/booking/RequestToBookModal';
import { STORAGE_KEY as SEATING_STORAGE_KEY } from '@/lib/seating/seating-codec';
import { EZKERTZA_BERRIA_SEATING_PRESET } from '@/lib/constants/ezkertza-berria-entity';

type SpacePresetId = 'interior' | 'exterior';

interface SpacePresetOption {
  readonly id: SpacePresetId;
  readonly title: string;
  readonly rangeLabel: string;
  readonly capacity: number;
  readonly summary: string;
}

const SEATING_BLOCKED_KEY = 'ear-os:seating-blocked';

const SPACE_PRESETS: readonly SpacePresetOption[] = [
  {
    id: 'interior',
    title: 'Salón Acristalado',
    rangeLabel: '50–200 pax',
    capacity: EZKERTZA_BERRIA_SEATING_PRESET.interiorSalon.capacityPax,
    summary: 'Comedor climatizado e insonorizado con vistas al valle del Txorierri.',
  },
  {
    id: 'exterior',
    title: 'Jardín y Carpa',
    rangeLabel: `hasta ${EZKERTZA_BERRIA_SEATING_PRESET.exteriorGarden.capacityPax} pax`,
    capacity: EZKERTZA_BERRIA_SEATING_PRESET.exteriorGarden.capacityPax,
    summary: 'Jardines privados para ceremonia civil y banquete exterior de gran formato.',
  },
] as const;

function syncBlockedPlanForModal(): void {
  if (typeof window === 'undefined') return;
  try {
    const blockedToken =
      window.sessionStorage.getItem(SEATING_BLOCKED_KEY) ??
      window.localStorage.getItem(SEATING_BLOCKED_KEY);
    if (blockedToken && blockedToken.trim().length > 0) {
      window.sessionStorage.setItem(SEATING_STORAGE_KEY, blockedToken);
    }
  } catch {
    // Modo privado sin almacenamiento: el modal sigue abriéndose con normalidad.
  }
}

export default function EzkertzaSeatingWowSection(): React.JSX.Element {
  const [selectedSpace, setSelectedSpace] = useState<SpacePresetId>('interior');
  const [bookingOpen, setBookingOpen] = useState<boolean>(false);

  const activePreset =
    SPACE_PRESETS.find((preset) => preset.id === selectedSpace) ?? SPACE_PRESETS[0];

  const plannerHref = `/seating-planner?venue=restaurante-ezkertza-berria&capacity=${activePreset.capacity}`;

  const handleOpenBooking = useCallback(() => {
    syncBlockedPlanForModal();
    setBookingOpen(true);
  }, []);

  const handleCloseBooking = useCallback(() => {
    setBookingOpen(false);
  }, []);

  return (
    <section
      id="disenador-mesas-ezkertza"
      aria-labelledby="ezkertza-seating-wow-title"
      className="mx-auto my-16 w-full max-w-[1520px] px-4 sm:my-20 sm:px-6 lg:px-8"
    >
      <div className="relative overflow-hidden rounded-panel border border-[#ecb613]/25 bg-[#0A0A0E] p-5 shadow-elevation-3 sm:p-8 lg:p-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 h-72 w-72 rounded-full bg-[#ecb613]/[0.08] blur-3xl"
        />

        <div className="relative grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Columna izquierda: propuesta de valor + presets + CTAs */}
          <div className="min-w-0 space-y-6 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="hallmark-badge max-w-full text-[#ecb613]">
                <LayoutGrid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>PLANIFICADOR INTERACTIVO DE SALA</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Herramienta valorada en 190 €, incluida sin coste con tu reserva</span>
              </span>
            </div>

            <div className="space-y-3">
              <h2
                id="ezkertza-seating-wow-title"
                className="font-syne text-[clamp(1.5rem,4.6vw,2.75rem)] font-black leading-[1.08] tracking-display-tight text-[#F4F1EA] [overflow-wrap:break-word]"
              >
                Diseña las mesas de tu celebración antes de visitarnos
              </h2>
              <p className="max-w-[62ch] text-sm leading-relaxed text-[#D6D2C7] sm:text-base">
                Distribuye a tus invitados en el plano real de Restaurante Ezkertza Berria, anota
                cada dieta o alergia para el equipo de cocina de Eduardo Martínez y trae el esquema
                listo a tu visita técnica.
              </p>
            </div>

            {/* Selector rápido de espacios (geometría fija, CLS 0) */}
            <div
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              role="group"
              aria-label="Espacios disponibles en Restaurante Ezkertza Berria"
            >
              {SPACE_PRESETS.map((preset) => {
                const isActive = preset.id === selectedSpace;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setSelectedSpace(preset.id)}
                    className={`min-h-[96px] w-full rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ecb613] ${
                      isActive
                        ? 'border-[#ecb613]/60 bg-[#ecb613]/[0.08]'
                        : 'border-white/10 bg-white/[0.02] hover:border-white/25 hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#F4F1EA]">
                        {preset.title} ({preset.rangeLabel})
                      </span>
                      <Users
                        className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#ecb613]' : 'text-[#8E8A80]'}`}
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#C9C4B8]">
                      {preset.summary}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Beneficios clave para sala y cocina */}
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <li className="flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#ecb613]/30 bg-[#ecb613]/10 text-[#ecb613]">
                  <ChefHat className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#F4F1EA]">
                    9 controles de alergias y dietas para cocina
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#8E8A80]">
                    Celíaco, vegano, vegetariano, sin lactosa, marisco, frutos secos, embarazada e
                    infantil señalizados asiento a asiento.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#ecb613]/30 bg-[#ecb613]/10 text-[#ecb613]">
                  <Printer className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#F4F1EA]">
                    Hoja A4 imprimible para sala y cocina
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#8E8A80]">
                    Descarga el plano vectorial y el listado de comensales por mesa listo para
                    imprimir o compartir por WhatsApp.
                  </p>
                </div>
              </li>
            </ul>

            {/* CTAs: Principal (modal con plano adjunto) + Secundario (editor completo) */}
            <div className="flex w-full flex-col items-stretch gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={handleOpenBooking}
                className="hallmark-btn-primary inline-flex min-h-[48px] w-full items-center justify-center gap-2 px-5 text-center text-sm font-extrabold sm:w-auto sm:px-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ecb613]"
              >
                <CalendarCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Solicitar fecha con mi plano</span>
              </button>

              <Link
                href={plannerHref}
                className="hallmark-btn-secondary inline-flex min-h-[48px] w-full items-center justify-center gap-2 px-5 text-center text-sm font-semibold sm:w-auto sm:px-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60"
              >
                <span>Abrir diseñador completo de mesas</span>
                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Columna derecha: previsualización interactiva con altura reservada (CLS 0) */}
          <div className="min-w-0 lg:col-span-5">
            <div className="rounded-2xl border border-[#ecb613]/25 bg-[#050508] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                <div className="min-w-0">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#ecb613]">
                    Vista rápida de aforo · Mesas de 10
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[#F4F1EA]">
                    {activePreset.title} ({activePreset.rangeLabel})
                  </p>
                </div>
                <span className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[11px] text-[#C9C4B8]">
                  Aforo máx. {EZKERTZA_BERRIA_SEATING_PRESET.totalPax} pax
                </span>
              </div>

              <div className="mt-4 min-h-[168px] w-full overflow-hidden">
                <SeatingPlannerPreview theme={VANGUARDIA_THEMES.oro} paxPerTable={10} />
              </div>

              <div className="mt-4 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3.5 py-3 text-xs leading-relaxed text-[#C9C4B8]">
                Si ya guardaste tu plano en el diseñador completo, al pulsar{' '}
                <strong className="text-[#F4F1EA]">Solicitar fecha con mi plano</strong> se
                adjuntará automáticamente a tu propuesta para Eduardo Martínez.
              </div>
            </div>
          </div>
        </div>
      </div>

      <RequestToBookModal
        isOpen={bookingOpen}
        onClose={handleCloseBooking}
        providerId="restaurante-ezkertza-berria"
        providerName="Restaurante Ezkertza Berria"
        category="finca"
        location="Derio (Bizkaia)"
      />
    </section>
  );
}
