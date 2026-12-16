'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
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
import {
  readSharedDraft,
  selectProviderInDraft,
  subscribeSharedDraft,
} from '@/lib/presupuesto/shared-selection-store';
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

const GLOBAL_SLIDER_MIN_EUR = 500;
const GLOBAL_SLIDER_MAX_EUR = 150000;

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

function clampPct(percent: number): number {
  return Math.max(0, Math.min(100, percent));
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
  const [collapsedCandidates, setCollapsedCandidates] = useState<
    Record<string, boolean>
  >({});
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

  useEffect(() => {
    const syncFromDraft = (draft: ReturnType<typeof readSharedDraft>) => {
      const entries = Object.values(draft.selectedByCategory);
      if (entries.length === 0) return;

      setSelectedProviders((prev) => {
        const next = { ...prev };
        for (const sel of entries) {
          const selCat = (sel.category || '').toLowerCase();
          const matchingPartida = partidas.find(
            (p) =>
              p.category.toLowerCase() === selCat ||
              selCat.includes(p.category.toLowerCase()) ||
              p.category.toLowerCase().includes(selCat)
          );
          if (matchingPartida) {
            next[matchingPartida.id] = {
              providerSlug: sel.slug,
              providerName: sel.name,
              category: sel.category,
              province: sel.province,
              totalServiceCents: sel.estimatedPriceCents,
              providerRequiredDepositCents: sel.requiredDepositCents,
              distanceKm: sel.distanceKm,
              isEdwinAgudelo: sel.isEdwinAgudelo,
            };
          }
        }
        return next;
      });
    };

    syncFromDraft(readSharedDraft());
    return subscribeSharedDraft(syncFromDraft);
  }, [partidas]);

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

  const handlePartidaSliderChange = (id: string, eurValue: string) => {
    const parsed = Number(eurValue.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const target = partidas.find((p) => p.id === id);
    if (!target || target.locked) return;

    const unlockedOthers = partidas.filter((p) => !p.locked && p.id !== id);
    if (unlockedOthers.length === 0) return;

    const lockedSum = partidas
      .filter((p) => p.locked)
      .reduce((acc, p) => acc + p.amountCents, 0);
    const maxForThis = Math.max(0, totalBudgetCents - lockedSum);
    const nextAmount = Math.min(maxForThis, Math.round(parsed * 100));

    const tempLocked = partidas.map((p) =>
      p.id === id ? { ...p, amountCents: nextAmount, locked: true } : p
    );
    const result = rebalanceLockedBudget({
      totalBudgetCents,
      pax,
      roleContext: role,
      partidas: tempLocked,
    });

    if (result.ok && result.partidas.length > 0) {
      setPartidas(
        result.partidas.map((p) =>
          p.id === id ? { ...p, locked: false } : p
        )
      );
      setBalanceWarning(null);
    } else {
      setBalanceWarning(result.errorMessage ?? null);
    }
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
  const partidasSumCents = useMemo(
    () => partidas.reduce((acc, p) => acc + p.amountCents, 0),
    [partidas]
  );

  const globalEur = Math.round(totalBudgetCents / 100);
  const globalSliderValue = Math.min(
    GLOBAL_SLIDER_MAX_EUR,
    Math.max(GLOBAL_SLIDER_MIN_EUR, globalEur)
  );
  const globalSliderPct =
    ((globalSliderValue - GLOBAL_SLIDER_MIN_EUR) /
      (GLOBAL_SLIDER_MAX_EUR - GLOBAL_SLIDER_MIN_EUR)) *
    100;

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
      className="overflow-hidden rounded-3xl border border-white/10 bg-[#050507] p-5 sm:p-8 text-[#F4F1EA] shadow-2xl space-y-6"
    >
      {/* 1. CABECERA EDITORIAL + 5 DATOS MAESTROS */}
      <div className="border-b border-white/10 pb-6 space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#ecb613]">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              5 Datos Maestros · Partidas Dinámicas · 2 Tramos
            </p>
            <h2 className="mt-1.5 font-serif text-2xl sm:text-3xl tracking-tight text-[#F4F1EA]">
              Planificador Inteligente de Evento
            </h2>
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="1. Ocasión o formato de evento">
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
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all ${
                  role === key
                    ? 'border-[#ecb613] bg-[#ecb613] text-[#050507] shadow-[0_0_20px_rgba(236,182,19,0.2)]'
                    : 'border-white/10 bg-[#0A0A0E] text-[#BDBAB3] hover:border-white/25 hover:text-[#F4F1EA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* PANEL DE MANDO OLED: DATOS 2–5 + SLIDER MAESTRO */}
        <div className="rounded-2xl border border-white/10 bg-[#0A0A0E] p-4 sm:p-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-medium text-[#BDBAB3]">
                <Calendar className="h-3.5 w-3.5 text-[#ecb613]" />
                2. Fecha del evento
              </label>
              <input
                type="date"
                disabled={exploring}
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#050507] px-3 py-2.5 text-xs text-[#F4F1EA] tabular-nums [color-scheme:dark] focus:border-[#ecb613] focus:outline-none disabled:opacity-40"
              />
              <label className="inline-flex cursor-pointer items-center gap-2 pt-0.5 text-[11px] text-[#BDBAB3] hover:text-[#F4F1EA]">
                <input
                  type="checkbox"
                  checked={exploring}
                  onChange={(e) => setExploring(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#ecb613]"
                />
                Solo estoy explorando
              </label>
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-medium text-[#BDBAB3]">
                <MapPin className="h-3.5 w-3.5 text-[#ecb613]" />
                3. Provincia (52 reales)
              </label>
              <select
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#050507] px-3 py-2.5 text-xs text-[#F4F1EA] [color-scheme:dark] focus:border-[#ecb613] focus:outline-none"
              >
                {provinceList.map((prov) => (
                  <option key={prov.slug} value={prov.name} className="bg-[#050507] text-[#F4F1EA]">
                    {prov.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-medium text-[#BDBAB3]">
                <Users className="h-3.5 w-3.5 text-[#ecb613]" />
                4. Invitados (PAX)
              </label>
              <input
                type="number"
                min={1}
                max={20000}
                value={pax}
                onChange={(e) => handlePaxChange(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#050507] px-3 py-2.5 text-xs font-semibold text-[#F4F1EA] tabular-nums [color-scheme:dark] focus:border-[#ecb613] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center justify-between text-xs font-medium text-[#BDBAB3]">
                <span>5. Presupuesto Global (€)</span>
                <span className="font-mono text-[10px] text-[#ecb613] tabular-nums">
                  {formatEur(totalBudgetCents)}
                </span>
              </label>
              <div className="relative">
                <input
                  type="number"
                  min={350}
                  max={1000000}
                  step={50}
                  value={globalEur}
                  onChange={(e) => handleGlobalBudgetChange(e.target.value)}
                  className="w-full rounded-xl border border-[#ecb613]/35 bg-[#050507] px-3 py-2.5 pr-8 text-xs font-semibold text-[#F4F1EA] tabular-nums [color-scheme:dark] focus:border-[#ecb613] focus:outline-none"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#BDBAB3]">
                  €
                </span>
              </div>
            </div>
          </div>

          {/* SLIDER MAESTRO DE PRESUPUESTO GLOBAL */}
          <div className="rounded-xl border border-white/10 bg-[#050507] px-4 py-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#F4F1EA]">
                Ajuste continuo del presupuesto global
              </span>
              <span className="font-mono text-[11px] text-[#BDBAB3] tabular-nums">
                Suma exacta de partidas:{' '}
                <strong className="text-[#ecb613]">{formatEur(partidasSumCents)}</strong>
              </span>
            </div>
            <div className="relative flex h-6 items-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 h-1.5 overflow-hidden rounded-full bg-white/10"
              >
                <div
                  className="h-full rounded-full bg-[#ecb613]"
                  style={{ width: `${clampPct(globalSliderPct)}%` }}
                />
              </div>
              <input
                type="range"
                aria-label="Deslizador maestro de presupuesto global en euros"
                min={GLOBAL_SLIDER_MIN_EUR}
                max={GLOBAL_SLIDER_MAX_EUR}
                step={100}
                value={globalSliderValue}
                onChange={(e) => handleGlobalBudgetChange(e.target.value)}
                className="ear-oled-slider relative z-10 w-full bg-transparent text-[#F4F1EA]"
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[10px] text-[#8E8A80] tabular-nums">
              <span>500 €</span>
              <span>37.500 €</span>
              <span>75.000 €</span>
              <span>150.000 € (entrada manual hasta 1.000.000 €)</span>
            </div>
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
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#ecb613]/70 bg-[#ecb613]/15 text-[#ecb613]'
                    : 'border-white/10 bg-[#0A0A0E] text-[#BDBAB3] hover:border-white/25 hover:text-[#F4F1EA]'
                }`}
              >
                {label}
              </button>
            );
          })}

          {smartBundle.requiredDependencies.length > 0 ? (
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-[#ecb613]/30 bg-[#ecb613]/10 px-3 py-1 font-mono text-[11px] text-[#ecb613]">
              <Sparkles className="h-3 w-3" />
              Dependencias activadas: {smartBundle.requiredDependencies.join(', ')}
            </span>
          ) : null}
        </div>
      </div>

      {/* ALERTAS DE VALIDACIÓN */}
      {dateValidationError ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
          <span>{dateValidationError}</span>
        </div>
      ) : null}

      {b2gExceeded ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
          <span>
            Supera el umbral de contrato menor Art. 118 LCSP (14.250,00 €). Requiere procedimiento de licitación abierta.
          </span>
        </div>
      ) : null}

      {maxExceeded ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
          <span>El presupuesto supera el límite máximo operativo de 1.000.000,00 €.</span>
        </div>
      ) : null}

      {balanceWarning && !b2gExceeded && !maxExceeded ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>{balanceWarning}</span>
        </div>
      ) : null}

      {/* CAMPO B2G DIR3 */}
      {role === 'b2g' ? (
        <div className="grid gap-4 rounded-2xl border border-[#ecb613]/30 bg-[#0A0A0E] p-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="block font-mono text-[11px] uppercase tracking-wider text-[#ecb613]">
              Código DIR3 / Órgano Gestor (FACe)
            </label>
            <input
              type="text"
              value={dir3Code}
              onChange={(e) => setDir3Code(e.target.value)}
              placeholder="Ej. L01280796"
              className="w-full rounded-xl border border-white/10 bg-[#050507] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#ecb613] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-3 text-xs text-[#BDBAB3]">
            <Building2 className="h-5 w-5 shrink-0 text-[#ecb613]" />
            <span>
              Contrato menor Art. 118 LCSP validado hasta{' '}
              <strong className="text-[#F4F1EA] tabular-nums">14.250,00 €</strong> (+IVA).
            </span>
          </div>
        </div>
      ) : null}

      {/* 2. PARTIDAS CON SLIDER BIDIRECCIONAL, CANDADO Y CANDIDATOS ÓPTIMOS */}
      <div className="grid gap-4 md:grid-cols-2">
        {partidas.map((p) => {
          const match = matchByPartidaId.get(p.id);
          const cuotaEur = Math.round(p.amountCents / 100);
          const maxPartidaEur = Math.max(100, globalEur);
          const sharePct =
            totalBudgetCents > 0
              ? Math.min(100, Math.max(0, (p.amountCents / totalBudgetCents) * 100))
              : 0;
          const isExpanded = !collapsedCandidates[p.id];
          const isSelected =
            Boolean(match?.candidate) &&
            selectedProviders[p.id]?.providerSlug === match?.candidate?.slug;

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
              className={`rounded-2xl border p-4 sm:p-5 space-y-4 transition-colors ${
                p.locked
                  ? 'border-[#ecb613]/45 bg-[#0C0B08]'
                  : 'border-white/10 bg-[#0A0A0E] hover:border-white/20'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-sm sm:text-base font-semibold text-[#F4F1EA]">
                      {p.label}
                    </h3>
                    <span className="rounded-full border border-white/10 bg-[#050507] px-2 py-0.5 font-mono text-[10px] text-[#BDBAB3] tabular-nums">
                      {Math.round(sharePct)}%
                    </span>
                  </div>
                  <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-[#8E8A80]">
                    {p.category}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => toggleLock(p.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                    p.locked
                      ? 'border-[#ecb613] bg-[#ecb613]/15 text-[#ecb613]'
                      : 'border-white/15 bg-[#050507] text-[#BDBAB3] hover:border-white/35 hover:text-[#F4F1EA]'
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

              {/* SLIDER BIDIRECCIONAL + INPUT NUMÉRICO SINCRONIZADO */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-3">
                  <div className="relative flex h-6 flex-1 items-center">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 h-1.5 overflow-hidden rounded-full bg-white/10"
                    >
                      <div
                        className={`h-full rounded-full ${
                          p.locked ? 'bg-[#ecb613]/45' : 'bg-[#ecb613]'
                        }`}
                        style={{ width: `${clampPct(sharePct)}%` }}
                      />
                    </div>
                    <input
                      type="range"
                      aria-label={`Deslizador de presupuesto para ${p.label}`}
                      min={0}
                      max={maxPartidaEur}
                      step={10}
                      disabled={p.locked}
                      value={Math.min(maxPartidaEur, cuotaEur)}
                      onChange={(e) =>
                        handlePartidaSliderChange(p.id, e.target.value)
                      }
                      className="ear-oled-slider relative z-10 w-full bg-transparent text-[#F4F1EA]"
                    />
                  </div>
                  <div className="relative w-28 shrink-0">
                    <input
                      type="number"
                      aria-label={`Importe en euros para ${p.label}`}
                      min={0}
                      step={10}
                      value={cuotaEur}
                      onChange={(e) =>
                        handlePartidaAmountChange(p.id, e.target.value)
                      }
                      className="w-full rounded-xl border border-white/10 bg-[#050507] px-2.5 py-1.5 pr-6 text-right text-xs font-semibold text-[#F4F1EA] tabular-nums [color-scheme:dark] focus:border-[#ecb613] focus:outline-none"
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-[#8E8A80]">
                      €
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#8E8A80] tabular-nums">
                  <span>
                    {p.locked
                      ? 'Cuota fijada manualmente'
                      : 'Desliza para rebalancear al céntimo'}
                  </span>
                  <span className="font-medium text-[#F4F1EA]">
                    {formatEur(p.amountCents)}
                  </span>
                </div>
              </div>

              {/* TARJETA DE CANDIDATO ÓPTIMO EXPANDIBLE */}
              {match && match.candidate ? (
                <div className="rounded-xl border border-white/10 bg-[#050507] overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedCandidates((prev) => ({
                        ...prev,
                        [p.id]: !prev[p.id],
                      }))
                    }
                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs hover:bg-white/[0.02] transition-colors"
                  >
                    <span className="flex items-center gap-1.5 font-medium text-[#F4F1EA]">
                      <Star className="h-3.5 w-3.5 text-[#ecb613]" />
                      Candidato óptimo: {match.candidate.name}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-[#8E8A80]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#8E8A80]" />
                    )}
                  </button>

                  {isExpanded ? (
                    <div className="border-t border-white/10 px-3.5 py-3 text-xs space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[#BDBAB3] tabular-nums">
                        <span>
                          {match.candidate.province} · a {match.distanceKm} km · Nota{' '}
                          <strong className="text-[#ecb613]">
                            {match.bayesianScore.toFixed(2)}
                          </strong>
                        </span>
                        <span className="font-semibold text-[#F4F1EA]">
                          {formatEur(p.amountCents)}
                        </span>
                      </div>

                      <p className="text-[11px] text-[#8E8A80] tabular-nums">
                        {match.candidate.slug === 'edwin-agudelo'
                          ? 'Reserva directa Edwin Agudelo: 50% señal de contratación.'
                          : 'Bloqueo 100,00 € en retención + resto según ficha tras aceptación.'}
                      </p>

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
                            selectProviderInDraft({
                              id: cand.slug,
                              slug: cand.slug,
                              name: cand.name,
                              category: cand.category,
                              province: cand.province,
                              estimatedPriceCents: p.amountCents,
                              requiredDepositCents: cand.requiredDepositCents,
                              distanceKm: match.distanceKm,
                              isEdwinAgudelo: cand.slug === 'edwin-agudelo',
                            });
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
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                            isSelected
                              ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                              : 'border-[#ecb613]/45 bg-[#ecb613]/15 text-[#ecb613] hover:bg-[#ecb613] hover:text-[#050507]'
                          }`}
                        >
                          {isSelected ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Seleccionado
                            </>
                          ) : (
                            'Seleccionar para bloqueo 100 €'
                          )}
                        </button>

                        <Link
                          href={filterHref}
                          className="inline-flex items-center gap-1 text-[11px] text-[#BDBAB3] hover:text-[#ecb613] transition-colors"
                        >
                          Ver todos en /proveedores
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="pt-1">
                  <Link
                    href={filterHref}
                    className="inline-flex items-center gap-1 text-[11px] text-[#ecb613] hover:underline"
                  >
                    Ver todos en /proveedores
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* 3. RESUMEN 2 TRAMOS + SLA 2H */}
      <div className="grid gap-4 md:grid-cols-2">
        {twoStage.breakdowns.map((item) => (
          <article
            key={item.providerSlug}
            className="rounded-2xl border border-white/10 bg-[#0A0A0E] p-4 space-y-2.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm text-[#F4F1EA]">
                {item.providerName}
              </span>
              <span className="rounded-full border border-[#ecb613]/30 bg-[#ecb613]/10 px-2.5 py-0.5 font-mono uppercase text-[10px] text-[#ecb613]">
                {item.category}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-white/10 text-[#BDBAB3] tabular-nums">
              <span>Precio total:</span>
              <strong className="text-right text-[#F4F1EA]">
                {formatEur(item.totalServiceCents)}
              </strong>
              <span>Retención ahora:</span>
              <strong className="text-right text-[#ecb613]">
                {formatEur(item.retentionHoldCents)}
              </strong>
              <span>Resto tras aceptación según ficha:</span>
              <strong className="text-right text-[#F4F1EA]">
                {formatEur(item.stage2ConditionalCents)}
              </strong>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-[#ecb613]" />
                Distancia:
              </span>
              <strong className="text-right text-[#F4F1EA]">
                {item.distanceKm} km
              </strong>
            </div>
          </article>
        ))}
      </div>

      <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#0A0A0E] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-xs text-[#BDBAB3]">
          <p className="inline-flex items-center gap-1.5 font-semibold text-[#F4F1EA]">
            <Clock className="h-4 w-4 text-[#ecb613]" />
            SLA 2h horario operativo ({slaPreview.operatingHoursLabel}{' '}
            {slaPreview.timezone})
          </p>
          <p className="tabular-nums">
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
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#ecb613] px-6 py-3 text-xs font-bold uppercase tracking-wider text-[#050507] transition-all hover:bg-[#f5c83b] disabled:opacity-50"
        >
          {lockLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ShieldCheck className="h-4 w-4" />
          )}
          <span className="tabular-nums">
            Solicitar bloqueo ({formatEur(twoStage.totalRetentionHoldCents)})
          </span>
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
