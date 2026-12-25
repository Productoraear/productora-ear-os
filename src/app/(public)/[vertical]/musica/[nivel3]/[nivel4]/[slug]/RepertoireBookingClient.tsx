'use client';

import React, { useState } from 'react';
import { Phone, Lock, Music2, Loader2, AlertCircle } from 'lucide-react';
import MariachiRepertoireSelector from '@/components/mariachi/MariachiRepertoireSelector';
import { MARIACHI_REPERTOIRE_MASTER } from '@/lib/mariachi/mariachiDispatchCore';
import type { ArtistOccasion } from '@/lib/artists/artist-occasions';

interface Props {
  readonly provinceName: string;
  readonly artistName: string;
  readonly depositEur: number;
  readonly totalEstimadoEur: number;
  readonly centralita: string;
  readonly centralitaClean: string;
  readonly ocasion: ArtistOccasion;
}

/**
 * Bloque interactivo de reserva del perfil polimórfico multi-ocasión de artista:
 * selector de repertorio (35 temas canónicos), fianza Stripe (reserva segura) y
 * canalización Contact-Gate a la Centralita Oficial (+34 693 693 048).
 *
 * Sutura §3 (Directiva CEO): al pulsar «Bloquear Fecha (100 €)» se envían las
 * canciones seleccionadas a la sesión de Stripe Checkout (metadata.selectedSongs),
 * de modo que el comprobante de pago contenga el repertorio exacto solicitado.
 * Componente cliente aislado: la página permanece como Server Component ISR.
 */
export default function RepertoireBookingClient({
  provinceName,
  artistName,
  depositEur,
  totalEstimadoEur,
  centralita,
  centralitaClean,
  ocasion,
}: Props) {
  const [selectedSongIds, setSelectedSongIds] = useState<string[]>([]);
  const [isLocking, setIsLocking] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);

  const toggleSong = (songId: string): void => {
    setSelectedSongIds((prev) =>
      prev.includes(songId) ? prev.filter((id) => id !== songId) : [...prev, songId],
    );
  };

  /** Títulos canónicos de las canciones seleccionadas (metadata Stripe). */
  const selectedSongTitles: string[] = selectedSongIds
    .map((id) => MARIACHI_REPERTOIRE_MASTER.find((song) => song.id === id)?.title)
    .filter((title): title is string => typeof title === 'string');

  const handleLockDate = async (): Promise<void> => {
    setIsLocking(true);
    setLockError(null);
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const res = await fetch('/api/reservar/artist-deposit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          artistId: 'edwin-agudelo',
          artistName,
          formato: 'Solista / Mariachi de Gala',
          distanciaKm: 0,
          municipio: provinceName,
          totalEstimado: Math.round(totalEstimadoEur),
          selectedSongs: selectedSongTitles,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = (await res.json()) as { url?: string };
        if (data.url) {
          window.location.href = data.url;
          return;
        }
      }
      setLockError('No se pudo abrir la pasarela de bloqueo ahora. Contacta con la Centralita Oficial.');
    } catch {
      setLockError('No se pudo abrir la pasarela de bloqueo ahora. Contacta con la Centralita Oficial.');
    } finally {
      setIsLocking(false);
    }
  };

  const waText = encodeURIComponent(
    `Hola Productora EAR, quiero contratar a ${artistName} para ${ocasion === 'bodas' ? 'una boda' : `un evento de ${ocasion.replace(/-/g, ' ')}`} en ${provinceName}. ` +
      (selectedSongIds.length > 0
        ? `He seleccionado ${selectedSongIds.length} temas del repertorio canónico (${selectedSongTitles.join(', ')}). `
        : 'Quiero que me asesoren sobre el repertorio. ') +
      `¿Me confirmáis disponibilidad y fianza de ${depositEur} €?`,
  );

  return (
    <section className="space-y-6">
      <div className="flex items-center gap-2 text-[#FFEEC8]">
        <Music2 size={16} aria-hidden="true" />
        <span className="text-xs font-mono uppercase tracking-[0.3em] font-bold">
          Repertorio Canónico Interactivo
        </span>
      </div>

      <MariachiRepertoireSelector
        selectedSongIds={selectedSongIds}
        maxSelectable={35}
        onToggleSong={toggleSong}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
        <button
          type="button"
          onClick={handleLockDate}
          disabled={isLocking}
          className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-[#FFEEC8] hover:bg-[#FFEEC8]/90 disabled:opacity-60 disabled:cursor-wait text-black font-mono text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-xl shadow-amber-500/20 hover:scale-[1.02] active:scale-95"
        >
          {isLocking ? (
            <Loader2 size={15} className="animate-spin" aria-hidden="true" />
          ) : (
            <Lock size={15} aria-hidden="true" />
          )}
          Bloquear Fecha · Fianza Stripe {depositEur} € (100 % deducible)
        </button>

        <a
          href={`https://wa.me/${centralitaClean}?text=${waText}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-white/5 hover:bg-white/10 border border-white/10 text-white font-mono text-xs font-bold uppercase tracking-wider rounded-xl transition-all hover:border-[#FFEEC8]/40"
        >
          <Phone size={15} className="text-[#FFEEC8]" aria-hidden="true" />
          WhatsApp Centralita Oficial ({centralita})
        </a>
      </div>

      {lockError ? (
        <p className="flex items-center gap-2 text-[11px] font-mono text-rose-400" role="alert">
          <AlertCircle size={13} aria-hidden="true" /> {lockError}
        </p>
      ) : null}

      <p className="text-[11px] text-white/40 font-light leading-relaxed">
        Contact-Gate activo: toda coordinación y bloqueo de fecha se canaliza por la Centralita
        Oficial ({centralita}, 24/7). No se exponen teléfonos privados. La fianza de {depositEur} €
        se abona en Stripe (reserva segura) con sellado criptográfico verificación digital y es 100 % deducible de la
        liquidación final. Las canciones seleccionadas ({selectedSongTitles.length}) quedan selladas
        en el comprobante de pago (metadata.selectedSongs).
      </p>
    </section>
  );
}

