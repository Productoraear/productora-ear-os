'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Send, Star } from 'lucide-react';
import type { VerifiedReviewItem } from '@/lib/portal/provider-workspace-store';

interface PublicValorarClientProps {
  readonly providerSlug: string;
  readonly businessName: string;
  readonly initialReviews: ReadonlyArray<VerifiedReviewItem>;
  readonly initialAvgRating: number;
  readonly initialTotalReviews: number;
}

export function PublicValorarClient({
  providerSlug,
  businessName,
  initialReviews,
  initialAvgRating,
  initialTotalReviews,
}: PublicValorarClientProps): React.JSX.Element {
  const [reviews, setReviews] = useState<ReadonlyArray<VerifiedReviewItem>>(initialReviews);
  const [avgRating, setAvgRating] = useState(initialAvgRating);
  const [totalReviews, setTotalReviews] = useState(initialTotalReviews);

  const [clientName, setClientName] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventType, setEventType] = useState('Boda');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedOk, setSavedOk] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    setSavedOk(false);

    try {
      const res = await fetch('/api/reviews/submit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          providerSlug,
          clientName,
          eventDate,
          eventType,
          rating,
          comment,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json()) as {
        ok: boolean;
        error?: string;
        review?: VerifiedReviewItem;
        avgRating?: number;
        totalReviews?: number;
      };
      if (!res.ok || !json.ok || !json.review) {
        setErrorMsg(json.error || 'Revisa los campos e inténtalo de nuevo.');
        return;
      }
      setReviews((prev) => [json.review as VerifiedReviewItem, ...prev]);
      if (typeof json.avgRating === 'number') setAvgRating(json.avgRating);
      if (typeof json.totalReviews === 'number') setTotalReviews(json.totalReviews);
      setClientName('');
      setEventDate('');
      setComment('');
      setSavedOk(true);
    } catch {
      setErrorMsg('Tiempo de espera agotado al guardar tu valoración.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-12">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <section className="rounded-[2px] border border-white/15 bg-[#0d0d0b] p-6 md:p-8 lg:col-span-7">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#FFEEC8]">
            Valoración verificada post-evento
          </p>
          <h2 className="mt-2 font-serif text-2xl text-[#FFFBF2] md:text-3xl">
            Comparte tu experiencia con {businessName}
          </h2>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <span className="mb-2 block font-mono text-[11px] uppercase tracking-wider text-[#BDBAB3]">
                Puntuación general ({rating}/5)
              </span>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((starValue) => (
                  <button
                    key={starValue}
                    type="button"
                    aria-label={`Valorar con ${starValue} estrellas`}
                    onClick={() => setRating(starValue)}
                    className={`rounded-[2px] border p-2 transition-colors ${
                      starValue <= rating
                        ? 'border-[#FFEEC8] bg-[#FFEEC8]/15 text-[#FFEEC8]'
                        : 'border-white/15 bg-[#080807] text-[#BDBAB3]'
                    }`}
                  >
                    <Star size={18} className={starValue <= rating ? 'fill-[#FFEEC8]' : ''} />
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#BDBAB3]">
                  Tu nombre o pareja *
                </span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Ej. Laura y Javier"
                  className="w-full rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2.5 text-sm text-[#FFFBF2] placeholder:text-[#7a7872] focus:border-[#FFEEC8] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#BDBAB3]">
                  Fecha del evento *
                </span>
                <input
                  type="date"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2.5 text-sm text-[#FFFBF2] [color-scheme:dark] focus:border-[#FFEEC8] focus:outline-none"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#BDBAB3]">
                Tipo de evento *
              </span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                placeholder="Boda, aniversario, evento de empresa..."
                className="w-full rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2.5 text-sm text-[#FFFBF2] focus:border-[#FFEEC8] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#BDBAB3]">
                Tu opinión (mínimo 10 caracteres) *
              </span>
              <textarea
                required
                minLength={10}
                maxLength={1200}
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Cuéntanos puntualidad, trato, sonido o montaje el día del evento."
                className="w-full rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2.5 text-sm text-[#FFFBF2] placeholder:text-[#7a7872] focus:border-[#FFEEC8] focus:outline-none"
              />
            </label>

            {errorMsg ? (
              <p className="rounded-[2px] border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">
                {errorMsg}
              </p>
            ) : null}

            {savedOk ? (
              <div className="flex items-center gap-2 rounded-[2px] border border-[#FFEEC8]/50 bg-[#FFEEC8]/10 px-4 py-3 text-xs text-[#FFEEC8]">
                <CheckCircle2 size={16} className="shrink-0 text-[#FFEEC8]" />
                <span>Valoración publicada correctamente en el historial de {businessName}.</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-[2px] border border-[#FFEEC8] bg-[#FFEEC8] px-6 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#080807] transition-colors hover:bg-[#FFEEC8] disabled:opacity-60"
            >
              <Send size={14} />
              <span>{submitting ? 'Publicando...' : 'Enviar valoración verificada'}</span>
            </button>
          </form>
        </section>

        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-[2px] border border-white/15 bg-[#0d0d0b] p-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#BDBAB3]">
              Resumen de opiniones reales
            </p>
            {totalReviews > 0 ? (
              <div className="mt-3 flex items-baseline gap-3">
                <span className="font-serif text-4xl text-[#FFEEC8] tabular-nums">{avgRating}/5</span>
                <span className="font-mono text-xs text-[#BDBAB3]">
                  {totalReviews} {totalReviews === 1 ? 'valoración recibida' : 'valoraciones recibidas'}
                </span>
              </div>
            ) : (
              <p className="mt-3 text-sm text-[#BDBAB3]">
                Aún no hay reseñas registradas para este proveedor. Sé el primero en valorar su servicio.
              </p>
            )}
            <Link
              href={`/proveedores/${encodeURIComponent(providerSlug)}`}
              className="mt-5 inline-block font-mono text-xs uppercase tracking-wider text-[#FFEEC8] underline underline-offset-4 hover:text-[#FFEEC8]"
            >
              Volver a la ficha del proveedor
            </Link>
          </div>

          <div className="space-y-3">
            {reviews.map((rev) => (
              <article
                key={rev.id}
                className="rounded-[2px] border border-white/10 bg-[#0d0d0b] p-4 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <strong className="text-[#FFFBF2]">{rev.clientName}</strong>
                  <span className="font-mono text-[#FFEEC8]">{rev.rating}/5 ★</span>
                </div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#BDBAB3]">
                  {rev.eventType} · {rev.eventDate}
                </p>
                <p className="text-xs leading-relaxed text-[#BDBAB3]">{rev.comment}</p>
                {rev.replyText ? (
                  <p className="border-l-2 border-[#FFEEC8]/60 pl-3 text-xs text-[#FFEEC8]">
                    Respuesta del proveedor: {rev.replyText}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
