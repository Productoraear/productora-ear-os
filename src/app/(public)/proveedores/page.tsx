import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CalendarCheck, LayoutGrid, MessageCircle, Music, ShieldCheck, Speaker } from 'lucide-react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import { buildCanonicalMetadata } from '@/lib/seo/metadata-builder';
import { ProveedoresCopyPhoneButton } from '@/components/providers/ProveedoresCopyPhoneButton';
import { SpectorReveal } from '@/components/spector/SpectorReveal';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  const title = 'Producción y Selección a Medida | Productora EAR';
  const description =
    'Cuéntanos fecha, ciudad y tipo de evento. Seleccionamos y coordinamos internamente los servicios ideales con presupuesto cerrado y centralita +34 693 693 048.';

  return {
    ...buildCanonicalMetadata({
      path: '/proveedores',
      title,
      description,
    }),
    title,
    description,
    alternates: {
      canonical: 'https://www.productoraear.com/proveedores',
    },
  };
}

const PROCESS_STEPS = [
  {
    index: '01',
    title: 'Cuéntanos qué necesitas',
    body: 'Indícanos fecha, provincia, número aproximado de asistentes y los servicios que buscas desde nuestro formulario de presupuesto.',
  },
  {
    index: '02',
    title: 'Selección interna curada',
    body: 'Nuestro equipo evalúa internamente disponibilidad real, encaje técnico y presupuesto sin publicar fichas ni datos de terceros sin autorización.',
  },
  {
    index: '03',
    title: 'Propuesta clara y un solo interlocutor',
    body: 'Te presentamos una solución integral cerrada a través de la centralita oficial de Productora EAR, con coordinación de principio a fin.',
  },
] as const;

const OWN_SOLUTIONS = [
  {
    tag: 'DIRECTO',
    title: 'Edwin Agudelo · Solista',
    body: 'Actuación en directo para bodas, celebraciones privadas y eventos corporativos con reserva directa.',
    href: '/reservar/solista',
    cta: 'Ver disponibilidad',
    Icon: Music,
  },
  {
    tag: 'SONIDO EAR',
    title: 'Packs de Sonido e Iluminación',
    body: 'Equipos propios de audio, microfonía inalámbrica y técnicos dedicados con presupuesto transparente.',
    href: '/servicios',
    cta: 'Explorar servicios',
    Icon: Speaker,
  },
  {
    tag: 'HERRAMIENTA',
    title: 'Planificador de Mesas',
    body: 'Organiza invitados, mesas y restricciones desde nuestra herramienta gratuita integrada.',
    href: '/seating-planner',
    cta: 'Abrir planificador',
    Icon: LayoutGrid,
  },
] as const;

const SERVICE_AREAS = [
  'Música en directo y DJs',
  'Sonido e iluminación técnica',
  'Fincas y espacios para eventos',
  'Catering y banquetes',
  'Fotografía y vídeo',
  'Decoración y ambientación floral',
] as const;

