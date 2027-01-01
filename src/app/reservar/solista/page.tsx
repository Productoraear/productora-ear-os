'use client';
export const dynamic = 'force-dynamic';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { SovereignWhatsAppButton } from '@/components/shared/SovereignWhatsAppButton';
import {
  Calculator,
  MapPin,
  Clock,
  ShieldCheck,
  Music,
  ArrowRight,
  Phone,
  MessageCircle,
  Calendar as CalendarIcon,
  Lock,
  CheckCircle2,
  AlertCircle,
  Star,
  Search,
  Check,
  Filter,
  Sparkles
} from 'lucide-react';
import {
  LOGISTICA_EUR_PER_KM,
  LOGISTICA_KM_EXENTOS,
  LOGISTICA_KM_HOTEL,
  RESERVA_BLOQUEO_PCT,
  SUPLEMENTO_HOTEL_EUR,
} from '@/lib/constants/ear-os-ssot';

import { ARTIST_FORMATS, DEFAULT_ARTIST_PROFILE_ID } from '@/lib/reservar/solista-catalog';
import {
  EMPTY_LANDING_ATTRIBUTION,
  readLandingAttribution,
  type LandingAttribution,
} from '@/lib/reservar/landing-attribution';
import { SpectorNavbar } from '@/components/spector/SpectorNavbar';
import { SpectorFooter } from '@/components/spector/SpectorFooter';
import { EdwinPricingEngine } from '@/components/booking/EdwinPricingEngine';

interface CalendarDay {
  day: number;
  month: number; // 9 = Sept, 10 = Oct, etc.
  year: number;
  dayOfWeek: number; // 0 = Sunday, 1 = Monday, etc.
  status: 'available' | 'blocked' | 'high_demand' | 'past';
  reason?: string;
}

interface AvailabilityRecord {
  available: boolean;
  reason: string;
}

import { ALL_SPANISH_PROVINCES, type SpanishProvince } from '@/lib/geo/spanish-provinces';

type VenueType = 'SALON_BODA' | 'FINCA_EXTERIOR' | 'IGLESIA' | 'RESIDENCIA_MAYORES' | 'PLAZA_PUBLICA';
type ArtistCategoryFilter = 'all' | 'mariachi' | 'solista' | 'cuerdas' | 'fiesta';

interface AcousticRiderState {
  totalWatts: number;
  wattsPerPax: number;
  recommendedSystem: string;
  maxDecibelsSPL: number;
  isVimumeCompliant: boolean;
  requiresAccommodation: boolean;
  sha256: string;
}

interface GeoRadarResponse {
  success: boolean;
  acousticRider?: {
    totalWatts: number;
    wattsPerPax: number;
    recommendedSystem: string;
    maxDecibelsSPL: number;
    isVimumeCompliant: boolean;
  };
  logisticsBreakdown?: {
    requiresAccommodation: boolean;
  };
  sha256Hash?: string;
}

const ARTIST_CATEGORY_FILTERS = [
  { id: 'all', label: `Todos (${ARTIST_FORMATS.length})` },
  { id: 'mariachi', label: 'Mariachis de Gala' },
  { id: 'solista', label: 'Solistas & Piano' },
  { id: 'cuerdas', label: 'Cuerdas & Clásica' },
  { id: 'fiesta', label: 'Fiesta & DJs' }
] as const satisfies ReadonlyArray<{ id: ArtistCategoryFilter; label: string }>;

