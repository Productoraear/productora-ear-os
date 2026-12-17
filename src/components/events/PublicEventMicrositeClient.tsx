'use client';

import React, { useState } from 'react';
import { Bus, Camera, CheckCircle2, Send, Upload } from 'lucide-react';
import type { AlbumPhotoEntry, RsvpMenuChoice } from '@/lib/mi-evento/mi-evento-store';
import { DIETARY_INFO, DIETARY_TAGS, type DietaryTag } from '@/lib/seating/seating-plan';

interface PublicEventMicrositeClientProps {
  readonly eventSlug: string;
  readonly eventTitle: string;
  readonly initialPhotos: ReadonlyArray<AlbumPhotoEntry>;
}

export function PublicEventMicrositeClient({
  eventSlug,
  eventTitle,
  initialPhotos,
}: PublicEventMicrositeClientProps): React.JSX.Element {
  const [fullName, setFullName] = useState('');
  const [rsvpStatus, setRsvpStatus] = useState<'CONFIRMADO' | 'DECLINADO'>('CONFIRMADO');
  const [menuChoice, setMenuChoice] = useState<RsvpMenuChoice>('Carne');
  const [allergens, setAllergens] = useState<DietaryTag[]>([]);
  const [needsBus, setNeedsBus] = useState(false);
  const [rsvpNotice, setRsvpNotice] = useState<string | null>(null);
  const [submittingRsvp, setSubmittingRsvp] = useState(false);

  const [photos, setPhotos] = useState<ReadonlyArray<AlbumPhotoEntry>>(initialPhotos);
  const [uploaderName, setUploaderName] = useState('');
  const [caption, setCaption] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [albumNotice, setAlbumNotice] = useState<string | null>(null);

  async function handleRsvpSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (submittingRsvp) return;
    setSubmittingRsvp(true);
    setRsvpNotice(null);
    try {
      const res = await fetch('/api/mi-evento/rsvp', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          eventSlug,
          fullName,
          rsvpStatus,
          menuChoice,
          allergens,
          needsBus,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setRsvpNotice(json.error || 'No se pudo enviar tu confirmación.');
        return;
      }
      setFullName('');
      setAllergens([]);
      setRsvpNotice(`Confirmación registrada para ${eventTitle}. ¡Nos vemos allí!`);
    } catch {
      setRsvpNotice('Error de red registrando RSVP.');
    } finally {
      setSubmittingRsvp(false);
    }
  }

  async function handlePhotoUpload(file: File | undefined): Promise<void> {
    if (!file || uploadingPhoto) return;
    setUploadingPhoto(true);
    setAlbumNotice(null);
    try {
      const fd = new FormData();
      fd.append('eventSlug', eventSlug);
      fd.append('uploaderName', uploaderName.trim() || 'Invitado');
      fd.append('caption', caption.trim());
      fd.append('file', file);
      const res = await fetch('/api/mi-evento/album', {
        method: 'POST',
        body: fd,
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json()) as { ok: boolean; photo?: AlbumPhotoEntry; error?: string };
      if (!res.ok || !json.ok || !json.photo) {
        setAlbumNotice(json.error || 'No se pudo subir la foto.');
        return;
      }
      setPhotos((prev) => [json.photo as AlbumPhotoEntry, ...prev]);
      setCaption('');
      setAlbumNotice('Foto añadida al álbum colaborativo.');
    } catch {
      setAlbumNotice('Error subiendo fotografía.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <section id="rsvp" className="lg:col-span-6 rounded-[2px] border border-white/15 bg-[#0d0d0b] p-6 md:p-8 space-y-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
          Confirmación de asistencia (RSVP)
        </p>
        <h2 className="font-serif text-2xl text-[#FFFBF2] md:text-3xl">
          Confirma tu plaza, menú y alergias
        </h2>

        <form onSubmit={handleRsvpSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="font-mono text-[11px] uppercase text-[#BDBAB3]">Nombre completo *</span>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nombre y apellidos"
              className="w-full rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2.5 text-sm text-[#FFFBF2]"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="font-mono text-[11px] uppercase text-[#BDBAB3]">Asistencia</span>
              <select
                value={rsvpStatus}
                onChange={(e) => setRsvpStatus(e.target.value as 'CONFIRMADO' | 'DECLINADO')}
                className="w-full rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2.5 text-xs text-[#FFFBF2] [color-scheme:dark]"
              >
                <option value="CONFIRMADO">Asistiré</option>
                <option value="DECLINADO">No podré asistir</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="font-mono text-[11px] uppercase text-[#BDBAB3]">Menú principal</span>
              <select
                value={menuChoice}
                onChange={(e) => setMenuChoice(e.target.value as RsvpMenuChoice)}
                className="w-full rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2.5 text-xs text-[#FFFBF2] [color-scheme:dark]"
              >
                <option value="Carne">Carne</option>
                <option value="Pescado">Pescado</option>
                <option value="Vegano">Vegano</option>
                <option value="Infantil">Infantil</option>
              </select>
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="font-mono text-[11px] uppercase text-[#BDBAB3]">9 Alérgenos oficiales</span>
            <div className="flex flex-wrap gap-1.5">
              {DIETARY_TAGS.map((tag) => {
                const active = allergens.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setAllergens((prev) =>
                        active ? prev.filter((x) => x !== tag) : [...prev, tag],
                      )
                    }
                    className={`rounded-[2px] border px-2.5 py-1 font-mono text-[10px] ${
                      active
                        ? 'border-[#ecb613] bg-[#ecb613]/20 text-[#FFEEC8]'
                        : 'border-white/15 bg-[#080807] text-[#BDBAB3]'
                    }`}
                  >
                    {DIETARY_INFO[tag].label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#BDBAB3]">
            <input
              type="checkbox"
              checked={needsBus}
              onChange={(e) => setNeedsBus(e.target.checked)}
              className="accent-[#ecb613]"
            />
            <Bus size={14} className="text-[#ecb613]" /> Reservar plaza en el autobús del evento
          </label>

          {rsvpNotice ? (
            <p className="flex items-center gap-2 rounded-[2px] border border-[#ecb613]/50 bg-[#ecb613]/10 px-3 py-2 text-xs text-[#FFEEC8]">
              <CheckCircle2 size={14} className="text-[#ecb613]" /> {rsvpNotice}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submittingRsvp}
            className="inline-flex items-center gap-2 rounded-[2px] bg-[#ecb613] px-5 py-3 font-mono text-xs font-bold uppercase text-[#080807]"
          >
            <Send size={13} /> {submittingRsvp ? 'Enviando...' : 'Confirmar asistencia'}
          </button>
        </form>
      </section>

      <section id="album" className="lg:col-span-6 rounded-[2px] border border-white/15 bg-[#0d0d0b] p-6 md:p-8 space-y-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#ecb613]">
          Álbum Colaborativo QR en WebP
        </p>
        <h2 className="font-serif text-2xl text-[#FFFBF2] md:text-3xl flex items-center gap-2">
          <Camera size={22} className="text-[#ecb613]" /> Sube tus fotos del evento
        </h2>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={uploaderName}
              onChange={(e) => setUploaderName(e.target.value)}
              placeholder="Tu nombre"
              className="rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2 text-xs text-[#FFFBF2]"
            />
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Momento (ej. Cóctel o baile)"
              className="rounded-[2px] border border-white/15 bg-[#080807] px-3 py-2 text-xs text-[#FFFBF2]"
            />
          </div>
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-[2px] border border-dashed border-white/25 bg-[#080807] p-5 text-center hover:border-[#ecb613]">
            <Upload size={20} className="text-[#ecb613] mb-1.5" />
            <span className="text-xs text-[#FFFBF2]">
              {uploadingPhoto ? 'Subiendo foto...' : 'Seleccionar fotografía (WebP / JPEG / PNG)'}
            </span>
            <input
              type="file"
              accept="image/webp,image/jpeg,image/png"
              onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
              className="sr-only"
            />
          </label>
          {albumNotice ? (
            <p className="font-mono text-xs text-[#FFEEC8]">{albumNotice}</p>
          ) : null}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {photos.map((ph) => (
            <figure
              key={ph.id}
              className="overflow-hidden rounded-[2px] border border-white/10 bg-[#080807]"
            >
              <div className="aspect-[3/4] overflow-hidden">
                <img src={ph.url} alt={ph.caption || ph.uploaderName} className="h-full w-full object-cover" />
              </div>
              <figcaption className="p-2 font-mono text-[10px] text-[#BDBAB3]">
                {ph.uploaderName}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
    </div>
  );
}
