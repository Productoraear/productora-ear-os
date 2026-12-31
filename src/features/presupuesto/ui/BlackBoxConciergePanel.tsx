'use client';

import React, { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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
import { computeBlackBoxPackAction } from '@/app/(public)/presupuesto/blackbox-actions';
import { VanguardRadarIcon } from './VanguardAnimatedIcons';
import type { BlackBoxInput, BlackBoxPackResult } from '@/lib/presupuesto/blackbox-matcher';
import { validateRealEventDate } from '@/lib/presupuesto/presupuesto-engine';
import {
  PROVINCES_52_NEIGHBORS,
  normalizeProvinceKey,
} from '@/lib/matching/neighbor-provinces-geo';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import type {
  CentralitaFallback,
  MatchProvidersResponse,
  MatchedProviderItem,
} from '@/lib/schemas/presupuesto-contract';
import {
  discardProviderInDraft,
  readSharedDraft,
  selectProviderInDraft,
  subscribeSharedDraft,
  updateConfiguratorDraft,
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
  { value: 'ayuntamiento_b2g', label: 'Ayuntamiento / Contratación Pública' },
  { value: 'fiesta_privada', label: 'Fiesta Privada' },
];

function resolveCanonicalProvince(raw: string): string {
  const key = normalizeProvinceKey(raw || 'Madrid');
  return PROVINCES_52_NEIGHBORS[key]?.name ?? (raw || 'Madrid');
}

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
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-none border border-black/10 bg-[#F9F9F9] flex items-center justify-between px-4">
        <div className="space-y-0.5 min-w-0">
          <span className="block text-[11px] font-mono uppercase tracking-wider text-[#E5412D]">
            {category}
          </span>
          <span className="block text-xs font-semibold text-[#050609] truncate">{alt}</span>
        </div>
        <VanguardRadarIcon size={22} className="text-[#52565E] shrink-0" />
      </div>
    );
  }

  /* Excepción 10% Vareno AF LOCK: exclusivamente en medios fotográficos */
  return (
    <div className="relative aspect-[16/9] w-full overflow-hidden rounded-none border border-black/10 bg-[#050609] group/media">
      <img src={src} alt={alt} width={640} height={360} loading="lazy" decoding="async" onError={() => setBroken(true)} className="h-full w-full object-cover transition-transform duration-500 group-hover/media:scale-[1.03]" />
      <div className="pointer-events-none absolute inset-0 bg-[#050609]/25 opacity-0 transition-opacity duration-300 group-hover/media:opacity-100 flex items-center justify-center">
        <div className="relative h-14 w-14 scale-150 transition-transform duration-300 group-hover/media:scale-100">
          <span className="absolute left-0 top-0 h-3 w-3 border-l-2 border-t-2 border-[#FFEEC8]" />
          <span className="absolute right-0 top-0 h-3 w-3 border-r-2 border-t-2 border-[#FFEEC8]" />
          <span className="absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 border-[#FFEEC8]" />
          <span className="absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 border-[#FFEEC8]" />
          <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 bg-[#FFEEC8]" />
        </div>
        <span className="absolute bottom-2 left-2 rounded-[2px] bg-[#050609]/80 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-[#FFEEC8]">
          AF LOCK
        </span>
      </div>
    </div>
  );
}

