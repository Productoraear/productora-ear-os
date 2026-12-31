import React, { useMemo } from 'react';
import Link from 'next/link';
import intentData from '@/data/intent-dag.json';
import { Phone, ArrowRight, ShieldCheck } from 'lucide-react';

interface IntentNode {
  level: number;
  category: string;
  question: string;
  answer: string;
  target_route: string;
  cta_label: string;
}

interface MatrixCategory {
  vertical: string;
  lead_artist: string;
  hub: string;
  nodes: IntentNode[];
}

export default React.memo(function IntentFaqAccordion({ vertical = 'bodas_eventos_gala' }: { vertical?: string }) {
  const selectedMatrix = (intentData.matrices as MatrixCategory[]).find((m) => m.vertical === vertical) || intentData.matrices[0];

  const jsonLd = useMemo(() => ({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: selectedMatrix.nodes.map((node) => ({
      '@type': 'Question',
      name: node.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: node.answer,
      },
    })),
  }), [selectedMatrix]);

  return (
    <section className="w-full border border-black/10 bg-[#FFFFFF] rounded-none p-6 text-[#050609] my-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-black/10 pb-4 mb-4 gap-4">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.12em] text-[#E5412D] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#E5412D]" />
            Preguntas y garantías oficiales
          </span>
          <h2 className="text-xl font-medium tracking-[-0.02em] text-[#050609] mt-1">
            Respuestas inmediatas a dudas frecuentes
          </h2>
        </div>
        <a
          href="tel:+34693693048"
          className="inline-flex items-center gap-2 bg-[#F9F9F9] hover:bg-[#050609] hover:text-[#FFFFFF] border border-black/15 text-xs font-mono text-[#050609] py-2 px-4 rounded-[2px] transition-colors shrink-0"
        >
          <Phone className="w-3.5 h-3.5 text-[#E5412D]" />
          <span>Centralita: +34 693 693 048</span>
        </a>
      </div>

      <div className="divide-y divide-black/10">
        {selectedMatrix.nodes.map((node, index) => (
          <details key={index} className="group py-4 cursor-pointer">
            <summary className="font-semibold text-sm md:text-base text-[#050609] hover:text-[#E5412D] flex justify-between items-center list-none select-none transition-colors">
              <span className="pr-4">{node.question}</span>
              <span className="text-[#E5412D] text-xs font-mono transition-transform duration-200 group-open:rotate-180 shrink-0">
                ▼
              </span>
            </summary>
            <div className="mt-3 text-xs md:text-sm text-[#52565E] leading-relaxed font-sans pl-1">
              <p>{node.answer}</p>
              <div className="mt-3 pt-1 flex items-center justify-start">
                <Link
                  href={node.target_route}
                  className="inline-flex items-center gap-2 text-xs font-mono text-[#E5412D] hover:underline underline-offset-4 transition-colors"
                >
                  <span>{node.cta_label}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
});
