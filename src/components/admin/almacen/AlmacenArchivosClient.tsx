'use client';

import React, { useState } from 'react';
import { Folder, Plus, Star, Trash2, X } from 'lucide-react';
import { AlmacenSubNav } from '@/components/admin/almacen/AlmacenSubNav';

export interface FilesOverviewData {
  readonly tenantId: string;
  readonly folders: Array<{ id: string; name: string; slug: string; entityType: string | null; isSystem: boolean; assetsCount: number }>;
  readonly assets: Array<{ id: string; folderId: string; fileName: string; mimeType: string; sizeBytes: number; storageUrl: string; isStarred: boolean; folder: { name: string; slug: string }; createdAt: string }>;
  readonly starredCount: number;
}

export function AlmacenArchivosClient({
  initialData,
  apiBase = '/api/admin/almacen/archivos',
  embeddedInPortal = false,
}: {
  readonly initialData: FilesOverviewData;
  readonly apiBase?: string;
  readonly embeddedInPortal?: boolean;
}): React.JSX.Element {
  const [data, setData] = useState<FilesOverviewData>(initialData);
  const [tab, setTab] = useState<'all' | 'starred'>('all');
  const [selectedFolder, setSelectedFolder] = useState<string>('');
  const [fileName, setFileName] = useState('');
  const [storageUrl, setStorageUrl] = useState('');
  const [folderId, setFolderId] = useState(initialData.folders[0]?.id ?? '');
  const [feedback, setFeedback] = useState<string | null>(null);

  async function reload(): Promise<void> {
    const res = await fetch(apiBase, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const json = await res.json();
      if (json.ok) {
        setData(json);
        if (!folderId && json.folders?.[0]?.id) setFolderId(json.folders[0].id);
      }
    }
  }

  const shown = data.assets.filter((a) => {
    if (tab === 'starred' && !a.isStarred) return false;
    if (selectedFolder && a.folderId !== selectedFolder) return false;
    return true;
  });

  return (
    <div className={embeddedInPortal ? 'space-y-6' : 'min-h-screen bg-[#FFFFFF] px-6 py-8 text-[#050609]'}>
      <div className={embeddedInPortal ? 'space-y-6' : 'mx-auto max-w-7xl space-y-6'}>
        {!embeddedInPortal ? (
          <header className="border-b border-black/10 pb-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#E5412D]">Documentación · 13 Carpetas del Sistema</p>
            <h1 className="mt-1 flex items-center gap-2.5 text-[32px] font-semibold leading-none tracking-[-0.03em]">
              <Folder strokeWidth={1.5} className="h-7 w-7 text-[#E5412D]" />
              Gestor de Archivos
            </h1>
            <AlmacenSubNav active="archivos" />
          </header>
        ) : null}

        {feedback ? (
          <div className="flex items-center justify-between border border-black/15 bg-[#F9F9F9] px-4 py-2.5 text-[13px]">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer"><X className="h-4 w-4" /></button>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setTab('all')} className={`cursor-pointer rounded-[2px] border px-3 py-1.5 font-mono text-[11px] uppercase ${tab === 'all' ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]' : 'border-black/15 bg-[#FFFFFF]'}`}>
            Todos los archivos ({data.assets.length})
          </button>
          <button type="button" onClick={() => setTab('starred')} className={`cursor-pointer rounded-[2px] border px-3 py-1.5 font-mono text-[11px] uppercase ${tab === 'starred' ? 'border-[#E5412D] bg-[#E5412D] text-[#FFFFFF]' : 'border-black/15 bg-[#FFFFFF]'}`}>
            Favoritos ({data.starredCount})
          </button>
        </div>

        <section className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
          <button type="button" onClick={() => setSelectedFolder('')} className={`cursor-pointer border p-3 text-left text-[12px] ${!selectedFolder ? 'border-[#050609] bg-[#050609] text-[#FFFFFF]' : 'border-black/15 bg-[#F9F9F9]'}`}>
            <p className="font-semibold">Todas</p>
            <p className="font-mono text-[10px] opacity-70">{data.folders.length} carpetas</p>
          </button>
          {data.folders.map((f) => (
            <button key={f.id} type="button" onClick={() => setSelectedFolder(f.id)} className={`cursor-pointer border p-3 text-left text-[12px] ${selectedFolder === f.id ? 'border-[#E5412D] bg-[#FFF5F3]' : 'border-black/15 bg-[#FFFFFF]'}`}>
              <p className="font-medium leading-tight">{f.name}</p>
              <p className="mt-1 font-mono text-[10px] text-[#52565E]">{f.assetsCount} archivos</p>
            </button>
          ))}
        </section>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!fileName.trim() || !storageUrl.trim() || !folderId) return;
            const res = await fetch(apiBase, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(8000),
              body: JSON.stringify({ folderId, fileName: fileName.trim(), storageUrl: storageUrl.trim() }),
            });
            if (res.ok) { setFileName(''); setStorageUrl(''); await reload(); setFeedback('Archivo registrado.'); }
          }}
          className="grid gap-2 border border-black/15 bg-[#F9F9F9] p-4 sm:grid-cols-4"
        >
          <select value={folderId} onChange={(e) => setFolderId(e.target.value)} className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]">
            {data.folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <input required value={fileName} onChange={(e) => setFileName(e.target.value)} placeholder="Nombre archivo (PDF/IMG)" className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
          <input required value={storageUrl} onChange={(e) => setStorageUrl(e.target.value)} placeholder="https://..." className="rounded-[2px] border border-black/15 bg-[#FFFFFF] px-2.5 py-2 text-[12px]" />
          <button type="submit" className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[2px] bg-[#E5412D] px-3 py-2 font-mono text-[11px] uppercase text-[#FFFFFF]">
            <Plus className="h-3.5 w-3.5" /> Subir archivo
          </button>
        </form>

        <div className="divide-y divide-black/10 border border-black/15">
          {shown.length === 0 ? (
            <p className="px-4 py-8 text-center text-[13px] text-[#52565E]">No hay archivos en esta selección.</p>
          ) : (
            shown.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]">
                <div>
                  <p className="font-medium">{a.fileName}</p>
                  <p className="font-mono text-[10px] text-[#52565E]">{a.folder.name} · {a.mimeType}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Destacar"
                    onClick={async () => {
                      await fetch(apiBase, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        signal: AbortSignal.timeout(8000),
                        body: JSON.stringify({ id: a.id, isStarred: !a.isStarred }),
                      });
                      await reload();
                    }}
                    className={`cursor-pointer rounded-[2px] border p-1.5 ${a.isStarred ? 'border-[#E5412D] text-[#E5412D]' : 'border-black/15 text-[#52565E]'}`}
                  >
                    <Star className="h-3.5 w-3.5" />
                  </button>
                  {!embeddedInPortal ? (
                    <button
                      type="button"
                      aria-label="Eliminar"
                      onClick={async () => {
                        await fetch(apiBase, {
                          method: 'DELETE',
                          headers: { 'Content-Type': 'application/json' },
                          signal: AbortSignal.timeout(8000),
                          body: JSON.stringify({ kind: 'asset', id: a.id }),
                        });
                        await reload();
                      }}
                      className="cursor-pointer rounded-[2px] border border-black/15 p-1.5 text-[#52565E] hover:border-[#E5412D] hover:text-[#E5412D]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
