'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  ChevronRight,
  Loader2,
  MapPin,
  MessageCircle,
  Music,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
  Timer,
  Users,
} from 'lucide-react';
import { useNeuralTunnelStore } from '@/store/useNeuralTunnelStore';
import { playHapticClick } from '@/lib/audio/AuraAudioSynth';
import { ALL_SPANISH_PROVINCES } from '@/lib/geo/spanish-provinces';
import {
  CENTRALITA_EAR_OS,
  HUB_MENTRIDA_ADDRESS,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import {
  DEPOSITO_TERCEROS_EUR,
  PORTAL_CENTRALITA,
  RESERVA_EDWIN_PCT,
  type PortalChipOption,
  type VerticalPortalContent,
} from '@/lib/universo/vertical-portals';

/**
 * 🧠 DOBLE TÚNEL COGNITIVO — PORTAL DE VERTICAL (DIRECTIVA CEO §3)
 * Túnel A (Neural): Concierge conversacional (WhatsApp/Centralita).
 * Túnel B (Visual): chips de Ocasión, Localidad y Momento Clímax.
 * Diagnóstico logístico Hub Méntrida · Repertorio 35 temas (música) ·
 * Embudo elástico 3–20 pasos · Condición financiera soberana.
 */

interface LogisticsQuote {
  destination: string;
  distanceKm: number;
  franchiseKm: number;
  billableKm: number;
  kmRateEur: number;
  travelEur: number;
  requiresHotel: boolean;
  hotelEur: number;
  logisticsEur: number;
  baseEur: number;
  totalEur: number;
  depositEur: number;
  pendingEur: number;
  acoustic: {
    wattsTotal: number;
    wattsPerPax: number;
    splLimitDb: number;
    compliant: boolean;
  };
  centralita: string;
}

const InstantNeuralTunnelModal = dynamic(
  () => import('@/components/sclass/InstantNeuralTunnelModal').then((m) => m.InstantNeuralTunnelModal),
  { ssr: false },
);

interface FeaturedProvinceLink {
  readonly label: string;
  readonly province: string;
  readonly href: string;
}

const FEATURED_PROVINCE_LINKS: readonly FeaturedProvinceLink[] = [
  { label: 'Madrid', province: 'Madrid', href: '/bodas/madrid' },
  { label: 'Bizkaia', province: 'Vizcaya', href: '/bodas/bizkaia' },
  { label: 'Barcelona', province: 'Barcelona', href: '/bodas/barcelona' },
  { label: 'Toledo', province: 'Toledo', href: '/bodas/toledo' },
  { label: 'Valencia', province: 'Valencia', href: '/bodas/valencia' },
  { label: 'Sevilla', province: 'Sevilla', href: '/bodas/sevilla' },
  { label: 'Málaga', province: 'Málaga', href: '/bodas/malaga' },
] as const;

function provinceToSlug(name: string): string {
  const lower = name.trim().toLowerCase();
  if (lower === 'vizcaya' || lower === 'bizkaia') return 'bizkaia';
  return lower
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '-');
}

