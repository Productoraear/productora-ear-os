'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  Grid2x2,
  List,
  Lock,
  Map as MapIcon,
  PhoneCall,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import type { MatchedProviderItem } from '@/lib/schemas/presupuesto-contract';
import type { ProviderItem } from '@/components/providers/BentoProviderCard';
import { evaluateHighTicketProtocol, evaluateIslandTerritory } from '@/lib/providers/islands-highticket-rules';
import { isPre2025Listing } from '@/lib/providers/marketplace-rules';

export type DirectoryViewMode = 'grid' | 'list' | 'map';

export interface FacetState {
  aforoMin: string;
  exclusividad: boolean;
  alojamiento: boolean;
  cocinaPropia: boolean;
  sonidoPropio: boolean;
  alergenos: boolean;
  dron: boolean;
  iluminacionDmx: boolean;
}

export const EMPTY_FACETS: FacetState = {
  aforoMin: '',
  exclusividad: false,
  alojamiento: false,
  cocinaPropia: false,
  sonidoPropio: false,
  alergenos: false,
  dron: false,
  iluminacionDmx: false,
};

interface ProveedoresWave1BarProps {
  readonly viewMode: DirectoryViewMode;
  readonly onViewModeChange: (mode: DirectoryViewMode) => void;
  readonly facets: FacetState;
  readonly onFacetsChange: (next: FacetState) => void;
  readonly selectedCategory: string;
  readonly selectedProvince: string;
  readonly providersSample: readonly ProviderItem[];
  readonly onSelectProvider: (provider: ProviderItem) => void;
}

