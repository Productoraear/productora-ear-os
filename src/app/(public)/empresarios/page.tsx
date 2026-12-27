import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import React from 'react';
import Link from 'next/link';
import {
  Building2, ShieldCheck, ArrowRight, FileText, CheckCircle2,
  Crown, Sparkles, Activity, Phone, Mail, Award, Zap, ChevronRight,
  Target, Calendar, Check, Compass, HeartHandshake, TrendingUp
} from 'lucide-react';
import type { Metadata } from 'next';
import { CENTRALITA } from '@/lib/phone-constants';
import {
  TARIFA_BASE_SOLISTA_EUR,
  DEPOSITO_STRIPE_EUR,
  CENTRALITA_EAR_OS,
  SPLIT_SOBERANO
} from '@/lib/constants/ear-os-ssot';
import { getPublicEditorialShowcase } from '@/lib/editorial/spector-showcase-service';
import { SpectorNavbar } from '@/components/spector/SpectorNavbar';
import { SpectorHero } from '@/components/spector/SpectorHero';
import { SpectorOdometer } from '@/components/spector/SpectorOdometer';
import { SpectorProcess0123 } from '@/components/spector/SpectorProcess0123';
import { SpectorClients3D } from '@/components/spector/SpectorClients3D';
import { SpectorClientStory } from '@/components/spector/SpectorClientStory';
import { SpectorFooter } from '@/components/spector/SpectorFooter';
import { SpectorReveal } from '@/components/spector/SpectorReveal';

