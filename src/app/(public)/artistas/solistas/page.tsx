import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import React from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import {
  Mic2, Star, ShieldCheck, Heart, Users, Disc,
  ChevronRight, Sparkles, Trophy, Music, Calendar,
  ArrowRight, Volume2, Shield
} from 'lucide-react';
import { ROUTES } from '@/lib/routes';
import { ArtistPricingMatrix } from '@/app/components/artists/ArtistPricingMatrix';
import { ArtistTestimonials } from '@/app/components/artists/ArtistTestimonials';
import { FounderNoteCard } from '@/components/founder/FounderNoteCard';
import { SovereignBookingTimeline } from '@/components/founder/SovereignBookingTimeline';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/artistas/solistas",
    title: "Cantantes Solistas en Directo en España | Productora EAR",
    description: "Cantantes Solistas en Directo con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  }),
  title: "Cantantes Solistas en Directo en España | Productora EAR",
  description: "Cantantes Solistas en Directo con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  alternates: {
    canonical: "https://www.productoraear.com/artistas/solistas",
  },
};

interface LocalizedSolista {
  slug: string;
  title: string;
  location: string;
  desc: string;
  icon: React.ReactNode;
}

interface QualitySpec {
  label: string;
  value: string;
}

export default function SolistasPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemPage",
    "name": "Cantantes Solistas Premium de referencia",
    "description": "Portafolio oficial de cantantes solistas del ecosistema Productora EAR, con Edwin Agudelo como artista insignia.",
    "url": "https://productoraear.com/artistas/solistas",
    "mainEntity": {
      "@type": "ItemList",
      "itemListElement": [
        {
          "@type": "ListItem",
          "position": 1,
          "name": "Edwin Agudelo - Solista Premium",
          "url": "https://productoraear.com/artistas/edwin-agudelo"
        }
      ]
    }
  };

  const localizedSolistas: LocalizedSolista[] = [
    {
      slug: "mariachi-bodas-madrid-solista",
      title: "Solista para Bodas en Madrid",
      location: "Madrid",
      desc: "Formato nupcial íntimo con ecualización Bose L1 PRO y repertorio ceremonial personalizado.",
      icon: <Heart className="text-red-400" size={24} />
    },
    {
      slug: "mariachi-cumpleanos-malaga-solista",
      title: "Serenatas de Cumpleaños en Málaga",
      location: "Málaga",
      desc: "Set de 45 a 90 minutos con Las Mañanitas, Amor Eterno y Motivos a domicilio o restaurante.",
      icon: <Sparkles className="text-amber-400" size={24} />
    },
    {
      slug: "mariachi-bodas-oro-alicante-solista",
      title: "Aniversarios & Bodas de Oro en Alicante",
      location: "Alicante",
      desc: "Homenaje musical para 25 y 50 aniversarios con repertorio ranchero tradicional curado.",
      icon: <Trophy className="text-[#FFEEC8]" size={24} />
    }
  ];

  const qualitySpecs: QualitySpec[] = [
    { label: "Equipamiento Técnico", value: "Bose L1 PRO Columnas Auto-alimentadas" },
    { label: "Repertorio Sugerido", value: "Las Mañanitas, Amor Eterno, Motivos" },
    { label: "Formatos Disponibles", value: "Pistas Premium / Guitarra de Acompañamiento" },
    { label: "Tiempo del Directo", value: "Hasta 90 minutos de pura emoción" },
    { label: "Rider Logístico", value: "Autónomo. Sin necesidad de acometidas complejas" }
  ];

  return (
    <main className="min-h-screen bg-background text-foreground pt-40 pb-24 font-sans selection:bg-[#FFEEC8]/30 overflow-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Decorative Gradients */}
      <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-[#FFEEC8]/5 blur-[150px] rounded-full pointer-events-none translate-x-1/4 -translate-y-1/4" />
      <div className="absolute bottom-1/3 left-0 w-[500px] h-[500px] bg-foreground/[0.01] blur-[120px] rounded-full pointer-events-none -translate-x-1/4" />

      <div className="max-w-7xl mx-auto px-6 space-y-24 relative z-10">

        {/* HERO SECTION */}
        <section className="space-y-6 text-center max-w-4xl mx-auto">
          <div className="flex justify-center items-center gap-3">
            <span className="px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-[0.25em] bg-[#FFEEC8]/10 text-[#FFEEC8] border border-[#FFEEC8]/20 flex items-center gap-1.5 font-mono">
              <Mic2 size={12} /> Ingeniería de Talento V2
            </span>
            <span className="text-muted-foreground text-[9px] font-black uppercase tracking-widest font-mono">
              SOVEREIGN SOLISTAS
            </span>
          </div>

          <h1 className="text-5xl md:text-8xl font-black uppercase italic tracking-tighter leading-none text-foreground font-sans">
            Cantantes <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FFEEC8] to-foreground/80">Solistas</span> de alta gama
          </h1>

          <p className="text-muted-foreground text-lg md:text-xl italic leading-relaxed max-w-2xl mx-auto">
            Mariachi de etiqueta con Edwin Agudelo: Bose L1 PRO, repertorio ranchero tradicional y directos sin intermediarios para bodas, serenatas y aniversarios.
          </p>
        </section>

        {/* FLAGSHIP SPOTLIGHT CARD: EDWIN AGUDELO */}
        <section className="bg-card border border-border rounded-[3.5rem] p-8 md:p-16 relative overflow-hidden group">
          <div className="absolute -bottom-10 -right-10 w-96 h-96 bg-[#FFEEC8]/5 blur-[120px] rounded-full group-hover:bg-[#FFEEC8]/10 transition-all duration-700 pointer-events-none" />

          <div className="grid lg:grid-cols-12 gap-12 items-center">

            {/* Left: Bio & Spotlight info */}
            <div className="lg:col-span-7 space-y-8">
              <div className="flex items-center gap-3">
                <span className="px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-wider bg-[#FFEEC8]/10 text-[#FFEEC8] border border-[#FFEEC8]/25 font-mono">
                  Artista Insignia
                </span>
                <span className="text-muted-foreground text-[9px] font-black uppercase tracking-widest font-mono">
                  +20 AÑOS DE TRAYECTORIA
                </span>
              </div>

              <h2 className="text-4xl md:text-6xl font-black uppercase italic tracking-tighter leading-[0.9] font-sans text-foreground">
                Edwin <br /><span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FFEEC8] to-foreground">Agudelo</span>
              </h2>

              <p className="text-muted-foreground text-sm md:text-base leading-relaxed">
                Nacido en Colombia y forjado artísticamente con rigor y pasión, Edwin Agudelo representa el estándar de oro en el mariachi solista en España. Con su himno principal <strong>&quot;Acompáñame&quot;</strong> y un repertorio meticulosamente diseñado para provocar la máxima emoción, garantiza una ecualización impecable apoyada por sistemas Bose L1, ideal para recepciones de alta alcurnia, ceremonias y celebraciones selectas.
              </p>

              {/* High value specialized intent links */}
              <div className="space-y-4">
                <h4 className="text-xs font-black uppercase tracking-widest text-[#FFEEC8]">Formatos Especializados de Edwin:</h4>
                <div className="grid md:grid-cols-3 gap-4">
                  {localizedSolistas.map((item, idx) => (
                    <Link
                      key={idx}
                      href={`/artistas/${item.slug}`}
                      className="p-4 bg-muted/20 border border-border hover:border-[#FFEEC8]/40 rounded-2xl flex flex-col justify-between transition-all duration-300 group/link hover:-translate-y-1 hover:shadow-[0_20px_40px_-15px_rgba(236,182,19,0.15)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8]/50"
                    >
                      <div className="flex justify-between items-start mb-4">
                        <div className="p-2 bg-muted rounded-xl text-foreground/60 transition-colors duration-300 group-hover/link:bg-[#FFEEC8]/10 group-hover/link:text-[#FFEEC8]">
                          {item.icon}
                        </div>
                        <span className="text-[8px] font-mono font-black text-muted-foreground uppercase">{item.location}</span>
                      </div>
                      <div>
                        <h5 className="text-[11px] font-black uppercase tracking-tight text-foreground group-hover/link:text-[#FFEEC8] transition-colors mb-1">{item.title}</h5>
                        <p className="text-[9px] text-muted-foreground leading-tight italic">{item.desc}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-4 pt-4">
                <Link
                  href="/artistas/edwin-agudelo"
                  className="px-8 py-4 bg-foreground text-background hover:bg-[#FFEEC8] hover:text-foreground rounded-xl text-[10px] font-black uppercase tracking-[0.3em] transition-all duration-300 flex items-center justify-center gap-2 group/btn hover:shadow-[0_20px_40px_-15px_rgba(236,182,19,0.4)] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8]/50"
                >
                  Ver Dossier de Autoridad
                  <ArrowRight size={14} className="group-hover/btn:translate-x-1 transition-transform duration-300" />
                </Link>
                <Link
                  href="/contacto?subject=Reserva+Edwin+Agudelo+Solista"
                  className="px-8 py-4 bg-muted border border-border hover:border-[#FFEEC8]/40 hover:bg-[#FFEEC8]/5 rounded-xl text-[10px] font-black uppercase tracking-[0.3em] text-foreground transition-all duration-300 text-center hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8]/50"
                >
                  Bloquear Fecha al Instante
                </Link>
              </div>
            </div>

            {/* Right: Technical specifications box */}
            <div className="lg:col-span-5 bg-background border border-border rounded-[2.5rem] p-8 md:p-10 space-y-6 transition-all duration-500 hover:border-[#FFEEC8]/30 hover:shadow-[0_30px_60px_-20px_rgba(236,182,19,0.15)]">
              <div className="w-12 h-12 bg-muted rounded-xl flex items-center justify-center text-[#FFEEC8] transition-transform duration-500 hover:scale-110 hover:rotate-3">
                <Trophy size={24} />
              </div>
              <h3 className="text-xl font-black uppercase tracking-tight font-sans text-foreground">Ficha de Calidad de alta gama</h3>

              <div className="space-y-4 border-t border-border pt-4">
                {qualitySpecs.map((spec, i) => (
                  <div key={i} className="flex flex-col gap-1 group/spec transition-colors duration-300">
                    <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest transition-colors duration-300 group-hover/spec:text-[#FFEEC8]">{spec.label}</span>
                    <span className="text-xs font-bold text-foreground">{spec.value}</span>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </section>

        {/* PRICE MATRIX AND GUARANTEES */}
        <section className="space-y-16">
          <div className="text-center max-w-3xl mx-auto space-y-4">
            <span className="text-[#FFEEC8] text-[10px] font-black uppercase tracking-[0.5em]">Optimización B2B sin intermediarios</span>
            <h2 className="text-4xl md:text-6xl font-black uppercase italic tracking-tighter font-sans text-foreground">Tarifas y Transparencia</h2>
            <p className="text-muted-foreground text-sm md:text-base leading-relaxed">
              El Nexo EAR OS garantiza tarifas directas de artista, certificando que el 100% de tu inversión se destine al arte, el sonido y la elegancia técnica del show.
            </p>
          </div>

          <ArtistPricingMatrix />

          {/* CARTA PERSONAL DEL FUNDADOR (EDWIN AGUDELO) & CRONOGRAMA DE RESERVA */}
          <FounderNoteCard />
          <SovereignBookingTimeline />
        </section>

        {/* EVIDENCIA Y TESTIMONIOS */}
        <ArtistTestimonials />

        {/* SYSTEM CROSS-NAVIGABILITY (PREVENTS DEAD ENDS) */}
        <section className="border-t border-border pt-20">
          <div className="bg-card rounded-[3rem] border border-border p-10 md:p-16 flex flex-col md:flex-row justify-between items-center gap-8 transition-all duration-500 hover:border-[#FFEEC8]/20">
            <div className="space-y-4 max-w-xl text-center md:text-left">
              <span className="text-[#FFEEC8] text-[10px] font-black uppercase tracking-[0.4em] font-mono">
                Ecosistema EAR OS
              </span>
              <h3 className="text-3xl font-black uppercase italic tracking-tight font-sans text-foreground">
                ¿Buscas otros formatos?
              </h3>
              <p className="text-muted-foreground text-sm">
                Explora el catálogo de curaduría de la Academia Diamante Rojo para ensambles de gran escala, orquestas de gala y shows técnicos.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 w-full md:w-auto">
              <Link
                href="/artistas"
                className="px-8 py-5 bg-muted hover:bg-foreground text-foreground hover:text-background rounded-2xl text-[10px] font-black uppercase tracking-[0.3em] text-center transition-all duration-300 flex items-center justify-center gap-2 group hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8]/50"
              >
                Volver a Talento
                <ChevronRight size={14} className="group-hover:translate-x-1 transition-transform duration-300" />
              </Link>
              <Link
                href="/contacto"
                className="px-8 py-5 bg-[#FFEEC8] hover:bg-[#FFEEC8]/90 text-background rounded-2xl text-[10px] font-black uppercase tracking-[0.3em] text-center transition-all duration-300 shadow-[0_15px_30px_rgba(236,182,19,0.15)] hover:shadow-[0_25px_50px_-10px_rgba(236,182,19,0.45)] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8]/50"
              >
                Consultar Viabilidad Directa
              </Link>
            </div>
          </div>
        </section>

      </div>
    </main>
  );
}