export default function ProveedoresSolutionPage() {
  const whatsappHref = `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}?text=${encodeURIComponent(
    'Hola Productora EAR, quiero solicitar una solución integral a medida para mi evento.',
  )}`;

  return (
    <div className="spector-root pt-16 sm:pt-20 min-h-screen w-full overflow-x-clip bg-[#FFFFFF] text-[#050609]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Service',
            name: 'Selección y Producción Integral de Eventos · Productora EAR',
            provider: {
              '@type': 'Organization',
              name: 'Productora EAR',
              telephone: CENTRALITA_EAR_OS,
              url: 'https://www.productoraear.com',
            },
            areaServed: 'ES',
            description:
              'Servicio de selección interna y coordinación integral de espacios, música en directo, sonido y producción para eventos en toda España.',
          }),
        }}
      />

      {/* HERO */}
      <section className="border-b border-black/10 bg-[#FFFFFF]">
        <div className="mx-auto max-w-[1440px] px-4 pt-14 pb-16 sm:px-8 sm:pt-20 sm:pb-24">
          <SpectorReveal>
            <p className="spector-mono mb-5 inline-flex items-center gap-2 rounded-[2px] border border-[#E5412D]/30 bg-[#F9F9F9] px-3 py-1 text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#E5412D]" aria-hidden="true" />
              Selección interna · Sin fichas públicas de terceros
            </p>
            <h1 className="max-w-4xl text-[clamp(2.25rem,5vw,4.5rem)] font-semibold leading-[1.03] tracking-[-0.03em] text-[#050609]">
              Seleccionamos y coordinamos todo tu evento en un solo punto.
            </h1>
            <p className="mt-6 max-w-2xl text-[16px] leading-relaxed text-[#52565E] sm:text-[18px]">
              Ya no mostramos escaparates públicos ni datos de terceros sin contrato activo.
              Dinos qué necesitas y nuestro equipo busca, contrasta y coordina internamente la
              finca, el sonido o el servicio ideal para tu fecha.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link
                href="/presupuesto"
                className="spector-mono inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-6 py-3 text-[13px] font-medium uppercase tracking-[0.06em] text-[#FFFFFF] transition-colors duration-[280ms] hover:bg-[#c93624]"
              >
                <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                Solicitar solución a medida
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="spector-mono inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[2px] border border-black/20 bg-[#F9F9F9] px-5 py-3 text-[13px] text-[#050609] transition-colors duration-[280ms] hover:border-[#E5412D] hover:text-[#E5412D]"
              >
                <MessageCircle className="h-4 w-4 text-[#E5412D]" aria-hidden="true" />
                WhatsApp centralita
              </a>
              <ProveedoresCopyPhoneButton variant="light" className="min-h-[48px]" />
            </div>
          </SpectorReveal>
        </div>
      </section>

      {/* CÓMO FUNCIONA */}
      <section className="border-b border-[#262A2D]/10 bg-[#FFFFFF] text-[#262A2D]">
        <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-8 sm:py-24">
          <div className="mb-12 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="spector-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">
                Método directo
              </p>
              <h2 className="mt-2 text-[clamp(1.75rem,3vw,2.75rem)] font-semibold tracking-[-0.025em] text-[#050609]">
                Cómo preparamos tu propuesta
              </h2>
            </div>
            <p className="max-w-md text-[15px] leading-relaxed text-[#262A2D]/75">
              Cero intermediarios opacos y cero listados automáticos: cada recomendación se
              valida internamente para tu evento antes de enviártela.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-px bg-[#262A2D]/12 md:grid-cols-3">
            {PROCESS_STEPS.map((step) => (
              <div key={step.index} className="bg-[#FFFFFF] p-7 sm:p-9">
                <span className="spector-mono text-[12px] tracking-[0.12em] text-[#E5412D]">
                  {step.index} /
                </span>
                <h3 className="mt-4 text-[21px] font-semibold tracking-[-0.02em] text-[#050609]">
                  {step.title}
                </h3>
                <p className="mt-3 text-[15px] leading-relaxed text-[#262A2D]/75">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {SERVICE_AREAS.map((area) => (
              <div
                key={area}
                className="spector-mono rounded-[2px] border border-[#262A2D]/15 bg-[#F9F9F9] px-3 py-3 text-[11px] leading-snug text-[#262A2D]"
              >
                {area}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SOLUCIONES PROPIAS */}
      <section className="border-b border-black/10 bg-[#F9F9F9] text-[#050609]">
        <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-8 sm:py-24">
          <div className="mb-12 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="spector-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">
                Servicios propios activos
              </p>
              <h2 className="mt-2 text-[clamp(1.75rem,3vw,2.75rem)] font-semibold tracking-[-0.025em] text-[#050609]">
                Lo que puedes gestionar hoy mismo
              </h2>
            </div>
            <Link
              href="/artistas/edwin-agudelo"
              className="spector-mono inline-flex items-center gap-2 text-[12px] uppercase tracking-[0.08em] text-[#050609] transition-colors hover:text-[#E5412D]"
            >
              Ver perfil Edwin Agudelo
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {OWN_SOLUTIONS.map(({ tag, title, body, href, cta, Icon }) => (
              <article
                key={href}
                className="flex flex-col justify-between rounded-none border border-black/10 bg-[#FFFFFF] p-7 sm:p-8 transition-colors hover:border-[#E5412D]/60"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="spector-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
                      {tag}
                    </span>
                    <Icon className="h-4 w-4 text-[#52565E]" aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 text-[22px] font-semibold tracking-[-0.02em] text-[#050609]">
                    {title}
                  </h3>
                  <p className="mt-3 text-[15px] leading-relaxed text-[#52565E]">{body}</p>
                </div>
                <Link
                  href={href}
                  className="spector-mono mt-7 inline-flex items-center gap-2 text-[12px] uppercase tracking-[0.08em] text-[#050609] transition-colors hover:text-[#E5412D]"
                >
                  {cta}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* CIERRE */}
      <section className="bg-[#F9F9F9] text-[#262A2D]">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-8 px-4 py-14 sm:px-8 md:flex-row md:items-center">
          <div>
            <p className="spector-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">
              Atención directa
            </p>
            <h2 className="mt-2 text-[clamp(1.5rem,2.5vw,2.25rem)] font-semibold tracking-[-0.02em] text-[#050609]">
              ¿Tienes fecha y ciudad para tu evento?
            </h2>
            <p className="mt-2 max-w-xl text-[15px] text-[#262A2D]/75">
              Envíanos tu idea en menos de un minuto o habla con nuestra centralita oficial.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/presupuesto"
              className="spector-mono inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[2px] bg-[#050609] px-6 py-3 text-[12px] uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#E5412D]"
            >
              Pedir presupuesto
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <ProveedoresCopyPhoneButton variant="light" />
          </div>
        </div>
      </section>
    </div>
  );
}
