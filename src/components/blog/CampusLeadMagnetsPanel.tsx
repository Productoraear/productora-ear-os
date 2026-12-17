'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Sparkles,
  Users,
  Briefcase,
} from 'lucide-react';
import type { CampusAsset } from '@/lib/campus/campus-catalog';

interface CampusLeadMagnetsPanelProps {
  readonly leadMagnets: readonly CampusAsset[];
  readonly totalCampusCount: number;
}

export default function CampusLeadMagnetsPanel({
  leadMagnets,
  totalCampusCount,
}: CampusLeadMagnetsPanelProps): React.JSX.Element {
  const [audienceFilter, setAudienceFilter] = useState<'all' | 'parejas' | 'proveedores'>('all');
  const [contactEmail, setContactEmail] = useState<string>('');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [resultById, setResultById] = useState<
    Record<string, { ok: boolean; whatsappUrl?: string; message: string }>
  >({});

  const visibleMagnets =
    audienceFilter === 'all'
      ? leadMagnets
      : leadMagnets.filter((item) => item.targetAudience === audienceFilter);

  async function handleRequestGuide(asset: CampusAsset): Promise<void> {
    setPendingId(asset.id);
    try {
      const res = await fetch('/api/campus/lead-magnet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assetId: asset.id,
          assetTitle: asset.titulo,
          targetAudience: asset.targetAudience,
          contactEmail: contactEmail.trim() || undefined,
          sourceUrl: typeof window !== 'undefined' ? window.location.pathname : '/blog',
        }),
        signal: AbortSignal.timeout(8000),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        whatsappUrl?: string;
        error?: string;
      };
      if (res.ok && data.ok) {
        setResultById((prev) => ({
          ...prev,
          [asset.id]: {
            ok: true,
            whatsappUrl: data.whatsappUrl,
            message: 'Solicitud registrada. Entrega inmediata lista por Centralita.',
          },
        }));
      } else {
        setResultById((prev) => ({
          ...prev,
          [asset.id]: {
            ok: false,
            message: data.error || 'No se pudo procesar la solicitud en este momento.',
          },
        }));
      }
    } catch {
      setResultById((prev) => ({
        ...prev,
        [asset.id]: {
          ok: false,
          message: 'Tiempo de espera agotado al solicitar la guía.',
        },
      }));
    } finally {
      setPendingId(null);
    }
  }

  return (
    <section
      aria-labelledby="campus-lead-magnets-title"
      className="mt-16 border-t border-white/10 pt-14"
    >
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between mb-10">
        <div className="space-y-3 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[2px] border border-[#ecb613]/30 bg-[#ecb613]/10 text-[11px] font-mono uppercase tracking-[0.2em] text-[#FFEEC8]">
            <Sparkles className="h-3.5 w-3.5 text-[#ecb613]" aria-hidden="true" />
            <span>Campus Productora EAR · {totalCampusCount} Guías Curadas</span>
          </div>
          <h2
            id="campus-lead-magnets-title"
            className="font-serif text-3xl sm:text-4xl text-[#FFFBF2] leading-tight"
          >
            10 Guías Descargables y Protocolos Prácticos
          </h2>
          <p className="text-sm text-[#BDBAB3] leading-relaxed">
            Hojas de ruta editadas por Productora EAR para parejas y profesionales de eventos: checklists técnicos, presupuestos orientativos y conversión sin intermediarios.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:items-end">
          <input
            type="email"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            placeholder="Tu email (opcional para envío directo)"
            aria-label="Email para envío de guía"
            className="w-full sm:w-72 rounded-[2px] border border-white/15 bg-[#111114] px-3.5 py-2 text-xs text-[#FFFBF2] placeholder:text-[#7f7c75] focus:border-[#ecb613] focus:outline-none"
          />
          <div className="inline-flex rounded-[2px] border border-white/15 bg-[#0d0d0b] p-1">
            <button
              type="button"
              onClick={() => setAudienceFilter('all')}
              className={`px-3 py-1 text-[11px] font-mono uppercase transition-colors ${
                audienceFilter === 'all'
                  ? 'bg-[#ecb613] text-[#080807] font-bold'
                  : 'text-[#BDBAB3] hover:text-[#FFFBF2]'
              }`}
            >
              Todas (10)
            </button>
            <button
              type="button"
              onClick={() => setAudienceFilter('parejas')}
              className={`inline-flex items-center gap-1 px-3 py-1 text-[11px] font-mono uppercase transition-colors ${
                audienceFilter === 'parejas'
                  ? 'bg-[#ecb613] text-[#080807] font-bold'
                  : 'text-[#BDBAB3] hover:text-[#FFFBF2]'
              }`}
            >
              <Users className="h-3 w-3" aria-hidden="true" />
              Parejas
            </button>
            <button
              type="button"
              onClick={() => setAudienceFilter('proveedores')}
              className={`inline-flex items-center gap-1 px-3 py-1 text-[11px] font-mono uppercase transition-colors ${
                audienceFilter === 'proveedores'
                  ? 'bg-[#ecb613] text-[#080807] font-bold'
                  : 'text-[#BDBAB3] hover:text-[#FFFBF2]'
              }`}
            >
              <Briefcase className="h-3 w-3" aria-hidden="true" />
              Profesionales
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {visibleMagnets.map((asset) => {
          const feedback = resultById[asset.id];
          const isBusy = pendingId === asset.id;

          return (
            <article
              key={asset.id}
              id={asset.slug}
              className="rounded-[2px] border border-white/10 bg-[#0d0d0b] p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-wider">
                  <span className="text-[#ecb613]">{asset.categoria}</span>
                  <span className="text-[#BDBAB3]">
                    {asset.targetAudience === 'parejas' ? 'Parejas' : 'Proveedores'} ·{' '}
                    {asset.estimatedMinutes} min
                  </span>
                </div>
                <h3 className="font-serif text-xl text-[#FFFBF2] leading-snug">
                  {asset.titulo}
                </h3>
                <p className="text-xs text-[#BDBAB3] leading-relaxed">
                  {asset.resumenEjecutivo}
                </p>
                {asset.checklist.length > 0 && (
                  <ul className="space-y-1.5 pt-1">
                    {asset.checklist.slice(0, 3).map((point) => (
                      <li
                        key={point}
                        className="flex items-start gap-2 text-xs text-[#E4DFD3]"
                      >
                        <CheckCircle2
                          className="h-3.5 w-3.5 shrink-0 text-[#ecb613] mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#BDBAB3]">
                  <FileText className="h-3.5 w-3.5 text-[#ecb613]" aria-hidden="true" />
                  Ref. {asset.id} · {asset.sizeMB} MB
                </span>
                <button
                  type="button"
                  onClick={() => void handleRequestGuide(asset)}
                  disabled={isBusy}
                  className="inline-flex items-center gap-2 rounded-[2px] bg-[#ecb613] px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider text-[#080807] hover:bg-[#FFEEC8] transition-colors disabled:opacity-60"
                >
                  {isBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Solicitar Guía
                </button>
              </div>

              {feedback && (
                <div
                  className={`rounded-[2px] border px-3 py-2 text-xs ${
                    feedback.ok
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                      : 'border-red-500/30 bg-red-500/10 text-red-200'
                  }`}
                >
                  <p>{feedback.message}</p>
                  {feedback.whatsappUrl && (
                    <a
                      href={feedback.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-block font-mono text-[11px] underline text-[#FFEEC8]"
                    >
                      Abrir entrega directa en WhatsApp Centralita
                    </a>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