export function ProveedoresWave1Bar({
  viewMode,
  onViewModeChange,
  facets,
  onFacetsChange,
  selectedCategory,
  selectedProvince,
  providersSample,
  onSelectProvider,
}: ProveedoresWave1BarProps): React.JSX.Element {
  const [clientCreditCents, setClientCreditCents] = useState<number>(0);
  const [unlockedSlugs, setUnlockedSlugs] = useState<string[]>([]);
  const [matchPax, setMatchPax] = useState<string>('120');
  const [matchBudgetEur, setMatchBudgetEur] = useState<string>('8000');
  const [matchDate, setMatchDate] = useState<string>('2027-06-19');
  const [top3, setTop3] = useState<MatchedProviderItem[]>([]);
  const [matchLoading, setMatchLoading] = useState<boolean>(false);
  const [matchNotice, setMatchNotice] = useState<string | null>(null);

  // Flujo Paquete Llave en Mano con Precio Cerrado (fichas sin tarifa >= 2025)
  const [turnkeyOpen, setTurnkeyOpen] = useState<boolean>(false);
  const [turnkeyName, setTurnkeyName] = useState<string>('');
  const [turnkeyPhone, setTurnkeyPhone] = useState<string>('');
  const [turnkeyEmail, setTurnkeyEmail] = useState<string>('');
  const [turnkeyLoading, setTurnkeyLoading] = useState<boolean>(false);
  const [turnkeyResultUrl, setTurnkeyResultUrl] = useState<string | null>(null);
  const [turnkeyError, setTurnkeyError] = useState<string | null>(null);

  const provinceEffective = selectedProvince || 'Madrid';
  const islandProtocol = evaluateIslandTerritory(provinceEffective);
  const budgetNumberEur = Number(matchBudgetEur) || 0;
  const highTicketProtocol = evaluateHighTicketProtocol(Math.round(budgetNumberEur * 100));

  useEffect(() => {
    let cancelled = false;
    fetch('/api/client-credit', { signal: AbortSignal.timeout(8000) })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            ok?: boolean;
            balanceCents?: number;
            unlockedProviderSlugs?: string[];
          } | null,
        ) => {
          if (cancelled || !data?.ok) return;
          setClientCreditCents(data.balanceCents ?? 0);
          setUnlockedSlugs(data.unlockedProviderSlugs ?? []);
        },
      )
      .catch(() => {
        // Silencioso en cliente si falla lectura puntual
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const runTop3Matchmaker = async () => {
    setMatchLoading(true);
    setMatchNotice(null);
    try {
      const qs = new URLSearchParams({
        provincia: provinceEffective,
        pax: String(Math.max(1, Number(matchPax) || 100)),
        presupuestoMaxCents: String(Math.max(35000, Math.round((Number(matchBudgetEur) || 8000) * 100))),
        fecha: matchDate,
        limit: '3',
      });
      if (selectedCategory && selectedCategory !== 'ALL') {
        qs.set('categoria', selectedCategory);
      }
      if (facets.exclusividad) qs.set('exclusividad', 'true');
      if (facets.alojamiento) qs.set('alojamiento', 'true');
      if (facets.cocinaPropia) qs.set('cocinaPropia', 'true');
      if (facets.sonidoPropio) qs.set('sonidoPropio', 'true');
      if (facets.alergenos) qs.set('alergenos', 'true');
      if (facets.dron) qs.set('dron', 'true');
      if (facets.iluminacionDmx) qs.set('iluminacionDmx', 'true');

      const res = await fetch(`/api/proveedores/match?${qs.toString()}`, {
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        top3Recommendations?: MatchedProviderItem[];
        providers?: MatchedProviderItem[];
        error?: string;
      };
      if (res.ok && json.ok) {
        const list = json.top3Recommendations ?? json.providers ?? [];
        setTop3(list.slice(0, 3));
        if (list.length === 0) {
          setMatchNotice(`Sin coincidencias automáticas en ${provinceEffective}. Atención directa en ${CENTRALITA_EAR_OS}.`);
        }
      } else {
        setMatchNotice(json.error ?? 'No se pudo calcular el Top 3 en este momento.');
      }
    } catch {
      setMatchNotice(`Error de red calculando afinidad. Centralita ${CENTRALITA_EAR_OS}.`);
    } finally {
      setMatchLoading(false);
    }
  };

  const unpricedCandidates = providersSample.filter((p) => isPre2025Listing(p)).slice(0, 6);

  const handleRequestTurnkey = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTurnkeyError(null);
    setTurnkeyResultUrl(null);
    setTurnkeyLoading(true);
    try {
      const targetList =
        unpricedCandidates.length > 0 ? unpricedCandidates : providersSample.slice(0, 3);
      const res = await fetch('/api/quotes/turnkey-package', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName: turnkeyName,
          clientPhone: turnkeyPhone,
          ...(turnkeyEmail.trim() ? { clientEmail: turnkeyEmail.trim() } : {}),
          eventDate: matchDate,
          province: provinceEffective,
          pax: Math.max(1, Number(matchPax) || 100),
          occasion: 'boda',
          providers: targetList.map((p) => ({
            slug: String(p.slug || p.id),
            name: p.name,
            category: p.category || 'servicios',
            estimatedCents:
              typeof p.basePrice === 'number' && p.basePrice > 0
                ? Math.round(p.basePrice * 100)
                : 0,
            hasVerifiedRate2025: !isPre2025Listing(p),
          })),
        }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        shareUrl?: string;
        error?: string;
      };
      if (res.ok && json.ok && json.shareUrl) {
        setTurnkeyResultUrl(json.shareUrl);
      } else {
        setTurnkeyError(json.error ?? 'No se pudo enviar la solicitud.');
      }
    } catch {
      setTurnkeyError(`Error de conexión. Puedes solicitarlo por Centralita ${CENTRALITA_EAR_OS}.`);
    } finally {
      setTurnkeyLoading(false);
    }
  };

  return (
    <section className="space-y-4">
      {/* 1. CONMUTADOR INSTANTÁNEO REJILLA / LISTA / MAPA + SALDO DE CRÉDITO CLIENTE */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#07070B] px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Vista del catálogo">
          {(
            [
              { id: 'grid', label: 'Rejilla', Icon: Grid2x2 },
              { id: 'list', label: 'Lista comparativa', Icon: List },
              { id: 'map', label: 'Mapa territorial', Icon: MapIcon },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onViewModeChange(id)}
              className={`inline-flex items-center gap-1.5 rounded-[2px] border px-3 py-1.5 font-mono text-[11px] transition-colors ${
                viewMode === id
                  ? 'border-[#FFEEC8] bg-[#FFEEC8] text-[#050507] font-semibold'
                  : 'border-white/15 bg-black/40 text-neutral-300 hover:border-white/30'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {clientCreditCents > 0 && (
            <Link
              href="/presupuesto"
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-950/30 px-3 py-1 font-mono text-[11px] text-emerald-300 hover:bg-emerald-950/50"
            >
              <Wallet className="h-3.5 w-3.5" />
              Saldo cliente descontable: {(clientCreditCents / 100).toFixed(2)} €
            </Link>
          )}
          {unlockedSlugs.length > 0 && (
            <span className="rounded-full border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 px-3 py-1 font-mono text-[11px] text-[#FFEEC8]">
              Contactos desbloqueados: {unlockedSlugs.length}
            </span>
          )}
          <button
            type="button"
            onClick={() => setTurnkeyOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#FFEEC8]/50 bg-[#FFEEC8]/10 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#FFEEC8] hover:bg-[#FFEEC8]/20"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#FFEEC8]" />
            Paquete Llave en Mano con Precio Cerrado
          </button>
        </div>
      </div>

      {/* 2. FILTROS FACETADOS POR VERTICAL */}
      <div className="rounded-2xl border border-white/10 bg-[#07070B] p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8]">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filtros facetados por vertical
          </span>
          <button
            type="button"
            onClick={() => onFacetsChange(EMPTY_FACETS)}
            className="font-mono text-[10px] uppercase tracking-wider text-neutral-400 hover:text-white"
          >
            Restablecer facetas
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#050507] px-2.5 py-1 font-mono text-[11px] text-neutral-300">
            Aforo mín.
            <input
              type="number"
              min={0}
              max={5000}
              placeholder="Ej. 120"
              value={facets.aforoMin}
              onChange={(e) => onFacetsChange({ ...facets, aforoMin: e.target.value })}
              className="w-16 bg-transparent text-white focus:outline-none"
            />
          </label>

          {(
            [
              ['exclusividad', 'Exclusividad 1/día'],
              ['alojamiento', 'Con alojamiento'],
              ['cocinaPropia', 'Cocina propia'],
              ['sonidoPropio', 'Sonido propio'],
              ['alergenos', 'Menús alérgenos'],
              ['dron', 'Dron aéreo'],
              ['iluminacionDmx', 'Iluminación DMX'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onFacetsChange({ ...facets, [key]: !facets[key] })}
              className={`rounded-full border px-3 py-1 font-mono text-[11px] transition-colors ${
                facets[key]
                  ? 'border-[#FFEEC8] bg-[#FFEEC8]/15 text-[#FFEEC8]'
                  : 'border-white/15 bg-[#050507] text-neutral-300 hover:border-white/30'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 3. REGLA AUTOMÁTICA DE ISLAS Y PROTOCOLO HIGH-TICKET */}
      {islandProtocol.isIslandTerritory && (
        <div
          role="status"
          className="rounded-2xl border border-amber-500/45 bg-amber-950/25 p-4 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#FFEEC8] mt-0.5" />
            <div>
              <p className="font-semibold text-[#FFEEC8]">{islandProtocol.headline}</p>
              <p className="mt-0.5 text-amber-200/90">{islandProtocol.message}</p>
            </div>
          </div>
          <a
            href={islandProtocol.centralitaWaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#FFEEC8] px-3.5 py-2 font-mono text-[11px] font-bold text-black"
          >
            <PhoneCall className="h-3.5 w-3.5" />
            Consultar logística ({CENTRALITA_EAR_OS})
          </a>
        </div>
      )}

      {highTicketProtocol.isHighTicket && (
        <div
          role="status"
          className="rounded-2xl border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 p-4 text-xs text-[#FFEEC8] flex items-start gap-2.5"
        >
          <Lock className="h-4 w-4 shrink-0 text-[#FFEEC8] mt-0.5" />
          <div>
            <p className="font-semibold">Protocolo High-Ticket (&gt; 15.000 €) activo</p>
            <p className="mt-0.5 text-[#D6D2C7]">{highTicketProtocol.reason}</p>
          </div>
        </div>
      )}

      {/* 4. MATCHMAKER TOP 3 CON % DE AFINIDAD REAL */}
      <div className="rounded-2xl border border-white/10 bg-[#07070B] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8]">
              <Compass className="h-3.5 w-3.5" />
              Matchmaker Top 3 por afinidad real
            </p>
            <p className="text-xs text-neutral-300 mt-0.5">
              Cruza provincia, presupuesto, aforo y disponibilidad para darte tus 3 mejores opciones.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              aria-label="Fecha del evento"
              value={matchDate}
              onChange={(e) => setMatchDate(e.target.value)}
              className="rounded-lg border border-white/15 bg-[#050507] px-2.5 py-1.5 font-mono text-[11px] text-white"
            />
            <input
              type="number"
              aria-label="Invitados PAX"
              min={10}
              max={5000}
              value={matchPax}
              onChange={(e) => setMatchPax(e.target.value)}
              className="w-20 rounded-lg border border-white/15 bg-[#050507] px-2.5 py-1.5 font-mono text-[11px] text-white"
              placeholder="PAX"
            />
            <input
              type="number"
              aria-label="Presupuesto objetivo en euros"
              min={350}
              max={1000000}
              value={matchBudgetEur}
              onChange={(e) => setMatchBudgetEur(e.target.value)}
              className="w-24 rounded-lg border border-white/15 bg-[#050507] px-2.5 py-1.5 font-mono text-[11px] text-white"
              placeholder="€"
            />
            <button
              type="button"
              onClick={runTop3Matchmaker}
              disabled={matchLoading}
              className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#FFEEC8] px-3.5 py-1.5 font-mono text-[11px] font-bold uppercase text-black hover:bg-[#f5c83b] disabled:opacity-60"
            >
              {matchLoading ? 'Calculando...' : 'Calcular Top 3'}
            </button>
          </div>
        </div>

        {matchNotice && <p className="text-xs text-amber-300">{matchNotice}</p>}

        {top3.length > 0 && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 pt-1">
            {top3.map((item, idx) => (
              <div
                key={item.id}
                className="rounded-xl border border-[#FFEEC8]/30 bg-[#050507] p-3.5 text-xs space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase text-[#FFEEC8]">
                    Top #{idx + 1} · {item.affinityScorePct ?? 85}% afinidad
                  </span>
                  <span className="font-mono text-[10px] text-neutral-400">
                    {item.province}
                  </span>
                </div>
                <p className="font-semibold text-[#FFFBF2] line-clamp-1">{item.name}</p>
                <p className="text-[11px] text-neutral-400">
                  {item.affinityExplanation || `A ${item.distanceKm} km · ${(item.estimatedPriceCents / 100).toFixed(0)} € orientativos`}
                </p>
                <div className="flex items-center justify-between pt-1">
                  <span className="font-mono text-xs font-bold text-[#FFEEC8] tabular-nums">
                    {(item.estimatedPriceCents / 100).toLocaleString('es-ES')} €
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectProvider({
                        id: item.id,
                        slug: item.slug,
                        name: item.name,
                        category: item.category,
                        province: item.province,
                        municipality: item.municipality ?? undefined,
                        rating: item.rating ?? undefined,
                        reviews: item.reviewsCount,
                        basePrice: Math.round(item.estimatedPriceCents / 100),
                        img: item.img ?? undefined,
                      })
                    }
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-[#FFEEC8] hover:text-[#FFEEC8]"
                  >
                    Ver ficha <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 5. FORMULARIO PAQUETE LLAVE EN MANO CON PRECIO CERRADO */}
      {turnkeyOpen && (
        <form
          onSubmit={handleRequestTurnkey}
          className="rounded-2xl border border-[#FFEEC8]/40 bg-[#08080C] p-5 space-y-4 text-xs"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#FFEEC8]">
                Paquete Llave en Mano con Precio Cerrado
              </p>
              <p className="mt-1 text-neutral-300">
                Para fichas sin tarifa confirmada de 2025/2026: nuestro equipo en Centralita ({CENTRALITA_EAR_OS}) recaba precios reales y te entrega un enlace compartible listo para abonar fianza.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTurnkeyOpen(false)}
              className="font-mono text-xs text-neutral-400 hover:text-white"
            >
              Cerrar
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={turnkeyName}
              onChange={(e) => setTurnkeyName(e.target.value)}
              placeholder="Tu nombre completo"
              className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-white"
            />
            <input
              type="tel"
              required
              value={turnkeyPhone}
              onChange={(e) => setTurnkeyPhone(e.target.value)}
              placeholder="Teléfono WhatsApp (+34 6...)"
              className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-white"
            />
            <input
              type="email"
              value={turnkeyEmail}
              onChange={(e) => setTurnkeyEmail(e.target.value)}
              placeholder="Email (opcional)"
              className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-white"
            />
          </div>

          {turnkeyError && <p className="text-rose-400">{turnkeyError}</p>}

          {turnkeyResultUrl && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3 text-emerald-200 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Enlace compartible generado y enviado a Centralita ({CENTRALITA_EAR_OS}).
              </span>
              <Link
                href={turnkeyResultUrl}
                className="font-mono text-xs font-bold text-[#FFEEC8] underline underline-offset-4"
              >
                Abrir {turnkeyResultUrl}
              </Link>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[11px] text-neutral-400">
              {provinceEffective} · {matchDate} · {matchPax} PAX ·{' '}
              {unpricedCandidates.length > 0
                ? `${unpricedCandidates.length} fichas sin tarifa cerrada incluidas`
                : 'Selección actual del catálogo'}
            </span>
            <button
              type="submit"
              disabled={turnkeyLoading}
              className="inline-flex items-center gap-2 rounded-[2px] bg-[#FFEEC8] px-4 py-2 font-mono text-xs font-bold uppercase text-black hover:bg-[#f5c83b] disabled:opacity-60"
            >
              {turnkeyLoading ? 'Enviando a Centralita...' : 'Solicitar Precio Cerrado'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
