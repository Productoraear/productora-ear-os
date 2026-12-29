'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Mail, MapPin, MessageCircle, ArrowRight, RefreshCw, ArrowLeft } from 'lucide-react';
import { generateWhatsAppLink } from '@/lib/whatsapp';
import { SpectorNavbar } from '@/components/spector/SpectorNavbar';
import { SpectorFooter } from '@/components/spector/SpectorFooter';

const SLUG_MAP: Record<string, { title: string; category: string; description: string }> = {
  'sonorizacion-eventos': {
    title: 'Sonorización de Eventos',
    category: 'Producción Técnica',
    description:
      'Diseño acústico profesional, sistemas line-array e ingeniería de sonido de alta fidelidad para recintos y directos exigentes.',
  },
  'innovacion-social': {
    title: 'Innovación Social y Cognitiva',
    category: 'VIMUME',
    description:
      'Integración de programas de estimulación cognitiva, bienestar institucional y desarrollo social mediante estimulación sensorial de 40 Hz.',
  },
  'iluminacion-espectacular': {
    title: 'Iluminación Espectacular',
    category: 'Producción Técnica',
    description:
      'Arquitectura lumínica de vanguardia, control de espectáculos robóticos y diseño de atmósferas inmersivas.',
  },
  'produccion-audiovisual': {
    title: 'Producción Audiovisual',
    category: 'Despliegue Técnico',
    description:
      'Cobertura multicámara 4K, streaming de latencia baja, pantallas LED de alta densidad y postproducción in situ.',
  },
  'dj-premium': {
    title: 'Servicio de DJ',
    category: 'Booking Artístico',
    description:
      'Curaduría musical exclusiva, cabinas de diseño y ambientación sonora adaptada a tu evento.',
  },
  'configurador-bespoke': {
    title: 'Cotización a Medida',
    category: 'Presupuesto',
    description:
      'Configuración personalizada de logística, personal técnico y recursos de audio e iluminación ajustada a tu presupuesto.',
  },
  'edwin-agudelo-solista': {
    title: 'Edwin Agudelo Solista',
    category: 'Roster Exclusivo',
    description:
      'Actuación en directo de Edwin Agudelo con repertorio lírico, violín y producción sonora profesional.',
  },
  'edwin-agudelo-mariachi-6': {
    title: 'Edwin Agudelo Mariachi',
    category: 'Roster Exclusivo',
    description:
      'Show de mariachi de Edwin Agudelo con formación acústica completa de 6 músicos para eventos de gala.',
  },
  'edwin-caballo': {
    title: 'Edwin Caballo',
    category: 'Espectáculos Ecuestres',
    description:
      'Espectáculo ecuestre de alta escuela fusionado con ópera y violín en vivo para eventos institucionales.',
  },
  'banda-monumental': {
    title: 'Banda Monumental',
    category: 'Orquesta y Ensamble',
    description:
      'Gran despliegue de músicos profesionales para festivales, ferias patronales, ayuntamientos y grandes recintos.',
  },
};

interface ContactoSlugPageProps {
  params: Promise<{
    slug: string;
  }>;
}

