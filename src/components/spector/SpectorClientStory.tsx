import React from 'react';
import type { CaseStudyMetricItem } from '@/lib/schemas/editorial-spector-contract';

export interface SpectorCaseStudyItem {
  id: string;
  slug: string;
  clientName: string;
  sector: string;
  headline: string;
  problemTitle: string;
  problemBody: string;
  solutionTitle: string;
  solutionBody: string;
  metrics: CaseStudyMetricItem[];
  ceoQuote: string;
  ceoName: string;
  ceoRole: string;
}

interface SpectorClientStoryProps {
  caseStudy: SpectorCaseStudyItem | null;
}

const FALLBACK_STORY: SpectorCaseStudyItem = {
  id: 'ear-fallback-story',
  slug: 'produccion-integral-directo',
  clientName: 'Producción Gala Nocturna',
  sector: 'Bodas & Celebraciones',
  headline: 'Del caos de proveedores sueltos a un único contrato con sonido calibrado y puntualidad exacta.',
  problemTitle: '01 / El problema',
  problemBody:
    'Cuando un cliente coordina música, sonido y horarios por separado, cualquier retraso rompe el ritmo completo de la celebración.',
  solutionTitle: '02 / La solución',
  solutionBody:
    'Centralizamos dirección musical, equipo propio, desplazamiento calculado al kilómetro y respaldo humano por escrito.',
  metrics: [
    { label: 'Puntualidad', value: 100, suffix: '%', progressPct: 100 },
    { label: 'Provincias cubiertas', value: 52, suffix: '', progressPct: 100 },
    { label: 'Tarifa base solista', value: 350, suffix: '€', progressPct: 75 },
    { label: 'Km incluidos', value: 100, suffix: 'km', progressPct: 80 },
  ],
  ceoQuote:
    'La diferencia no es solo cómo suena el directo, sino saber desde el primer día cuánto cuesta y qué ocurre en cada minuto del evento.',
  ceoName: 'Dirección Productora EAR',
  ceoRole: 'Estándar de producción',
};

export function SpectorClientStory({ caseStudy }: SpectorClientStoryProps): React.JSX.Element {
  const story = caseStudy ?? FALLBACK_STORY;

  return (
    <section
      className="w-full bg-[#F9F9F9] text-[#262A2D] py-20 lg:py-28 border-b border-black/10"
      data-spector-section="client-story"
    >
      <div className="mx-auto max-w-[1440px] px-6 lg:px-10 space-y-14">
        <div className="space-y-4">
          <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#F94137]">
            Caso de Estudio · {story.sector}
          </p>
          <h2 className="text-[36px] sm:text-[60px] lg:text-[90px] font-normal leading-[0.97] tracking-[-0.05em] uppercase text-[#ADADAD]">
            {story.clientName}
          </h2>
          <p className="text-[20px] sm:text-[24px] leading-[1.25] tracking-[-0.04em] text-[#262A2D] max-w-3xl">
            {story.headline}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-10 border-t border-b border-black/10 py-10">
          <div className="space-y-3">
            <h3 className="spector-mono text-[13px] uppercase tracking-[0.06em] text-[#F94137]">
              {story.problemTitle}
            </h3>
            <p className="text-[18px] leading-[1.4] tracking-[-0.03em] text-[#262A2D]/80">
              {story.problemBody}
            </p>
          </div>
          <div className="space-y-3">
            <h3 className="spector-mono text-[13px] uppercase tracking-[0.06em] text-[#262A2D]">
              {story.solutionTitle}
            </h3>
            <p className="text-[18px] leading-[1.4] tracking-[-0.03em] text-[#262A2D]/80">
              {story.solutionBody}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {story.metrics.slice(0, 4).map((m) => (
            <div key={m.label} className="bg-[#050609] text-[#F2F2F2] p-6 flex items-start gap-4">
              <div
                role="progressbar"
                aria-label="Progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(m.progressPct)}
                className="relative w-[2px] h-[102px] bg-white/10 shrink-0 overflow-hidden"
              >
                <div
                  className="absolute bottom-0 left-0 w-full bg-[#F94137]"
                  style={{ height: `${Math.max(0, Math.min(100, m.progressPct))}%` }}
                />
              </div>
              <div className="space-y-2">
                <div className="text-[40px] leading-none tracking-[-0.05em] tabular-nums">
                  {m.value}
                  <span className="text-[#F94137] text-[24px] ml-0.5">{m.suffix}</span>
                </div>
                <p className="spector-mono text-[12px] uppercase tracking-[0.05em] text-[#ADADAD]">
                  {m.label}
                </p>
              </div>
            </div>
          ))}
        </div>

        <blockquote className="max-w-4xl space-y-4">
          <p className="text-[24px] sm:text-[32px] leading-[1.2] tracking-[-0.04em] text-[#262A2D]">
            “{story.ceoQuote}”
          </p>
          <footer className="spector-mono text-[12px] uppercase tracking-[0.06em] text-[#262A2D]/70">
            {story.ceoName} · {story.ceoRole}
          </footer>
        </blockquote>
      </div>
    </section>
  );
}
