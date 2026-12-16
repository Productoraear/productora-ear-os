'use client';

const PROVINCIAS_ESPANA_52 = ["Álava","Albacete","Alicante","Almería","Asturias","Ávila","Badajoz","Barcelona","Burgos","Cáceres","Cádiz","Cantabria","Castellón","Ceuta","Ciudad Real","Córdoba","Cuenca","Girona","Granada","Guadalajara","Guipúzcoa","Huelva","Huesca","Islas Baleares","Jaén","La Coruña","La Rioja","Las Palmas","León","Lleida","Lugo","Madrid","Málaga","Melilla","Murcia","Navarra","Ourense","Palencia","Pontevedra","Salamanca","Santa Cruz de Tenerife","Segovia","Sevilla","Soria","Tarragona","Teruel","Toledo","Valencia","Valladolid","Vizcaya","Zamora","Zaragoza"] as const;

import React, { useCallback, useEffect, useState, useTransition } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  MapPin,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import {
  computeBlackBoxPackAction,
} from '@/app/(public)/presupuesto/blackbox-actions';
import { VanguardRadarIcon } from './VanguardAnimatedIcons';
import type { BlackBoxInput, BlackBoxPackResult } from '@/lib/presupuesto/blackbox-matcher';
import type { MatchedDirectoryProvider } from '@/app/api/proveedores/match/route';
import {
  discardProviderInDraft,
  readSharedDraft,
  selectProviderInDraft,
  subscribeSharedDraft,
  type SharedPresupuestoDraft,
} from '@/lib/presupuesto/shared-selection-store';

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


