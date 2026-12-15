'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Clock,
  ExternalLink,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  Unlock,
  Users,
} from 'lucide-react';
import { PROVINCES_52_NEIGHBORS } from '@/lib/matching/neighbor-provinces-geo';
import {
  matchSmartBundle,
  type PartidaCandidateMatch,
} from '@/lib/matching/smart-bundle-matcher';
import {
  rebalanceLockedBudget,
  type PartidaItem,
  type RoleContext,
} from '@/lib/pricing/locked-budget-rebalancer';
import {
  computeOperationalSlaDeadline,
  computeTwoStageDeposit,
} from '@/lib/pricing/two-stage-deposit-engine';
import type { BookingLineItemInput } from '@/lib/schemas/marketplace-booking-contract';

export type DynamicRoleContext = RoleContext;

interface DynamicRoleBreakdownPanelProps {
  initialRole: DynamicRoleContext;
  initialProvince: string;
  initialDate?: string;
  initialPax?: number;
  initialBudgetEur?: number;
  initialArtistSlug?: string;
  initialProviderSlug?: string;
}

interface PartidaTemplate {
  id: string;
  label: string;
  category: string;
  weight: number;
  paxSensitive?: boolean;
}

const ROLE_TEMPLATES: Record<DynamicRoleContext, readonly PartidaTemplate[]> = {
  particular: [
    { id: 'artista', label: 'Artista / Serenata', category: 'musica', weight: 0.6 },
    { id: 'sonido', label: 'Sonido profesional', category: 'sonido', weight: 0.25, paxSensitive: true },
    { id: 'desplazamiento', label: 'Desplazamiento', category: 'transporte', weight: 0.15, paxSensitive: true },
  ],
  boda: [
    { id: 'finca', label: 'Finca / Espacio', category: 'finca', weight: 0.22 },
    { id: 'catering', label: 'Catering / Banquete', category: 'catering', weight: 0.30, paxSensitive: true },
    { id: 'ceremonia', label: 'Ceremonia musical', category: 'musica', weight: 0.04 },
    { id: 'coctel', label: 'Cóctel en directo', category: 'musica', weight: 0.04 },
    { id: 'show', label: 'Show central / Banda', category: 'musica', weight: 0.08 },
    { id: 'dj', label: 'DJ y discomóvil', category: 'musica', weight: 0.04 },
    { id: 'sonido', label: 'Sonido e iluminación', category: 'sonido', weight: 0.06, paxSensitive: true },
    { id: 'foto', label: 'Fotografía', category: 'foto', weight: 0.06 },
    { id: 'video', label: 'Vídeo cinematográfico', category: 'foto', weight: 0.05 },
    { id: 'flores', label: 'Decoración floral', category: 'decoracion', weight: 0.04 },
    { id: 'planner', label: 'Wedding Planner', category: 'wedding', weight: 0.03 },
    { id: 'transporte', label: 'Transporte invitados', category: 'transporte', weight: 0.02, paxSensitive: true },
    { id: 'seating', label: 'Protocolo y Seating', category: 'servicios', weight: 0.01 },
    { id: 'coordinacion', label: 'Coordinación técnica', category: 'servicios', weight: 0.01 },
  ],
  empresa: [
    { id: 'espacio', label: 'Espacio corporativo', category: 'finca', weight: 0.28 },
    { id: 'catering', label: 'Catering ejecutivo', category: 'catering', weight: 0.32, paxSensitive: true },
    { id: 'sonido', label: 'Sonido y microfonía', category: 'sonido', weight: 0.14, paxSensitive: true },
    { id: 'musica', label: 'Música / Show', category: 'musica', weight: 0.12 },
    { id: 'iluminacion', label: 'Iluminación de marca', category: 'sonido', weight: 0.08 },
    { id: 'regiduria', label: 'Regiduría y producción', category: 'servicios', weight: 0.06 },
  ],
  b2g: [
    { id: 'artistica', label: 'Contratación artística / Fiestas patronales', category: 'musica', weight: 0.45 },
    { id: 'sonido', label: 'Sonorización homologada', category: 'sonido', weight: 0.25, paxSensitive: true },
    { id: 'escenario', label: 'Escenario e iluminación', category: 'servicios', weight: 0.20 },
    { id: 'seguridad', label: 'Seguridad y coordinación técnica', category: 'servicios', weight: 0.10 },
  ],
  gran_produccion: [
    { id: 'direccion', label: 'Dirección técnica', category: 'servicios', weight: 0.10 },
    { id: 'escenario', label: 'Escenario principal', category: 'servicios', weight: 0.16 },
    { id: 'pa', label: 'Line Array PA', category: 'sonido', weight: 0.16, paxSensitive: true },
    { id: 'dmx', label: 'Iluminación DMX', category: 'sonido', weight: 0.12 },
    { id: 'led', label: 'Pantallas LED', category: 'servicios', weight: 0.12 },
    { id: 'generadores', label: 'Generadores y acometida', category: 'servicios', weight: 0.08 },
    { id: 'camerinos', label: 'Camerinos y hospitalidad', category: 'catering', weight: 0.06, paxSensitive: true },
    { id: 'seguridad', label: 'Seguridad y vallas', category: 'servicios', weight: 0.07 },
    { id: 'flota', label: 'Transporte flota', category: 'transporte', weight: 0.07, paxSensitive: true },
    { id: 'carga', label: 'Personal de carga (35–65 partidas modulares)', category: 'servicios', weight: 0.06 },
  ],
};

