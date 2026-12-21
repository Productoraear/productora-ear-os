'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  Film,
  FolderDown,
  Image as ImageIcon,
  Layers,
  Loader2,
  Save,
  AlertTriangle,
} from 'lucide-react';
import {
  type ArtistShowcaseConfig,
  type FocalPointSchema,
  type ShowcaseSlot,
  type ShowcaseVideo,
} from '@/lib/schemas/artist-showcase-config';
import type { z } from 'zod';

type FocalPoint = z.infer<typeof FocalPointSchema>;
type StudioTab = 'slots' | 'chapters' | 'videos' | 'epk';

interface ArtistMultimediaStudioProps {
  initialConfig: ArtistShowcaseConfig;
}

export function ArtistMultimediaStudio({
  initialConfig,
}: ArtistMultimediaStudioProps): React.JSX.Element {
  const [config, setConfig] = useState<ArtistShowcaseConfig>(initialConfig);
  const [activeTab, setActiveTab] = useState<StudioTab>('slots');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [newYoutubeId, setNewYoutubeId] = useState('');
  const [newVideoTitle, setNewVideoTitle] = useState('');

  const slotEntries = Object.entries(config.slots).sort(
    ([, a], [, b]) => a.order - b.order
  );

  const updateSlot = (key: string, patch: Partial<ShowcaseSlot>) => {
    setConfig((prev) => ({
      ...prev,
      slots: {
        ...prev.slots,
        [key]: {
          ...prev.slots[key],
          ...patch,
        },
      },
    }));
  };

  const moveSlot = (key: string, direction: -1 | 1) => {
    const idx = slotEntries.findIndex(([k]) => k === key);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= slotEntries.length) return;

    const reordered = [...slotEntries];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);

    const updatedSlots: Record<string, ShowcaseSlot> = {};
    reordered.forEach(([k, slot], order) => {
      updatedSlots[k] = { ...slot, order };
    });

    setConfig((prev) => ({ ...prev, slots: updatedSlots }));
  };

  const addVideo = () => {
    const cleanId = newYoutubeId.trim();
    const cleanTitle = newVideoTitle.trim();
    if (!/^[A-Za-z0-9_-]{11}$/.test(cleanId) || cleanTitle.length === 0) {
      setSaveError('Introduce un ID de YouTube válido de 11 caracteres y un título.');
      return;
    }
    setSaveError(null);
    const nextVideo: ShowcaseVideo = {
      youtubeId: cleanId,
      title: cleanTitle,
      enabled: true,
      order: config.videos.length,
    };
    setConfig((prev) => ({
      ...prev,
      videos: [...prev.videos, nextVideo],
    }));
    setNewYoutubeId('');
    setNewVideoTitle('');
  };

  const moveVideo = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= config.videos.length) return;
    const next = [...config.videos];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setConfig((prev) => ({
      ...prev,
      videos: next.map((v, i) => ({ ...v, order: i })),
    }));
  };

  const handlePublish = async () => {
    setSaving(true);
    setSaveMessage(null);
    setSaveError(null);

    try {
      const response = await fetch('/api/admin/artists', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
        signal: AbortSignal.timeout(8000),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        errorCode?: string;
        traceId?: string;
      };

      if (!response.ok || !payload.ok) {
        setSaveError(
          payload.error ??
            `No se pudo publicar (${payload.errorCode ?? response.status})`
        );
        return;
      }

      setSaveMessage(
        `Cambios publicados en producción${payload.traceId ? ` · ref ${payload.traceId.slice(0, 8)}` : ''}.`
      );
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Error de conexión al publicar.'
      );
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: StudioTab; label: string; icon: React.ReactNode }[] = [
    { id: 'slots', label: 'Slots y Galería', icon: <ImageIcon className="h-4 w-4" /> },
    { id: 'chapters', label: 'Capítulos y Flotantes', icon: <Layers className="h-4 w-4" /> },
    { id: 'videos', label: 'Directos YouTube', icon: <Film className="h-4 w-4" /> },
    { id: 'epk', label: 'EPK y CTAs', icon: <FolderDown className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-6 text-[#F4F1EA]">
      {/* CABECERA DE CONSOLA */}
      <header className="flex flex-col gap-4 rounded-2xl border border-[#FFEEC8]/30 bg-[#07070B] p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#FFEEC8]">
            Centro Gravitacional · Control Multimedia CEO
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold sm:text-3xl">
            Estudio Editorial · {config.slug}
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Gobierna fotografías, visor, capítulos y vídeos en tiempo real. Las tarifas oficiales permanecen protegidas fuera de esta consola.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/artistas/${config.slug}`}
            target="_blank"
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-[#F4F1EA] transition-colors hover:border-[#FFEEC8]/50 hover:text-[#FFEEC8]"
          >
            Ver ficha en vivo
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            disabled={saving}
            onClick={handlePublish}
            className="inline-flex items-center gap-2 rounded-xl bg-[#FFEEC8] px-5 py-2.5 text-xs font-bold text-[#080807] transition-colors hover:bg-[#f5c83b] disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Publicar cambios
          </button>
        </div>
      </header>

      {/* FEEDBACK DE ESTADO */}
      {saveMessage ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{saveMessage}</span>
        </div>
      ) : null}

      {saveError ? (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{saveError}</span>
        </div>
      ) : null}

      {/* NAVEGACIÓN DE 4 PESTAÑAS */}
      <nav aria-label="Secciones de edición multimedia" className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors ${
                active
                  ? 'border-[#FFEEC8] bg-[#FFEEC8]/15 text-[#FFEEC8]'
                  : 'border-white/10 bg-[#0A0A0F] text-zinc-400 hover:border-white/25 hover:text-[#F4F1EA]'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* PESTAÑA 1: SLOTS Y GALERÍA */}
      {activeTab === 'slots' ? (
        <div className="grid gap-4 md:grid-cols-2">
          {slotEntries.map(([key, slot], index) => (
            <article
              key={key}
              className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#0A0A0F] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[#FFEEC8]">
                  {key}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Subir ${key}`}
                    disabled={index === 0}
                    onClick={() => moveSlot(key, -1)}
                    className="rounded-lg border border-white/10 p-1.5 text-zinc-300 hover:border-[#FFEEC8]/50 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Bajar ${key}`}
                    disabled={index === slotEntries.length - 1}
                    onClick={() => moveSlot(key, 1)}
                    className="rounded-lg border border-white/10 p-1.5 text-zinc-300 hover:border-[#FFEEC8]/50 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <label className="ml-2 inline-flex items-center gap-1.5 text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      checked={slot.visible}
                      onChange={(e) => updateSlot(key, { visible: e.target.checked })}
                      className="accent-[#FFEEC8]"
                    />
                    Visible
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-[96px_1fr] gap-3">
                <img
                  src={slot.url}
                  alt={slot.alt}
                  className="h-24 w-24 rounded-xl border border-white/10 object-cover"
                />
                <div className="space-y-2 text-xs">
                  <input
                    type="text"
                    value={slot.alt}
                    maxLength={240}
                    onChange={(e) => updateSlot(key, { alt: e.target.value })}
                    placeholder="Texto alternativo SEO"
                    className="w-full rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-[#F4F1EA]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={slot.focalPoint}
                      onChange={(e) =>
                        updateSlot(key, {
                          focalPoint: e.target.value as FocalPoint,
                        })
                      }
                      className="rounded-lg border border-white/10 bg-black/50 px-2 py-1.5 text-[#F4F1EA]"
                    >
                      <option value="center">Encuadre: Centro</option>
                      <option value="top">Encuadre: Superior</option>
                      <option value="bottom">Encuadre: Inferior</option>
                    </select>
                    <input
                      type="text"
                      value={slot.afLockLabel}
                      maxLength={48}
                      onChange={(e) =>
                        updateSlot(key, { afLockLabel: e.target.value })
                      }
                      placeholder="Etiqueta visor"
                      className="rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 font-mono text-[#FFEEC8]"
                    />
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : null}

      {/* PESTAÑA 2: CAPÍTULOS Y FLOTANTES */}
      {activeTab === 'chapters' ? (
        <div className="space-y-6">
          <div className="grid gap-4">
            {config.chapters.map((chapter, idx) => (
              <article
                key={chapter.id}
                className="space-y-3 rounded-2xl border border-white/10 bg-[#0A0A0F] p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-[#FFEEC8]">
                    CAPÍTULO {chapter.id}
                  </span>
                  <label className="inline-flex items-center gap-2 text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      checked={chapter.visible}
                      onChange={(e) => {
                        const next = [...config.chapters];
                        next[idx] = { ...chapter, visible: e.target.checked };
                        setConfig((prev) => ({ ...prev, chapters: next }));
                      }}
                      className="accent-[#FFEEC8]"
                    />
                    Visible en ficha
                  </label>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                      <span>Título</span>
                      <span>{chapter.title.length}/120</span>
                    </div>
                    <input
                      type="text"
                      maxLength={120}
                      value={chapter.title}
                      onChange={(e) => {
                        const next = [...config.chapters];
                        next[idx] = { ...chapter, title: e.target.value };
                        setConfig((prev) => ({ ...prev, chapters: next }));
                      }}
                      className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-[#F4F1EA]"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                      <span>Subtítulo</span>
                      <span>{chapter.subtitle.length}/240</span>
                    </div>
                    <input
                      type="text"
                      maxLength={240}
                      value={chapter.subtitle}
                      onChange={(e) => {
                        const next = [...config.chapters];
                        next[idx] = { ...chapter, subtitle: e.target.value };
                        setConfig((prev) => ({ ...prev, chapters: next }));
                      }}
                      className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-[#F4F1EA]"
                    />
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                      <span>[STORY] Narrativa</span>
                      <span>{chapter.storyText.length}/1200</span>
                    </div>
                    <textarea
                      rows={3}
                      maxLength={1200}
                      value={chapter.storyText}
                      onChange={(e) => {
                        const next = [...config.chapters];
                        next[idx] = { ...chapter, storyText: e.target.value };
                        setConfig((prev) => ({ ...prev, chapters: next }));
                      }}
                      className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-[#F4F1EA]"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                      <span>[CRAFTING] Técnica y Oficio</span>
                      <span>{chapter.craftingText.length}/1200</span>
                    </div>
                    <textarea
                      rows={3}
                      maxLength={1200}
                      value={chapter.craftingText}
                      onChange={(e) => {
                        const next = [...config.chapters];
                        next[idx] = { ...chapter, craftingText: e.target.value };
                        setConfig((prev) => ({ ...prev, chapters: next }));
                      }}
                      className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-[#F4F1EA]"
                    />
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* BLOQUES FLOTANTES */}
          <div className="rounded-2xl border border-white/10 bg-[#0A0A0F] p-5 space-y-3">
            <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-[#FFEEC8]">
              Elementos Flotantes Editoriales
            </h2>
            {config.floatingElements.map((el, idx) => (
              <div
                key={el.id}
                className="grid gap-2 rounded-xl border border-white/10 bg-black/40 p-3 md:grid-cols-[140px_1fr_auto] md:items-center"
              >
                <span className="font-mono text-xs text-[#FFEEC8]">{el.label}</span>
                <input
                  type="text"
                  maxLength={400}
                  value={el.copy}
                  onChange={(e) => {
                    const next = [...config.floatingElements];
                    next[idx] = { ...el, copy: e.target.value };
                    setConfig((prev) => ({ ...prev, floatingElements: next }));
                  }}
                  className="rounded-lg border border-white/10 bg-black/60 px-3 py-1.5 text-xs text-[#F4F1EA]"
                />
                <label className="inline-flex items-center gap-1.5 text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    checked={el.visible}
                    onChange={(e) => {
                      const next = [...config.floatingElements];
                      next[idx] = { ...el, visible: e.target.checked };
                      setConfig((prev) => ({ ...prev, floatingElements: next }));
                    }}
                    className="accent-[#FFEEC8]"
                  />
                  Visible
                </label>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* PESTAÑA 3: DIRECTOS YOUTUBE */}
      {activeTab === 'videos' ? (
        <div className="space-y-4 rounded-2xl border border-white/10 bg-[#0A0A0F] p-5">
          <div className="grid gap-3 md:grid-cols-[180px_1fr_auto]">
            <input
              type="text"
              value={newYoutubeId}
              maxLength={11}
              onChange={(e) => setNewYoutubeId(e.target.value)}
              placeholder="ID YouTube (11 chars)"
              className="rounded-lg border border-white/10 bg-black/50 px-3 py-2 font-mono text-xs text-[#F4F1EA]"
            />
            <input
              type="text"
              value={newVideoTitle}
              maxLength={160}
              onChange={(e) => setNewVideoTitle(e.target.value)}
              placeholder="Título del directo o videoclip"
              className="rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-[#F4F1EA]"
            />
            <button
              type="button"
              onClick={addVideo}
              className="rounded-lg bg-[#FFEEC8] px-4 py-2 text-xs font-bold text-[#080807] hover:bg-[#f5c83b]"
            >
              Añadir vídeo
            </button>
          </div>

          <div className="space-y-3">
            {config.videos.map((video, idx) => (
              <div
                key={`${video.youtubeId}-${idx}`}
                className="flex flex-col gap-3 rounded-xl border border-white/10 bg-black/40 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <img
                    src={`https://i.ytimg.com/vi/${video.youtubeId}/mqdefault.jpg`}
                    alt={video.title}
                    className="h-14 w-24 rounded-lg object-cover"
                  />
                  <div>
                    <p className="font-mono text-xs text-[#FFEEC8]">
                      {video.youtubeId}
                    </p>
                    <p className="text-xs font-semibold text-[#F4F1EA]">
                      {video.title}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveVideo(idx, -1)}
                    className="rounded-lg border border-white/10 p-1.5 text-zinc-300 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === config.videos.length - 1}
                    onClick={() => moveVideo(idx, 1)}
                    className="rounded-lg border border-white/10 p-1.5 text-zinc-300 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <label className="inline-flex items-center gap-1.5 text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      checked={video.enabled}
                      onChange={(e) => {
                        const next = [...config.videos];
                        next[idx] = { ...video, enabled: e.target.checked };
                        setConfig((prev) => ({ ...prev, videos: next }));
                      }}
                      className="accent-[#FFEEC8]"
                    />
                    Activo
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* PESTAÑA 4: EPK Y CTAs */}
      {activeTab === 'epk' ? (
        <div className="space-y-4 rounded-2xl border border-white/10 bg-[#0A0A0F] p-5">
          <div>
            <label className="mb-1.5 block font-mono text-xs text-[#FFEEC8]">
              URL Oficial Kit de Prensa (Google Drive)
            </label>
            <input
              type="url"
              value={config.epkDriveUrl}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, epkDriveUrl: e.target.value }))
              }
              className="w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5 text-xs text-[#F4F1EA]"
            />
          </div>

          <div className="rounded-xl border border-white/10 bg-black/40 p-4 text-xs text-zinc-400">
            <p className="font-semibold text-[#F4F1EA]">
              Destino de reserva bloqueado por política de catálogo:
            </p>
            <p className="mt-1 font-mono text-[#FFEEC8]">
              /presupuesto?artista={config.slug}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