function ProviderCardMedia({
  src,
  alt,
  category,
}: {
  src: string | null;
  alt: string;
  category: string;
}): React.JSX.Element {
  const [broken, setBroken] = useState(false);

  if (!src || broken) {
    return (
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-[#141420] via-[#0b0b12] to-[#1a1508] flex items-center justify-between px-4">
        <div className="space-y-0.5 min-w-0">
          <span className="block text-[11px] font-mono uppercase tracking-wider text-[#ecb613]">
            {category}
          </span>
          <span className="block text-xs font-semibold text-zinc-200 truncate">{alt}</span>
        </div>
        <VanguardRadarIcon size={22} className="text-[#ecb613]/70 shrink-0" />
      </div>
    );
  }

  return (
    <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-white/10 bg-[#07070c]">
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onError={() => setBroken(true)}
        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
    </div>
  );
}

export function BlackBoxConciergePanel({
  initialPack,
}: {
  initialPack: BlackBoxPackResult;
}): React.JSX.Element {
  const [form, setForm] = useState<BlackBoxInput>(initialPack.input);
  const [pack, setPack] = useState<BlackBoxPackResult>(initialPack);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [matchedProviders, setMatchedProviders] = useState<MatchedDirectoryProvider[]>([]);
  const [matchLoading, setMatchLoading] = useState<boolean>(true);
  const [matchTotal, setMatchTotal] = useState<number>(0);
  const [sharedDraft, setSharedDraft] = useState<SharedPresupuestoDraft>(() => readSharedDraft());
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setSharedDraft(readSharedDraft());
    return subscribeSharedDraft((next) => setSharedDraft(next));
  }, []);

  const fetchRealMatches = useCallback(
    async (criteria: BlackBoxInput, discardedIds: string[]) => {
      setMatchLoading(true);
      try {
        const params = new URLSearchParams({
          provincia: criteria.provinceOrLocation || 'Madrid',
          pax: String(criteria.pax || 100),
          presupuestoMaxCents: String(Math.round((criteria.targetBudgetEur || 12000) * 100)),
          limit: '6',
        });
        if (discardedIds.length > 0) {
          params.set('excludeIds', discardedIds.join(','));
        }
        const res = await fetch(`/api/proveedores/match?${params.toString()}`, {
          signal: AbortSignal.timeout(8000),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          total?: number;
          providers?: MatchedDirectoryProvider[];
        };
        if (res.ok && json.ok && Array.isArray(json.providers)) {
          setMatchedProviders(json.providers);
          setMatchTotal(typeof json.total === 'number' ? json.total : json.providers.length);
        }
      } catch {
        // Keep current list on transient timeout
      } finally {
        setMatchLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchRealMatches(pack.input, sharedDraft.discardedIds);
  }, [fetchRealMatches, pack.input, sharedDraft.discardedIds]);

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
            <span>Asistente de Presupuesto Rápido · 5 Pasos · Cálculo inmediato</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white font-syne">
            Pack 360° Cerrado
          </h2>
          <p className="text-xs sm:text-sm text-zinc-300">
            Solo 5 datos visibles. Cálculo instantáneo con presupuesto protegido hasta la señal de reserva.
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
            className="w-full rounded-xl border border-white/15 bg-[#0b0b12] min-h-[48px] px-3.5 py-2.5 text-base sm:text-sm text-white touch-manipulation focus:border-[#ecb613] focus:outline-none"
          >
            <option value="" className="bg-[#0b0b12] text-zinc-300">Selecciona provincia...</option>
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
                      Equipo propio EAR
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
                  : `Retención ${line.slaHours}h (Confirmación en < 24 h)`}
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
            Presupuesto total estimado (IVA no incluido)
          </p>
          <p className="text-2xl sm:text-3xl font-black text-white">{formatCents(pack.totalCents)}</p>
          <p className="text-xs text-zinc-300">Incluye selección de proveedores compatibles, coordinación y cobertura logística.</p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <div className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs">
            <span className="block text-[10px] font-mono uppercase text-zinc-300">Señal de reserva deducible</span>
            <strong className="text-sm text-[#f5cc4d]">{formatCents(pack.depositCents)}</strong>
          </div>
          <a
            href={`https://wa.me/34693693048?text=${encodeURIComponent(
              `Hola, solicito Propuesta de evento (${pack.priceLockSha256}) para ${pack.input.occasion} en ${pack.input.provinceOrLocation} (${pack.input.pax} pax).`,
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
    
      {/* Proveedores compatibles con ultra-filtracion y calendario Paciente Cero */}
      <div className="space-y-3 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <VanguardRadarIcon size={18} className="text-[#ecb613]" />
            <h4 className="font-syne text-sm sm:text-base font-bold uppercase text-white">
              Proveedores que encajan con tu evento
            </h4>
          </div>
          <a
            href={`/proveedores?provincia=${encodeURIComponent(pack.input.provinceOrLocation)}&pax=${pack.input.pax}`}
            className="text-[11px] font-medium text-[#ecb613] hover:underline"
          >
            Explorar los {matchTotal.toLocaleString('es-ES')} disponibles en /proveedores →
          </a>
        </div>

        {matchLoading && matchedProviders.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3" aria-busy="true" aria-label="Cargando proveedores compatibles">
            {[1, 2, 3, 4].map((slot) => (
              <div key={slot} className="min-h-[196px] rounded-2xl border border-white/10 bg-[#0b0b12] p-4 flex flex-col justify-between animate-pulse">
                <div className="space-y-3">
                  <div className="h-3 w-28 rounded bg-white/10" />
                  <div className="h-4 w-48 rounded bg-white/15" />
                  <div className="h-3 w-full rounded bg-white/10" />
                </div>
                <div className="h-12 w-full rounded-xl bg-white/10" />
              </div>
            ))}
          </div>
        ) : matchedProviders.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#0b0b12] p-5 text-xs text-zinc-300">
            No hay más fichas visibles con estos criterios en la sesión. Pulsa en explorar el catálogo completo en{' '}
            <a href="/proveedores" className="text-[#ecb613] underline">
              /proveedores
            </a>
            .
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {matchedProviders.map((prov) => {
              const catKey = (prov.category || 'servicios').toLowerCase();
              const isSelected =
                sharedDraft.selectedByCategory[catKey]?.slug === prov.slug ||
                sharedDraft.selectedByCategory[catKey]?.id === prov.id;

              return (
                <div
                  key={prov.id}
                  className={`group rounded-2xl border p-4 flex flex-col justify-between gap-3 transition ${
                    isSelected
                      ? 'border-emerald-400/50 bg-[#0b120e]'
                      : 'border-white/10 bg-[#0b0b12] hover:border-[#ecb613]/40'
                  }`}
                >
                  <div className="space-y-3">
                    <ProviderCardMedia src={prov.img} alt={prov.name} category={prov.category} />
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-300">
                          {prov.category} · {prov.municipality ? `${prov.municipality}, ` : ''}
                          {prov.province}
                        </span>
                        <h5 className="text-sm font-bold text-white truncate">{prov.name}</h5>
                      </div>
                      {prov.rating !== null ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#ecb613]/30 bg-[#ecb613]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#ecb613] tabular-nums">
                          <Star className="h-3 w-3" />
                          {prov.rating.toFixed(1)}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="font-semibold text-white">
                        {formatCents(prov.estimatedPriceCents)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-zinc-300">
                        <MapPin className="h-3 w-3 text-[#ecb613]" />
                        {prov.isNeighborFallback
                          ? prov.neighborNotice
                          : `En ${prov.province} (a ${prov.distanceKm} km)`}
                      </span>
                    </div>

                    <p className="text-[11px] text-zinc-400 tabular-nums">
                      {prov.depositNote}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        selectProviderInDraft({
                          id: prov.id,
                          slug: prov.slug,
                          name: prov.name,
                          category: prov.category,
                          province: prov.province,
                          estimatedPriceCents: prov.estimatedPriceCents,
                          requiredDepositCents: prov.retentionHoldCents,
                          distanceKm: prov.distanceKm,
                          isEdwinAgudelo: prov.isEdwinAgudelo,
                        })
                      }
                      className={`flex-1 inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        isSelected
                          ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
                          : 'border-[#ecb613]/45 bg-[#ecb613] text-[#050507] hover:bg-[#f5c83b]'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {isSelected ? 'Elegido' : 'Elegir'}
                    </button>

                    <button
                      type="button"
                      onClick={() => discardProviderInDraft(prov.id)}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-300 hover:border-rose-400/40 hover:text-rose-300 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Descartar
                    </button>

                    <a
                      href={`/proveedores/${encodeURIComponent(prov.slug)}`}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/15 hover:text-white transition"
                    >
                      Ver ficha
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );;
}
