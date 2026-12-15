'use client';

import React, { useMemo, useState } from 'react';
import {
  Building2,
  Clock,
  Loader2,
  MapPin,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  computeOperationalSlaDeadline,
  computeTwoStageDeposit,
} from '@/lib/pricing/two-stage-deposit-engine';
import type { BookingLineItemInput } from '@/lib/schemas/marketplace-booking-contract';

export type DynamicRoleContext =
  | 'particular'
  | 'boda'
  | 'empresa'
  | 'b2g'
  | 'gran_produccion';

interface DynamicRoleBreakdownPanelProps {
  initialRole: DynamicRoleContext;
  initialProvince: string;
  initialArtistSlug?: string;
  initialProviderSlug?: string;
}

const ROLE_PARTIDAS: Record<DynamicRoleContext, readonly string[]> = {
  particular: ['Artista / Serenata', 'Sonido profesional', 'Desplazamiento'],
  boda: [
    'Finca / Espacio',
    'Catering / Banquete',
    'Ceremonia musical',
    'Cóctel en directo',
    'Show central / Banda',
    'DJ y discomóvil',
    'Sonido e iluminación',
    'Fotografía',
    'Vídeo cinematográfico',
    'Decoración floral',
    'Wedding Planner',
    'Transporte invitados',
    'Protocolo y Seating',
    'Coordinación técnica',
  ],
  empresa: [
    'Espacio corporativo',
    'Catering ejecutivo',
    'Sonido y microfonía',
    'Música / Show',
    'Iluminación de marca',
    'Regiduría y producción',
  ],
  b2g: [
    'Contratación artística / Fiestas patronales',
    'Sonorización homologada (<75 dB)',
    'Escenario e iluminación',
    'Seguridad y coordinación técnica',
  ],
  gran_produccion: [
    'Dirección técnica',
    'Escenario principal',
    'Line Array PA',
    'Iluminación DMX',
    'Pantallas LED',
    'Generadores y acometida',
    'Camerinos y hospitalidad',
    'Seguridad y vallas',
    'Transporte flota',
    'Personal de carga (35–65 partidas modulares)',
  ],
};

