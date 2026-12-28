'use client';

import React, { useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { MARIACHI_FAQS, type FaqItem } from '@/lib/constants/mariachi-faqs';

export { MARIACHI_FAQS };
export type { FaqItem };

export default function MariachiFaqSection(): React.JSX.Element {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggle = (idx: number): void => {
    setOpenIndex((prev) => (prev === idx ? null : idx));
  };

  return (
    <div id="preguntas-frecuentes" className="mx-auto max-w-4xl space-y-8">
      <div className="space-y-3 text-center">
        <div className="spector-mono inline-flex items-center gap-2 rounded-[2px] border border-[#E5412D]/40 bg-[#E5412D]/10 px-4 py-1.5 text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">
          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
          Resolución de dudas · Transparencia total
        </div>
        <h2 className="text-[32px] sm:text-[48px] font-semibold tracking-[-0.04em] leading-[1.05] text-[#262A2D]">
          Preguntas frecuentes
        </h2>
        <p className="text-[15px] text-[#262A2D]/70">
          Garantías de reserva, facturación, acústica y desplazamiento en toda España.
        </p>
      </div>

      <div className="divide-y divide-black/10 border-t border-b border-black/10 bg-[#FFFFFF]">
        {MARIACHI_FAQS.map((faq, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={faq.question} className="transition-colors duration-[280ms]">
              <button
                type="button"
                onClick={() => toggle(idx)}
                aria-expanded={isOpen}
                className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-5 text-left hover:bg-[#F9F9F9]"
              >
                <span className="text-[16px] sm:text-[18px] font-medium tracking-[-0.02em] text-[#262A2D]">
                  {faq.question}
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#E5412D] transition-transform duration-[280ms] ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {isOpen && (
                <div className="px-5 pb-5 text-[15px] leading-[1.6] text-[#262A2D]/75">
                  <p>{faq.answer}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
