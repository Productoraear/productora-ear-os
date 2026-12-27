import React from 'react';

export interface SpectorProcessStep {
  readonly num: string;
  readonly title: string;
  readonly body: string;
}

interface SpectorProcess0123Props {
  readonly eyebrow?: string;
  readonly heading?: string;
  readonly subtitle?: string;
  readonly steps?: ReadonlyArray<SpectorProcessStep>;
}

const DEFAULT_STEPS: ReadonlyArray<SpectorProcessStep> = [
  {
    num: '01 /',
    title: 'Escuchamos el reto real',
    body: 'Antes de recomendar artistas o equipos, entendemos el tipo de celebración, el espacio, la franja horaria y el ambiente que buscas.',
  },
  {
    num: '02 /',
    title: 'Desglose transparente por escrito',
    body: 'Calculamos tarifa base, desplazamiento real desde Hub Méntrida y suplementos aplicables antes de confirmar cualquier reserva.',
  },
  {
    num: '03 /',
    title: 'Coordinación técnica y artística',
    body: 'Alineamos montaje, sonido profesional y tiempos con la finca, empresa o ayuntamiento para que el directo fluya sin interrupciones.',
  },
  {
    num: '04 /',
    title: 'Ejecución puntual y respaldo humano',
    body: 'Acompañamiento directo en la Centralita (+34 693 693 048) desde el primer mensaje hasta el último aplauso.',
  },
];

export function SpectorProcess0123({
  eyebrow = 'Nuestro Proceso',
  heading = 'ASÍ TRABAJAMOS',
  subtitle = 'No empezamos con respuestas prefabricadas. Empezamos con las preguntas correctas y un presupuesto claro desde el primer minuto.',
  steps = DEFAULT_STEPS,
}: SpectorProcess0123Props = {}): React.JSX.Element {
  return (
    <section
      className="w-full bg-[#FFFFFF] text-[#262A2D] py-20 lg:py-28 border-b border-black/10"
      data-spector-section="process"
    >
      <div className="mx-auto max-w-[1440px] px-6 lg:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-14">
          <div className="lg:col-span-7">
            <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#E5412D] mb-3">
              {eyebrow}
            </p>
            <h2 className="text-[36px] sm:text-[60px] lg:text-[90px] font-normal leading-[0.97] tracking-[-0.05em] uppercase text-[#ADADAD]">
              {heading}
            </h2>
          </div>
          <div className="lg:col-span-5 flex items-end">
            <p className="text-[18px] leading-[1.3] tracking-[-0.04em] text-[#262A2D]/80">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="divide-y divide-black/10 border-t border-b border-black/10">
          {steps.map((step) => (
            <div
              key={step.num}
              className="grid grid-cols-1 md:grid-cols-12 gap-4 py-8 lg:py-10 items-start"
            >
              <div className="md:col-span-2 spector-mono text-[14px] text-[#E5412D]">
                {step.num}
              </div>
              <div className="md:col-span-4 text-[24px] sm:text-[28px] font-medium tracking-[-0.04em] text-[#262A2D]">
                {step.title}
              </div>
              <p className="md:col-span-6 text-[18px] leading-[1.35] tracking-[-0.03em] text-[#262A2D]/75">
                {step.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