export const metadata: Metadata = {
  ...buildCanonicalMetadata({
    path: "/empresarios",
    title: "Eventos para Empresas B2B en España | Productora EAR",
    description: "Eventos para Empresas B2B con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  }),
  title: "Eventos para Empresas B2B en España | Productora EAR",
  description: "Eventos para Empresas B2B con Productora EAR: música en directo, sonido profesional y proveedores verificados con presupuesto cerrado y reserva online en.",
  alternates: {
    canonical: "https://www.productoraear.com/empresarios",
  },
};

export default async function EmpresariosPage(): Promise<React.JSX.Element> {
  const showcase = await getPublicEditorialShowcase();
  const primaryStory = showcase.caseStudies[0] ?? null;

  const b2bFormats = [
    {
      id: 'solista-flagship',
      title: 'Show Solista Premium (Edwin Agudelo)',
      subtitle: 'Canto & Guitarra Acústica de Gala',
      price: `${TARIFA_BASE_SOLISTA_EUR}€ + IVA`,
      desc: 'Acústica de gala, microfonía Shure Beta 87A y sonido Bose F1 homologado.',
      includes: [`Depósito ${DEPOSITO_STRIPE_EUR}€ Stripe (reserva segura)`, `pago directo transparente ${SPLIT_SOBERANO.artista * 100}/${SPLIT_SOBERANO.earOs * 100}/${SPLIT_SOBERANO.vimume * 100}`, 'Póliza RC y facturación formal']
    },
    {
      id: 'gala-corporativa',
      title: 'Gala Corporativa & Entrega de Premios',
      subtitle: 'Ensamble de Gran Gala (6 a 8 Músicos)',
      price: 'Desde 2.400€ + IVA',
      desc: 'Repertorio adaptado al protocolo del evento, trajes de máxima distinción y microfonía Shure Axient Digital.',
      includes: ['Coordinación técnica con agencia de eventos', 'Póliza RC 1.000.000€', 'Facturación formal y contrato mercantil']
    },
    {
      id: 'convenciones-masivas',
      title: 'Banda Monumental EAR (12+ Músicos)',
      subtitle: 'Sonorización L-Acoustics & Show Inmersivo',
      price: 'Desde 5.500€ + IVA',
      desc: 'Impacto audiovisual masivo para congresos, convenciones anuales y ferias empresariales en recintos de gran aforo.',
      includes: ['Ingeniería acústica dedicada', 'Diseño de iluminación robotizada Beam/Wash', 'Coordinador de producción en pista']
    },
    {
      id: 'espectaculo-ecuestre',
      title: 'Espectáculo Ecuestre & Mariachi',
      subtitle: 'Edwin Agudelo "Cantando a Caballo"',
      price: 'Desde 5.500€ + IVA',
      desc: 'Espectáculo único de doma clásica y mariachi en vivo sobre caballos de pura raza. Exclusividad total para clientes VIP.',
      includes: ['Logística especializada de transporte', 'Seguro ecuestre homologado', 'Validación técnica previa de terreno']
    }
  ];

  return (
    <div className="spector-root pt-24 min-h-screen w-full overflow-x-clip bg-[#050609] text-[#F2F2F2]">
      <SpectorNavbar activePath="/empresarios" />
      <SpectorHero
        variant="custom"
        custom={{
          eyebrow: 'Canal Empresarios y Eventos Corporativos',
          headline: 'PRODUCCIÓN B2B',
          accentWord: 'SIN SUBASTAS',
          lead: 'Acompañamiento estratégico, galas corporativas, convenciones y ficha verificada dentro de nuestra red nacional con facturación formal.',
          sideTag: 'Empresas · Agencias · Marcas',
          sideBody: `Cero comisiones ocultas, póliza RC y coordinación técnica directa en Centralita ${CENTRALITA_EAR_OS}.`,
          imageSrc: '/images/banana/finca_luxury_gala.jpg',
          imageAlt: 'Evento corporativo y gala producida por Productora EAR',
          primaryCta: { label: 'Solicitar propuesta B2B', href: '/presupuesto?rol=empresa' },
          secondaryCta: { label: 'Hablar con dirección', href: '/contacto' },
        }}
      />
      <main className="w-full overflow-x-clip bg-[#050609] text-[#F2F2F2] pt-16 pb-20 px-4 sm:px-6 md:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Service',
            name: 'Acompañamiento Estratégico & Canal Empresarios',
            description: 'Acompañamiento estratégico y espectáculos B2B para marcas de alto valor.',
            provider: {
              '@type': 'Organization',
              name: 'Productora EAR',
              telephone: CENTRALITA_EAR_OS
            },
            offers: {
              '@type': 'Offer',
              price: TARIFA_BASE_SOLISTA_EUR.toFixed(2),
              priceCurrency: 'EUR',
              availability: 'https://schema.org/InStock',
              url: 'https://ear-os.com/empresarios'
            }
          })
        }}
      />
      <div className="max-w-[1440px] mx-auto px-5 md:px-12 lg:px-16 space-y-20 text-[#FFFBF2]">

        {/* 🚀 HERO SECTION */}
        <div className="text-center space-y-6 max-w-4xl mx-auto">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 rounded-full text-[#FFEEC8] text-[10px] font-mono uppercase tracking-[0.3em]">
            <Sparkles size={13} className="animate-spin" />
            Acompañamiento Estratégico & Táctico
          </div>

          <h1 className="text-3xl sm:text-5xl md:text-6xl font-serif tracking-tight text-[#FFFBF2] leading-[1.02]">
            Los directorios tradicionales cobran por leads <br className="hidden sm:inline" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FFEEC8] via-amber-200 to-white">
              que luego subastan a tu competencia.
            </span>
          </h1>

          <p className="text-sm sm:text-base text-[#BDBAB3] font-light leading-relaxed max-w-3xl mx-auto">
            Reclama tu ficha dentro de 24.869 proveedores homologados. Cero comisiones ocultas, enlace directo a tu WhatsApp y control total de tu agenda con acompañamiento táctico de alto nivel.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
            <a
              href={CENTRALITA.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto py-4 px-8 rounded-2xl bg-[#FFEEC8] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-xl shadow-[#FFEEC8]/20 hover:bg-white transition-all cursor-pointer"
            >
              <Calendar size={16} />
              <span>Agenda cita de 30 min (Gratis)</span>
            </a>

            <a
              href={CENTRALITA.tel}
              className="w-full sm:w-auto py-4 px-8 rounded-2xl bg-white/10 hover:bg-white/15 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 border border-white/10 transition-all cursor-pointer"
            >
              <Phone size={16} className="text-[#FFEEC8]" />
              <span>Atención Directa: {CENTRALITA.display}</span>
            </a>
          </div>
        </div>

        {/* 💼 PLANES DE ACOMPAÑAMIENTO ESTRATÉGICO B2B */}
        <section className="space-y-8">
          <div className="text-center space-y-2">
            <span className="text-xs font-mono font-black uppercase tracking-[0.4em] text-[#FFEEC8]">
              Modelos de Consultoría & Ejecución
            </span>
            <h2 className="text-3xl sm:text-5xl font-black uppercase text-white font-syne">
              Planes de Transformación Empresarial
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">

            {/* PLAN 1: EMPRESARIOS (1000€/mes) */}
            <div className="p-8 sm:p-12 rounded-[2.5rem] bg-[#0a0a0f] border border-white/10 hover:border-[#FFEEC8]/40 transition-all flex flex-col justify-between space-y-8 shadow-2xl relative overflow-hidden group">
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <span className="px-3.5 py-1 rounded-full bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 text-[#FFEEC8] text-[10px] font-black uppercase tracking-wider font-mono">
                    Plan Ejecución
                  </span>
                  <span className="text-xs font-mono text-white/40 uppercase">Garantía Escrita</span>
                </div>

                <div>
                  <h3 className="text-3xl font-black uppercase text-white font-syne tracking-tight">
                    EMPRESARIOS
                  </h3>
                  <div className="flex items-baseline gap-2 mt-2">
                    <span className="text-5xl font-black text-[#FFEEC8] font-syne">€1000</span>
                    <span className="text-xs text-white/50 uppercase font-mono tracking-widest">/ Mensual</span>
                  </div>
                </div>

                <div className="space-y-3.5 pt-4 border-t border-white/5">
                  <div className="flex items-start gap-3 text-xs text-white/80">
                    <CheckCircle2 size={16} className="text-[#FFEEC8] shrink-0 mt-0.5" />
                    <span>Implementación de tácticas de marketing.</span>
                  </div>
                  <div className="flex items-start gap-3 text-xs text-white/80">
                    <CheckCircle2 size={16} className="text-[#FFEEC8] shrink-0 mt-0.5" />
                    <span>Acompañamiento estratégico semanal.</span>
                  </div>
                  <div className="flex items-start gap-3 text-xs text-white/80">
                    <CheckCircle2 size={16} className="text-[#FFEEC8] shrink-0 mt-0.5" />
                    <span>Auditoría continua de procesos.</span>
                  </div>
                  <div className="flex items-start gap-3 text-xs text-white/80">
                    <CheckCircle2 size={16} className="text-[#FFEEC8] shrink-0 mt-0.5" />
                    <span>Garantía de resultados por escrito.</span>
                  </div>
                </div>
              </div>

              <div className="pt-4">
                <a
                  href={CENTRALITA.whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-4.5 px-6 rounded-2xl bg-[#FFEEC8] hover:bg-white text-black font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-all shadow-lg cursor-pointer"
                >
                  <Calendar size={15} />
                  <span>Agenda cita de 30 min (Gratis)</span>
                </a>
              </div>
            </div>

            {/* PLAN 2: PREMIUM BUSINESS (3000€/mes) */}
            <div className="p-8 sm:p-12 rounded-[2.5rem] bg-gradient-to-b from-[#100d04] via-[#0a0a0f] to-[#0a0a0f] border border-[#FFEEC8]/50 transition-all flex flex-col justify-between space-y-8 shadow-[0_20px_50px_rgba(236,182,19,0.15)] relative overflow-hidden group">
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <span className="px-3.5 py-1 rounded-full bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 text-[#FFEEC8] text-[10px] font-black uppercase tracking-wider font-mono">
                    Escalado Máximo
                  </span>
                  <span className="text-xs font-mono text-white/40 uppercase">Full-Service VIP</span>
                </div>

                <div>
                  <h3 className="text-3xl font-black uppercase text-white font-syne tracking-tight">
                    PREMIUM BUSINESS
                  </h3>
                  <div className="flex items-baseline gap-2 mt-2">
                    <span className="text-xs text-white/50 uppercase font-mono">Desde</span>
                    <span className="text-5xl font-black text-white font-syne">€3000</span>
                    <span className="text-xs text-white/50 uppercase font-mono tracking-widest">/ Mensual</span>
                  </div>
                </div>

                <div className="space-y-3.5 pt-4 border-t border-white/5">
                  <div className="flex items-start gap-3 text-xs text-white/90">
                    <CheckCircle2 size={16} className="text-[#FFEEC8] shrink-0 mt-0.5" />
                    <span><strong>Todo lo del plan Empresarios</strong> incluido.</span>
                  </div>
                  <div className="flex items-start gap-3 text-xs text-white/90">
                    <CheckCircle2 size={16} className="text-[#FFEEC8] shrink-0 mt-0.5" />
                    <span>Gestión de activos digitales full-service.</span>
                  </div>
                  <div className="flex items-start gap-3 text-xs text-white/90">
                    <CheckCircle2 size={16} className="text-[#FFEEC8] shrink-0 mt-0.5" />
                    <span>Estructura de ingeniería emocional para ventas.</span>
                  </div>
                  <div className="flex items-start gap-3 text-xs text-white/90">
                    <CheckCircle2 size={16} className="text-[#FFEEC8] shrink-0 mt-0.5" />
                    <span>Reportes forenses mensuales de ROI.</span>
                  </div>
                </div>
              </div>

              <div className="pt-4">
                <a
                  href={CENTRALITA.whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-4.5 px-6 rounded-2xl bg-white hover:bg-[#FFEEC8] text-black font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-all shadow-xl cursor-pointer"
                >
                  <TrendingUp size={15} />
                  <span>Auditoría Estratégica 30 min</span>
                </a>
              </div>
            </div>

          </div>

          {/* NUESTRA PROMESA RECTORA */}
          <div className="p-8 sm:p-12 rounded-[2.5rem] bg-[#0c0c12] border border-[#FFEEC8]/30 max-w-5xl mx-auto text-center space-y-4 shadow-2xl">
            <span className="text-[#FFEEC8] font-mono font-black text-xs uppercase tracking-[0.4em] block">
              Nuestra Promesa Soberana
            </span>
            <p className="text-base sm:text-xl text-white/90 font-medium italic leading-relaxed max-w-4xl mx-auto">
              "A través de nuestra metodología te acercamos a un nivel de conciencia superior desde la neutralidad profesional. No queremos solo tu presupuesto, queremos tu transformación empresarial."
            </p>
          </div>
        </section>

        {/* 🏢 GARANTÍAS CORPORATIVAS B2B */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-[#11110F] border border-white/10 rounded-3xl p-6 sm:p-8 space-y-4 shadow-xl">
            <div className="w-12 h-12 rounded-2xl bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 flex items-center justify-center text-[#FFEEC8]">
              <FileText size={24} />
            </div>
            <h3 className="text-xl font-black uppercase italic tracking-tight text-white font-syne">Compliance & Facturación</h3>
            <p className="text-white/60 text-xs sm:text-sm leading-relaxed font-light">
              Facturas proforma inmediatas, contratos mercantiles homologados, certificados de estar al corriente con TGSS/Hacienda y desglose de IVA.
            </p>
          </div>

          <div className="bg-[#11110F] border border-white/10 rounded-3xl p-6 sm:p-8 space-y-4 shadow-xl">
            <div className="w-12 h-12 rounded-2xl bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 flex items-center justify-center text-[#FFEEC8]">
              <ShieldCheck size={24} />
            </div>
            <h3 className="text-xl font-black uppercase italic tracking-tight text-white font-syne">Póliza RC de 1.000.000€</h3>
            <p className="text-white/60 text-xs sm:text-sm leading-relaxed font-light">
              Máxima cobertura aseguradora para recintos históricos, hoteles de 5 estrellas, centros de convenciones y fincas de prestigio en toda España.
            </p>
          </div>

          <div className="bg-[#11110F] border border-white/10 rounded-3xl p-6 sm:p-8 space-y-4 shadow-xl">
            <div className="w-12 h-12 rounded-2xl bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 flex items-center justify-center text-[#FFEEC8]">
              <Crown size={24} />
            </div>
            <h3 className="text-xl font-black uppercase italic tracking-tight text-white font-syne">Rigor Técnico Militar</h3>
            <p className="text-white/60 text-xs sm:text-sm leading-relaxed font-light">
              Puntualidad garantizada T-120min antes de la apertura de puertas, prueba de sonido profesional y soporte in situ continuo.
            </p>
          </div>
        </section>

        {/* 🎭 FORMATOS B2B DE ESCENARIO */}
        <section className="space-y-8">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b border-white/10 pb-6">
            <div>
              <span className="text-[#FFEEC8] text-xs font-mono font-bold uppercase tracking-widest">Escenarios Corporativos</span>
              <h2 className="text-3xl sm:text-4xl font-black uppercase italic tracking-tight text-white font-syne mt-1">Formatos de Alto Impacto</h2>
            </div>
            <p className="text-xs text-zinc-400 font-mono">37 CONCIERTOS INTERNACIONALES COORDINADOS // HOMOLOGACIÓN OFICIAL</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {b2bFormats.map((format, idx) => (
              <SpectorReveal key={format.id} delayMs={idx * 45}>
              <div className="spector-card-hover h-full bg-[#050609] border border-white/15 p-6 sm:p-8 flex flex-col justify-between space-y-6 group">
                <div className="space-y-4">
                  <div className="flex justify-between items-start">
                    <span className="text-[10px] font-mono text-[#FFEEC8] uppercase tracking-widest font-bold">
                      {format.subtitle}
                    </span>
                    <span className="text-xs font-bold font-mono text-zinc-400">{format.price}</span>
                  </div>

                  <h3 className="text-2xl font-black uppercase italic tracking-tight text-white group-hover:text-[#FFEEC8] transition-colors font-syne">
                    {format.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-zinc-400 font-light leading-relaxed">
                    {format.desc}
                  </p>

                  <div className="space-y-2 pt-2 border-t border-white/5">
                    {format.includes.map((inc, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs text-zinc-300 font-mono">
                        <CheckCircle2 size={13} className="text-[#FFEEC8] shrink-0" />
                        <span>{inc}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <Link
                  href={`/presupuesto?rol=empresa&format=${format.id}`}
                  className="w-full py-3.5 px-6 rounded-2xl bg-white/5 hover:bg-[#FFEEC8] hover:text-black text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 border border-white/10 group-hover:border-transparent transition-all min-h-[44px]"
                >
                  <span>Solicitar Disponibilidad</span>
                  <ChevronRight size={16} />
                </Link>
              </div>
              </SpectorReveal>
            ))}
          </div>
        </section>

      </div>
    </main>
    <SpectorOdometer
      metrics={showcase.metrics.map((m) => ({
        key: m.key,
        label: m.label,
        value: m.value,
        suffix: m.suffix,
      }))}
    />
    <SpectorProcess0123
      eyebrow="Producción Corporativa"
      heading="RIGOR DE EJECUCIÓN"
      subtitle="Diseñado para marcas, agencias y empresas que necesitan puntualidad, factura formal y soporte técnico."
    />
    <SpectorClients3D includeInsigniaVenue={false} />
    <SpectorClientStory caseStudy={primaryStory} />
    <SpectorFooter sourceRoute="/empresarios" />
  </div>
  );
}
