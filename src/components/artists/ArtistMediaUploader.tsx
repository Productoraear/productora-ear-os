'use client';

import React, { useState } from 'react';
import { Upload, CheckCircle2, AlertCircle, FileAudio, Loader2 } from 'lucide-react';

export default function ArtistMediaUploader(): React.JSX.Element {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file || uploading) return;
    setUploading(true);
    setStatusMsg(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/artist/career/upload', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; message?: string };
      if (res.ok && data.ok !== false) {
        setStatusMsg({ type: 'ok', text: `Archivo "${file.name}" subido y registrado correctamente.` });
        setFile(null);
      } else {
        setStatusMsg({ type: 'err', text: data.error || data.message || `Error HTTP ${res.status} al subir archivo.` });
      }
    } catch {
      setStatusMsg({ type: 'err', text: 'Error de conexión al subir el archivo.' });
    } finally {
      setUploading(false);
    }
  }

  return (
    <form
      onSubmit={handleUpload}
      className="rounded-3xl bg-[#09090d]/80 border border-white/10 p-6 sm:p-8 space-y-5"
    >
      <div className="space-y-1">
        <span className="text-[10px] font-mono uppercase text-[#FFEEC8] tracking-widest font-bold">
          ESTUDIO & CATÁLOGO MULTIMEDIA
        </span>
        <h2 className="text-xl sm:text-2xl font-bold font-syne text-white uppercase flex items-center gap-2">
          <FileAudio size={20} className="text-[#FFEEC8]" />
          Subida de Masters, Riders y Dossier
        </h2>
        <p className="text-xs text-zinc-400">
          Sube audio, vídeo o documentación técnica directamente a tu repositorio verificado (`/api/artist/career/upload`).
        </p>
      </div>

      <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/15 bg-black/40 p-6 cursor-pointer hover:border-[#FFEEC8]/50 transition">
        <Upload size={24} className="text-[#FFEEC8]" />
        <span className="text-xs font-mono text-zinc-300">
          {file ? `Seleccionado: ${file.name} (${Math.round(file.size / 1024)} KB)` : 'Haz clic para seleccionar archivo (MP3, WAV, MP4, PDF, JPG)'}
        </span>
        <input
          type="file"
          className="hidden"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </label>

      {statusMsg && (
        <div
          className={`flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-mono border ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {statusMsg.type === 'ok' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={!file || uploading}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FFEEC8] text-black font-bold text-xs font-mono uppercase tracking-wider disabled:opacity-40 hover:brightness-110 transition"
      >
        {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
        <span>{uploading ? 'Subiendo...' : 'Subir archivo'}</span>
      </button>
    </form>
  );
}
