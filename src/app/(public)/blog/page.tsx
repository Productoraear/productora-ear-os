'use client';

import React from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Video,
  Award,
  Music2,
  Phone
} from 'lucide-react';
import { TARIFA_BASE_SOLISTA_EUR, CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import CampusLeadMagnetsPanel from '@/components/blog/CampusLeadMagnetsPanel';
import {
  getSanitizedCampusAssets,
  getTopCampusLeadMagnets,
} from '@/lib/campus/campus-catalog';
import { SceneRule } from '@/components/home/SceneDirectorProvider';

const CAMPUS_LEAD_MAGNETS = getTopCampusLeadMagnets(10);
const TOTAL_CAMPUS_ASSETS = getSanitizedCampusAssets().length;

const ESSAYS = [
  {
    id: 'tesis-1',
    youtubeId: 'XobDmIel3EI',
    tag: 'VISIÓN & PROPÓSITO',
    title: 'Por qué la música debe dignificar al artista y emocionar de verdad',
    excerpt: 'Una reflexión profunda de Edwin Agudelo sobre el valor del arte vivo frente a la intermediación salvaje. El origen del contratación directa transparente y la soberanía del creador.',
    readTime: '4 min de lectura · Vídeo de reflexión'
  },
  {
    id: 'tesis-2',
    youtubeId: 'C_6xIx58uPk',
    tag: 'INNOVACIÓN & IA',
    title: 'Inteligencia Artificial y Software al servicio del talento humano',
    excerpt: 'Cómo la tecnología y la automatización no sustituyen el alma ni la emoción de una voz humana, sino que eliminan la burocracia para que el arte florezca.',
    readTime: '5 min de lectura · Vídeo de reflexión'
  },
  {
    id: 'tesis-3',
    youtubeId: 'rgO5mmTXPu4',
    tag: 'RESPONSABILIDAD SOCIAL',
    title: 'El deber del empresario con los mayores y el impacto social',
    excerpt: 'El nacimiento de VIMUME. Por qué cada euro facturado en un evento festivo debe devolver una huella de ternura y serenidad a nuestros mayores.',
    readTime: '6 min de lectura · Vídeo de reflexión'
  }
];

export default function BlogPensamientoPage() {
  return (
    <div className="min-h-screen bg-[#080807] text-[#FFFBF2] selection:bg-[#FFEEC8] selection:text-[#080807] pt-24 pb-20 px-5 md:px-12 lg:px-16">
      <div className="max-w-[1440px] mx-auto">
        <div className="mb-6 pt-4">
          <SceneRule
            scene={{
              id: 'blog-01',
              slug: 'blog-01-journal-ensayos',
              label: 'JOURNAL · PENSAMIENTO',
              ctaLabel: 'Reservar solista',
              ctaHref: '/reservar/solista',
            }}
          />
        </div>
        {/* CABECERA EDITORIAL */}
        <div className="text-center mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-[2px] mb-4 text-xs font-mono font-medium border border-[#FFEEC8]/30 bg-[#FFEEC8]/10 text-[#FFEEC8]">
            <BookOpen size={13} />
            <span>PENSAMIENTO Y VISIÓN DEL FUNDADOR · EDWIN AGUDELO</span>
          </div>

          <h1 className="font-serif uppercase text-[clamp(44px,6.4vw,92px)] leading-[0.9] tracking-[-0.035em] text-[#FFFBF2] mb-4">
            Ensayos y{' '}
            <span className="italic text-[#FFEEC8]">
              Criterio Editorial
            </span>
          </h1>

          <p className="text-sm sm:text-base text-[#BDBAB3] max-w-2xl mx-auto leading-relaxed">
            Las ideas matrices que impulsan nuestro ecosistema: contratación directa transparente, tecnología al servicio de la emoción y compromiso social con nuestros mayores.
          </p>
        </div>

        {/* LISTADO DE LOS 3 ARTÍCULOS CON VÍDEOS */}
        <div className="space-y-16 mb-20">
          {ESSAYS.map((essay, idx) => (
            <article
              key={essay.id}
              className="p-6 sm:p-10 rounded-none bg-[#11110F] border border-[#2B2A26] space-y-6"
            >
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[#FFEEC8] font-bold uppercase tracking-wider">
                  {essay.tag}
                </span>
                <span className="text-[#BDBAB3]">{essay.readTime}</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-serif leading-tight text-[#FFFBF2]">
                {essay.title}
              </h2>

              <p className="text-sm text-[#BDBAB3] leading-relaxed max-w-3xl">
                {essay.excerpt}
              </p>

              {/* Vídeo Incrustado de YouTube */}
              <div className="rounded-[2px] overflow-hidden border border-white/15 aspect-[3/2] bg-black">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${essay.youtubeId}?rel=0&modestbranding=1`}
                  title={essay.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                ></iframe>
              </div>

              {/* TARJETA DESTACADA AL PIE DE CADA ENSAYO */}
              <div className="p-6 rounded-none bg-[#1A1A17] border border-[#2B2A26] flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-mono text-amber-500 font-bold uppercase block">
                    ¿Celebras una boda o evento próximamente?
                  </span>
                  <span className="text-sm font-bold font-serif text-white">
                    Contrata a Edwin Agudelo (Tenor Solista) desde {TARIFA_BASE_SOLISTA_EUR} €
                  </span>
                </div>
                <Link
                  href="/reservar/solista"
                  className="px-5 py-2.5 rounded-[2px] bg-[#FFEEC8] hover:bg-[#FFEEC8] text-[#080807] font-mono font-bold text-xs transition-colors whitespace-nowrap"
                >
                  Ver Disponibilidad en Calendario
                </Link>
              </div>
            </article>
          ))}
        </div>

        <CampusLeadMagnetsPanel
          leadMagnets={CAMPUS_LEAD_MAGNETS}
          totalCampusCount={TOTAL_CAMPUS_ASSETS}
        />
      </div>
    </div>
  );
}