function ContactoSlugContent({ slug }: { slug: string }): React.JSX.Element {
  const searchParams = useSearchParams();
  const [redirected, setRedirected] = useState(false);

  const detail = SLUG_MAP[slug] || {
    title: slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    category: 'Consulta Especializada',
    description: 'Mesa de coordinación técnica de Productora EAR para solicitudes especializadas.',
  };

  const date = searchParams.get('date') || searchParams.get('fecha') || '';
  const location =
    searchParams.get('location') || searchParams.get('provincia') || searchParams.get('ciudad') || '';
  const intent = searchParams.get('intent') || searchParams.get('intencion') || 'reserva prioritaria';

  const { message, url } = generateWhatsAppLink({
    slug,
    date,
    location,
    intent,
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      window.location.href = url;
      setRedirected(true);
    }, 1000);
    return () => clearTimeout(timer);
  }, [url]);

  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <Link
        href="/contacto"
        className="spector-mono inline-flex items-center gap-2 text-xs uppercase tracking-[0.08em] text-[#ADADAD] hover:text-[#E5412D] transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Volver a contacto</span>
      </Link>

      <div className="rounded-[2px] border border-white/15 bg-[#0D0F14] p-6 sm:p-10 space-y-8">
        <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-6 md:flex-row md:items-start">
          <div className="space-y-3">
            <span className="spector-mono inline-block rounded-[2px] border border-[#E5412D]/40 bg-[#E5412D]/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#E5412D]">
              {detail.category}
            </span>
            <h1 className="text-[36px] sm:text-[52px] font-normal leading-[0.98] tracking-[-0.04em] text-[#F2F2F2]">
              Canal <span className="text-[#E5412D]">{detail.title}</span>
            </h1>
          </div>

          <div className="spector-mono inline-flex shrink-0 items-center gap-2 rounded-[2px] border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" aria-hidden="true" />
            {redirected ? 'Redirección iniciada' : 'Conectando'}
          </div>
        </div>

        <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-[#ADADAD]">
          {detail.description}
        </p>

        <div className="flex flex-col items-start gap-4 rounded-[2px] border border-white/10 bg-[#050609] p-5 sm:flex-row sm:items-center">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-[#E5412D]/40 bg-[#E5412D]/10">
            <RefreshCw className="h-5 w-5 text-[#E5412D] animate-spin" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#F2F2F2]">
              Redirigiendo de forma segura a WhatsApp de la Centralita
            </h2>
            <p className="mt-0.5 text-xs text-[#ADADAD]">
              Si tu navegador bloquea la redirección automática, pulsa el botón inferior.
            </p>
          </div>
        </div>

        <div className="space-y-3 rounded-[2px] border border-white/10 bg-[#050609] p-5">
          <p className="spector-mono border-b border-white/10 pb-2 text-[10px] uppercase tracking-[0.12em] text-[#ADADAD]">
            Detalles de la solicitud
          </p>
          <div className="grid grid-cols-2 gap-4 spector-mono text-xs md:grid-cols-4">
            <div>
              <span className="block text-[10px] text-[#ADADAD]">CANAL</span>
              <span className="font-semibold text-[#FFEEC8]">{slug.toUpperCase()}</span>
            </div>
            {date ? (
              <div>
                <span className="block text-[10px] text-[#ADADAD]">FECHA</span>
                <span className="font-semibold text-[#F2F2F2]">{date}</span>
              </div>
            ) : null}
            {location ? (
              <div>
                <span className="block text-[10px] text-[#ADADAD]">UBICACIÓN</span>
                <span className="font-semibold text-[#F2F2F2]">{location.toUpperCase()}</span>
              </div>
            ) : null}
            <div>
              <span className="block text-[10px] text-[#ADADAD]">ESTADO</span>
              <span className="font-semibold text-emerald-400">DISPONIBLE</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2">
          <a
            href={url}
            className="spector-mono inline-flex w-full sm:w-auto min-h-[52px] items-center justify-center gap-3 rounded-[2px] bg-[#E5412D] px-7 text-xs font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#c93523]"
          >
            <MessageCircle size={18} aria-hidden="true" />
            <span>Iniciar chat para {detail.title}</span>
            <ArrowRight size={16} aria-hidden="true" />
          </a>
          <Link
            href="/presupuesto"
            className="spector-mono inline-flex w-full sm:w-auto min-h-[52px] items-center justify-center gap-2 rounded-[2px] border border-white/20 px-6 text-xs uppercase tracking-[0.08em] text-[#F2F2F2] transition-colors hover:border-[#E5412D]"
          >
            Calcular presupuesto
          </Link>
        </div>

        <div className="space-y-2 border-t border-white/10 pt-6">
          <span className="spector-mono block text-[10px] uppercase tracking-[0.12em] text-[#ADADAD]">
            Mensaje preparado para envío
          </span>
          <div className="max-h-36 overflow-y-auto whitespace-pre-line rounded-[2px] border border-white/10 bg-[#050609] p-4 font-mono text-[11px] leading-relaxed text-[#ADADAD]">
            {message}
          </div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-2 rounded-[2px] border border-white/15 bg-[#0D0F14] p-6">
          <Mail className="text-[#E5412D]" size={20} aria-hidden="true" />
          <p className="spector-mono text-[10px] uppercase tracking-[0.12em] text-[#ADADAD]">Email de respaldo</p>
          <p className="text-base font-medium text-[#F2F2F2]">hola@productoraear.com</p>
        </div>
        <div className="space-y-2 rounded-[2px] border border-white/15 bg-[#0D0F14] p-6">
          <MapPin className="text-[#E5412D]" size={20} aria-hidden="true" />
          <p className="spector-mono text-[10px] uppercase tracking-[0.12em] text-[#ADADAD]">Oficina técnica</p>
          <p className="text-base font-medium text-[#F2F2F2]">Madrid, España · +34 693 693 048</p>
        </div>
      </div>
    </div>
  );
}

export default function ContactoSlugPage({ params }: ContactoSlugPageProps): React.JSX.Element {
  const resolvedParams = React.use(params);
  const slug = resolvedParams.slug;

  return (
    <div className="spector-root pt-24 min-h-screen bg-[#050609] text-[#F2F2F2]">
      <SpectorNavbar activePath="/contacto" />
      <main className="px-5 py-12 sm:px-8 sm:py-16">
        <Suspense
          fallback={
            <div className="mx-auto max-w-4xl py-20 text-center">
              <span className="mb-4 inline-block h-8 w-8 animate-spin rounded-full border-2 border-[#E5412D] border-t-transparent" />
              <p className="spector-mono text-xs uppercase tracking-[0.12em] text-[#ADADAD]">
                Cargando canal...
              </p>
            </div>
          }
        >
          <ContactoSlugContent slug={slug} />
        </Suspense>
      </main>
      <SpectorFooter sourceRoute={`/contacto/${slug}`} />
    </div>
  );
}
