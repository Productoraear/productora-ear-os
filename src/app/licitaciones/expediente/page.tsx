import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, HeartHandshake, Scale, ShieldCheck, Volume2 } from 'lucide-react';
import B2GDossierView from '@/components/b2g/B2GDossierView';
import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  LIMITE_B2G_LCSP_EUR,
  LIMITE_SPL_DB,
  SPLIT_SOBERANO,
  WATTS_PER_PAX,
} from '@/lib/constants/ear-os-ssot';
import { OFFICIAL_B2G_CPV_CODES } from '@/lib/b2g/municipal-fast-track-engine';

const VIMUME_SPLIT_PCT = Math.round(SPLIT_SOBERANO.vimume * 100);

export const metadata: Metadata = {
  title: 'Expediente de Contratación Menor B2G | Productora EAR OS',
  description:
    `Dossier oficial de contratación menor LCSP Art. 118 (techo preventivo ${AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} € < ${LIMITE_B2G_LCSP_EUR.toLocaleString('es-ES')} €) con códigos CPV oficiales, memoria acústica ${WATTS_PER_PAX} W/pax < ${LIMITE_SPL_DB} dB SPL y retorno social VIMUME ${VIMUME_SPLIT_PCT}%.`,
  robots: { index: false, follow: false },
};

export default function ExpedientePage(): React.JSX.Element {
  return (
    <main className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#030305] text-white py-16 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/licitaciones"
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-zinc-400 hover:text-white transition-colors"
          >
            <ArrowLeft size={14} />
            Volver a Licitaciones B2G
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ecb613]/30 bg-[#ecb613]/10 px-3 py-1 font-mono text-[11px] font-bold text-[#ecb613]">
            <ShieldCheck size={13} />
            Techo Fail-Closed {AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} € &lt; {LIMITE_B2G_LCSP_EUR.toLocaleString('es-ES')} € Art. 118 LCSP
          </span>
        </div>

        <B2GDossierView presupuestoMax={AJUSTE_PREVENTIVO_B2G_EUR} />

        <section
          aria-label="Códigos CPV Oficiales y Prescripciones Vinculadas"
          className="rounded-3xl border border-white/10 bg-[#09090d]/85 p-6 sm:p-8 space-y-6"
        >
          <div className="space-y-3">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Scale size={18} className="text-[#ecb613]" aria-hidden="true" />
              Códigos CPV Oficiales del Expediente
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {OFFICIAL_B2G_CPV_CODES.map((entry) => (
                <div
                  key={entry.code}
                  className="rounded-2xl border border-white/10 bg-black/40 p-3.5 text-xs space-y-1"
                >
                  <div className="font-mono font-bold text-[#00E5FF]">{entry.code}</div>
                  <div className="font-semibold text-white">{entry.title}</div>
                  <p className="text-zinc-400">{entry.scope}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-white/10">
            <div className="rounded-2xl border border-white/10 bg-black/30 p-4 space-y-1.5">
              <h3 className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#00E5FF]">
                <Volume2 size={15} aria-hidden="true" />
                Memoria Técnica Acústica (Ley 37/2003)
              </h3>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Dimensionamiento electroacústico de <strong className="text-white">{WATTS_PER_PAX} W/pax</strong> con control sonométrico continuo y límite estricto <strong className="text-white">&lt; {LIMITE_SPL_DB} dB SPL</strong> conforme a la Ley 37/2003 del Ruido.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/30 p-4 space-y-1.5">
              <h3 className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-emerald-400">
                <HeartHandshake size={15} aria-hidden="true" />
                Cláusula de Retorno Social VIMUME
              </h3>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Afectación contractual del <strong className="text-white">{VIMUME_SPLIT_PCT}% del Split Soberano</strong> a programas de retorno social y neuroacústica senior 40 Hz VIMUME bajo código CPV <span className="font-mono text-emerald-300">85312100-0</span>.
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