const DEFAULT_BUDGET_BY_ROLE_CENTS: Record<DynamicRoleContext, number> = {
  particular: 85000,
  boda: 1200000,
  empresa: 600000,
  b2g: 950000,
  gran_produccion: 2500000,
};

function buildInitialPartidas(
  role: DynamicRoleContext,
  totalCents: number
): PartidaItem[] {
  const templates = ROLE_TEMPLATES[role];
  let allocated = 0;
  return templates.map((tpl, idx) => {
    const isLast = idx === templates.length - 1;
    const amountCents = isLast
      ? Math.max(0, totalCents - allocated)
      : Math.round(totalCents * tpl.weight);
    allocated += amountCents;
    return {
      id: tpl.id,
      label: tpl.label,
      category: tpl.category,
      weight: tpl.weight,
      amountCents,
      locked: false,
      paxSensitive: Boolean(tpl.paxSensitive),
    };
  });
}

function isValidCalendarDate(dateStr: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return 'Formato de fecha inválido.';
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return 'La fecha seleccionada no existe en el calendario.';
  }
  const today = new Date();
  const todayUtc = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate()
  );
  if (dt.getTime() < todayUtc) {
    return 'Selecciona una fecha futura o marca "Solo estoy explorando".';
  }
  return null;
}

function formatEur(cents: number): string {
  return `${(cents / 100).toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}

export function DynamicRoleBreakdownPanel({
  initialRole,
  initialProvince,
  initialDate = '2027-06-19',
  initialPax = 100,
  initialBudgetEur,
  initialArtistSlug,
  initialProviderSlug,
}: DynamicRoleBreakdownPanelProps): React.JSX.Element {
  const startingBudgetCents =
    initialBudgetEur && initialBudgetEur >= 350
      ? Math.round(initialBudgetEur * 100)
      : DEFAULT_BUDGET_BY_ROLE_CENTS[initialRole];

  const [role, setRole] = useState<DynamicRoleContext>(initialRole);
  const [province, setProvince] = useState<string>(initialProvince || 'Madrid');
  const [eventDate, setEventDate] = useState<string>(initialDate);
  const [exploring, setExploring] = useState<boolean>(false);
  const [pax, setPax] = useState<number>(initialPax);
  const [totalBudgetCents, setTotalBudgetCents] =
    useState<number>(startingBudgetCents);
  const [extras, setExtras] = useState({
    allergens: false,
    accommodation: false,
    verifiedOnly2025: true,
    lateNightEnd: false,
  });
  const [partidas, setPartidas] = useState<PartidaItem[]>(() =>
    buildInitialPartidas(initialRole, startingBudgetCents)
  );
  const [balanceWarning, setBalanceWarning] = useState<string | null>(null);
  const [selectedProviders, setSelectedProviders] = useState<
    Record<string, BookingLineItemInput>
  >(() => {
    const init: Record<string, BookingLineItemInput> = {};
    if (initialArtistSlug === 'edwin-agudelo' || initialRole === 'particular') {
      init.artista = {
        providerSlug: 'edwin-agudelo',
        providerName: 'Edwin Agudelo (Solista / Gala)',
        category: 'musica',
        province: initialProvince || 'Madrid',
        totalServiceCents: 55000,
        providerRequiredDepositCents: 27500,
        distanceKm: 0,
        isEdwinAgudelo: true,
      };
    }
    if (initialProviderSlug && initialProviderSlug !== 'edwin-agudelo') {
      init.finca = {
        providerSlug: initialProviderSlug,
        providerName: initialProviderSlug,
        category: 'finca',
        province: initialProvince || 'Madrid',
        totalServiceCents: 320000,
        providerRequiredDepositCents: 50000,
        fallbackCandidateSlug: 'alternativa-homologada-provincia',
        distanceKm: 18,
        isEdwinAgudelo: false,
      };
    }
    return init;
  });
  const [dir3Code, setDir3Code] = useState('');
  const [lockLoading, setLockLoading] = useState(false);
  const [lockResult, setLockResult] = useState<string | null>(null);
  const [lockError, setLockError] = useState<string | null>(null);

  const provinceList = useMemo(
    () =>
      Object.values(PROVINCES_52_NEIGHBORS).sort((a, b) =>
        a.name.localeCompare(b.name, 'es')
      ),
    []
  );

  const dateValidationError = exploring ? null : isValidCalendarDate(eventDate);

  const applyRebalance = (
    nextPartidas: PartidaItem[],
    nextBudgetCents: number,
    nextPax: number,
    nextRole: DynamicRoleContext
  ) => {
    const result = rebalanceLockedBudget({
      totalBudgetCents: nextBudgetCents,
      pax: nextPax,
      roleContext: nextRole,
      partidas: nextPartidas,
    });
    setPartidas(result.partidas.length > 0 ? result.partidas : nextPartidas);
    setBalanceWarning(result.ok ? null : (result.errorMessage ?? null));
  };

  const handleRoleChange = (nextRole: DynamicRoleContext) => {
    const nextBudget = DEFAULT_BUDGET_BY_ROLE_CENTS[nextRole];
    setRole(nextRole);
    setTotalBudgetCents(nextBudget);
    const fresh = buildInitialPartidas(nextRole, nextBudget);
    applyRebalance(fresh, nextBudget, pax, nextRole);
  };

  const handleGlobalBudgetChange = (eurValue: string) => {
    const parsed = Number(eurValue.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const nextCents = Math.round(parsed * 100);
    setTotalBudgetCents(nextCents);
    applyRebalance(partidas, nextCents, pax, role);
  };

  const handlePaxChange = (rawPax: string) => {
    const parsed = Math.max(1, Math.min(20000, Number(rawPax) || 1));
    setPax(parsed);
    applyRebalance(partidas, totalBudgetCents, parsed, role);
  };

  const toggleLock = (id: string) => {
    const updated = partidas.map((p) =>
      p.id === id ? { ...p, locked: !p.locked } : p
    );
    applyRebalance(updated, totalBudgetCents, pax, role);
  };

  const handlePartidaAmountChange = (id: string, eurValue: string) => {
    const parsed = Number(eurValue.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const nextAmount = Math.round(parsed * 100);
    const updated = partidas.map((p) =>
      p.id === id ? { ...p, amountCents: nextAmount, locked: true } : p
    );
    applyRebalance(updated, totalBudgetCents, pax, role);
  };

  const smartBundle = useMemo(
    () =>
      matchSmartBundle({
        roleContext: role,
        eventDate: exploring ? null : eventDate,
        exploring,
        province,
        pax,
        totalBudgetCents,
        extras,
        partidas: partidas.map((p) => ({
          id: p.id,
          label: p.label,
          category: p.category,
          amountCents: p.amountCents,
          locked: p.locked,
        })),
      }),
    [role, exploring, eventDate, province, pax, totalBudgetCents, extras, partidas]
  );

  const matchByPartidaId = useMemo(() => {
    const map = new Map<string, PartidaCandidateMatch>();
    for (const m of smartBundle.matches) {
      map.set(m.partidaId, m);
    }
    return map;
  }, [smartBundle.matches]);

  const lineItems: BookingLineItemInput[] = useMemo(() => {
    const values = Object.values(selectedProviders);
    if (values.length > 0) return values;
    return [
      {
        providerSlug: 'seleccion-catalogo-ear',
        providerName: 'Proveedor Homologado de Catálogo',
        category: role === 'b2g' ? 'produccion' : 'catering',
        province,
        totalServiceCents: Math.min(totalBudgetCents, 280000),
        providerRequiredDepositCents: 30000,
        fallbackCandidateSlug: 'alternativa-homologada-provincia',
        distanceKm: 12,
        isEdwinAgudelo: false,
      },
    ];
  }, [province, role, selectedProviders, totalBudgetCents]);

  const twoStage = useMemo(
    () =>
      computeTwoStageDeposit(
        lineItems,
        exploring ? undefined : eventDate
      ),
    [lineItems, exploring, eventDate]
  );

  const slaPreview = useMemo(
    () => computeOperationalSlaDeadline(new Date(), 'Europe/Madrid'),
    []
  );

  const b2gExceeded = role === 'b2g' && !smartBundle.b2gMinorContractEligible;
  const maxExceeded = totalBudgetCents > 100_000_000;

  const handleMultiLock = async () => {
    if (dateValidationError) {
      setLockError(dateValidationError);
      return;
    }
    setLockLoading(true);
    setLockError(null);
    setLockResult(null);

    try {
      const res = await fetch('/api/reservar/multi-lock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: `ear-${role}-${eventDate}-${lineItems.length}-${Date.now()}`,
          eventDate: exploring ? '2027-06-19' : eventDate,
          eventProvince: province,
          pax,
          roleContext: role,
          items: lineItems,
          action: 'CREATE_HOLD',
        }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        errorCode?: string;
        slaWindow?: { deadlineIso?: string };
      };
      if (!res.ok || !json.ok) {
        setLockError(json.error ?? `Error (${json.errorCode ?? res.status})`);
        return;
      }
      setLockResult(
        `Retención registrada (${formatEur(
          twoStage.totalRetentionHoldCents
        )}). Confirmación antes de ${new Date(
          json.slaWindow?.deadlineIso ?? slaPreview.deadlineIso
        ).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })}.`
      );
    } catch (err) {
      setLockError(
        err instanceof Error ? err.message : 'Error de red al registrar retención'
      );
    } finally {
      setLockLoading(false);
    }
  };

  return (
    <section
      aria-label="Configurador inteligente de 5 datos maestros y partidas dinámicas"
      className="rounded-3xl border border-[#ecb613]/25 bg-[#07070B] p-6 sm:p-8 text-[#FFFBF2] space-y-6"
    >
      {/* 1. CABECERA DE 5 DATOS MAESTROS */}
      <div className="border-b border-white/10 pb-5 space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#ecb613]">
              5 Datos Maestros · Partidas Dinámicas · 2 Tramos
            </p>
            <h2 className="mt-1 font-serif text-2xl sm:text-3xl">
              Planificador Inteligente de Evento
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                ['particular', 'Artista / Serenata (3)'],
                ['boda', 'Boda Completa (14)'],
                ['empresa', 'Corporativo (6)'],
                ['b2g', 'Ayuntamiento / B2G'],
                ['gran_produccion', 'Gran Producción (35–65)'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => handleRoleChange(key)}
                className={`rounded-[2px] border px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                  role === key
                    ? 'border-[#ecb613] bg-[#ecb613] text-[#080807] font-bold'
                    : 'border-white/15 bg-black/40 text-[#BDBAB3] hover:border-[#ecb613]/50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 5 INPUTS MAESTROS */}
        <div className="grid gap-3 rounded-2xl border border-white/10 bg-black/40 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 flex items-center gap-1 font-mono text-[11px] uppercase text-[#ecb613]">
              <Calendar className="h-3.5 w-3.5" />
              2. Fecha del evento
            </label>
            <input
              type="date"
              disabled={exploring}
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-xs text-white disabled:opacity-40"
            />
            <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[#BDBAB3]">
              <input
                type="checkbox"
                checked={exploring}
                onChange={(e) => setExploring(e.target.checked)}
                className="accent-[#ecb613]"
              />
              Solo estoy explorando
            </label>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 font-mono text-[11px] uppercase text-[#ecb613]">
              <MapPin className="h-3.5 w-3.5" />
              3. Provincia (52 reales)
            </label>
            <select
              value={province}
              onChange={(e) => setProvince(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-xs text-white"
            >
              {provinceList.map((prov) => (
                <option key={prov.slug} value={prov.name}>
                  {prov.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 font-mono text-[11px] uppercase text-[#ecb613]">
              <Users className="h-3.5 w-3.5" />
              4. Invitados (PAX)
            </label>
            <input
              type="number"
              min={1}
              max={20000}
              value={pax}
              onChange={(e) => handlePaxChange(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-xs font-bold text-white"
            />
          </div>

          <div>
            <label className="mb-1 block font-mono text-[11px] uppercase text-[#ecb613]">
              5. Presupuesto Global (€)
            </label>
            <input
              type="number"
              min={350}
              step={50}
              value={Math.round(totalBudgetCents / 100)}
              onChange={(e) => handleGlobalBudgetChange(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-xs font-bold text-white"
            />
          </div>
        </div>

        {/* CHIPS OPCIONALES DE EXTRAS */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(
            [
              ['allergens', 'Celíacos / Alérgenos'],
              ['accommodation', 'Con alojamiento'],
              ['verifiedOnly2025', 'Solo tarifa confirmada >= 2025'],
            ] as const
          ).map(([key, label]) => {
            const active = extras[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() =>
                  setExtras((prev) => ({ ...prev, [key]: !prev[key] }))
                }
                className={`rounded-full border px-3 py-1 text-[11px] transition-colors ${
                  active
                    ? 'border-[#ecb613] bg-[#ecb613]/15 text-[#ecb613]'
                    : 'border-white/15 text-[#BDBAB3] hover:border-white/35'
                }`}
              >
                {label}
              </button>
            );
          })}

          {smartBundle.requiredDependencies.length > 0 ? (
            <span className="ml-auto font-mono text-[11px] text-amber-300">
              Dependencias activadas: {smartBundle.requiredDependencies.join(', ')}
            </span>
          ) : null}
        </div>
      </div>

      {/* ALERTAS DE VALIDACIÓN */}
      {dateValidationError ? (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{dateValidationError}</span>
        </div>
      ) : null}

      {b2gExceeded ? (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Supera el umbral de contrato menor Art. 118 LCSP (14.250,00 €). Requiere procedimiento de licitación abierta.
          </span>
        </div>
      ) : null}

      {maxExceeded ? (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>El presupuesto supera el límite máximo operativo de 1.000.000,00 €.</span>
        </div>
      ) : null}

      {balanceWarning && !b2gExceeded && !maxExceeded ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{balanceWarning}</span>
        </div>
      ) : null}

      {/* CAMPO B2G DIR3 */}
      {role === 'b2g' ? (
        <div className="grid gap-4 rounded-2xl border border-[#ecb613]/30 bg-black/40 p-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-mono text-[11px] uppercase text-[#ecb613]">
              Código DIR3 / Órgano Gestor (FACe)
            </label>
            <input
              type="text"
              value={dir3Code}
              onChange={(e) => setDir3Code(e.target.value)}
              placeholder="Ej. L01280796"
              className="w-full rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="flex items-center gap-3 text-xs text-[#BDBAB3]">
            <Building2 className="h-5 w-5 shrink-0 text-[#ecb613]" />
            <span>
              Contrato menor Art. 118 LCSP validado hasta{' '}
              <strong className="text-white">14.250,00 €</strong> (+IVA).
            </span>
          </div>
        </div>
      ) : null}

      {/* PARTIDAS CON CANDADO + CANDIDATOS ÓPTIMOS EN VIVO */}
      <div className="grid gap-3 md:grid-cols-2">
        {partidas.map((p) => {
          const match = matchByPartidaId.get(p.id);
          const cuotaEur = Math.round(p.amountCents / 100);
          const filterHref = `/proveedores?categoria=${encodeURIComponent(
            p.category
          )}&provincia=${encodeURIComponent(
            province
          )}&presupuestoMax=${cuotaEur}&fecha=${encodeURIComponent(
            exploring ? '' : eventDate
          )}&pax=${pax}`;

          return (
            <article
              key={p.id}
              className="rounded-2xl border border-white/10 bg-[#0A0A10] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-white">
                  {p.label}
                </span>
                <button
                  type="button"
                  onClick={() => toggleLock(p.id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[10px] uppercase ${
                    p.locked
                      ? 'border-[#ecb613] bg-[#ecb613]/15 text-[#ecb613]'
                      : 'border-white/15 text-[#BDBAB3] hover:border-white/35'
                  }`}
                >
                  {p.locked ? (
                    <Lock className="h-3 w-3" />
                  ) : (
                    <Unlock className="h-3 w-3" />
                  )}
                  {p.locked ? 'Bloqueada' : 'Flexible'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  step={10}
                  value={cuotaEur}
                  onChange={(e) => handlePartidaAmountChange(p.id, e.target.value)}
                  className="w-32 rounded-lg border border-white/15 bg-[#050507] px-2.5 py-1.5 text-xs font-bold text-white"
                />
                <span className="text-xs text-[#BDBAB3]">
                  € asignados ({formatEur(p.amountCents)})
                </span>
              </div>

              {match && match.candidate ? (
                <div className="rounded-xl border border-white/10 bg-black/40 p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#FFFBF2]">
                      {match.candidate.name}
                    </span>
                    <span className="font-mono text-[10px] text-[#ecb613]">
                      Nota {match.bayesianScore.toFixed(2)} · {match.distanceKm} km
                    </span>
                  </div>
                  {match.neighborNotice ? (
                    <p className="text-[11px] text-amber-300">
                      {match.neighborNotice}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const cand = match.candidate;
                        if (!cand) return;
                        setSelectedProviders((prev) => ({
                          ...prev,
                          [p.id]: {
                            providerSlug: cand.slug,
                            providerName: cand.name,
                            category: cand.category,
                            province: cand.province,
                            totalServiceCents: p.amountCents,
                            providerRequiredDepositCents:
                              cand.requiredDepositCents,
                            distanceKm: match.distanceKm,
                            isEdwinAgudelo: cand.slug === 'edwin-agudelo',
                          },
                        }));
                      }}
                      className="rounded-lg bg-[#ecb613]/15 border border-[#ecb613]/40 px-2.5 py-1 text-[11px] font-semibold text-[#ecb613] hover:bg-[#ecb613] hover:text-[#080807] transition-colors"
                    >
                      Seleccionar para bloqueo 100 €
                    </button>
                    <Link
                      href={filterHref}
                      className="inline-flex items-center gap-1 text-[11px] text-[#BDBAB3] hover:text-[#ecb613]"
                    >
                      Ver todos en /proveedores
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              ) : (
                <Link
                  href={filterHref}
                  className="inline-flex items-center gap-1 text-[11px] text-[#ecb613] hover:underline"
                >
                  Ver todos en /proveedores
                  <ExternalLink className="h-3 w-3" />
                </Link>
              )}
            </article>
          );
        })}
      </div>

      {/* RESUMEN 2 TRAMOS + SLA 2H */}
      <div className="grid gap-4 md:grid-cols-2">
        {twoStage.breakdowns.map((item) => (
          <article
            key={item.providerSlug}
            className="rounded-2xl border border-white/10 bg-[#0A0A10] p-4 space-y-2 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm text-white">
                {item.providerName}
              </span>
              <span className="font-mono uppercase text-[10px] text-[#ecb613]">
                {item.category}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-[#BDBAB3]">
              <span>Precio total:</span>
              <strong className="text-right text-white">
                {formatEur(item.totalServiceCents)}
              </strong>
              <span>Retención ahora:</span>
              <strong className="text-right text-[#ecb613]">
                {formatEur(item.retentionHoldCents)}
              </strong>
              <span>Resto tras aceptación según ficha:</span>
              <strong className="text-right text-white">
                {formatEur(item.stage2ConditionalCents)}
              </strong>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-[#ecb613]" />
                Distancia:
              </span>
              <strong className="text-right text-white">
                {item.distanceKm} km
              </strong>
            </div>
          </article>
        ))}
      </div>

      <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-black/50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-xs text-[#BDBAB3]">
          <p className="inline-flex items-center gap-1.5 font-semibold text-white">
            <Clock className="h-4 w-4 text-[#ecb613]" />
            SLA 2h horario operativo ({slaPreview.operatingHoursLabel}{' '}
            {slaPreview.timezone})
          </p>
          <p>
            Solo se autoriza retención temporal (
            {formatEur(twoStage.totalRetentionHoldCents)}); si el proveedor no
            confirma en 2h hábiles, escala al candidato #2 o se libera sin coste.
          </p>
        </div>

        <button
          type="button"
          disabled={
            lockLoading ||
            b2gExceeded ||
            maxExceeded ||
            Boolean(dateValidationError)
          }
          onClick={handleMultiLock}
          className="inline-flex items-center justify-center gap-2 rounded-[2px] bg-[#ecb613] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-[#080807] transition-colors hover:bg-[#f5c83b] disabled:opacity-60"
        >
          {lockLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ShieldCheck className="h-4 w-4" />
          )}
          Solicitar bloqueo ({formatEur(twoStage.totalRetentionHoldCents)})
        </button>
      </div>

      {lockResult ? (
        <p className="flex items-center gap-2 text-xs text-emerald-400">
          <Sparkles className="h-4 w-4 shrink-0" />
          {lockResult}
        </p>
      ) : null}
      {lockError ? (
        <p className="text-xs text-red-400">{lockError}</p>
      ) : null}
    </section>
  );
}