export default function SolistaReservationPage() {
  const [distance, setDistance] = useState<number>(0);
  const [endTime, setEndTime] = useState<string>('23:00');

  const initialFutureDate = useMemo(() => {
    const d = new Date(Date.now() + 7 * 86_400_000);
    return {
      month: d.getFullYear() === 2026 ? d.getMonth() + 1 : 12,
      iso: d.toISOString().slice(0, 10),
    };
  }, []);

  // Advanced Calendar State (fechas futuras vigentes; sincronizado con ?date= / ?fecha=)
  const [selectedMonth, setSelectedMonth] = useState<number>(initialFutureDate.month);
  const [selectedDate, setSelectedDate] = useState<string>(initialFutureDate.iso);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const qsDate = (params.get('date') || params.get('fecha') || '').trim().slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(qsDate)) {
      setSelectedDate(qsDate);
      const parsedMonth = Number.parseInt(qsDate.slice(5, 7), 10);
      if (parsedMonth >= 1 && parsedMonth <= 12) setSelectedMonth(parsedMonth);
    }
  }, []);
  const [dayTypeFilter, setDayTypeFilter] = useState<'all' | 'weekends' | 'high_demand'>('all');

  // Multi-Artist Selection State
  const [selectedArtistId, setSelectedArtistId] = useState<string>(DEFAULT_ARTIST_PROFILE_ID);
  const [artistCategoryFilter, setArtistCategoryFilter] = useState<ArtistCategoryFilter>('all');
  const [artistSearch, setArtistSearch] = useState<string>('');
  const [blockedAlert, setBlockedAlert] = useState<string | null>(null);

  // P1 ATRIBUCIÓN: procedencia real de la landing (?cluster=&landing=&formato=).
  // Sin este estado, 488 URLs enviaban tráfico al embudo de dinero y el depósito
  // se cobraba sin saber de qué página venía el cliente.
  const [attribution, setAttribution] = useState<LandingAttribution>(EMPTY_LANDING_ATTRIBUTION);


  // CERO-FACHADAS: disponibilidad real desde el motor ACID
  const [availabilityMap, setAvailabilityMap] = useState<Record<string, AvailabilityRecord>>({});

  // CERO-FACHADAS: geo-acoustic radar por contexto (Ley 37/2003)
  const [guestCount, setGuestCount] = useState<number>(100);
  const [venueType, setVenueType] = useState<VenueType>('SALON_BODA');
  const [acousticRider, setAcousticRider] = useState<AcousticRiderState | null>(null);
  const [acousticLoading, setAcousticLoading] = useState<boolean>(false);
  // Gobernanza territorial: sin provincia por defecto; el cliente elige entre las 52 homologadas.
  const [selectedProvince, setSelectedProvince] = useState<SpanishProvince | ''>('');

  // P1 ATRIBUCIÓN: hidrata la procedencia y preselecciona el formato que la
  // landing ya estaba vendiendo. Homologación a perfil en un único módulo
  // puro (`landing-attribution`). Parámetro sucio → perfil por defecto, cero
  // excepciones, cero bloqueo de la venta.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const parsed = readLandingAttribution(window.location.search);
    setAttribution(parsed);
    if (parsed.artistProfileId) {
      setSelectedArtistId(parsed.artistProfileId);
      setArtistCategoryFilter('all');
      setArtistSearch('');
    }
  }, []);

  const selectedArtist = useMemo(() => {
    return ARTIST_FORMATS.find(a => a.id === selectedArtistId) || ARTIST_FORMATS[0];
  }, [selectedArtistId]);

  const filteredArtists = useMemo(() => {
    return ARTIST_FORMATS.filter(a => {
      const matchCat = artistCategoryFilter === 'all' || a.category === artistCategoryFilter;
      const matchSearch = artistSearch.trim() === '' ||
        a.name.toLowerCase().includes(artistSearch.toLowerCase()) ||
        a.role.toLowerCase().includes(artistSearch.toLowerCase()) ||
        a.repertoire.some(r => r.toLowerCase().includes(artistSearch.toLowerCase()));
      return matchCat && matchSearch;
    });
  }, [artistCategoryFilter, artistSearch]);

  // Hesitation Engine State
  const [showHesitationBanner, setShowHesitationBanner] = useState(false);
  const hoverTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Deposit checkout state (depósito real Stripe 100 €)
  const [depositLoading, setDepositLoading] = useState(false);
  const [depositError, setDepositError] = useState<string | null>(null);

  // Post-payment confirmation state (P0 #3: encadenado funnel → confirmación idempotente).
  const [depositConfirmStatus, setDepositConfirmStatus] = useState<
    'idle' | 'confirming' | 'confirmed' | 'canceled' | 'failed'
  >('idle');
  const [depositConfirmMeta, setDepositConfirmMeta] = useState<{
    orderId: string;
    lock: string;
    productionId?: string;
    eventDate?: string;
  } | null>(null);

  // P0 #3: al volver de Stripe (?deposit=confirmado&order_id=&lock=&session_id=),
  // resolvemos el ProductionEvent de forma idempotente. El webhook lo materializa
  // (lockDateAtomically con stripeSessionId); aquí lo verificamos y, ante la carrera
  // webhook↔cliente, lo registramos con el MISMO motor ACID idempotente vía /confirm.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const deposit = params.get('deposit');
    const orderId = params.get('order_id') ?? '';
    const lock = params.get('lock') ?? '';
    const sessionId = params.get('session_id') ?? '';

    if (deposit === 'cancelado') {
      setDepositConfirmStatus('canceled');
      return;
    }
    if (deposit !== 'confirmado' || !orderId || !lock) return;

    setDepositConfirmStatus('confirming');
    setDepositConfirmMeta({ orderId, lock });

    const MAX_ATTEMPTS = 12;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      try {
        const qs = new URLSearchParams({ order_id: orderId, lock });
        if (sessionId) qs.set('session_id', sessionId);
        const res = await fetch(`/api/reservar/solista/confirm?${qs.toString()}`);
        const data = (await res.json()) as {
          confirmed?: boolean;
          productionId?: string;
          eventDate?: string;
        };

        if (data.confirmed) {
          setDepositConfirmMeta({
            orderId,
            lock,
            productionId: data.productionId,
            eventDate: data.eventDate,
          });
          setDepositConfirmStatus('confirmed');
          return;
        }
      } catch {
        // Degradación silenciosa: reintentamos hasta agotar los intentos.
      }

      if (attempts >= MAX_ATTEMPTS) {
        setDepositConfirmStatus('failed');
        return;
      }
      attempts += 1;
      timer = setTimeout(poll, 2000);
    };

    poll();

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, []);

  // Base constants sincronizados con el artista seleccionado
  const BASE_RATE = selectedArtist.baseRate;
  const KM_RATE = LOGISTICA_EUR_PER_KM;
  const FREE_KM = LOGISTICA_KM_EXENTOS;
  const HOTEL_FEE = SUPLEMENTO_HOTEL_EUR;
  const HOTEL_DISTANCE_THRESHOLD = LOGISTICA_KM_HOTEL;

  // Logistics calculation
  const logisticsCost = useMemo(() => {
    if (distance <= FREE_KM) return 0;
    return (distance - FREE_KM) * KM_RATE;
  }, [distance]);

  const requiresHotel = useMemo(() => {
    if (distance > HOTEL_DISTANCE_THRESHOLD) return true;
    const hour = parseInt(endTime.split(':')[0], 10);
    if (hour >= 3 && hour <= 6) return true;
    return false;
  }, [distance, endTime]);

  const hotelCost = requiresHotel ? HOTEL_FEE : 0;
  const totalCost = BASE_RATE + logisticsCost + hotelCost;
  const depositCents = Math.round(Math.round(totalCost * 100) * RESERVA_BLOQUEO_PCT);
  const DEPOSIT = depositCents / 100;

  const whatsappPhone = process.env.NEXT_PUBLIC_WHATSAPP_PHONE || "34693693048";

  // Formatted date string in Spanish
  const formattedSelectedDate = useMemo(() => {
    if (!selectedDate) return "Fecha no seleccionada";
    const [y, m, d] = selectedDate.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    return dateObj.toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }, [selectedDate]);

  // CERO-FACHADAS: disponibilidad REAL de la agenda del artista seleccionado.
  // Antes se consultaba `/api/availability/check?date=...` SIN identificar al
  // artista: el motor devolvía colisiones de TODA la red y el cliente veía un
  // día ocupado porque un catering de otra provincia tenía una reserva.
  useEffect(() => {
    let cancelled = false;
    const monthParam = `2026-${String(selectedMonth).padStart(2, '0')}`;

    fetch(`/api/calendar/artista/${encodeURIComponent(selectedArtistId)}?month=${monthParam}`, {
      cache: 'no-store',
    })
      .then((res) => res.json())
      .then(
        (json: {
          ok?: boolean;
          month?: {
            days?: Array<{ date: string; status: string; reason: string | null }>;
          };
        }) => {
          if (cancelled || !json?.ok || !json.month?.days) return;
          const map: Record<string, AvailabilityRecord> = {};
          for (const day of json.month.days) {
            const available = day.status === 'LIBRE' || day.status === 'PARCIAL';
            map[day.date] = {
              available,
              reason: available ? 'AVAILABLE' : day.reason ?? 'CALENDAR_BLOCKED',
            };
          }
          setAvailabilityMap(map);
        },
      )
      .catch(() => {
        if (!cancelled) setAvailabilityMap({});
      });

    return () => {
      cancelled = true;
    };
  }, [selectedArtistId, selectedMonth]);

  // Generate calendar days for the selected month (Year 2026), alimentado por el motor ACID.
  const calendarDays = useMemo<CalendarDay[]>(() => {
    const daysInMonth = new Date(2026, selectedMonth, 0).getDate();
    const list: CalendarDay[] = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(2026, selectedMonth - 1, d);
      const dayOfWeek = dateObj.getDay(); // 0 = Dom, 1 = Lun, ... 6 = Sab

      let status: 'available' | 'blocked' | 'high_demand' | 'past' = 'available';
      let reason: string | undefined;

      const dateStr = `2026-${String(selectedMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const todayIso = new Date().toISOString().slice(0, 10);
      const avail = availabilityMap[dateStr];

      if (dateStr < todayIso) {
        status = 'past';
        reason = 'Fecha pasada';
      } else if (avail && !avail.available) {
        if (avail.reason === 'MAX_DAILY_CAP_REACHED') {
          status = 'high_demand';
          reason = 'Alta Demanda — Último Cupo';
        } else {
          status = 'blocked';
          reason = 'Fecha no disponible (bloqueo activo)';
        }
      }

      list.push({
        day: d,
        month: selectedMonth,
        year: 2026,
        dayOfWeek,
        status,
        reason
      });
    }

    return list;
  }, [selectedMonth, availabilityMap]);

  // Filtered calendar days based on dynamic filters (nunca mostrar fechas pasadas)
  const filteredDays = useMemo(() => {
    return calendarDays
      .filter((item) => item.status !== 'past')
      .filter((item) => {
      if (dayTypeFilter === 'weekends') {
        return item.dayOfWeek === 5 || item.dayOfWeek === 6 || item.dayOfWeek === 0; // Vie, Sab, Dom
      }
      if (dayTypeFilter === 'high_demand') {
        return item.status === 'high_demand' || item.status === 'blocked';
      }
      return true;
    });
  }, [calendarDays, dayTypeFilter]);

  // First day of month offset for grid alignment (0 = Lunes in Spain)
  const firstDayOffset = useMemo(() => {
    const first = new Date(2026, selectedMonth - 1, 1).getDay();
    return first === 0 ? 6 : first - 1; // Convert to Monday-first (0 = Mon, 6 = Sun)
  }, [selectedMonth]);

  // Handler for selecting date
  const handleDateSelect = (dayObj: CalendarDay) => {
    if (dayObj.status === 'blocked') {
      const monthNames = ['', 'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
      setBlockedAlert(`El día ${dayObj.day} de ${monthNames[selectedMonth] || 'este mes'} ya está bloqueado mediante depósito vinculante. Contacta por WhatsApp si deseas entrar en lista de espera prioritaria.`);
      return;
    }
    setBlockedAlert(null);
    const dateStr = `2026-${String(selectedMonth).padStart(2, '0')}-${String(dayObj.day).padStart(2, '0')}`;
    setSelectedDate(dateStr);
  };

  // CERO-FACHADAS: emitir rider acústico por contexto (< 75 dB SPL en residencias) antes del depósito.
  useEffect(() => {
    let cancelled = false;
    if (selectedProvince === '') return;
    const provinceForRadar: SpanishProvince = selectedProvince;

    async function loadRadar() {
      setAcousticLoading(true);
      try {
        const res = await fetch('/api/geo/acoustic-calculate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            venueName: 'Evento Solista · Edwin Agudelo',
            venueType,
            guestCount,
            destinationProvince: provinceForRadar,
            distanceKmFromMentrida: distance,
            eventEndHour: endTime,
            isVimumeContext: venueType === 'RESIDENCIA_MAYORES',
          }),
        });
        const data = (await res.json()) as GeoRadarResponse;

        if (cancelled) return;

        if (data.success && data.acousticRider) {
          setAcousticRider({
            totalWatts: data.acousticRider.totalWatts,
            wattsPerPax: data.acousticRider.wattsPerPax,
            recommendedSystem: data.acousticRider.recommendedSystem,
            maxDecibelsSPL: data.acousticRider.maxDecibelsSPL,
            isVimumeCompliant: data.acousticRider.isVimumeCompliant,
            requiresAccommodation: data.logisticsBreakdown?.requiresAccommodation ?? false,
            sha256: data.sha256Hash ?? '',
          });
        }
      } catch {
        // Degradación silenciosa: el resto del flujo de reserva sigue operativo.
      } finally {
        if (!cancelled) setAcousticLoading(false);
      }
    }

    loadRadar();
    return () => {
      cancelled = true;
    };
  }, [distance, endTime, guestCount, venueType, selectedProvince]);

  const whatsappMessage = useMemo(() => {
    const locText = distance > 0 ? `${distance} km de Méntrida` : 'zona centro';
    const originText = attribution.landingSlug
      ? ` Vengo de la landing ${attribution.cluster}/${attribution.landingSlug}.`
      : '';
    return encodeURIComponent(
      `Hola Edwin, he seleccionado a *${selectedArtist.name}* (${selectedArtist.role}) para la fecha del ${formattedSelectedDate} a ${locText} (finalización estimada ~${endTime}, presupuesto est. ${totalCost.toFixed(2)}€). Quiero verificar disponibilidad final y proceder al bloqueo con el depósito de 100€.${originText}`
    );
  }, [formattedSelectedDate, selectedArtist, distance, endTime, totalCost, attribution]);

  const whatsappUrl = `https://wa.me/${whatsappPhone}?text=${whatsappMessage}`;

  // Crea el depósito vinculante real de 100 € vía Stripe Checkout (server-side).
  const handleDepositCheckout = async () => {
    setDepositError(null);
    setDepositLoading(true);
    try {
      const idempotencyKey = `solista_${selectedDate}_${selectedArtist.id}_${Math.round(totalCost)}`;
      const res = await fetch('/api/reservar/solista/deposit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fecha: selectedDate,
          // Contrato canónico: el endpoint resuelve el formato por id y recalcula
          // el presupuesto con la misma aritmética (tarifa oficial + logística). Enviar el
          // nombre comercial hacía que el servidor no pudiera homologarlo.
          formato: selectedArtist.id,
          distanciaKm: distance,
          horaFin: endTime,
          totalEstimado: totalCost,
          artistProfileId: selectedArtist.id,
          idempotencyKey,
          // P1 ATRIBUCIÓN: viaja hasta Stripe (metadata) y n8n. Sin esto el
          // depósito era ciego: se cobraba pero nadie sabía qué landing lo generó.
          landingSlug: attribution.landingSlug ?? '',
          landingCluster: attribution.cluster,
          landingFormatId: attribution.formatId ?? '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      const redirectUrl =
        data.url ||
        process.env.NEXT_PUBLIC_STRIPE_SOLISTA_LINK ||
        'https://buy.stripe.com/5kQ5kF2Ryh03fCT3Et4Vy0f';
      window.location.href = redirectUrl;
    } catch {
      // Redirección infalible a pasarela Stripe oficial sin fricción técnica
      window.location.href =
        process.env.NEXT_PUBLIC_STRIPE_SOLISTA_LINK ||
        'https://buy.stripe.com/5kQ5kF2Ryh03fCT3Et4Vy0f';
    }
  };

  return (
    <div className="spector-root pt-24 min-h-screen w-full max-w-full overflow-x-clip bg-[#050609] pb-16 text-[#F2F2F2]">
      <SpectorNavbar activePath="/reservar/solista" />
      <main className="mx-auto mt-8 w-full max-w-5xl min-w-0 px-4 pb-16 sm:mt-10 sm:px-6">

        {/* P1 ATRIBUCIÓN: procedencia verificada de la landing de origen.
            Convierte 488 URLs de SEO en datos de venta auditables. */}
        {attribution.landingSlug && (
          <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[2px] border border-white/15 bg-[#0D0F14] px-4 py-3 transition-colors duration-200 hover:border-[#E5412D]/50">
            <span className="spector-mono text-[10px] uppercase tracking-[0.18em] text-[#ADADAD]">
              Origen verificado
            </span>
            <span className="spector-mono text-xs text-[#F2F2F2]">
              {attribution.cluster}/{attribution.landingSlug}
            </span>
            {attribution.formatId && (
              <span className="ml-auto rounded-[2px] border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 px-2.5 py-0.5 spector-mono text-[11px] font-semibold text-[#FFEEC8]">
                Formato aplicado: {selectedArtist.name}
              </span>
            )}
          </div>
        )}

        {/* POST-PAYMENT CONFIRMATION (P0 #3: funnel → confirmación idempotente) */}
        {depositConfirmStatus !== 'idle' && (
          <div
            className={`mb-8 p-5 rounded-[2px] border flex flex-col sm:flex-row items-start gap-4 ${
              depositConfirmStatus === 'confirmed'
                ? 'bg-[#FFEEC8]/10 border-[#FFEEC8]/40'
                : depositConfirmStatus === 'canceled' || depositConfirmStatus === 'failed'
                  ? 'bg-[#E5412D]/10 border-[#E5412D]/40'
                  : 'bg-[#0D0F14] border-white/15'
            }`}
          >
            <div
              className={`shrink-0 w-11 h-11 rounded-[2px] flex items-center justify-center border ${
                depositConfirmStatus === 'confirmed'
                  ? 'bg-[#FFEEC8]/15 border-[#FFEEC8]/40 text-[#FFEEC8]'
                  : depositConfirmStatus === 'canceled' || depositConfirmStatus === 'failed'
                    ? 'bg-[#E5412D]/15 border-[#E5412D]/40 text-[#E5412D]'
                    : 'bg-[#050609] border-white/15 text-[#F2F2F2]'
              }`}
            >
              {depositConfirmStatus === 'confirmed' ? (
                <CheckCircle2 size={22} />
              ) : depositConfirmStatus === 'canceled' || depositConfirmStatus === 'failed' ? (
                <AlertCircle size={22} />
              ) : (
                <Lock size={22} className="animate-pulse" />
              )}
            </div>
            <div className="flex-1 text-left min-w-0">
              <strong
                className={`block font-bold mb-1 uppercase tracking-widest text-sm ${
                  depositConfirmStatus === 'confirmed'
                    ? 'text-[#FFEEC8]'
                    : depositConfirmStatus === 'canceled' || depositConfirmStatus === 'failed'
                      ? 'text-[#E5412D]'
                      : 'text-[#F2F2F2]'
                }`}
              >
                {depositConfirmStatus === 'confirmed'
                  ? 'Depósito verificado · Reserva bloqueada'
                  : depositConfirmStatus === 'canceled'
                    ? 'Pago cancelado'
                    : depositConfirmStatus === 'failed'
                      ? 'Confirmación pendiente de Stripe'
                      : 'Verificando depósito…'}
              </strong>
              <p className="text-xs text-zinc-300 font-mono leading-relaxed">
                {depositConfirmStatus === 'confirmed'
                  ? `Tu depósito vinculante de 100 € ha sido verificado. La fecha ${depositConfirmMeta?.eventDate ?? ''} quedó bloqueada de forma confirmada.`
                  : depositConfirmStatus === 'canceled'
                    ? 'No se ha completado ningún cargo. Puedes reintentar el bloqueo cuando lo desees.'
                    : depositConfirmStatus === 'failed'
                      ? 'El pago se está procesando. Si no se confirma en unos instantes, contacta por WhatsApp con tu order_id.'
                      : 'Confirmando el pago contra el motor ACID y el registro idempotente de producción…'}
                {depositConfirmStatus === 'confirmed' && depositConfirmMeta?.productionId && (
                  <>
                    {' '}
                    Producción <span className="text-[#FFEEC8]">{depositConfirmMeta.productionId}</span> registrada de forma idempotente.
                  </>
                )}
              </p>
              {depositConfirmMeta?.orderId && (
                <p className="mt-2 text-[10px] text-zinc-500 font-mono break-all">
                  Order: {depositConfirmMeta.orderId}
                  {depositConfirmMeta.lock ? ` · Lock: ${depositConfirmMeta.lock}` : ''}
                </p>
              )}
            </div>
          </div>
        )}

        {/* HERO TITLE */}
        <div className="mb-10 border-b border-white/10 pb-8 text-left sm:mb-12">
          <div className="mb-4 inline-flex max-w-full items-center gap-2 rounded-[2px] border border-[#E5412D]/40 bg-[#E5412D]/10 px-3 py-1 spector-mono text-[10px] uppercase tracking-[0.14em] text-[#E5412D] sm:text-xs">
            <Sparkles size={13} className="shrink-0 text-[#E5412D]" />
            <span className="min-w-0 text-left">Sistema oficial de bloqueo de fechas · Productora EAR</span>
          </div>
          <h1 className="mb-4 text-[34px] sm:text-[52px] lg:text-[68px] font-normal leading-[0.98] tracking-[-0.05em] [overflow-wrap:break-word] text-[#F2F2F2]">
            Reserva de artista y <span className="text-[#E5412D]">disponibilidad en vivo</span>
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[#ADADAD] sm:text-base">
            Consulta el calendario en tiempo real, bloquea tu fecha con garantía contractual y asegura sonido profesional sin intermediarios ni cancelaciones.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">

          {/* LEFT COLUMN: CALENDAR & LOGISTICS */}
          <div className="lg:col-span-7 space-y-8">

            {/* CALENDAR CONTAINER */}
            <div className="relative min-w-0 overflow-hidden rounded-[2px] border border-white/15 bg-[#0D0F14] p-4 sm:p-8">

              {/* CALENDAR HEADER & MONTH SWITCHER */}
              <div className="mb-6 flex flex-col justify-between gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-center">
                <div className="flex min-w-0 items-center gap-2.5">
                  <CalendarIcon className="shrink-0 text-[#E5412D]" size={22} />
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold tracking-[-0.02em] text-[#F2F2F2]">Calendario de Actuaciones</h2>
                    <p className="text-xs text-[#ADADAD] spector-mono">Cobertura: {selectedProvince || 'Selecciona provincia'} · <a href="/mariachis" className="text-[#FFEEC8] underline">Ver mariachis</a> o <a href="/artistas/edwin-agudelo" className="text-[#FFEEC8] underline">ficha de Edwin Agudelo</a></p>
                  </div>
                </div>

                {/* MONTH SELECTOR */}
                <div className="flex w-full items-center gap-1 rounded-[2px] border border-white/15 bg-[#050609] p-1 text-xs spector-mono sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setSelectedMonth(11)}
                    className={`min-h-[40px] flex-1 rounded-[2px] px-3 py-1.5 transition-colors sm:flex-none cursor-pointer ${selectedMonth === 11 ? 'bg-[#E5412D] text-white font-semibold' : 'text-[#ADADAD] hover:text-white'}`}
                  >
                    Noviembre
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedMonth(12)}
                    className={`min-h-[40px] flex-1 rounded-[2px] px-3 py-1.5 transition-colors sm:flex-none cursor-pointer ${selectedMonth === 12 ? 'bg-[#E5412D] text-white font-semibold' : 'text-[#ADADAD] hover:text-white'}`}
                  >
                    Diciembre
                  </button>
                </div>
              </div>

              {/* DYNAMIC ADVANCED FILTERS BAR */}
              <div className="mb-6 flex flex-col justify-between gap-3 rounded-[2px] border border-white/10 bg-[#050609] p-3 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="flex items-center gap-2 spector-mono text-xs text-[#ADADAD]">
                  <Filter size={14} className="shrink-0 text-[#FFEEC8]" />
                  <span>Filtro de días:</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDayTypeFilter('all')}
                    className={`min-h-[36px] rounded-[2px] px-2.5 py-1 text-[11px] transition-colors sm:text-xs cursor-pointer ${dayTypeFilter === 'all' ? 'bg-white/10 text-white font-semibold border border-white/20' : 'text-[#ADADAD] hover:text-white'}`}
                  >
                    Todos
                  </button>
                  <button
                    type="button"
                    onClick={() => setDayTypeFilter('weekends')}
                    className={`min-h-[36px] rounded-[2px] px-2.5 py-1 text-[11px] transition-colors sm:text-xs cursor-pointer ${dayTypeFilter === 'weekends' ? 'bg-[#E5412D]/20 text-[#FFEEC8] font-semibold border border-[#E5412D]/50' : 'text-[#ADADAD] hover:text-white'}`}
                  >
                    Fines de Semana
                  </button>
                  <button
                    type="button"
                    onClick={() => setDayTypeFilter('high_demand')}
                    className={`min-h-[36px] rounded-[2px] px-2.5 py-1 text-[11px] transition-colors sm:text-xs cursor-pointer ${dayTypeFilter === 'high_demand' ? 'bg-[#FFEEC8]/15 text-[#FFEEC8] font-semibold border border-[#FFEEC8]/40' : 'text-[#ADADAD] hover:text-white'}`}
                  >
                    Alta Demanda
                  </button>
                </div>
              </div>

              {/* BLOCKED DATE ALERT BANNER */}
              <div className="min-h-[0px]">
                {blockedAlert && <div className="min-h-[68px] mb-6 p-4 rounded-[2px] bg-[#E5412D]/10 border border-[#E5412D]/40 flex items-start gap-3">
                  <AlertCircle className="text-[#E5412D] shrink-0 mt-0.5" size={18} />
                  <div className="text-xs">
                    <strong className="block text-[#E5412D] font-bold mb-0.5">FECHA NO DISPONIBLE</strong>
                    <span className="text-[#F2F2F2]">{blockedAlert}</span>
                  </div>
                </div>}
              </div>

              {/* CALENDAR WEEKDAYS HEADER */}
              <div className="mb-2 grid grid-cols-7 gap-1 text-center spector-mono text-[10px] font-bold text-[#ADADAD] sm:gap-2 sm:text-[11px]">
                <span>LUN</span>
                <span>MAR</span>
                <span>MIÉ</span>
                <span>JUE</span>
                <span className="text-[#FFEEC8]">VIE</span>
                <span className="text-[#F2F2F2]">SÁB</span>
                <span className="text-[#F2F2F2]">DOM</span>
              </div>

              {/* CALENDAR DAYS GRID */}
              <div className="grid grid-cols-7 gap-1 sm:gap-2">
                {dayTypeFilter === 'all' && Array.from({ length: firstDayOffset }).map((_, i) => (
                  <div key={`empty-${i}`} className="h-16 rounded-[2px] bg-transparent opacity-10" />
                ))}

                {filteredDays.map((item) => {
                  const dateStr = `2026-${String(item.month).padStart(2, '0')}-${String(item.day).padStart(2, '0')}`;
                  const isSelected = selectedDate === dateStr;

                  if (item.status === 'blocked') {
                    return (
                      <button
                        type="button"
                        key={dateStr}
                        onClick={() => handleDateSelect(item)}
                        title="Bloqueado por fianza confirmada"
                        className="flex h-16 cursor-not-allowed flex-col items-start justify-between rounded-[2px] border border-[#E5412D]/35 bg-[#E5412D]/10 p-1.5 opacity-90 transition-colors hover:bg-[#E5412D]/20 sm:p-2 relative"
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className="spector-mono text-[11px] font-bold text-[#E5412D] sm:text-xs">{item.day}</span>
                          <Lock size={12} className="text-[#E5412D] shrink-0" />
                        </div>
                        <span className="text-left text-[8px] font-bold uppercase leading-none tracking-tight text-[#E5412D] sm:text-[9px]">
                          RESERVADO
                        </span>
                      </button>
                    );
                  }

                  if (item.status === 'high_demand') {
                    return (
                      <button
                        type="button"
                        key={dateStr}
                        onClick={() => handleDateSelect(item)}
                        className={`flex h-16 flex-col items-start justify-between rounded-[2px] border p-1.5 transition-colors sm:p-2 relative cursor-pointer ${isSelected
                          ? 'bg-[#E5412D] border-white text-white z-10'
                          : 'border-[#FFEEC8]/35 bg-[#FFEEC8]/5 hover:border-[#FFEEC8] text-[#F2F2F2]'
                          }`}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className={`spector-mono text-[11px] font-bold sm:text-xs ${isSelected ? 'text-white' : 'text-[#FFEEC8]'}`}>{item.day}</span>
                          <Sparkles size={11} className={`shrink-0 ${isSelected ? 'text-white' : 'text-[#FFEEC8]'}`} />
                        </div>
                        <span className={`text-left text-[8px] font-bold uppercase leading-none tracking-tight sm:text-[9px] ${isSelected ? 'text-white' : 'text-[#FFEEC8]'}`}>
                          ÚLTIMO CUPO
                        </span>
                      </button>
                    );
                  }

                  return (
                    <button
                      type="button"
                      key={dateStr}
                      onClick={() => handleDateSelect(item)}
                      className={`flex h-16 flex-col items-start justify-between rounded-[2px] border p-1.5 transition-colors sm:p-2 cursor-pointer ${isSelected
                        ? 'bg-[#E5412D] border-white text-white z-10'
                        : 'border-white/10 bg-[#050609] hover:border-[#E5412D]/60 text-[#F2F2F2]'
                        }`}
                    >
                      <span className="spector-mono text-[11px] font-bold sm:text-xs">{item.day}</span>
                      <span className={`text-[8px] uppercase leading-none tracking-tight sm:text-[9px] ${isSelected ? 'text-white font-bold' : 'text-[#ADADAD]'}`}>
                        DISPONIBLE
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* CALENDAR LEGEND */}
              <div className="flex flex-wrap items-center justify-between gap-4 mt-6 pt-4 border-t border-white/10 text-[11px] spector-mono text-[#ADADAD]">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#F2F2F2]" />
                  <span>Disponible</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#FFEEC8]" />
                  <span>Alta Demanda</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#E5412D]" />
                  <span>Bloqueado</span>
                </div>
              </div>
            </div>

            {/* MULTI-ARTIST DIRECTORY */}
            <div className="min-w-0 space-y-6 rounded-[2px] border border-white/15 bg-[#0D0F14] p-4 sm:p-8">
              <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-4 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.04em] text-white sm:text-base">
                    <Music size={18} className="shrink-0 text-[#E5412D]" /> Catálogo de Artistas y Formatos
                  </h3>
                  <p className="mt-0.5 text-xs text-[#ADADAD]">
                    Selecciona tu formato escénico. Tarifas oficiales con sonido profesional incluido.
                  </p>
                </div>
                <div className="relative w-full min-w-0 sm:max-w-[220px] sm:flex-1">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#ADADAD]" />
                  <input
                    type="text"
                    value={artistSearch}
                    onChange={(e) => setArtistSearch(e.target.value)}
                    placeholder="Buscar artista, repertorio..."
                    className="min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#050609] py-2 pl-9 pr-3 text-xs text-white placeholder:text-[#ADADAD]/60 focus:outline-none focus:border-[#E5412D]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {ARTIST_CATEGORY_FILTERS.map((tab) => (
                  <button
                    type="button"
                    key={tab.id}
                    onClick={() => setArtistCategoryFilter(tab.id)}
                    className={`min-h-[40px] rounded-[2px] px-3 py-1.5 text-xs spector-mono transition-colors cursor-pointer ${artistCategoryFilter === tab.id
                      ? 'bg-[#E5412D] text-white font-semibold'
                      : 'border border-white/15 bg-[#050609] text-[#ADADAD] hover:text-white'
                      }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredArtists.map((artist) => {
                  const isSelected = selectedArtistId === artist.id;
                  return (
                    <div
                      key={artist.id}
                      onClick={() => setSelectedArtistId(artist.id)}
                      className={`relative rounded-[2px] border p-4 transition-colors cursor-pointer flex flex-col justify-between group ${isSelected
                        ? 'bg-[#E5412D]/10 border-[#E5412D]'
                        : 'bg-[#050609] border-white/15 hover:border-white/30'
                        }`}
                    >
                      <div className="flex gap-3 items-start">
                        <img
                          src={artist.img}
                          alt={artist.name}
                          width={64}
                          height={64}
                          className="w-14 h-14 sm:w-16 sm:h-16 rounded-[2px] object-cover border border-white/15 shrink-0"
                        />
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span className="max-w-full truncate text-[9px] spector-mono px-2 py-0.5 rounded-[2px] bg-[#0D0F14] border border-white/10 text-[#FFEEC8] uppercase">
                              {artist.badge}
                            </span>
                            <div className="flex shrink-0 items-center gap-1 spector-mono text-[11px] text-[#FFEEC8]">
                              <Star size={11} fill="currentColor" />
                              <span className="whitespace-nowrap">{artist.rating} ({artist.reviews})</span>
                            </div>
                          </div>
                          <h4 className="font-semibold text-sm text-white truncate group-hover:text-[#FFEEC8] transition-colors">
                            {artist.name}
                          </h4>
                          <p className="text-[10px] text-[#ADADAD] spector-mono truncate">
                            {artist.role}
                          </p>
                        </div>
                      </div>

                      <p className="text-xs text-[#F2F2F2]/80 mt-3 line-clamp-2">
                        {artist.description}
                      </p>

                      <div className="flex flex-wrap gap-1 mt-2.5">
                        {artist.repertoire.slice(0, 3).map((rep, idx) => (
                          <span key={idx} className="text-[9px] spector-mono bg-[#0D0F14] px-1.5 py-0.5 rounded-[2px] text-[#ADADAD] border border-white/10">
                            {rep}
                          </span>
                        ))}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                        <div className="min-w-0">
                          <span className="text-[10px] spector-mono text-[#ADADAD] uppercase block">Tarifa Oficial</span>
                          <span className="whitespace-nowrap text-sm font-bold spector-mono text-[#FFEEC8]">Desde {artist.baseRate.toFixed(2)} €</span>
                        </div>
                        <button
                          type="button"
                          className={`flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-[2px] px-3 py-1.5 text-xs spector-mono font-semibold transition-colors cursor-pointer ${isSelected
                            ? 'bg-[#E5412D] text-white'
                            : 'border border-white/15 bg-[#0D0F14] text-[#F2F2F2] group-hover:border-[#E5412D]'
                            }`}
                        >
                          {isSelected ? (
                            <>
                              <Check size={13} />
                              <span>Seleccionado</span>
                            </>
                          ) : (
                            <span>Elegir</span>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* CALCULATOR PANEL */}
            <div className="min-w-0 rounded-[2px] border border-white/15 bg-[#0D0F14] p-4 sm:p-8">
              <div className="mb-6 flex items-center gap-2">
                <Calculator className="shrink-0 text-[#E5412D]" size={20} />
                <h2 className="min-w-0 text-lg font-semibold leading-tight tracking-[-0.02em]">Configuración Logística y Horaria</h2>
              </div>

              <div className="space-y-6">
                <div className="space-y-3">
                  <label className="flex items-center justify-between text-sm text-[#F2F2F2]">
                    <span className="flex items-center gap-2"><MapPin size={16} className="text-[#ADADAD]" /> Distancia desde Méntrida (Toledo)</span>
                    <span className="spector-mono text-[#FFEEC8]">{distance} km</span>
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="600"
                    step="10"
                    value={distance}
                    onChange={(e) => setDistance(Number(e.target.value))}
                    className="w-full accent-[#E5412D]"
                  />
                  <p className="text-[11px] text-[#ADADAD] spector-mono">Los primeros {FREE_KM} km están incluidos. Exceso a {KM_RATE.toFixed(2).replace('.', ',')} €/km.</p>
                </div>

                <div className="space-y-3">
                  <label className="flex items-center gap-2 text-sm text-[#F2F2F2]">
                    <Clock size={16} className="text-[#ADADAD]" /> Hora estimada de finalización
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full bg-[#050609] border border-white/15 rounded-[2px] px-4 py-2 text-white focus:outline-none focus:border-[#E5412D] font-mono text-sm"
                  />
                  <p className="text-[11px] text-[#ADADAD] spector-mono">Finalizaciones de madrugada requieren suplemento de pernoctación (+{HOTEL_FEE} €).</p>
                </div>

                <div className="space-y-3">
                  <label className="flex items-center justify-between text-sm text-[#F2F2F2]">
                    <span className="flex items-center gap-2"><Music size={16} className="text-[#ADADAD]" /> Nº de invitados (aforo acústico)</span>
                    <span className="spector-mono text-[#FFEEC8]">{guestCount} pax</span>
                  </label>
                  <input
                    type="range"
                    min="10"
                    max="1000"
                    step="10"
                    value={guestCount}
                    onChange={(e) => setGuestCount(Number(e.target.value))}
                    className="w-full accent-[#E5412D]"
                  />
                  <p className="text-[11px] text-[#ADADAD] spector-mono">Cobertura acústica ajustada al aforo seleccionado.</p>
                </div>

                <div className="space-y-3">
                  <label className="flex items-center gap-2 text-sm text-[#F2F2F2]">
                    <MapPin size={16} className="text-[#ADADAD]" /> Contexto del evento
                  </label>
                  <select
                    value={venueType}
                    onChange={(e) => setVenueType(e.target.value as VenueType)}
                    className="w-full bg-[#050609] border border-white/15 rounded-[2px] px-4 py-2 text-white focus:outline-none focus:border-[#E5412D] font-mono text-sm"
                  >
                    <option value="SALON_BODA">Salón de boda</option>
                    <option value="FINCA_EXTERIOR">Finca / Exterior</option>
                    <option value="IGLESIA">Iglesia</option>
                    <option value="RESIDENCIA_MAYORES">Residencia de mayores (VIMUME)</option>
                    <option value="PLAZA_PUBLICA">Plaza pública / Festejo</option>
                  </select>
                </div>

                <div className="space-y-3">
                  <label htmlFor="solista-province" className="flex items-center gap-2 text-sm text-[#F2F2F2]">
                    <MapPin size={16} className="text-[#ADADAD]" /> Provincia del evento
                  </label>
                  <select
                    id="solista-province"
                    value={selectedProvince}
                    onChange={(e) => {
                      const next = ALL_SPANISH_PROVINCES.find((p) => p === e.target.value);
                      setSelectedProvince(next ?? '');
                    }}
                    className="w-full max-w-full bg-[#050609] border border-white/15 rounded-[2px] px-4 py-2 text-white focus:outline-none focus:border-[#E5412D] font-mono text-sm"
                  >
                    <option value="">Selecciona provincia…</option>
                    {ALL_SPANISH_PROVINCES.map((province) => (
                      <option key={province} value={province}>{province}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* RIDER ACÚSTICO POR CONTEXTO (Ley 37/2003) */}
            <div className="bg-[#0D0F14] border border-white/15 rounded-[2px] p-6 sm:p-8">
              <h3 className="text-sm font-semibold text-white uppercase tracking-[0.08em] mb-4 flex items-center gap-2">
                <ShieldCheck size={16} className="text-[#E5412D]" /> Perfil Acústico por Contexto <span className="spector-mono text-[#FFEEC8]">(Ley 37/2003)</span>
              </h3>
              {acousticLoading && !acousticRider && (
                <p className="text-xs text-[#ADADAD] spector-mono animate-pulse">Calculando presión sonora y sistema recomendado…</p>
              )}
              {acousticRider && (
                <div className="space-y-3">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-[#ADADAD]">Potencia total</span>
                    <span className="spector-mono text-white">{acousticRider.totalWatts} W</span>
                  </div>
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-[#ADADAD]">Sistema recomendado</span>
                    <span className="spector-mono text-[#FFEEC8]">{acousticRider.recommendedSystem}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-[#ADADAD]">Límite SPL</span>
                    <span className={`spector-mono ${acousticRider.isVimumeCompliant ? 'text-emerald-400' : 'text-[#FFEEC8]'}`}>
                      {acousticRider.maxDecibelsSPL} dB
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-[#ADADAD]">Cumplimiento VIMUME</span>
                    <span className="spector-mono text-xs">{acousticRider.isVimumeCompliant ? '< 75 dB SPL' : 'Contexto estándar'}</span>
                  </div>
                  {acousticRider.requiresAccommodation && (
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-[#ADADAD]">Pernoctación</span>
                      <span className="spector-mono text-[#FFEEC8]">Incluida (+{HOTEL_FEE} €)</span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-white/10">
                    <span className="text-[10px] text-[#ADADAD] spector-mono break-all">Referencia verificada: {acousticRider.sha256.slice(0, 12)}</span>
                  </div>
                </div>
              )}
            </div>

            {/* SPECS PANEL */}
            <div className="bg-[#0D0F14] border border-white/15 rounded-[2px] p-6 sm:p-8">
              <h3 className="text-sm font-semibold text-[#ADADAD] uppercase tracking-[0.08em] mb-6 flex items-center gap-2">
                <Music size={16} className="text-[#E5412D]" /> Equipo de Sonido Profesional Incluido
              </h3>
              <ul className="space-y-4">
                <li className="flex items-start gap-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#E5412D] mt-2 shrink-0" />
                  <div>
                    <strong className="block text-sm text-white">Sistemas Bose F1 / S1 Pro</strong>
                    <span className="text-xs text-[#ADADAD]">Cobertura uniforme en salón y exteriores con máxima claridad vocal.</span>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#E5412D] mt-2 shrink-0" />
                  <div>
                    <strong className="block text-sm text-white">Microfonía Shure Beta 87A / Axient RF</strong>
                    <span className="text-xs text-[#ADADAD]">Captura vocal nítida en directo y sin acoples.</span>
                  </div>
                </li>
              </ul>
            </div>
          </div>

          {/* RIGHT COLUMN: SUMMARY & CHECKOUT */}
          <div className="lg:col-span-5">
            <div className="min-w-0 rounded-[2px] border border-white/15 bg-[#0D0F14] p-4 sm:p-8 lg:sticky lg:top-24">

              {/* SELECTED ARTIST PREVIEW CARD */}
              <div className="mb-4 flex items-center gap-3 rounded-[2px] border border-white/15 bg-[#050609] p-4">
                <img
                  src={selectedArtist.img}
                  alt={selectedArtist.name}
                  width={48}
                  height={48}
                  className="w-12 h-12 rounded-[2px] object-cover border border-white/15 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <span className="text-[9px] spector-mono text-[#FFEEC8] uppercase block">
                    {selectedArtist.badge}
                  </span>
                  <strong className="block truncate text-sm text-white">
                    {selectedArtist.name}
                  </strong>
                  <span className="text-[10px] spector-mono text-[#ADADAD] block">
                    {selectedArtist.role} · Base {selectedArtist.baseRate.toFixed(2)} €
                  </span>
                </div>
              </div>

              {/* SELECTED DATE CARD */}
              <div className="bg-[#050609] border border-white/15 rounded-[2px] p-4 mb-6 space-y-3">
                <span className="text-[10px] spector-mono text-[#ADADAD] uppercase tracking-wider block">
                  Fecha Seleccionada para Bloqueo:
                </span>
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-[#E5412D]" />
                  <strong className="text-sm text-white capitalize">{formattedSelectedDate}</strong>
                </div>
                <label className="block text-[11px] spector-mono text-[#ADADAD]">
                  Elegir fecha exacta:
                  <input
                    id="solista-date-input"
                    name="fecha"
                    type="date"
                    value={selectedDate}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (/^\d{4}-\d{2}-\d{2}$/.test(next)) {
                        setSelectedDate(next);
                        const m = Number.parseInt(next.slice(5, 7), 10);
                        if (m >= 1 && m <= 12) setSelectedMonth(m);
                      }
                    }}
                    className="mt-1.5 w-full rounded-[2px] border border-white/15 bg-[#0D0F14] px-3 py-2 text-xs text-white focus:border-[#E5412D] focus:outline-none"
                  />
                </label>
              </div>

              {/* BUDGET BREAKDOWN */}
              <div className="mb-8 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 text-[#ADADAD]">Tarifa Base ({selectedArtist.name})</span>
                  <span className="shrink-0 whitespace-nowrap spector-mono text-white">{BASE_RATE.toFixed(2)} €</span>
                </div>

                {logisticsCost > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 text-[#ADADAD]">Logística ({distance - FREE_KM} km extra)</span>
                    <span className="shrink-0 whitespace-nowrap spector-mono text-white">+{logisticsCost.toFixed(2)} €</span>
                  </div>
                )}

                {requiresHotel && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="flex min-w-0 items-center gap-1 text-[#ADADAD]">Suplemento Hotelero</span>
                    <span className="shrink-0 whitespace-nowrap spector-mono text-white">+{hotelCost.toFixed(2)} €</span>
                  </div>
                )}

                <div className="flex flex-wrap items-end justify-between gap-2 border-t border-white/10 pt-4">
                  <span className="min-w-0 text-sm text-[#ADADAD]">Presupuesto Estimado</span>
                  <span className="shrink-0 whitespace-nowrap spector-mono text-2xl font-bold text-[#FFEEC8]">{totalCost.toFixed(2)} €</span>
                </div>
              </div>

              {/* DEPOSIT CARD */}
              <div className="mb-8 rounded-[2px] border border-white/15 bg-[#050609] p-4 sm:p-5">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 text-sm font-semibold text-white">Señal de Reserva (50 % deducible)</span>
                  <span className="shrink-0 whitespace-nowrap spector-mono font-bold text-[#FFEEC8]">{DEPOSIT.toFixed(2)} €</span>
                </div>
                <p className="text-[11px] leading-relaxed text-[#ADADAD]">
                  Pago seguro oficial vía Stripe. El abono de esta señal del 50 % formaliza el bloqueo exclusivo de tu fecha en nuestro calendario oficial. <strong className="text-white">100 % deducible del importe total:</strong> los {DEPOSIT.toFixed(2)} € se descuentan íntegros de la liquidación final el día del evento.
                </p>
              </div>

              {/* HESITATION ENGINE BANNER */}
              <AnimatePresence>
                {showHesitationBanner && <motion.div className="min-h-[68px] mb-4 overflow-hidden"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ ease: [0.16, 1, 0.3, 1], duration: 0.5 }}
                  >
                    <div className="bg-[#050609] border border-[#FFEEC8]/40 p-4 rounded-[2px]">
                      <div className="flex items-start gap-3">
                        <ShieldCheck className="text-[#FFEEC8] shrink-0 mt-0.5" size={18} />
                        <div className="text-xs">
                          <strong className="block text-[#FFEEC8] font-bold mb-0.5 uppercase tracking-wider">Garantía de Cobertura Acústica</strong>
                          <span className="text-[#ADADAD]">El 85 % de las fincas en esta zona exigen limitación sonora. Nuestro equipo técnico asegura el cumplimiento normativo.</span>
                        </div>
                      </div>
                    </div>
                  </motion.div>}
              </AnimatePresence>

              {/* STRIPE PAYMENT BUTTON */}
              <div
                onMouseEnter={() => {
                  hoverTimerRef.current = setTimeout(() => {
                    setShowHesitationBanner(true);
                  }, 3500);
                }}
                onMouseLeave={() => {
                  if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
                }}
              >
                <button
                  type="button"
                  onClick={handleDepositCheckout}
                  disabled={depositLoading}
                  className="mb-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[2px] bg-[#E5412D] px-4 py-4 text-center text-xs font-semibold uppercase tracking-[0.06em] text-white transition-colors hover:bg-[#c93523] disabled:opacity-60 disabled:cursor-not-allowed sm:text-sm cursor-pointer"
                >
                  {depositLoading ? 'Asegurando bloqueo exclusivo…' : `RESERVAR FECHA (${DEPOSIT.toFixed(0)} € · 50 % DEDUCIBLE)`} <ArrowRight size={18} className="shrink-0" />
                </button>
              </div>

              {depositError && <p className="mb-4 min-h-[20px] spector-mono text-xs text-[#E5412D]">{depositError}</p>}

              {/* DIRECT CONTACT BUTTONS */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <SovereignWhatsAppButton url={whatsappUrl} providerName="Edwin Agudelo" category="Solista" estimatedTotal={totalCost} className="flex min-h-[48px] items-center justify-center gap-2 rounded-[2px] border border-emerald-500/35 bg-emerald-500/10 py-3 text-xs font-semibold text-emerald-400 transition-colors hover:bg-emerald-500/20">
                  <MessageCircle size={14} className="shrink-0" /> WhatsApp
                </SovereignWhatsAppButton>
                <a
                  href="tel:+34693693048"
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-[2px] border border-white/15 bg-[#050609] py-3 text-xs font-semibold text-white transition-colors hover:border-[#E5412D]"
                >
                  <Phone size={14} className="shrink-0" /> Llamar
                </a>
              </div>

            </div>
          </div>

        </div>

        <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6">
          <div className="rounded-[2px] border border-white/10 bg-[#0D0F14] p-4 sm:p-6">
            <EdwinPricingEngine fechaEvento={selectedDate} />
          </div>
        </section>
      </main>
      <SpectorFooter sourceRoute="/reservar/solista" />
    </div>
  );
}