function formatEur(cents: number): string {
  return `${(cents / 100).toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}

export function DynamicRoleBreakdownPanel({
  initialRole,
  initialProvince,
  initialArtistSlug,
  initialProviderSlug,
}: DynamicRoleBreakdownPanelProps): React.JSX.Element {
  const [role, setRole] = useState<DynamicRoleContext>(initialRole);
  const [dir3Code, setDir3Code] = useState('');
  const [eventDate, setEventDate] = useState('2027-06-19');
  const [lockLoading, setLockLoading] = useState(false);
  const [lockResult, setLockResult] = useState<string | null>(null);
  const [lockError, setLockError] = useState<string | null>(null);

  const lineItems: BookingLineItemInput[] = useMemo(() => {
    const items: BookingLineItemInput[] = [];
    if (initialArtistSlug === 'edwin-agudelo' || role === 'particular') {
      items.push({
        providerSlug: 'edwin-agudelo',
        providerName: 'Edwin Agudelo (Solista / Gala)',
        category: 'musica',
        province: initialProvince || 'Madrid',
        totalServiceCents: 55000,
        providerRequiredDepositCents: 27500,
        distanceKm: 0,
        isEdwinAgudelo: true,
      });
    }
    if (initialProviderSlug && initialProviderSlug !== 'edwin-agudelo') {
      items.push({
        providerSlug: initialProviderSlug,
        providerName: initialProviderSlug,
        category: 'espacio',
        province: initialProvince || 'Madrid',
        totalServiceCents: 320000,
        providerRequiredDepositCents: 50000,
        fallbackCandidateSlug: 'alternativa-homologada-provincia',
        distanceKm: 18,
        isEdwinAgudelo: false,
      });
    }
    if (items.length === 0) {
      items.push({
        providerSlug: 'seleccion-catalogo-ear',
        providerName: 'Proveedor Homologado de Catálogo',
        category: role === 'b2g' ? 'produccion' : 'catering',
        province: initialProvince || 'Madrid',
        totalServiceCents: role === 'b2g' ? 480000 : 280000,
        providerRequiredDepositCents: 30000,
        fallbackCandidateSlug: 'alternativa-homologada-provincia',
        distanceKm: 12,
        isEdwinAgudelo: false,
      });
    }
    return items;
  }, [initialArtistSlug, initialProviderSlug, initialProvince, role]);

  const twoStage = useMemo(
    () => computeTwoStageDeposit(lineItems, eventDate),
    [lineItems, eventDate]
  );

  const slaPreview = useMemo(
    () => computeOperationalSlaDeadline(new Date(), 'Europe/Madrid'),
    []
  );

  const partidas = ROLE_PARTIDAS[role];

  const handleMultiLock = async () => {
    setLockLoading(true);
    setLockError(null);
    setLockResult(null);

    try {
      const res = await fetch('/api/reservar/multi-lock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: `ear-${role}-${eventDate}-${lineItems.length}-${Date.now()}`,
          eventDate,
          eventProvince: initialProvince || 'Madrid',
          pax: 120,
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
        `Retención registrada (${formatEur(twoStage.totalRetentionHoldCents)}). Ventana de confirmación hasta ${new Date(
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
      aria-label="Partidas dinámicas y retención transparente en dos tramos"
      className="rounded-3xl border border-[#ecb613]/25 bg-[#07070B] p-6 sm:p-8 text-[#FFFBF2] space-y-6"
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between border-b border-white/10 pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#ecb613]">
            Partidas Dinámicas &amp; Reserva en 2 Tramos
          </p>
          <h2 className="mt-1 font-serif text-2xl sm:text-3xl">
            Estructura adaptada a tu tipo de evento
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
              onClick={() => setRole(key)}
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

      {/* Partidas activas según rol */}
      <div className="flex flex-wrap gap-2">
        {partidas.map((p, i) => (
          <span
            key={p}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-[#FFFBF2]/90"
          >
            <span className="font-mono text-[10px] text-[#ecb613]">
              {String(i + 1).padStart(2, '0')}
            </span>
            {p}
          </span>
        ))}
      </div>

      {/* Campo B2G DIR3 + Techo Art. 118 LCSP */}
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
              Contrato menor Art. 118 LCSP validado automáticamente hasta{' '}
              <strong className="text-white">14.250,00 €</strong> (+IVA).
            </span>
          </div>
        </div>
      ) : null}

      {/* Desglose transparente por proveedor seleccionado */}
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
              <span>Precio total del servicio:</span>
              <strong className="text-right text-white">
                {formatEur(item.totalServiceCents)}
              </strong>
              <span>Bloqueo ahora (retención):</span>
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

      {/* Pie SLA 2h + Acción */}
      <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-black/50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-xs text-[#BDBAB3]">
          <p className="inline-flex items-center gap-1.5 font-semibold text-white">
            <Clock className="h-4 w-4 text-[#ecb613]" />
            SLA 2h en horario operativo ({slaPreview.operatingHoursLabel}{' '}
            {slaPreview.timezone})
          </p>
          <p>
            Solo se autoriza retención temporal ({formatEur(twoStage.totalRetentionHoldCents)}); si el proveedor no confirma en 2h hábiles, escala al candidato #2 o se libera sin coste.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="date"
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            className="rounded-lg border border-white/15 bg-[#050507] px-3 py-2 text-xs text-white"
          />
          <button
            type="button"
            disabled={lockLoading}
            onClick={handleMultiLock}
            className="inline-flex items-center gap-2 rounded-[2px] bg-[#ecb613] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-[#080807] transition-colors hover:bg-[#f5c83b] disabled:opacity-60"
          >
            {lockLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            Solicitar bloqueo ({formatEur(twoStage.totalRetentionHoldCents)})
          </button>
        </div>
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
