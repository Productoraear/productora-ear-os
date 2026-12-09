'use client';

const PROVINCIAS_ESPANA_52 = ["Álava","Albacete","Alicante","Almería","Asturias","Ávila","Badajoz","Barcelona","Burgos","Cáceres","Cádiz","Cantabria","Castellón","Ceuta","Ciudad Real","Córdoba","Cuenca","Girona","Granada","Guadalajara","Guipúzcoa","Huelva","Huesca","Islas Baleares","Jaén","La Coruña","La Rioja","Las Palmas","León","Lleida","Lugo","Madrid","Málaga","Melilla","Murcia","Navarra","Ourense","Palencia","Pontevedra","Salamanca","Santa Cruz de Tenerife","Segovia","Sevilla","Soria","Tarragona","Teruel","Toledo","Valencia","Valladolid","Vizcaya","Zamora","Zaragoza"] as const;

import React, { useState, useTransition } from 'react';
import { Lock, ShieldCheck, Sparkles, PhoneCall, Clock, CheckCircle2, Loader2 } from 'lucide-react';
import { computeBlackBoxPackAction } from '@/app/(public)/presupuesto/blackbox-actions';
import type { BlackBoxInput, BlackBoxPackResult } from '@/lib/presupuesto/blackbox-matcher';

const EUR = new Intl.NumberFormat('es-ES', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatCents(cents: number): string {
  return `${EUR.format(cents / 100)} €`;
}

const OCCASION_OPTIONS: readonly { value: BlackBoxInput['occasion']; label: string }[] = [
  { value: 'boda', label: 'Boda / Enlace' },
  { value: 'corporativo', label: 'Evento Corporativo' },
  { value: 'familia', label: 'Celebración Familiar' },
  { value: 'ayuntamiento_b2g', label: 'Ayuntamiento / B2G' },
  { value: 'fiesta_privada', label: 'Fiesta Privada' },
];

export function BlackBoxConciergePanel({
  initialPack,
}: {
  initialPack: BlackBoxPackResult;
}): React.JSX.Element {
  const [form, setForm] = useState<BlackBoxInput>(initialPack.input);
  const [pack, setPack] = useState<BlackBoxPackResult>(initialPack);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    startTransition(async () => {
      try {
        const next = await computeBlackBoxPackAction(form);
        setPack(next);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Error validando parámetros del pack.');
      }
    });
  };

  return (
    <div className="w-full max-w-full overflow-hidden rounded-3xl border border-white/15 bg-[#030305] p-4 sm:p-8 text-white space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-white/10 pb-5">
        <div className="min-w-0 space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#ecb613]/40 bg-[#ecb613]/15 px-3 py-1 text-[11px] font-mono uppercase tracking-widest text-[#f5cc4d]">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>Asistente de Presupuesto Rápido · 5 Pasos → {pack.totalFieldsEvaluated} Campos</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white font-syne">
            Pack 360° Cerrado (Upfront Pricing)
          </h2>
          <p className="text-xs sm:text-sm text-zinc-300">
            Solo 5 datos visibles. Matching técnico determinista (Cálculo instantáneo) con Protección de presupuesto hasta fianza.
          </p>
        </div>
        <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-300">
            Precio garantizado
          </span>
          <code className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-mono text-[#f5cc4d]">
            {pack.priceLockSha256}
          </code>
        </div>
      </div>

      {/* Formulario estricto de exactamente 5 entradas */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <label className="min-w-0 space-y-1.5 text-xs">
          <span className="block font-semibold uppercase tracking-wider text-zinc-200">1. Ocasión</span>
          <select
            value={form.occasion}
            onChange={(e) => setForm({ ...form, occasion: e.target.value as BlackBoxInput['occasion'] })}
            className="w-full min-h-[44px] rounded-xl border border-white/20 bg-[#0b0b10] px-3 py-2 text-sm text-white focus:border-[#ecb613] focus:outline-none"
          >
            {OCCASION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="min-w-0 space-y-1.5 text-xs">
          <span className="block font-semibold uppercase tracking-wider text-zinc-200">2. Fecha</span>
          <input
            type="date"
            required
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
            className="w-full min-h-[44px] rounded-xl border border-white/20 bg-[#0b0b10] px-3 py-2 text-sm text-white focus:border-[#ecb613] focus:outline-none"
          />
        </label>

        <label className="min-w-0 space-y-1.5 text-xs">
          <span className="block font-semibold uppercase tracking-wider text-zinc-200">3. Provincia / Lugar</span>
          <select
            value={form.provinceOrLocation}
            onChange={(e) => setForm({ ...form, provinceOrLocation: e.target.value })}
            required
            aria-label="Provincia del evento"
            className="w-full rounded-xl border border-white/15 bg-[#0b0b12] px-3.5 py-2.5 text-sm text-white focus:border-[#ecb613] focus:outline-none"
          >
            <option value="" className="bg-[#0b0b12] text-zinc-400">Selecciona provincia...</option>
            {PROVINCIAS_ESPANA_52.map((prov) => (
              <option key={prov} value={prov} className="bg-[#0b0b12] text-white">
                {prov}
              </option>
            ))}
          </select>
        </label>

        <label className="min-w-0 space-y-1.5 text-xs">
          <span className="block font-semibold uppercase tracking-wider text-zinc-200">4. Invitados (PAX)</span>
          <input
            type="number"
            required
            min={10}
            max={2000}
            value={form.pax}
            onChange={(e) => setForm({ ...form, pax: Math.max(10, Number(e.target.value) || 10) })}
            className="w-full min-h-[44px] rounded-xl border border-white/20 bg-[#0b0b10] px-3 py-2 text-sm text-white focus:border-[#ecb613] focus:outline-none"
          />
        </label>

        <label className="min-w-0 space-y-1.5 text-xs">
          <span className="block font-semibold uppercase tracking-wider text-zinc-200">5. Presupuesto (€)</span>
          <input
            type="number"
            required
            min={350}
            max={500000}
            value={form.targetBudgetEur}
            onChange={(e) =>
              setForm({ ...form, targetBudgetEur: Math.max(350, Number(e.target.value) || 350) })
            }
            className="w-full min-h-[44px] rounded-xl border border-white/20 bg-[#0b0b10] px-3 py-2 text-sm text-white focus:border-[#ecb613] focus:outline-none"
          />
        </label>

        <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-zinc-300">
            Rider acústico calculado: <strong className="text-white">{pack.requiredWatts} W</strong>
            {pack.needsLineArrayUpgrade ? ' (Upgrade Line Array > 3.000 W activado)' : ''}
          </p>
          <button
            type="submit"
            disabled={isPending}
            className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#ecb613] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-black transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            <span>{isPending ? 'Calculando Pack 360°...' : 'Calcular Pack 360° Cerrado'}</span>
          </button>
        </div>
      </form>

      {errorMsg ? (
        <div role="alert" className="rounded-xl border border-red-500/40 bg-red-950/50 p-3 text-xs text-red-200">
          {errorMsg}
        </div>
      ) : null}

      {/* Líneas del Pack 360° con Protección de presupuesto */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {pack.lines.map((line) => (
          <div
            key={line.category}
            className="min-w-0 rounded-2xl border border-white/15 bg-[#0a0a0f] p-4 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-[#f5cc4d]">
                    {line.category}
                  </span>
                  {line.blurLocked ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/5 px-2 py-0.5 text-[10px] font-mono text-zinc-200">
                      <Lock className="h-3 w-3" />
                      Protección de presupuesto
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-mono text-emerald-200">
                      1P Hub Méntrida
                    </span>
                  )}
                </div>
                <p className="text-sm font-bold text-white break-words">{line.maskedLabel}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-black text-white">{formatCents(line.lineTotalCents)}</p>
                <p className="text-[11px] font-mono text-zinc-300">{line.unit}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-300 border-t border-white/10 pt-2">
              <span className="inline-flex items-center gap-1">
                {line.bookingMode === 'INSTANT_BOOK' ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Clock className="h-3.5 w-3.5 text-amber-300" />
                )}
                {line.bookingMode === 'INSTANT_BOOK'
                  ? 'Reserva Instantánea'
                  : `Retención ${line.slaHours}h (PENDING_ACK)`}
              </span>
              <span className="font-mono text-zinc-300 break-words">
                {line.logisticsOriginLabel} · {line.logisticsStatus}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Liquidación Total + Desglose transparente + Depósito + Centralita */}
      <div className="rounded-2xl border border-[#ecb613]/40 bg-[#0d0c07] p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-mono uppercase tracking-wider text-zinc-300">
            Total Pack 360° Cerrado · Desglose transparente exacto en céntimos
          </p>
          <p className="text-2xl sm:text-3xl font-black text-white">{formatCents(pack.totalCents)}</p>
          <p className="text-xs font-mono text-zinc-300 break-words">
            Proveedores {formatCents(pack.splitCents.artist)} · Plataforma{' '}
            {formatCents(pack.splitCents.platform)} · VIMUME {formatCents(pack.splitCents.vimume)}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <div className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs">
            <span className="block text-[10px] font-mono uppercase text-zinc-300">Depósito Price-Lock</span>
            <strong className="text-sm text-[#f5cc4d]">{formatCents(pack.depositCents)}</strong>
          </div>
          <a
            href={`https://wa.me/34693693048?text=${encodeURIComponent(
              `Hola Centralita EAR OS, solicito Pack 360° Caja Negra (${pack.priceLockSha256}) para ${pack.input.occasion} en ${pack.input.provinceOrLocation} (${pack.input.pax} pax).`,
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold uppercase text-white hover:bg-white/20 transition-colors"
          >
            <PhoneCall className="h-4 w-4 text-[#f5cc4d]" />
            <span>Centralita {pack.centralitaDisplay}</span>
          </a>
        </div>
      </div>
    </div>
  );
}
