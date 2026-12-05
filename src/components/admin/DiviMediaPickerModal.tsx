'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Link as LinkIcon,
  Loader2,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

export interface DiviMediaItem {
  readonly name: string;
  readonly url: string;
  readonly sizeBytes: number;
  readonly updatedAt: string;
}

export interface DiviMediaPickerModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly currentUrl: string;
  readonly onSelect: (newUrl: string) => void;
  readonly altText?: string;
  readonly onAltChange?: (newAlt: string) => void;
}

type PickerTab = 'UPLOAD' | 'LIBRARY' | 'URL';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DiviMediaPickerModal({
  isOpen,
  onClose,
  currentUrl,
  onSelect,
  altText,
  onAltChange,
}: DiviMediaPickerModalProps): React.JSX.Element | null {
  const [tab, setTab] = useState<PickerTab>('UPLOAD');
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);
  const [uploadedBytes, setUploadedBytes] = useState<number | null>(null);

  const [libraryItems, setLibraryItems] = useState<readonly DiviMediaItem[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [directUrl, setDirectUrl] = useState(currentUrl);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDirectUrl(currentUrl);
    setUploadedPreviewUrl(null);
    setUploadError(null);
  }, [currentUrl, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const loadLibrary = useCallback(async () => {
    setLoadingLibrary(true);
    setLibraryError(null);
    try {
      const res = await fetch('/api/admin/media');
      const data = (await res.json()) as {
        ok?: boolean;
        items?: DiviMediaItem[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setLibraryError(data.error || `Error HTTP ${res.status}`);
        return;
      }
      setLibraryItems(data.items ?? []);
    } catch {
      setLibraryError('No se pudo cargar la biblioteca de medios.');
    } finally {
      setLoadingLibrary(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && tab === 'LIBRARY') {
      void loadLibrary();
    }
  }, [isOpen, tab, loadLibrary]);

  const handleUploadFile = async (file: File) => {
    setUploading(true);
    setUploadError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/admin/media', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        url?: string;
        sizeBytes?: number;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.url) {
        setUploadError(data.error || `Error al subir imagen (HTTP ${res.status})`);
        return;
      }
      setUploadedPreviewUrl(data.url);
      setUploadedBytes(data.sizeBytes ?? null);
    } catch {
      setUploadError('Error de red al subir la imagen.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteItem = async (url: string) => {
    try {
      const res = await fetch('/api/admin/media', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      if (res.ok) {
        setLibraryItems((prev) => prev.filter((item) => item.url !== url));
      }
    } catch {
      // Ignore network error on delete
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return libraryItems;
    return libraryItems.filter(
      (item) => item.name.toLowerCase().includes(q) || item.url.toLowerCase().includes(q),
    );
  }, [libraryItems, searchQuery]);

  if (!isOpen) return null;

  return (
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[9999999] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Selector Multimedia Divi"
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[#ecb613]/50 bg-[#09090d] text-zinc-100 shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#ecb613]/40 bg-[#ecb613]/10 text-[#ecb613]">
              <ImageIcon className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                Biblioteca y Subida WebP
              </h3>
              <p className="text-xs text-zinc-400">
                Arrastra una imagen, cárgala desde tu equipo o elige de la biblioteca.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector de medios"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex flex-wrap gap-2 border-b border-white/10 px-5 py-3">
          <button
            type="button"
            onClick={() => setTab('UPLOAD')}
            className={`min-h-[44px] rounded-xl px-4 text-xs font-bold transition-colors ${
              tab === 'UPLOAD'
                ? 'bg-[#ecb613] text-black'
                : 'border border-white/10 bg-white/5 text-zinc-300 hover:text-white'
            }`}
          >
            Subir archivo
          </button>
          <button
            type="button"
            onClick={() => setTab('LIBRARY')}
            className={`min-h-[44px] rounded-xl px-4 text-xs font-bold transition-colors ${
              tab === 'LIBRARY'
                ? 'bg-[#ecb613] text-black'
                : 'border border-white/10 bg-white/5 text-zinc-300 hover:text-white'
            }`}
          >
            Biblioteca de Medios
          </button>
          <button
            type="button"
            onClick={() => setTab('URL')}
            className={`min-h-[44px] rounded-xl px-4 text-xs font-bold transition-colors ${
              tab === 'URL'
                ? 'bg-[#ecb613] text-black'
                : 'border border-white/10 bg-white/5 text-zinc-300 hover:text-white'
            }`}
          >
            URL Directa
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'UPLOAD' && (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleUploadFile(file);
                }}
                className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
                  isDragging
                    ? 'border-[#ecb613] bg-[#ecb613]/10'
                    : 'border-white/15 bg-black/40 hover:border-[#ecb613]/50'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleUploadFile(file);
                  }}
                />
                {uploading ? (
                  <div className="flex flex-col items-center gap-2 text-[#ecb613]">
                    <Loader2 className="h-8 w-8 animate-spin" />
                    <span className="text-xs font-semibold">Optimizando a WebP…</span>
                  </div>
                ) : (
                  <>
                    <Upload className="mb-3 h-8 w-8 text-[#ecb613]" />
                    <p className="text-sm font-semibold text-white">
                      Arrastra tu imagen aquí o súbela desde tu equipo
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      JPEG, PNG, WebP o AVIF (máx. 15 MB · conversión automática a WebP)
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-4 min-h-[44px] rounded-xl bg-[#ecb613] px-5 py-2 text-xs font-bold text-black hover:bg-amber-300 transition-colors"
                    >
                      Cargar desde mi equipo
                    </button>
                  </>
                )}
              </div>

              {uploadError ? (
                <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  {uploadError}
                </p>
              ) : null}

              {uploadedPreviewUrl ? (
                <div className="space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-emerald-300">
                      Imagen optimizada lista ({uploadedBytes ? formatBytes(uploadedBytes) : 'WebP'})
                    </span>
                    <span className="truncate font-mono text-[11px] text-zinc-400">
                      {uploadedPreviewUrl}
                    </span>
                  </div>
                  <div className="relative h-48 w-full overflow-hidden rounded-xl border border-white/10 bg-black">
                    <img
                      src={uploadedPreviewUrl}
                      alt="Vista previa subida"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(uploadedPreviewUrl);
                      onClose();
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#ecb613] px-4 text-xs font-bold text-black hover:bg-amber-300"
                  >
                    <Check className="h-4 w-4" />
                    Usar esta imagen
                  </button>
                </div>
              ) : null}
            </div>
          )}

          {tab === 'LIBRARY' && (
            <div className="space-y-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por nombre de archivo…"
                  className="w-full rounded-xl border border-white/10 bg-black/60 py-2.5 pl-10 pr-4 text-xs text-white outline-none focus:border-[#ecb613]"
                />
              </div>

              {loadingLibrary ? (
                <div className="flex items-center justify-center py-12 text-xs text-zinc-400">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#ecb613]" />
                  Cargando biblioteca…
                </div>
              ) : libraryError ? (
                <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                  {libraryError}
                </p>
              ) : filteredItems.length === 0 ? (
                <p className="py-10 text-center text-xs text-zinc-400">
                  No hay imágenes que coincidan con tu búsqueda.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {filteredItems.map((item) => {
                    const isCms = item.url.startsWith('/uploads/cms/');
                    return (
                      <div
                        key={item.url}
                        className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-black/50 transition-colors hover:border-[#ecb613]/60"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelect(item.url);
                            onClose();
                          }}
                          className="relative h-28 w-full overflow-hidden bg-zinc-950 text-left"
                        >
                          <img
                            src={item.url}
                            alt={item.name}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        </button>
                        <div className="flex items-center justify-between gap-1.5 p-2 text-[11px]">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-zinc-200">{item.name}</p>
                            <p className="text-[10px] text-zinc-500">{formatBytes(item.sizeBytes)}</p>
                          </div>
                          {isCms ? (
                            <button
                              type="button"
                              onClick={() => void handleDeleteItem(item.url)}
                              aria-label={`Borrar ${item.name}`}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'URL' && (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  Ruta local o URL externa
                </label>
                <div className="relative">
                  <LinkIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    value={directUrl}
                    onChange={(e) => setDirectUrl(e.target.value)}
                    placeholder="/images/... o https://..."
                    className="w-full rounded-xl border border-white/10 bg-black/60 py-2.5 pl-10 pr-4 text-xs text-white outline-none focus:border-[#ecb613]"
                  />
                </div>
              </div>

              {onAltChange ? (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    Texto alternativo (alt)
                  </label>
                  <input
                    type="text"
                    value={altText ?? ''}
                    onChange={(e) => onAltChange(e.target.value)}
                    placeholder="Descripción breve de la imagen"
                    className="w-full rounded-xl border border-white/10 bg-black/60 px-3 py-2.5 text-xs text-white outline-none focus:border-[#ecb613]"
                  />
                </div>
              ) : null}

              <button
                type="button"
                disabled={!directUrl.trim()}
                onClick={() => {
                  onSelect(directUrl.trim());
                  onClose();
                }}
                className="min-h-[44px] w-full rounded-xl bg-[#ecb613] px-4 text-xs font-bold text-black hover:bg-amber-300 disabled:opacity-50"
              >
                Aplicar URL
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
