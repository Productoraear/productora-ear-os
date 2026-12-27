'use client';

import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface CarouselItem {
  id: string;
  label: string;
  category: string;
  detail: string;
}

const ITEMS: ReadonlyArray<CarouselItem> = [
  { id: 'c1', label: 'Finca y Asador Ezkertza Berria', category: 'Finca Insignia · Bizkaia', detail: 'Gastronomía de brasa y producción integral en un mismo espacio.' },
  { id: 'c2', label: 'Edwin Agudelo', category: 'Solista & Dirección', detail: 'Directo de gala desde 350 € con 100 km incluidos desde Hub Méntrida.' },
  { id: 'c3', label: 'VIMUME (40 Hz)', category: 'Proyecto Social', detail: 'Viaje Musical por la Memoria para residencias y ayuntamientos.' },
  { id: 'c4', label: 'Ayuntamientos (B2G)', category: 'Contratación Pública', detail: 'Programación cultural y expedientes preparados con rigor.' },
  { id: 'c5', label: 'Eventos Corporativos', category: 'Empresas & Galas', detail: 'Eventos privados con contrato claro y facturación directa.' },
  { id: 'c6', label: 'Bodas y Galas', category: '52 Provincias', detail: 'Coordinación integral de ceremonia, cóctel, banquete y fiesta.' },
];

const GENERAL_VENUE_ITEM: CarouselItem = {
  id: 'c1-sound',
  label: 'Sonido y Escena',
  category: 'Equipo Propio',
  detail: 'Sistemas calibrados para interiores y exteriores sin improvisación.',
};

interface SpectorClients3DProps {
  readonly includeInsigniaVenue?: boolean;
}

export function SpectorClients3D({ includeInsigniaVenue = true }: SpectorClients3DProps = {}): React.JSX.Element {
  const items = includeInsigniaVenue ? ITEMS : [GENERAL_VENUE_ITEM, ...ITEMS.slice(1)];
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const count = items.length;
  const stepAngle = 360 / count;
  const radius = 340;

  const goPrev = (): void => setActiveIndex((prev) => (prev - 1 + count) % count);
  const goNext = (): void => setActiveIndex((prev) => (prev + 1) % count);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(count - 1);
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>): void => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>): void => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    if (delta > 40) goPrev();
    else if (delta < -40) goNext();
    touchStartX.current = null;
  };

  return (
    <section
      className="w-full bg-[#FFFFFF] text-[#262A2D] py-20 lg:py-28 overflow-x-clip border-b border-black/10"
      data-spector-section="clients-3d"
    >
      <div className="mx-auto max-w-[1440px] px-6 lg:px-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
          <div className="space-y-2">
            <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#E5412D]">
              Cobertura &amp; Especialidades
            </p>
            <h3 className="text-[32px] sm:text-[56px] lg:text-[80px] font-normal leading-[1.1] tracking-[-0.06em] text-[#262A2D]">
              NUESTRA RED
            </h3>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={goPrev}
              aria-label="Anterior especialidad"
              className="w-11 h-11 rounded-[2px] border border-[#262A2D]/20 hover:border-[#E5412D] hover:text-[#E5412D] inline-flex items-center justify-center transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="spector-mono text-[12px] text-[#262A2D]/70 min-w-[110px] text-center">
              Item {activeIndex + 1} of {count}
            </span>
            <button
              type="button"
              onClick={goNext}
              aria-label="Siguiente especialidad"
              className="w-11 h-11 rounded-[2px] border border-[#262A2D]/20 hover:border-[#E5412D] hover:text-[#E5412D] inline-flex items-center justify-center transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div
          role="region"
          aria-label={`3D Carousel. Item ${activeIndex + 1} of ${count}. Use left and right arrow keys to navigate, Home for first item, End for last item.`}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative h-[300px] sm:h-[340px] flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-[#E5412D]"
          style={{ perspective: '1700px' }}
          data-spector-carousel="true"
        >
          <div
            className="relative w-[260px] sm:w-[320px] h-[220px] transition-transform duration-700 ease-out"
            style={{
              transformStyle: 'preserve-3d',
              transform: `rotateY(-${activeIndex * stepAngle}deg)`,
            }}
          >
            {items.map((item, idx) => {
              const angle = idx * stepAngle;
              const isCurrent = idx === activeIndex;
              return (
                <div
                  key={item.id}
                  role="group"
                  aria-label={`Item ${idx + 1} of ${count}`}
                  className={`absolute inset-0 p-6 flex flex-col justify-between border transition-colors ${
                    isCurrent
                      ? 'bg-[#050609] text-[#F2F2F2] border-[#E5412D]'
                      : 'bg-[#F9F9F9] text-[#262A2D] border-black/15'
                  }`}
                  style={{
                    transform: `rotateY(${angle}deg) translateZ(${radius}px)`,
                    backfaceVisibility: 'hidden',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="spector-mono text-[11px] uppercase tracking-[0.08em] text-[#E5412D]">
                      0{idx + 1} / {item.category}
                    </span>
                  </div>
                  <div className="space-y-2">
                    <div className="text-[26px] font-medium tracking-[-0.04em] leading-[1.1]">
                      {item.label}
                    </div>
                    <p
                      className={`text-[15px] leading-[1.35] ${
                        isCurrent ? 'text-[#F2F2F2]/80' : 'text-[#262A2D]/75'
                      }`}
                    >
                      {item.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