export function BlackBoxConciergePanel({
  initialPack,
}: {
  initialPack: BlackBoxPackResult;
}): React.JSX.Element {
  const [form, setForm] = useState<BlackBoxInput>(() => ({
    ...initialPack.input,
    provinceOrLocation: resolveCanonicalProvince(initialPack.input.provinceOrLocation),
  }));
  const [pack, setPack] = useState<BlackBoxPackResult>(initialPack);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [matchedProviders, setMatchedProviders] = useState<MatchedProviderItem[]>([]);
  const [matchLoading, setMatchLoading] = useState<boolean>(true);
  const [matchTotal, setMatchTotal] = useState<number>(0);
  const [centralitaFallback, setCentralitaFallback] = useState<CentralitaFallback>({
    active: false,
    phone: CENTRALITA_EAR_OS,
    notice: null,
  });
  const [sharedDraft, setSharedDraft] = useState<SharedPresupuestoDraft>(() => readSharedDraft());
  const [isPending, startTransition] = useTransition();

  const provinceList = useMemo(
    () =>
      Object.values(PROVINCES_52_NEIGHBORS).sort((a, b) =>
        a.name.localeCompare(b.name, 'es')
      ),
    []
  );

  useEffect(() => {
    setSharedDraft(readSharedDraft());
    return subscribeSharedDraft((next) => setSharedDraft(next));
  }, []);

  const dateCheck = useMemo(
    () => validateRealEventDate(form.date, false),
    [form.date]
  );

  const fetchRealMatches = useCallback(
    async (criteria: BlackBoxInput, discardedIds: string[]) => {
      setMatchLoading(true);
      try {
        const params = new URLSearchParams({
          provincia: criteria.provinceOrLocation || 'Madrid',
          pax: String(criteria.pax || 100),
          presupuestoMaxCents: String(
            Math.round((criteria.targetBudgetEur || 12000) * 100)
          ),
          limit: '6',
        });
        const check = validateRealEventDate(criteria.date, false);
        if (check.ok) {
          params.set('fecha', check.isoDate);
        }
        if (discardedIds.length > 0) {
          params.set('excludeIds', discardedIds.join(','));
        }
        const res = await fetch(`/api/proveedores/match?${params.toString()}`, {
          signal: AbortSignal.timeout(8000),
        });
        const json = (await res.json()) as Partial<MatchProvidersResponse> & {
          error?: string;
        };
        if (res.ok && json.ok && Array.isArray(json.providers)) {
          setMatchedProviders(json.providers);
          setMatchTotal(
            typeof json.total === 'number' ? json.total : json.providers.length
          );
          if (json.centralitaFallback) {
            setCentralitaFallback(json.centralitaFallback);
          } else {
            setCentralitaFallback({
              active: json.providers.length === 0,
              phone: CENTRALITA_EAR_OS,
              notice:
                json.providers.length === 0
                  ? `Sin disponibilidad automática en la zona. Nuestro equipo coordina alternativas en el ${CENTRALITA_EAR_OS}.`
                  : null,
            });
          }
        }
      } catch {
        setCentralitaFallback({
          active: true,
          phone: CENTRALITA_EAR_OS,
          notice: `Consulta temporalmente limitada. Atención directa en Centralita ${CENTRALITA_EAR_OS}.`,
        });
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
    if (!dateCheck.ok) {
      setErrorMsg(dateCheck.reason);
      return;
    }

    startTransition(async () => {
      try {
        const next = await computeBlackBoxPackAction(form);
        setPack(next);
        updateConfiguratorDraft({
          occasion: form.occasion,
          province: form.provinceOrLocation,
          eventDate: form.date,
          pax: form.pax,
          totalBudgetCents: Math.round(form.targetBudgetEur * 100),
          endHour: form.endHour,
          isOutdoor: form.isOutdoor,
          clientProvidesLodging: form.clientProvidesLodging,
        });
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Error validando los parámetros del pack.'
        );
      }
    });
  };

  return (
    <div className="w-full max-w-full overflow-hidden rounded-none border border-black/10 bg-[#FFFFFF] p-4 sm:p-8 text-[#050609] space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-black/10 pb-5">
        <div className="min-w-0 space-y-1">
          <div className="inline-flex items-center gap-2 rounded-[2px] border border-[#E5412D]/25 bg-[#F9F9F9] px-3 py-1 spector-mono text-[11px] uppercase tracking-[0.12em] text-[#E5412D]">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>Opción A · Pack Llave en Mano · 5 Entradas Ampliables</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-medium tracking-[-0.03em] text-[#050609]">
            Propuesta Integral Cerrada
          </h2>
          <p className="text-xs sm:text-sm text-[#52565E]">
            Calcula tu pack completo con proveedores verificados en las 52 provincias y ahorro estimado de conjunto.
          </p>
        </div>
        <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#52565E]">
            Referencia de cálculo
          </span>
          <code className="rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2.5 py-1 text-xs font-mono text-[#050609]">
            {pack.priceLockSha256}
          </code>
        </div>
      </div>

      {/* Formulario de 5 entradas mínimas ampliables */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <label className="min-w-0 space-y-1.5 text-xs">
            <span className="block spector-mono font-semibold uppercase tracking-wider text-[#050609]">
              1. Ocasión
            </span>
            <select
              value={form.occasion}
              onChange={(e) =>
                setForm({
                  ...form,
                  occasion: e.target.value as BlackBoxInput['occasion'],
                })
              }
              className="w-full min-h-[44px] rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 text-sm text-[#050609] focus:border-[#E5412D] focus:outline-none"
            >
              {OCCASION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="min-w-0 space-y-1.5 text-xs">
            <span className="block spector-mono font-semibold uppercase tracking-wider text-[#050609]">
              2. Fecha
            </span>
            <input
              type="date"
              required
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              className="w-full min-h-[44px] rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 text-sm text-[#050609] [color-scheme:light] focus:border-[#E5412D] focus:outline-none"
            />
          </label>

          <label className="min-w-0 space-y-1.5 text-xs">
            <span className="block spector-mono font-semibold uppercase tracking-wider text-[#050609]">
              3. Provincia (52 reales)
            </span>
            <select
              value={form.provinceOrLocation}
              onChange={(e) =>
                setForm({ ...form, provinceOrLocation: e.target.value })
              }
              required
              aria-label="Provincia del evento"
              className="w-full rounded-[2px] border border-black/15 bg-[#FFFFFF] min-h-[44px] px-3.5 py-2 text-sm text-[#050609] touch-manipulation focus:border-[#E5412D] focus:outline-none"
            >
              {provinceList.map((prov) => (
                <option
                  key={prov.slug}
                  value={prov.name}
                  className="bg-[#FFFFFF] text-[#050609]"
                >
                  {prov.name}
                </option>
              ))}
            </select>
          </label>

          <label className="min-w-0 space-y-1.5 text-xs">
            <span className="block spector-mono font-semibold uppercase tracking-wider text-[#050609]">
              4. Invitados (Aforo)
            </span>
            <input
              type="number"
              required
              min={10}
              max={2000}
              value={form.pax}
              onChange={(e) =>
                setForm({
                  ...form,
                  pax: Math.max(10, Number(e.target.value) || 10),
                })
              }
              className="w-full min-h-[44px] rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 text-sm text-[#050609] focus:border-[#E5412D] focus:outline-none"
            />
          </label>

          <label className="min-w-0 space-y-1.5 text-xs">
            <span className="block spector-mono font-semibold uppercase tracking-wider text-[#050609]">
              5. Presupuesto (€)
            </span>
            <input
              type="number"
              required
              min={350}
              max={500000}
              value={form.targetBudgetEur}
              onChange={(e) =>
                setForm({
                  ...form,
                  targetBudgetEur: Math.max(350, Number(e.target.value) || 350),
                })
              }
              className="w-full min-h-[44px] rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 text-sm text-[#050609] focus:border-[#E5412D] focus:outline-none"
            />
          </label>
        </div>

        {/* Entradas ampliables opcionales */}
        <div className="rounded-none border border-black/10 bg-[#F9F9F9] px-4 py-3 space-y-3">
          <button
            type="button"
            onClick={() => setShowAdvanced((prev) => !prev)}
            className="flex w-full items-center justify-between text-xs font-medium text-[#050609] hover:text-[#E5412D] cursor-pointer"
          >
            <span>Ampliar detalles opcionales (horario de cierre, exterior, alojamiento)</span>
            {showAdvanced ? (
              <ChevronUp className="h-4 w-4 text-[#E5412D]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#E5412D]" />
            )}
          </button>

          {showAdvanced ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-black/10 text-xs">
              <label className="space-y-1">
                <span className="block text-[#52565E]">Hora estimada de fin</span>
                <select
                  value={form.endHour ?? 22}
                  onChange={(e) =>
                    setForm({ ...form, endHour: Number(e.target.value) })
                  }
                  className="w-full min-h-[40px] rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 text-xs text-[#050609]"
                >
                  <option value={20}>20:00 (Tarde)</option>
                  <option value={22}>22:00 (Cena)</option>
                  <option value={0}>00:00 (Medianoche)</option>
                  <option value={1}>01:00 AM (Madrugada)</option>
                  <option value={3}>03:00 AM (Cierre nocturno)</option>
                </select>
              </label>

              <label className="flex items-center gap-2.5 pt-5 text-[#050609] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.isOutdoor)}
                  onChange={(e) =>
                    setForm({ ...form, isOutdoor: e.target.checked })
                  }
                  className="h-4 w-4 rounded accent-[#E5412D]"
                />
                <span>Celebración al aire libre / jardín</span>
              </label>

              <label className="flex items-center gap-2.5 pt-5 text-[#050609] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.clientProvidesLodging)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      clientProvidesLodging: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded accent-[#E5412D]"
                />
                <span>El cliente proporciona alojamiento al equipo</span>
              </label>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="text-xs text-[#52565E] space-y-0.5">
            <p className="font-medium text-[#050609]">{pack.acousticHeadline}</p>
            <p className="text-[11px] text-[#52565E]">{pack.acousticDescription}</p>
          </div>
          <button
            type="submit"
            disabled={isPending || !dateCheck.ok}
            className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-5 py-2.5 spector-mono text-xs font-semibold uppercase tracking-[0.08em] text-[#FFFFFF] transition-colors hover:bg-[#c93523] disabled:opacity-60 cursor-pointer"
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            <span>
              {isPending ? 'Calculando Pack...' : 'Actualizar Pack Llave en Mano'}
            </span>
          </button>
        </div>
      </form>

      <div className="min-h-[44px]">
        {!dateCheck.ok ? (
          <div role="alert" className="min-h-[44px] rounded-[2px] border border-red-700/30 bg-red-50 p-3 text-xs text-red-800">
            {dateCheck.reason}
          </div>
        ) : errorMsg ? (
          <div role="alert" className="min-h-[44px] rounded-[2px] border border-red-700/30 bg-red-50 p-3 text-xs text-red-800">
            {errorMsg}
          </div>
        ) : null}
      </div>

      {/* Líneas del Pack con Protección de presupuesto */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {pack.lines.map((line) => (
          <div
            key={line.category}
            className="min-w-0 rounded-none border border-black/10 bg-[#F9F9F9] p-4 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-[#E5412D]">
                    {line.category}
                  </span>
                  {line.blurLocked ? (
                    <span className="inline-flex items-center gap-1 rounded-[2px] border border-black/10 bg-[#FFFFFF] px-2 py-0.5 text-[10px] font-mono text-[#52565E]">
                      <Lock className="h-3 w-3" />
                      Protección de presupuesto
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-[2px] border border-emerald-700/25 bg-emerald-50 px-2 py-0.5 text-[10px] font-mono text-emerald-800">
                      Equipo técnico propio
                    </span>
                  )}
                </div>
                <p className="text-sm font-semibold text-[#050609] break-words">
                  {line.maskedLabel}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-bold text-[#050609] font-mono tabular-nums">
                  {formatCents(line.lineTotalCents)}
                </p>
                <p className="text-[11px] font-mono text-[#52565E]">{line.unit}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#52565E] border-t border-black/10 pt-2">
              <span className="inline-flex items-center gap-1">
                {line.bookingMode === 'INSTANT_BOOK' ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                ) : (
                  <Clock className="h-3.5 w-3.5 text-[#E5412D]" />
                )}
                {line.bookingMode === 'INSTANT_BOOK'
                  ? 'Confirmación inmediata'
                  : `Confirmación en ventana de ${line.slaHours} horas`}
              </span>
              <span className="font-mono text-[#52565E] break-words">
                {line.logisticsOriginLabel}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Liquidación Total + Comparativa ahorro Pack vs A medida + Centralita */}
      <div className="rounded-none border border-[#E5412D]/40 bg-[#F9F9F9] p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <p className="text-xs font-mono uppercase tracking-wider text-[#52565E]">
            Opción A · Pack recomendado llave en mano (IVA incluido:{' '}
            {formatCents(pack.optionComparison.optionA.totalCents)})
          </p>
          <p className="text-2xl sm:text-3xl font-semibold text-[#050609] font-mono tabular-nums">
            {formatCents(pack.optionComparison.optionA.baseCents)} + IVA
          </p>
          <p className="text-xs text-[#52565E]">
            {pack.travelLabel}
            {pack.lodgingLabel && pack.lodgingCents > 0
              ? ` · ${pack.lodgingLabel}: +${formatCents(pack.lodgingCents)}`
              : ''}
          </p>
          {pack.packSavingsCents > 0 ? (
            <p className="inline-flex items-center gap-1.5 rounded-[2px] border border-emerald-700/25 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-800">
              Ahorro estimado frente a selección suelta:{' '}
              {formatCents(pack.packSavingsCents)}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <div className="rounded-[2px] border border-black/10 bg-[#FFFFFF] px-3.5 py-2 text-xs">
            <span className="block text-[10px] font-mono uppercase text-[#52565E]">
              Señal de reserva deducible
            </span>
            <strong className="text-sm font-mono text-[#E5412D]">
              {formatCents(pack.depositCents)}
            </strong>
          </div>
          <a
            href={`https://wa.me/34693693048?text=${encodeURIComponent(
              `Hola, solicito propuesta (${pack.priceLockSha256}) para ${pack.input.occasion} en ${pack.input.provinceOrLocation} (${pack.input.pax} pax).`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-[2px] border border-black/15 bg-[#050609] px-4 py-2 spector-mono text-xs uppercase text-[#FFFFFF] hover:bg-[#E5412D] hover:border-[#E5412D] transition-colors"
          >
            <PhoneCall className="h-4 w-4" />
            <span>Centralita {pack.centralitaDisplay}</span>
          </a>
        </div>
      </div>

      {/* Proveedores compatibles reales */}
      <div className="space-y-3 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <VanguardRadarIcon size={18} className="text-[#E5412D]" />
            <h3 className="font-sans text-sm sm:text-base font-semibold tracking-[-0.02em] text-[#050609]">
              Proveedores que encajan con tu evento
            </h3>
          </div>
          <a
            href={`/proveedores?provincia=${encodeURIComponent(
              pack.input.provinceOrLocation
            )}&pax=${pack.input.pax}`}
            className="text-[11px] font-mono text-[#E5412D] hover:underline"
          >
            Explorar los {matchTotal.toLocaleString('es-ES')} disponibles →
          </a>
        </div>

        {centralitaFallback.active && centralitaFallback.notice ? (
          <div className="min-h-[48px] rounded-[2px] border border-[#E5412D]/35 bg-[#F9F9F9] p-4 text-xs text-[#050609] flex flex-wrap items-center justify-between gap-3">
            <span>{centralitaFallback.notice}</span>
            <a
              href="tel:+34693693048"
              className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#E5412D] px-3 py-1.5 font-mono font-semibold text-[#FFFFFF]"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              {CENTRALITA_EAR_OS}
            </a>
          </div>
        ) : null}

        {matchLoading && matchedProviders.length === 0 ? (
          <div
            className="grid grid-cols-1 md:grid-cols-2 gap-3"
            aria-busy="true"
            aria-label="Cargando proveedores compatibles"
          >
            {[1, 2, 3, 4].map((slot) => (
              <div
                key={slot}
                className="min-h-[196px] rounded-none border border-black/10 bg-[#F9F9F9] p-4 flex flex-col justify-between animate-pulse"
              >
                <div className="space-y-3">
                  <div className="h-3 w-28 rounded bg-black/10" />
                  <div className="h-4 w-48 rounded bg-black/10" />
                  <div className="h-3 w-full rounded bg-black/5" />
                </div>
                <div className="h-12 w-full rounded-[2px] bg-black/10" />
              </div>
            ))}
          </div>
        ) : matchedProviders.length === 0 ? (
          <div className="min-h-[72px] rounded-none border border-black/10 bg-[#F9F9F9] p-5 text-xs text-[#52565E] flex flex-wrap items-center justify-between gap-3">
            <span>
              No hay coincidencias directas en este filtro. Atendemos tu solicitud en Centralita{' '}
              <strong className="text-[#050609]">{CENTRALITA_EAR_OS}</strong> o explora{' '}
              <a href="/proveedores" className="text-[#E5412D] underline">
                el directorio completo
              </a>
              .
            </span>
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
                  className={`group rounded-none border p-4 flex flex-col justify-between gap-3 transition-colors ${
                    isSelected
                      ? 'border-emerald-700/50 bg-emerald-50/40'
                      : 'border-black/10 bg-[#FFFFFF] hover:border-[#E5412D]'
                  }`}
                >
                  <div className="space-y-3">
                    <ProviderCardMedia
                      src={prov.img}
                      alt={prov.name}
                      category={prov.category}
                    />
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[11px] font-mono uppercase tracking-wider text-[#52565E]">
                          {prov.category} ·{' '}
                          {prov.municipality ? `${prov.municipality}, ` : ''}
                          {prov.province}
                        </span>
                        <h4 className="text-sm font-semibold text-[#050609] truncate">
                          {prov.name}
                        </h4>
                      </div>
                      {prov.rating !== null ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-black/10 bg-[#F9F9F9] px-2 py-0.5 text-[11px] font-mono font-semibold text-[#050609] tabular-nums">
                          <Star className="h-3 w-3 text-[#E5412D]" />
                          {prov.rating.toFixed(1)}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="font-mono font-semibold text-[#050609]">
                        {formatCents(prov.estimatedPriceCents)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#52565E]">
                        <MapPin className="h-3 w-3 text-[#E5412D]" />
                        {prov.isNeighborFallback
                          ? prov.neighborNotice
                          : `En ${prov.province} (a ${prov.distanceKm} km)`}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#52565E] tabular-nums">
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
                      className={`flex-1 inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[2px] border px-3 py-2 spector-mono text-xs font-semibold uppercase tracking-[0.04em] transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-emerald-700/40 bg-emerald-50 text-emerald-800'
                          : 'border-[#050609] bg-[#050609] text-[#FFFFFF] hover:bg-[#E5412D] hover:border-[#E5412D]'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {isSelected ? 'Elegido' : 'Elegir'}
                    </button>

                    <button
                      type="button"
                      onClick={() => discardProviderInDraft(prov.id)}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[2px] border border-black/15 bg-[#FFFFFF] px-3 py-2 text-xs font-medium text-[#52565E] hover:border-red-700 hover:text-red-700 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Descartar
                    </button>

                    <a
                      href={`/proveedores/${encodeURIComponent(prov.slug)}`}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-[2px] border border-black/15 bg-[#F9F9F9] px-3 py-2 text-xs font-medium text-[#050609] hover:border-[#E5412D] transition-colors"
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
  );
}