/** Teléfono E.164 para deep-link de WhatsApp (sólo dígitos). */
function waDigits(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

function eurCents(value: number): string {
  return `${value.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

export function DualTunnelPortal({ content }: { readonly content: VerticalPortalContent }) {
  const [tunnel, setTunnel] = useState<'A' | 'B'>('B');
  const [neuralMessage, setNeuralMessage] = useState<string>('');
  const [occasion, setOccasion] = useState<string | null>(null);
  const [locality, setLocality] = useState<string | null>(null);
  const [climax, setClimax] = useState<string | null>(null);
  const [selectedThemes, setSelectedThemes] = useState<readonly string[]>([]);
  const [province, setProvince] = useState<string>('Madrid');
  const [provinceQuery, setProvinceQuery] = useState<string>('');
  const [pax, setPax] = useState<number>(100);
  const [quote, setQuote] = useState<LogisticsQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState<boolean>(false);
  const [step, setStep] = useState<number>(1);
  const openTunnel = useNeuralTunnelStore((s) => s.openTunnel);

  const handleOpenNeuralJourney = useCallback((): void => {
    try {
      playHapticClick(523.25, 0.09);
    } catch {
      // Degradación silenciosa si el navegador bloquea AudioContext
    }
    openTunnel();
  }, [openTunnel]);

  const filteredProvinces = useMemo(() => {
    const q = provinceQuery
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (!q) return ALL_SPANISH_PROVINCES;
    const matches = ALL_SPANISH_PROVINCES.filter((item) =>
      item
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .includes(q),
    );
    return matches.length > 0 ? matches : ALL_SPANISH_PROVINCES;
  }, [provinceQuery]);

  const activeProvinceSlug = provinceToSlug(province);
  const isGastronomyPortal =
    content.verticalKey === 'catering' || content.verticalKey === 'fincas';
  const goldenPathHref =
    content.isEdwinSoloist || content.verticalKey === 'musica'
      ? '/reservar/solista'
      : isGastronomyPortal
        ? '/ezkertza-berria'
        : `/cotizador?universo=${encodeURIComponent(content.verticalKey)}`;
  const goldenPathLabel =
    content.isEdwinSoloist || content.verticalKey === 'musica'
      ? 'Reserva Directa Solista (≤ 3 clics)'
      : isGastronomyPortal
        ? 'Ir a Restaurante Ezkertza Berria'
        : 'Cotizador Directo (≤ 3 clics)';

  const answeredCount = [occasion, locality, climax].filter((value) => value !== null).length;
  const funnelTotal = Math.min(
    20,
    content.funnelStepsBase + answeredCount + (selectedThemes.length > 0 ? 1 : 0),
  );

  const toggleTheme = useCallback((theme: string): void => {
    setSelectedThemes((prev) => {
      if (prev.includes(theme)) return prev.filter((t) => t !== theme);
      if (prev.length >= 6) return prev;
      return [...prev, theme];
    });
  }, []);

  const selectLocality = useCallback((label: string): void => {
    setLocality(label);
    setProvince(label);
  }, []);

  const selectProvince = useCallback((value: string): void => {
    setProvince(value);
    setLocality(value);
  }, []);

  // Diagnóstico logístico server-side (INV-17: AbortController <= 8 s).
  useEffect(() => {
    if (province.length < 2) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    setQuoteLoading(true);
    const params = new URLSearchParams({
      province,
      pax: String(pax),
      endHour: '23',
      soloist: content.isEdwinSoloist ? 'true' : 'false',
    });
    fetch(`/api/universo/logistics?${params.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        const data = (await res.json()) as { ok: boolean; quote?: LogisticsQuote; error?: string };
        if (res.ok && data.ok && data.quote) {
          setQuote(data.quote);
        } else {
          setQuote(null);
        }
      })
      .catch(() => setQuote(null))
      .finally(() => {
        clearTimeout(timeout);
        setQuoteLoading(false);
      });
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [province, pax, content.isEdwinSoloist]);

  const summaryLines = [
    content.actNumber,
    occasion ? `Ocasión: ${occasion}` : null,
    locality ? `Localidad: ${locality}` : null,
    climax ? `Momento clímax: ${climax}` : null,
    selectedThemes.length > 0
      ? `Repertorio: ${selectedThemes.slice(0, 3).join(' · ')}${selectedThemes.length > 3 ? '…' : ''}`
      : null,
    quote
      ? `Desplazamiento: ${quote.distanceKm} km (${quote.billableKm} km facturables · ${eurCents(quote.logisticsEur)})`
      : null,
  ].filter((line): line is string => line !== null);

  const neuralSummary =
    neuralMessage.trim().length > 0
      ? neuralMessage.trim()
      : `Quiero información sobre ${content.name}. ${summaryLines.join('. ')}`;

  const whatsappUrl = `https://wa.me/${waDigits(PORTAL_CENTRALITA)}?text=${encodeURIComponent(
    `${neuralSummary}\n\n— Mensaje enviado desde /universo/${content.verticalKey}`,
  )}`;

  const reserveHref = content.isEdwinSoloist ? '/reservar/solista' : '/reservar';
  const reserveLabel = content.isEdwinSoloist
    ? `Reservar ${RESERVA_EDWIN_PCT}% en Stripe`
    : `Fianza ${eurCents(DEPOSITO_TERCEROS_EUR)} · Reserva Garantizada`;

  return (
    <main className="min-h-screen bg-[#040407] text-[#f4f4f5] font-sans overflow-x-clip">
      {/* Hero de la vertical */}
      <section className="relative w-full h-[72vh] min-h-[520px]">
        <Image
          src={content.heroImage}
          alt={content.name}
          fill
          priority
          unoptimized
          sizes="100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_20%,rgba(4,4,7,0.1)_0%,rgba(4,4,7,0.92)_78%)]" />
        <div className="absolute inset-x-0 bottom-0 z-10 mx-auto max-w-6xl px-6 pb-14 pt-20">
          <span className="font-mono text-[10px] uppercase tracking-[0.32em] text-[#FFEEC8]">
            {content.actNumber} · {content.name}
          </span>
          <h1 className="mt-2 max-w-3xl text-4xl font-bold leading-[1.05] sm:text-5xl lg:text-6xl">
            {content.heroTitle}
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-white/75 sm:text-base">
            {content.heroCopy}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleOpenNeuralJourney}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#FFEEC8] px-5 py-3 text-xs sm:text-sm font-bold text-[#050508] shadow-[0_0_24px_rgba(236,182,19,0.28)] hover:bg-[#f2c43a] transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              Iniciar Viaje Neural Jugable (+XP)
            </button>
            <Link
              href={goldenPathHref}
              className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-black/60 px-4 py-3 text-xs sm:text-sm font-semibold text-white hover:border-[#FFEEC8]/60 hover:text-[#FFEEC8] transition-colors"
            >
              {goldenPathLabel}
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href={`/presupuesto?universo=${encodeURIComponent(content.verticalKey)}`}
              className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-xs sm:text-sm font-semibold text-zinc-200 hover:border-white/30 transition-colors"
            >
              Calcular Presupuesto Express
            </Link>
          </div>
        </div>
      </section>

      {/* ═══════════ DOBLE TÚNEL COGNITIVO ═══════════ */}
      <section className="mx-auto max-w-6xl px-6 py-16">
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.32em] text-[#FFEEC8]">
          <Brain className="w-4 h-4" />
          Doble Túnel Cognitivo
        </div>
        <h2 className="mt-2 text-2xl font-bold sm:text-3xl">
          Entra por la puerta que te resulte más natural
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-white/60">
          Túnel A: cuéntaselo al Concierge en lenguaje natural. Túnel B: elige con
          chips tu ocasión, localidad y momento clímax. Ambos convergen en el mismo
          diagnóstico de valor.
        </p>

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* TÚNEL A · NEURAL / CONVERSACIONAL */}
          <div
            className={`rounded-3xl border p-6 transition-all ${
              tunnel === 'A'
                ? 'border-[#FFEEC8]/60 bg-[#0d0d12] shadow-[0_0_30px_rgba(236,182,19,0.1)]'
                : 'border-white/10 bg-[#09090d] hover:border-white/25'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FFEEC8]/15 border border-[#FFEEC8]/40 flex items-center justify-center text-[#FFEEC8]">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white uppercase tracking-wider">
                    Túnel A · Neural
                  </div>
                  <div className="text-[10px] font-mono text-zinc-500">
                    Concierge conversacional
                  </div>
                </div>
              </div>
              <button
                onClick={() => setTunnel('A')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-mono font-bold border transition-colors ${
                  tunnel === 'A'
                    ? 'bg-[#FFEEC8] text-black border-[#FFEEC8]'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {tunnel === 'A' ? 'ACTIVO' : 'USAR'}
              </button>
            </div>
            <p className="mt-4 text-xs text-zinc-400 leading-relaxed">
              Explícale al Concierge qué evento tienes en mente: fecha, lugar,
              invitados y la emoción que quieres provocar. El equipo te responde con
              un diagnóstico cerrado en menos de 5 minutos.
            </p>
            <textarea
              value={neuralMessage}
              onChange={(e) => setNeuralMessage(e.target.value)}
              rows={4}
              placeholder={`Ej.: "Boda el 12 de septiembre en ${province}, 120 invitados, quiero música en directo con entrada sorpresa…"`}
              className="mt-4 w-full px-4 py-3 rounded-2xl bg-black/60 border border-white/10 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-[#FFEEC8] resize-none"
            />
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-[#25D366]/15 border border-[#25D366]/40 text-[#25D366] text-xs font-bold hover:bg-[#25D366]/25 transition-colors"
              >
                <MessageCircle className="w-4 h-4" /> Hablar con el Concierge
              </a>
              <a
                href={`tel:${waDigits(CENTRALITA_EAR_OS)}`}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-white/5 border border-white/15 text-white text-xs font-bold hover:bg-white/10 transition-colors"
              >
                <Phone className="w-4 h-4" /> Centralita {CENTRALITA_EAR_OS}
              </a>
            </div>
          </div>

          {/* TÚNEL B · VISUAL / CHIPS */}
          <div
            className={`rounded-3xl border p-6 transition-all ${
              tunnel === 'B'
                ? 'border-[#FFEEC8]/60 bg-[#0d0d12] shadow-[0_0_30px_rgba(236,182,19,0.1)]'
                : 'border-white/10 bg-[#09090d] hover:border-white/25'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FFEEC8]/15 border border-[#FFEEC8]/40 flex items-center justify-center text-[#FFEEC8]">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white uppercase tracking-wider">
                    Túnel B · Visual
                  </div>
                  <div className="text-[10px] font-mono text-zinc-500">
                    Guiado por chips · 3 toques
                  </div>
                </div>
              </div>
              <button
                onClick={() => setTunnel('B')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-mono font-bold border transition-colors ${
                  tunnel === 'B'
                    ? 'bg-[#FFEEC8] text-black border-[#FFEEC8]'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {tunnel === 'B' ? 'ACTIVO' : 'USAR'}
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <ChipGroup
                title="1 · Ocasión"
                options={content.occasions}
                selected={occasion}
                onSelect={setOccasion}
              />
              <ChipGroup
                title="2 · Localidad"
                options={content.localities}
                selected={locality}
                onSelect={selectLocality}
              />
              <ChipGroup
                title="3 · Momento Clímax"
                options={content.climaxMoments}
                selected={climax}
                onSelect={setClimax}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════ DIAGNÓSTICO LOGÍSTICO DE VALOR ═══════════ */}
      <section className="mx-auto max-w-6xl px-6 pb-16">
        <div className="rounded-3xl border border-white/10 bg-[#09090d] p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFEEC8]/15 border border-[#FFEEC8]/40 flex items-center justify-center text-[#FFEEC8]">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-white uppercase tracking-wider">
                  Diagnóstico Logístico de Valor
                </div>
                <div className="text-[10px] font-mono text-zinc-500">
                  Hub {HUB_MENTRIDA_ADDRESS.municipality} · 100 km exentos · 0,50 €/km (oficial)
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={province}
                onChange={(e) => selectProvince(e.target.value)}
                className="px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-white text-xs focus:outline-none focus:border-[#FFEEC8]"
                aria-label="Provincia de destino"
              >
                {ALL_SPANISH_PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-950 border border-white/10">
                <Users className="w-3.5 h-3.5 text-zinc-500" />
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={pax}
                  onChange={(e) => setPax(Math.max(1, Number(e.target.value) || 1))}
                  className="w-20 bg-transparent text-white text-xs focus:outline-none"
                  aria-label="Número de asistentes"
                />
                <span className="text-[10px] font-mono text-zinc-500">pax</span>
              </div>
            </div>
          </div>

          {quoteLoading ? (
            <div className="mt-6 flex items-center gap-2 text-xs font-mono text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#FFEEC8]" />
              Calculando despliegue desde el Hub Méntrida…
            </div>
          ) : quote ? (
            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <Stat label="Distancia" value={`${quote.distanceKm} km`} />
              <Stat label="Km facturables" value={`${quote.billableKm} km`} />
              <Stat label="Logística" value={eurCents(quote.logisticsEur)} />
              <Stat
                label="Pernocta"
                value={quote.requiresHotel ? `Sí · ${eurCents(quote.hotelEur)}` : 'No'}
              />
              <Stat label="Total evento" value={eurCents(quote.totalEur)} />
              <Stat
                label="Rider acústico"
                value={'Sonido profesional calibrado · confort acústico garantizado'}
              />
            </div>
          ) : (
            <div className="mt-6 text-xs font-mono text-amber-300/80">
              Selecciona una provincia para obtener el diagnóstico de despliegue.
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2 text-[10px] font-mono text-zinc-500">
            <Timer className="w-3 h-3" />
            45 min de margen acústico garantizado · equipo autónomo de alta gama
            <ShieldCheck className="w-3 h-3 ml-2" />
            Rider &lt; 75 dB SPL · Ley 37/2003
          </div>
        </div>
      </section>

      {/* ═══════════ SELECTOR DE REPERTORIO (MÚSICA) ═══════════ */}
      {content.repertoire !== null && (
        <section className="mx-auto max-w-6xl px-6 pb-16">
          <div className="rounded-3xl border border-white/10 bg-[#09090d] p-6 sm:p-8">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFEEC8]/15 border border-[#FFEEC8]/40 flex items-center justify-center text-[#FFEEC8]">
                <Music className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-white uppercase tracking-wider">
                  Selector de Repertorio · {content.repertoire.length} temas canónicos
                </div>
                <div className="text-[10px] font-mono text-zinc-500">
                  Marca hasta 6 favoritos · interpretación con derechos de gestión colectiva (SGAE)
                </div>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {content.repertoire.map((theme) => {
                const active = selectedThemes.includes(theme);
                return (
                  <button
                    key={theme}
                    onClick={() => toggleTheme(theme)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-mono border transition-all ${
                      active
                        ? 'bg-[#FFEEC8] text-black border-[#FFEEC8] font-bold'
                        : 'bg-zinc-950 border-white/10 text-zinc-300 hover:border-[#FFEEC8]/50 hover:text-white'
                    }`}
                  >
                    {theme}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ═══════════ EMBUDO ELÁSTICO + CONDICIÓN FINANCIERA ═══════════ */}
      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Embudo elástico 3–20 pasos */}
          <div className="lg:col-span-3 rounded-3xl border border-white/10 bg-[#09090d] p-6 sm:p-8">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFEEC8]/15 border border-[#FFEEC8]/40 flex items-center justify-center text-[#FFEEC8]">
                <Ticket className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-white uppercase tracking-wider">
                  Embudo Elástico
                </div>
                <div className="text-[10px] font-mono text-zinc-500">
                  De {content.funnelStepsBase} a 20 pasos asistidos · se adapta a tu ritmo
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2">
              {Array.from({ length: funnelTotal }).map((_, i) => (
                <button
                  key={i}
                  onClick={() => setStep(i + 1)}
                  aria-label={`Paso ${i + 1} de ${funnelTotal}`}
                  className={`h-2 flex-1 rounded-full transition-all ${
                    i < step
                      ? 'bg-[#FFEEC8]'
                      : i === step - 1
                        ? 'bg-[#FFEEC8]/60'
                        : 'bg-white/10 hover:bg-white/20'
                  }`}
                />
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between text-[10px] font-mono text-zinc-500">
              <span>
                Paso {Math.min(step, funnelTotal)} de {funnelTotal}
              </span>
              <span>
                {funnelTotal >= 20
                  ? 'máximo asistido'
                  : `+${funnelTotal - content.funnelStepsBase} pasos por tus respuestas`}
              </span>
            </div>

            <div className="mt-5 space-y-2.5">
              <FunnelStep done={occasion !== null} label="Ocasión del evento" value={occasion} />
              <FunnelStep done={locality !== null} label="Localidad de destino" value={locality} />
              <FunnelStep done={climax !== null} label="Momento clímax" value={climax} />
              {content.repertoire !== null && (
                <FunnelStep
                  done={selectedThemes.length > 0}
                  label="Repertorio seleccionado"
                  value={selectedThemes.length > 0 ? `${selectedThemes.length} temas` : null}
                />
              )}
              <FunnelStep
                done={quote !== null}
                label="Diagnóstico logístico"
                value={quote ? `${quote.distanceKm} km · ${eurCents(quote.logisticsEur)}` : null}
              />
            </div>
          </div>

          {/* Condición financiera soberana */}
          <div className="lg:col-span-2 rounded-3xl border border-[#FFEEC8]/40 bg-gradient-to-b from-[#0d0d12] to-[#09090d] p-6 sm:p-8">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFEEC8] text-black flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-white uppercase tracking-wider">
                  Condición Financiera Soberana
                </div>
                <div className="text-[10px] font-mono text-zinc-500">
                  Bloqueo atómico de agenda
                </div>
              </div>
            </div>

            {content.isEdwinSoloist ? (
              <div className="mt-5 space-y-3">
                <div className="p-4 rounded-2xl bg-[#FFEEC8]/10 border border-[#FFEEC8]/30">
                  <div className="text-3xl font-bold text-[#FFEEC8]">
                    {RESERVA_EDWIN_PCT}%
                  </div>
                  <div className="text-[11px] text-zinc-300 mt-1">
                    de reserva en Stripe para el bloqueo atómico de agenda del Paciente
                    Cero (Edwin Agudelo · {TARIFA_BASE_SOLISTA_EUR.toFixed(0)},00 € base).
                  </div>
                </div>
                <div className="text-[11px] text-zinc-400 leading-relaxed">
                  La reserva se descuenta al 100 % de la liquidación final. Cero
                  fricción, cero dobles cobros (ledger de idempotencia).
                </div>
                <Link
                  href={reserveHref}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FFEEC8] px-5 py-3.5 text-sm font-bold text-black hover:bg-[#d8a510] transition-colors"
                >
                  {reserveLabel} <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                  <div className="text-3xl font-bold text-white">
                    {eurCents(DEPOSITO_TERCEROS_EUR)}
                  </div>
                  <div className="text-[11px] text-zinc-300 mt-1">
                    peaje / fianza con Reserva Garantizada · 100 % deducible de la liquidación final.
                  </div>
                </div>
                <div className="text-[11px] text-zinc-400 leading-relaxed">
                  El depósito cierra el sábado en el instante en que Stripe confirma el
                  cargo. Reembolso íntegro si el proveedor no puede ejecutar.
                </div>
                <Link
                  href={reserveHref}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FFEEC8] px-5 py-3.5 text-sm font-bold text-black hover:bg-[#d8a510] transition-colors"
                >
                  {reserveLabel} <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}

            <div className="mt-5 pt-4 border-t border-white/10 space-y-2">
              <button
                type="button"
                onClick={handleOpenNeuralJourney}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#FFEEC8]/45 bg-[#FFEEC8]/15 px-5 py-3 text-xs font-bold text-[#f5d97a] hover:bg-[#FFEEC8]/25 transition-colors"
              >
                <Sparkles className="w-4 h-4" /> Iniciar Viaje Neural Jugable (+XP)
              </button>
              <a
                href={`tel:${waDigits(CENTRALITA_EAR_OS)}`}
                className="flex items-center justify-center gap-2 rounded-2xl bg-white/5 border border-white/15 px-5 py-3 text-xs font-bold text-white hover:bg-white/10 transition-colors"
              >
                <Phone className="w-4 h-4" /> Centralita {CENTRALITA_EAR_OS}
              </a>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 rounded-2xl bg-[#25D366]/10 border border-[#25D366]/30 px-5 py-3 text-xs font-bold text-[#25D366] hover:bg-[#25D366]/20 transition-colors"
              >
                <MessageCircle className="w-4 h-4" /> Resolver dudas por WhatsApp
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════ COBERTURA EN LAS 52 PROVINCIAS ═══════════ */}
      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="rounded-3xl border border-white/10 bg-[#09090d] p-6 sm:p-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.28em] text-[#FFEEC8]">
                <MapPin className="w-3.5 h-3.5" />
                Despliegue Territorial Oficial · {ALL_SPANISH_PROVINCES.length} Provincias
              </div>
              <h2 className="mt-1.5 text-xl font-bold text-white sm:text-2xl">
                Cobertura en tu Provincia (52 provincias)
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-zinc-400">
                Selecciona tu provincia para abrir su escaparate local, consultar proveedores activos o calcular logística exacta.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={provinceQuery}
                  onChange={(e) => setProvinceQuery(e.target.value)}
                  placeholder="Buscar provincia..."
                  aria-label="Buscar provincia entre las 52 provincias"
                  className="w-44 rounded-xl border border-white/15 bg-zinc-950 py-2 pl-8 pr-3 text-xs text-white placeholder:text-zinc-500 focus:border-[#FFEEC8] focus:outline-none"
                />
              </div>
              <select
                value={province}
                onChange={(e) => selectProvince(e.target.value)}
                aria-label="Seleccionar provincia de las 52 provincias"
                className="min-w-[180px] rounded-xl border border-white/15 bg-zinc-950 px-3 py-2 text-xs text-white focus:border-[#FFEEC8] focus:outline-none"
              >
                {filteredProvinces.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {FEATURED_PROVINCE_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => selectProvince(item.province)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  provinceToSlug(province) === provinceToSlug(item.province)
                    ? 'border-[#FFEEC8] bg-[#FFEEC8] text-[#050508]'
                    : 'border-white/15 bg-black/50 text-zinc-200 hover:border-[#FFEEC8]/60 hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 border-t border-white/10 pt-5 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              href={`/bodas/${activeProvinceSlug}`}
              className="flex items-center justify-between rounded-2xl border border-white/10 bg-black/50 px-4 py-3 text-xs font-semibold text-white hover:border-[#FFEEC8]/50 transition-colors"
            >
              <span>Eventos en {province}</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#FFEEC8]" />
            </Link>
            <Link
              href={`/proveedores?provincia=${encodeURIComponent(province)}`}
              className="flex items-center justify-between rounded-2xl border border-white/10 bg-black/50 px-4 py-3 text-xs font-semibold text-white hover:border-[#FFEEC8]/50 transition-colors"
            >
              <span>Proveedores en {province}</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#FFEEC8]" />
            </Link>
            <Link
              href="/artistas/provincias"
              className="flex items-center justify-between rounded-2xl border border-white/10 bg-black/50 px-4 py-3 text-xs font-semibold text-white hover:border-[#FFEEC8]/50 transition-colors"
            >
              <span>Mapa 52 Provincias</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#FFEEC8]" />
            </Link>
            <Link
              href={`/presupuesto?universo=${encodeURIComponent(content.verticalKey)}&provincia=${encodeURIComponent(province)}`}
              className="flex items-center justify-between rounded-2xl border border-[#FFEEC8]/35 bg-[#FFEEC8]/10 px-4 py-3 text-xs font-bold text-[#f5d97a] hover:bg-[#FFEEC8]/20 transition-colors"
            >
              <span>Presupuesto en {province}</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#FFEEC8]" />
            </Link>
          </div>
        </div>
      </section>

      <InstantNeuralTunnelModal />
    </main>
  );
}

function ChipGroup({
  title,
  options,
  selected,
  onSelect,
}: {
  readonly title: string;
  readonly options: readonly PortalChipOption[];
  readonly selected: string | null;
  readonly onSelect: (label: string) => void;
}) {
  return (
    <div>
      <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider mb-1.5">
        {title}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => {
          const active = selected === option.label;
          return (
            <button
              key={option.id}
              onClick={() => onSelect(option.label)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-mono border transition-all ${
                active
                  ? 'bg-[#FFEEC8] text-black border-[#FFEEC8] font-bold'
                  : 'bg-zinc-950 border-white/10 text-zinc-300 hover:border-[#FFEEC8]/50 hover:text-white'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Stat({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="p-3 rounded-2xl bg-black/50 border border-white/10">
      <div className="text-[9px] font-mono text-zinc-500 uppercase tracking-wider">{label}</div>
      <div className="mt-1 text-sm font-bold text-[#f5d97a] font-mono">{value}</div>
    </div>
  );
}

function FunnelStep({
  done,
  label,
  value,
}: {
  readonly done: boolean;
  readonly label: string;
  readonly value: string | null;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs transition-colors ${
        done ? 'bg-emerald-500/5 border-emerald-500/25 text-zinc-200' : 'bg-black/40 border-white/10 text-zinc-500'
      }`}
    >
      <span className="flex items-center gap-2">
        {done ? (
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-zinc-600" />
        )}
        {label}
      </span>
      <span className={`font-mono text-[10px] ${done ? 'text-emerald-300' : 'text-zinc-600'}`}>
        {value ?? 'pendiente'}
      </span>
    </div>
  );
}

