import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Calendar, MapPin } from 'lucide-react';
import { PublicEventMicrositeClient } from '@/components/events/PublicEventMicrositeClient';
import { loadMiEventoState } from '@/lib/mi-evento/mi-evento-store';

export const dynamic = 'force-dynamic';

interface EventoSlugPageProps {
  readonly params: Promise<{ readonly slug: string }>;
}

export async function generateMetadata({ params }: EventoSlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  const state = await loadMiEventoState(slug);
  return {
    title: `${state.title} · Invitación, RSVP y Álbum | Productora EAR`,
    description: `Confirma tu asistencia, menú y alérgenos y comparte tus fotos en el álbum colaborativo de ${state.title}.`,
    robots: { index: false, follow: false },
  };
}

export default async function EventoSlugMicrositePage({
  params,
}: EventoSlugPageProps): Promise<React.JSX.Element> {
  const { slug } = await params;
  const state = await loadMiEventoState(slug);

  return (
    <main className="min-h-screen bg-[#080807] pt-28 pb-24 text-[#FFFBF2]">
      <div className="mx-auto max-w-[1440px] px-5 md:px-12 lg:px-16 space-y-10">
        <header className="border-b border-white/10 pb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
              Web del Evento · Invitados y Álbum QR
            </p>
            <h1 className="font-serif text-3xl text-[#FFFBF2] md:text-5xl">{state.title}</h1>
            <div className="flex flex-wrap gap-4 font-mono text-xs text-[#BDBAB3]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar size={14} className="text-[#ecb613]" /> {state.eventDate}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin size={14} className="text-[#ecb613]" /> {state.province}
              </span>
            </div>
          </div>

          <Link
            href="/mi-evento"
            className="rounded-[2px] border border-white/20 px-4 py-2 font-mono text-xs text-[#FFFBF2] hover:border-[#ecb613]"
          >
            Panel de anfitriones (/mi-evento)
          </Link>
        </header>

        <PublicEventMicrositeClient
          eventSlug={state.eventSlug}
          eventTitle={state.title}
          initialPhotos={state.albumPhotos}
        />
      </div>
    </main>
  );
}
