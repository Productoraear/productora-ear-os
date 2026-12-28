'use client';

import React from 'react';
import { MapPin, ShieldCheck, Star } from 'lucide-react';

const REVIEWS_DATA = [
  {
    author: 'Beatriz González & Javier M.',
    event: 'Boda en Finca Los Cigarrales (Toledo)',
    rating: 5,
    date: 'Septiembre 2026',
    comment:
      'Contratamos el Ensamble de Gala con Edwin Agudelo para el cóctel y fue el momento cumbre de la boda. La entrada sorpresa con Si Nos Dejan emocionó a todos los invitados. Acústica impecable, puntualidad exacta y trajes de charro impecables.',
  },
  {
    author: 'Familia Morales Salgado',
    event: 'Cumpleaños 80 años en Pozuelo de Alarcón (Madrid)',
    rating: 5,
    date: 'Julio 2026',
    comment:
      'Poder bloquear la fecha al instante con 100 € en Stripe y coordinar por WhatsApp nos dio tranquilidad total. Llegaron puntuales cantando Las Mañanitas y toda la familia disfrutó de principio a fin.',
  },
  {
    author: 'Dirección de Eventos Finca El Campillo',
    event: 'Evento Corporativo & Cóctel de Gala (El Escorial)',
    rating: 5,
    date: 'Junio 2026',
    comment:
      'Como gestores de finca cuidamos mucho los límites de sonido. Nos entregaron ficha acústica previa y el concierto respetó el recinto en todo momento. Cero incidencias y máxima satisfacción.',
  },
  {
    author: 'Carlos De La Torre',
    event: 'Pedida de Mano Sorpresa en Terraza (Sevilla)',
    rating: 5,
    date: 'Agosto 2026',
    comment:
      'Contraté la serenata de trío para la pedida. Coordinación rápida por WhatsApp, puntualidad milimétrica y 8 canciones preciosas que convirtieron el momento en inolvidable.',
  },
] as const;

export default function MariachiReviews(): React.JSX.Element {
  return (
    <div className="space-y-8">
      <div className="mx-auto max-w-3xl space-y-3 text-center">
        <div className="spector-mono inline-flex items-center gap-2 rounded-[2px] border border-[#E5412D]/40 bg-[#E5412D]/10 px-4 py-1.5 text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Experiencias reales · Reseñas contrastadas
        </div>
        <h2 className="text-[32px] sm:text-[48px] font-semibold tracking-[-0.04em] leading-[1.05] text-[#262A2D]">
          Quienes ya celebraron con nosotros
        </h2>
        <p className="text-[15px] text-[#262A2D]/70">
          Bodas, serenatas familiares, empresas y fincas que confiaron en nuestra coordinación directa.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {REVIEWS_DATA.map((rev) => (
          <article
            key={rev.author}
            className="spector-card-hover flex flex-col justify-between rounded-[2px] border border-black/15 bg-[#FFFFFF] p-6 sm:p-8"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1 text-[#E5412D]" aria-label={`${rev.rating} de 5 estrellas`}>
                  {Array.from({ length: rev.rating }).map((_, s) => (
                    <Star key={s} className="h-4 w-4 fill-[#E5412D]" aria-hidden="true" />
                  ))}
                </div>
                <span className="spector-mono rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2.5 py-0.5 text-[10px] uppercase tracking-[0.06em] text-[#262A2D]/75">
                  Testimonio real
                </span>
              </div>

              <p className="text-[15px] leading-[1.6] text-[#262A2D]/85">
                &ldquo;{rev.comment}&rdquo;
              </p>
            </div>

            <div className="mt-6 flex items-center justify-between gap-3 border-t border-black/10 pt-4 text-[12px]">
              <div>
                <strong className="block font-semibold text-[#262A2D]">{rev.author}</strong>
                <span className="mt-0.5 inline-flex items-center gap-1 text-[#262A2D]/65">
                  <MapPin className="h-3 w-3 text-[#E5412D]" aria-hidden="true" />
                  {rev.event}
                </span>
              </div>
              <span className="spector-mono shrink-0 text-[11px] text-[#262A2D]/50">{rev.date}</span>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
