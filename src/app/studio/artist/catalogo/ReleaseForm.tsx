'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2, X } from 'lucide-react';

import { isValidCatalogCode, isValidIsrc } from '@/lib/career/identifiers';

/**
 * Formulario de creación de Release (W53_T17).
 * - Validación del lado cliente con los MISMOS validadores del SSOT
 *   (identifiers.ts): el servidor revalida SIEMPRE (defensa en profundidad).
 * - POST real a /api/career/releases (CRUD durable vía Prisma).
 * - Tras éxito, `router.refresh()` re-renderiza la lista server-side.
 */

interface TrackDraft {
  readonly key: number;
  title: string;
  isrc: string;
  iswc: string;
  trackNumber: number;
  durationSec: number;
}

const RELEASE_TYPES = ['SINGLE', 'EP', 'ALBUM', 'MIXTAPE', 'LIVE', 'COMPILATION'] as const;

export default function ReleaseForm({ artistId }: { artistId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [upc, setUpc] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [tracks, setTracks] = useState<TrackDraft[]>([
    { key: 0, title: '', isrc: '', iswc: '', trackNumber: 1, durationSec: 0 },
  ]);
  const [nextKey, setNextKey] = useState(1);

  function updateTrack(key: number, patch: Partial<TrackDraft>): void {
    setTracks((current) => current.map((track) => (track.key === key ? { ...track, ...patch } : track)));
  }

  function addTrack(): void {
    setTracks((current) => [
      ...current,
      { key: nextKey, title: '', isrc: '', iswc: '', trackNumber: current.length + 1, durationSec: 0 },
    ]);
    setNextKey((key) => key + 1);
  }

  function removeTrack(key: number): void {
    setTracks((current) => current.filter((track) => track.key !== key));
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);

    // Validación local previa (los mismos validadores que el servidor).
    if (upc.trim() !== '' && !isValidCatalogCode(upc)) {
      setError('El UPC/EAN no supera el dígito de control (12 o 13 dígitos).');
      return;
    }
    const badIsrc = tracks.find((track) => track.isrc.trim() !== '' && !isValidIsrc(track.isrc));
    if (badIsrc !== undefined) {
      setError(`El ISRC de "${badIsrc.title || 'un track'}" no cumple CC-XXX-YY-NNNNN.`);
      return;
    }

    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get('title') ?? '').trim();
    if (title === '') {
      setError('El título del release es obligatorio.');
      return;
    }

    setBusy(true);
    try {
      const response = await fetch('/api/career/releases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          artistId,
          title,
          type: String(data.get('type') ?? 'SINGLE'),
          upc: upc.trim() === '' ? null : upc.trim(),
          releaseDate: String(data.get('releaseDate') ?? '') || null,
          coverUrl: coverUrl.trim() === '' ? null : coverUrl.trim(),
          label: String(data.get('label') ?? '') || null,
          tracks: tracks
            .filter((track) => track.title.trim() !== '')
            .map((track) => ({
              title: track.title.trim(),
              isrc: track.isrc.trim() === '' ? null : track.isrc.trim().toUpperCase(),
              iswc: track.iswc.trim() === '' ? null : track.iswc.trim().toUpperCase(),
              trackNumber: track.trackNumber || 1,
              durationSec: Number.isFinite(track.durationSec) ? track.durationSec : 0,
            })),
        }),
      });
      const payload = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || payload.ok !== true) {
        setError(payload.error ?? 'El servidor rechazó el release.');
        return;
      }
      form.reset();
      setUpc('');
      setCoverUrl('');
      setTracks([{ key: 0, title: '', isrc: '', iswc: '', trackNumber: 1, durationSec: 0 }]);
      router.refresh();
    } catch {
      setError('No se pudo contactar con la API de releases.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-3xl border border-white/5 bg-white/[0.02] p-5">
      <h2 className="text-xs font-black uppercase tracking-wider text-white/50">
        Nuevo release
      </h2>
      <form onSubmit={(event) => void submit(event)} className="mt-4 space-y-4">
        {error !== null && (
          <p className="rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-[10px] leading-relaxed text-red-300">
            {error}
          </p>
        )}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <label className="block">
            <span className="text-[9px] font-black uppercase tracking-widest text-white/40">
              Título *
            </span>
            <input
              name="title"
              required
              maxLength={200}
              className="mt-1 w-full rounded-xl border border-white/10 bg-[#030305] px-3 py-2 text-xs text-white outline-none focus:border-[#ecb613]"
            />
          </label>
          <label className="block">
            <span className="text-[9px] font-black uppercase tracking-widest text-white/40">Tipo</span>
            <select
              name="type"
              defaultValue="SINGLE"
              className="mt-1 w-full rounded-xl border border-white/10 bg-[#030305] px-3 py-2 text-xs text-white outline-none focus:border-[#ecb613]"
            >
              {RELEASE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[9px] font-black uppercase tracking-widest text-white/40">
              UPC / EAN-13 (con dígito de control)
            </span>
            <input
              value={upc}
              onChange={(event) => setUpc(event.target.value)}
              placeholder="ej. 0060251729314"
              maxLength={18}
              className="mt-1 w-full rounded-xl border border-white/10 bg-[#030305] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#ecb613]"
            />
          </label>
          <label className="block">
            <span className="text-[9px] font-black uppercase tracking-widest text-white/40">
              Sello / label
            </span>
            <input
              name="label"
              maxLength={120}
              className="mt-1 w-full rounded-xl border border-white/10 bg-[#030305] px-3 py-2 text-xs text-white outline-none focus:border-[#ecb613]"
            />
          </label>
          <label className="block">
            <span className="text-[9px] font-black uppercase tracking-widest text-white/40">
              Fecha de lanzamiento
            </span>
            <input
              name="releaseDate"
              type="date"
              className="mt-1 w-full rounded-xl border border-white/10 bg-[#030305] px-3 py-2 text-xs text-white outline-none focus:border-[#ecb613]"
            />
          </label>
          <label className="block">
            <span className="text-[9px] font-black uppercase tracking-widest text-white/40">
              Portada (URL)
            </span>
            <input
              value={coverUrl}
              onChange={(event) => setCoverUrl(event.target.value)}
              placeholder="https://…"
              maxLength={500}
              className="mt-1 w-full rounded-xl border border-white/10 bg-[#030305] px-3 py-2 text-xs text-white outline-none focus:border-[#ecb613]"
            />
          </label>
        </div>

        {/* Editor de tracks con validación ISRC local (mismo SSOT que el server). */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[9px] font-black uppercase tracking-widest text-white/40">
              Tracks
            </span>
            <button
              type="button"
              onClick={addTrack}
              className="flex items-center gap-1.5 rounded-lg border border-[#ecb613]/30 bg-[#ecb613]/10 px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#ecb613] transition-colors hover:bg-[#ecb613]/20"
            >
              <Plus size={11} aria-hidden="true" />
              <span>Añadir track</span>
            </button>
          </div>
          {tracks.map((track, index) => (
            <TrackRow
              key={track.key}
              index={index}
              track={track}
              onChange={updateTrack}
              onRemove={removeTrack}
            />
          ))}
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-xl bg-[#ecb613] px-4 py-3 text-[11px] font-black uppercase tracking-wider text-black transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {busy ? 'Creando…' : 'Crear release'}
        </button>
      </form>
    </section>
  );
}

interface TrackRowProps {
  readonly index: number;
  readonly track: TrackDraft;
  readonly onChange: (key: number, patch: Partial<TrackDraft>) => void;
  readonly onRemove: (key: number) => void;
}

function TrackRow({ index, track, onChange, onRemove }: TrackRowProps) {
  const isrcInvalid = track.isrc.trim() !== '' && !isValidIsrc(track.isrc);
  return (
    <div className="rounded-2xl border border-white/5 bg-white/[0.01] p-3">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[9px] uppercase tracking-widest text-white/30">
          Track {index + 1} · #{track.trackNumber}
        </span>
        <button
          type="button"
          onClick={() => onRemove(track.key)}
          aria-label={`Eliminar track ${index + 1}`}
          className="rounded-lg p-1.5 text-white/30 transition-colors hover:bg-red-500/10 hover:text-red-400"
        >
          <X size={13} aria-hidden="true" />
        </button>
      </div>
      <div className="mt-2 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        <label className="block xl:col-span-2">
          <span className="text-[8px] font-black uppercase tracking-widest text-white/35">Título</span>
          <input
            value={track.title}
            onChange={(event) => onChange(track.key, { title: event.target.value })}
            maxLength={200}
            className="mt-0.5 w-full rounded-lg border border-white/10 bg-[#030305] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#ecb613]"
          />
        </label>
        <label className="block">
          <span className="text-[8px] font-black uppercase tracking-widest text-white/35">ISRC</span>
          <input
            value={track.isrc}
            onChange={(event) => onChange(track.key, { isrc: event.target.value })}
            placeholder="ESXXXYYNNNNN"
            maxLength={12}
            className={`mt-0.5 w-full rounded-lg border bg-[#030305] px-2.5 py-1.5 font-mono text-[11px] text-white outline-none focus:border-[#ecb613] ${
              isrcInvalid ? 'border-red-500/40' : 'border-white/10'
            }`}
          />
        </label>
        <label className="block">
          <span className="text-[8px] font-black uppercase tracking-widest text-white/35">ISWC</span>
          <input
            value={track.iswc}
            onChange={(event) => onChange(track.key, { iswc: event.target.value })}
            maxLength={32}
            className="mt-0.5 w-full rounded-lg border border-white/10 bg-[#030305] px-2.5 py-1.5 font-mono text-[11px] text-white outline-none focus:border-[#ecb613]"
          />
        </label>
        <label className="block">
          <span className="text-[8px] font-black uppercase tracking-widest text-white/35">
            Duración (s)
          </span>
          <input
            value={track.durationSec === 0 ? '' : String(track.durationSec)}
            onChange={(event) =>
              onChange(track.key, { durationSec: Number.isFinite(Number(event.target.value)) ? Number(event.target.value) : 0 })
            }
            type="number"
            min={0}
            className="mt-0.5 w-full rounded-lg border border-white/10 bg-[#030305] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#ecb613]"
          />
        </label>
      </div>
      {isrcInvalid && (
        <p className="mt-1.5 text-[9px] text-red-400">
          ISRC no cumple CC-XXX-YY-NNNNN (12 caracteres: 2 letras, 3 alfanuméricos, 7 dígitos).
        </p>
      )}
    </div>
  );
}

/** Botón de borrado de un release (DELETE real a /api/career/releases). */
export function ReleaseDeleteButton({ releaseId }: { releaseId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove(): Promise<void> {
    if (!window.confirm('¿Eliminar este release y sus tracks? Esta acción no se puede deshacer.')) {
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/career/releases?id=${encodeURIComponent(releaseId)}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        window.alert('El servidor no pudo eliminar el release.');
      }
      router.refresh();
    } catch {
      window.alert('No se pudo contactar con la API de releases.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void remove()}
      aria-label={`Eliminar release ${releaseId}`}
      className="rounded-lg p-2 text-white/25 transition-colors hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
    >
      <Trash2 size={14} aria-hidden="true" />
    </button>
  );
}