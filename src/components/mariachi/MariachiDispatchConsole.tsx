"use client";

import React, { useState, useMemo } from 'react';
import {
  MapPin, ShieldCheck, CreditCard,
  Sparkles, Navigation, CheckCircle2, MessageCircle,
  Loader2, Search, Building2, Compass, AlertCircle
} from 'lucide-react';
import {
  MARIACHI_FORMATS,
  MARIACHI_DISPATCH_HUBS,
  calculateMariachiQuote,
  MariachiFormatId
} from '@/lib/mariachi/mariachiDispatchCore';
import MariachiRepertoireSelector from './MariachiRepertoireSelector';
import MariachiUberLiveTracker from './MariachiUberLiveTracker';
import MariachiCtaLink from '@/components/mariachis/MariachiCtaLink';
import { DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';

interface MariachiExtraOption {
  id: 'cancion_estudio' | 'video_dedicatoria' | 'hora_extra';
  label: string;
  description: string;
  priceCents: number;
}

const MARIACHI_EXTRA_OPTIONS: readonly MariachiExtraOption[] = [
  {
    id: 'cancion_estudio',
    label: 'Canción Ranchera Personalizada',
    description: 'Letra a medida grabada en estudio por Edwin Agudelo',
    priceCents: 18000,
  },
  {
    id: 'video_dedicatoria',
    label: 'Vídeo Dedicatoria HD',
    description: 'Grabación cinematográfica del momento sorpresa',
    priceCents: 12000,
  },
  {
    id: 'hora_extra',
    label: 'Ampliación +1 Hora Extra',
    description: 'Extiende la serenata o sobremesa sin cortes',
    priceCents: Math.round(DEPOSITO_STRIPE_EUR * 100),
  },
];

// Destinos de referencia frecuentes para cotización rápida
const SAMPLE_DESTINATIONS = [
  { name: 'Madrid Centro (Gran Vía / Retiro)', lat: 40.4168, lng: -3.7038, province: 'Madrid' },
  { name: 'Toledo Casco Histórico / Cigarrales', lat: 39.8628, lng: -4.0273, province: 'Toledo' },
  { name: 'Pozuelo de Alarcón / La Finca', lat: 40.4357, lng: -3.8133, province: 'Madrid' },
  { name: 'Méntrida (Fincas y Viñedos)', lat: 40.2383, lng: -4.1956, province: 'Toledo' },
  { name: 'Guadalajara Capital', lat: 40.6327, lng: -3.1669, province: 'Guadalajara' },
  { name: 'Barcelona Pedralbes / Eixample', lat: 41.3851, lng: 2.1734, province: 'Barcelona' },
  { name: 'Valencia Ciudad de las Artes', lat: 39.4699, lng: -0.3763, province: 'Valencia' },
  { name: 'Sevilla Real Alcázar / Triana', lat: 37.3891, lng: -5.9845, province: 'Sevilla' },
  { name: 'Bilbao Guggenheim / Abando', lat: 43.263, lng: -2.935, province: 'Bizkaia' }
];

export default function MariachiDispatchConsole() {
  const [selectedFormatId, setSelectedFormatId] = useState<MariachiFormatId>('cuarteto');
  const [selectedDestinationIndex, setSelectedDestinationIndex] = useState<number | null>(0);
  const [customDestinationName, setCustomDestinationName] = useState<string>('');
  const [customCoords, setCustomCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [suggestions, setSuggestions] = useState<Array<{
    id: string | number;
    label: string;
    sublabel?: string;
    fullAddress: string;
    lat: number;
    lng: number;
    type: 'finca' | 'calle' | 'municipio' | 'venue';
    province?: string;
  }>>([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState<boolean>(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);

  const [endHour, setEndHour] = useState<number>(2); // 2:00 AM (sin hotel) vs 1:00 AM (con hotel)
  const [selectedHubId, setSelectedHubId] = useState<string>('madrid-eliptica');
  const [autoNearestHub, setAutoNearestHub] = useState<boolean>(true);
  const [selectedSongs, setSelectedSongs] = useState<string[]>(['1', '2', '3', '4', '5']);
  const [selectedExtras, setSelectedExtras] = useState<Array<MariachiExtraOption['id']>>([]);
  const [arrivalNotes, setArrivalNotes] = useState<string>('');
  const [isProcessingStripe, setIsProcessingStripe] = useState<boolean>(false);
  const [stripeError, setStripeError] = useState<string | null>(null);

  // Destino activo (Muestra o Personalizado vía Autocompletado / Texto)
  const activeDestination = useMemo(() => {
    if (customCoords && customDestinationName.trim()) {
      return {
        name: customDestinationName.trim(),
        lat: customCoords.lat,
        lng: customCoords.lng,
      };
    }
    if (selectedDestinationIndex !== null && SAMPLE_DESTINATIONS[selectedDestinationIndex]) {
      return SAMPLE_DESTINATIONS[selectedDestinationIndex];
    }
    return SAMPLE_DESTINATIONS[0];
  }, [customCoords, customDestinationName, selectedDestinationIndex]);

  // Debounced fetch de sugerencias geográficas
  React.useEffect(() => {
    const trimmed = customDestinationName.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setIsDropdownOpen(false);
      return;
    }

    setIsLoadingSuggestions(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geo/autocomplete?q=${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
            setSuggestions(data.suggestions);
            setIsDropdownOpen(true);
          } else {
            setSuggestions([]);
            setIsDropdownOpen(false);
          }
        }
      } catch (err) {
        console.error('AUTOCOMPLETE_CLIENT_ERROR:', err);
      } finally {
        setIsLoadingSuggestions(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [customDestinationName]);

  const quote = useMemo(() => {
    return calculateMariachiQuote(
      selectedFormatId,
      { lat: activeDestination.lat, lng: activeDestination.lng },
      activeDestination.name,
      endHour,
      autoNearestHub ? undefined : selectedHubId
    );
  }, [selectedFormatId, activeDestination, endHour, autoNearestHub, selectedHubId]);

  const extrasCents = useMemo(() => {
    return MARIACHI_EXTRA_OPTIONS.reduce(
      (acc, opt) => (selectedExtras.includes(opt.id) ? acc + opt.priceCents : acc),
      0,
    );
  }, [selectedExtras]);

  const totalWithExtrasCents = useMemo(() => {
    return Math.round(quote.totalGrossPrice * 100) + extrasCents;
  }, [quote.totalGrossPrice, extrasCents]);

  const totalWithExtrasEur = Math.round(totalWithExtrasCents / 100);
  const extrasEur = Math.round(extrasCents / 100);

  const handleToggleExtra = (extraId: MariachiExtraOption['id']) => {
    setSelectedExtras((prev) =>
      prev.includes(extraId) ? prev.filter((id) => id !== extraId) : [...prev, extraId],
    );
  };

  const handleToggleSong = (songId: string) => {
    setSelectedSongs((prev) =>
      prev.includes(songId) ? prev.filter((id) => id !== songId) : [...prev, songId]
    );
  };

  const handleStripeDeposit = async () => {
    try {
      setIsProcessingStripe(true);
      setStripeError(null);

      const orderId = `mariachi_${selectedFormatId}_${Date.now().toString(36)}`;
      const response = await fetch('/api/payments/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          amount: quote.depositRequired,
          currency: 'EUR',
          concept: `Reserva Garantizada Mariachi EAR OS — ${quote.format.name} (${quote.destinationName})`,
          metadata: {
            type: 'RESERVA_MARIACHI',
            formatId: quote.format.id,
            formatName: quote.format.name,
            members: String(quote.format.members),
            destination: quote.destinationName,
            hubCity: quote.hub.city,
            distanceKm: String(Math.round(quote.distanceKm)),
            totalGrossPrice: String(totalWithExtrasEur),
            depositAmount: String(quote.depositRequired),
            extras: selectedExtras.length > 0 ? selectedExtras.join(',') : 'none',
            repertoireSongs: String(selectedSongs.length),
            arrivalNotes: arrivalNotes.trim().slice(0, 180) || 'sin_notas',
            priceLockHash: quote.priceLockHash,
            origin: '/mariachis',
          },
        }),
      });

      const data: { ok?: boolean; url?: string; error?: string; details?: string } =
        await response.json().catch(() => ({}));

      if (!response.ok || !data.ok || !data.url) {
        setStripeError(
          data.details ||
            data.error ||
            'No se pudo iniciar la pasarela Stripe. Inténtalo de nuevo o escríbenos por WhatsApp.',
        );
        return;
      }

      window.location.assign(data.url);
    } catch (err: unknown) {
      console.error('MARIACHI_STRIPE_DEPOSIT_ERROR:', err);
      setStripeError('Error al conectar con Stripe. Por favor, inténtalo de nuevo.');
    } finally {
      setIsProcessingStripe(false);
    }
  };

  const whatsappHref = useMemo(() => {
    const extrasLabel =
      selectedExtras.length > 0
        ? MARIACHI_EXTRA_OPTIONS.filter((e) => selectedExtras.includes(e.id))
            .map((e) => e.label)
            .join(', ')
        : 'Sin extras';
    const text = encodeURIComponent(
      `¡Hola Edwin! Quiero consultar fecha directa para el Mariachi de Gala Edwin Agudelo.\n\n` +
        `• Formato: ${quote.format.name} (${quote.format.members} integrantes)\n` +
        `• Destino: ${quote.destinationName}\n` +
        `• Base Logística: ${quote.hub.name} (${quote.distanceKm} km)\n` +
        `• Extras: ${extrasLabel}\n` +
        `• Presupuesto Total: ${totalWithExtrasEur.toLocaleString('es-ES')} € (IVA incl.)\n` +
        `• Repertorio: ${selectedSongs.length} temas seleccionados\n` +
        (arrivalNotes.trim() ? `• Señas de acceso: ${arrivalNotes.trim()}\n` : '') +
        `\n¿Podemos confirmar disponibilidad antes de bloquear con la fianza de 100 €?`,
    );
    return `https://wa.me/34693693048?text=${text}`;
  }, [quote, selectedExtras, totalWithExtrasEur, selectedSongs.length, arrivalNotes]);

  return (
    <div className="space-y-10 overflow-x-hidden">
      {/* SECCIÓN 1: SELECCIÓN DE FORMATO */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-bold font-syne text-white uppercase tracking-tight">
              1. Elige el Formato de Mariachi
            </h2>
            <p className="text-xs text-white/50">Todos los formatos incluyen fianza inmutable de 100 €</p>
          </div>
          <span className="text-[10px] font-mono uppercase tracking-widest text-[#ecb613] bg-[#ecb613]/10 px-3 py-1 rounded-full border border-[#ecb613]/20">
            pago directo transparente 80% al Músico
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {MARIACHI_FORMATS.map((fmt) => {
            const isSelected = selectedFormatId === fmt.id;
            return (
              <div
                key={fmt.id}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`Seleccionar formato ${fmt.name} — ${fmt.members} integrantes`}
                onClick={() => setSelectedFormatId(fmt.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setSelectedFormatId(fmt.id);
                  }
                }}
                className={`p-6 rounded-3xl border transition-all cursor-pointer flex flex-col justify-between relative overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ecb613] focus-visible:ring-offset-2 focus-visible:ring-offset-[#030305] ${isSelected
                  ? 'bg-[#ecb613]/10 border-[#ecb613] shadow-xl shadow-[#ecb613]/10'
                  : 'bg-[#050508] border-white/10 hover:border-white/20'
                  }`}
              >
                {isSelected && (
                  <div className="absolute top-3 right-3 text-[#ecb613]">
                    <Sparkles size={16} />
                  </div>
                )}
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-white/40">
                    {fmt.members} Integrantes
                  </span>
                  <h3 className="text-lg font-bold text-white font-syne mt-1">{fmt.name}</h3>
                  <div className="text-3xl font-black text-white font-mono mt-3">
                    {fmt.basePrice} €
                  </div>
                  <p className="text-xs text-white/60 mt-3 leading-relaxed">{fmt.description}</p>
                </div>

                <div className="mt-6 pt-4 border-t border-white/5 flex items-center justify-between text-[11px]">
                  <span className="text-white/40">{fmt.recommendedFor}</span>
                  <span className="font-mono text-[#ecb613] font-bold">Fianza 100€</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECCIÓN 2: LOGÍSTICA GEODÉSICA Y DESTINO */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-[2rem] border border-white/10 bg-[#050508] p-6 md:p-8 space-y-6">
          <div className="border-b border-white/5 pb-4">
            <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.3em] text-[#00E5FF]">
              <Navigation size={14} />
              Motor Geodésico Multisede (Haversine SSOT)
            </div>
            <h3 className="text-xl font-bold text-white font-syne mt-1">
              2. Ubicación del Evento y Horario
            </h3>
            <p className="text-xs text-white/50">
              Cálculo de 0,50 €/km desde la sede más cercana (a partir del km 50) + suplemento nocturno
            </p>
          </div>

          {/* Selector de Destinos Muestra */}
          <div className="space-y-2">
            <label className="text-xs font-mono uppercase tracking-wider text-white/60 block">
              Destino Frecuente o Provincia
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {SAMPLE_DESTINATIONS.map((dest, i) => (
                <button
                  key={dest.name}
                  type="button"
                  onClick={() => {
                    setSelectedDestinationIndex(i);
                    setCustomDestinationName('');
                  }}
                  aria-pressed={selectedDestinationIndex === i && !customDestinationName}
                  className={`p-2.5 min-h-[44px] rounded-xl text-left text-xs transition-all border cursor-pointer truncate ${selectedDestinationIndex === i && !customDestinationName
                    ? 'bg-[#00E5FF]/10 border-[#00E5FF] text-white font-bold'
                    : 'bg-white/5 border-white/5 text-white/60 hover:text-white hover:bg-white/10'
                    }`}
                >
                  <MapPin size={12} className="inline mr-1 text-[#00E5FF]" />
                  {dest.name}
                </button>
              ))}
            </div>
          </div>

          {/* Input de dirección exacta personalizada con Autocompletado Inteligente */}
          <div className="space-y-2 relative">
            <div className="flex items-center justify-between">
              <label className="text-xs font-mono uppercase tracking-wider text-white/60 block">
                O escribe tu finca / dirección exacta
              </label>
              {customCoords && (
                <span className="text-[10px] font-mono text-[#00E5FF] flex items-center gap-1">
                  <CheckCircle2 size={11} /> Coordenadas fijadas ({customCoords.lat.toFixed(4)}, {customCoords.lng.toFixed(4)})
                </span>
              )}
            </div>

            <div className="relative">
              <input
                type="text"
                placeholder="Ej: calle nuñez, o Finca La Romanée..."
                value={customDestinationName}
                onFocus={() => {
                  if (suggestions.length > 0) setIsDropdownOpen(true);
                }}
                onChange={(e) => {
                  setCustomDestinationName(e.target.value);
                  setSelectedDestinationIndex(null);
                }}
                className="w-full rounded-xl border border-white/10 bg-white/5 pl-10 pr-10 py-2.5 text-xs text-white placeholder-white/40 focus:border-[#00E5FF] focus:outline-none transition-all"
              />
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none">
                <Search size={14} />
              </div>
              {isLoadingSuggestions && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[#00E5FF] animate-spin">
                  <Loader2 size={14} />
                </div>
              )}
            </div>

            {/* Dropdown de Sugerencias en Vivo (OLED S-Class) */}
            {isDropdownOpen && suggestions.length > 0 && (
              <div className="absolute z-50 left-0 right-0 mt-1 rounded-2xl bg-[#09090e]/95 backdrop-blur-xl border border-[#00E5FF]/30 shadow-2xl overflow-hidden divide-y divide-white/5 animate-in fade-in slide-in-from-top-1 duration-150">
                <div className="px-3 py-1.5 bg-white/5 text-[10px] font-mono uppercase tracking-widest text-white/40 flex items-center justify-between">
                  <span>Sugerencias de localización en tiempo real</span>
                  <span className="text-[#00E5FF]">España</span>
                </div>
                {suggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setCustomDestinationName(item.label);
                      setCustomCoords({ lat: item.lat, lng: item.lng });
                      setIsDropdownOpen(false);
                      setSelectedDestinationIndex(null);
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-[#00E5FF]/10 transition-colors flex items-start gap-3 group cursor-pointer"
                  >
                    <div className="mt-0.5 p-1.5 rounded-lg bg-white/5 border border-white/10 text-[#00E5FF] group-hover:border-[#00E5FF]/40">
                      {item.type === 'finca' ? (
                        <Building2 size={13} className="text-[#ecb613]" />
                      ) : item.type === 'calle' ? (
                        <MapPin size={13} className="text-[#00E5FF]" />
                      ) : (
                        <Compass size={13} className="text-white/60" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-white group-hover:text-[#00E5FF] transition-colors truncate">
                        {item.label}
                      </div>
                      {item.sublabel && (
                        <div className="text-[11px] text-white/50 truncate font-sans">
                          {item.sublabel}
                        </div>
                      )}
                    </div>
                    <span className="text-[9px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-white/5 border border-white/10 text-white/60 self-center">
                      {item.type === 'finca' ? 'Finca' : item.type === 'calle' ? 'Calle' : 'Municipio'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Opciones de Base Logística */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/60 font-mono uppercase tracking-wider">
                Despacho Logístico Inteligente
              </span>
              <label className="flex items-center gap-2 cursor-pointer text-xs text-[#00E5FF]">
                <input
                  type="checkbox"
                  checked={autoNearestHub}
                  onChange={(e) => setAutoNearestHub(e.target.checked)}
                  className="rounded accent-[#00E5FF]"
                />
                Auto-seleccionar Sede Más Cercana
              </label>
            </div>

            {!autoNearestHub && (
              <select
                value={selectedHubId}
                onChange={(e) => setSelectedHubId(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-zinc-900 px-4 py-2.5 text-xs text-white focus:border-[#00E5FF] focus:outline-none font-mono"
              >
                {MARIACHI_DISPATCH_HUBS.map((hub) => (
                  <option key={hub.id} value={hub.id}>
                    {hub.name} — {hub.city} ({hub.province})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Extras estilo Amazon (1-clic) */}
          <div className="space-y-2.5 pt-2 border-t border-white/5">
            <span className="text-xs font-mono uppercase tracking-wider text-white/60 block">
              Extras Opcionales (Añadir en 1 Clic)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {MARIACHI_EXTRA_OPTIONS.map((opt) => {
                const checked = selectedExtras.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={checked}
                    onClick={() => handleToggleExtra(opt.id)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer space-y-1 ${
                      checked
                        ? 'bg-[#ecb613]/15 border-[#ecb613] text-white'
                        : 'bg-white/[0.03] border-white/10 text-white/70 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-bold">
                      <span className="truncate">{opt.label}</span>
                      <span className="text-[#ecb613] font-mono shrink-0">
                        +{Math.round(opt.priceCents / 100)} €
                      </span>
                    </div>
                    <p className="text-[10px] text-white/50 leading-snug">{opt.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Señas de acceso (reutilizado de CotizadorMariachiUber) */}
          <div className="space-y-2 pt-2 border-t border-white/5">
            <label
              htmlFor="mariachi-arrival-notes"
              className="text-xs font-mono uppercase tracking-wider text-[#ecb613] block"
            >
              Señas e Instrucciones de Llegada (Para el Radar Uber)
            </label>
            <input
              id="mariachi-arrival-notes"
              type="text"
              value={arrivalNotes}
              onChange={(e) => setArrivalNotes(e.target.value)}
              placeholder="Ej: Entrada trasera de servicio para mantener la sorpresa. Preguntar por recepción."
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs text-white placeholder-white/40 focus:border-[#ecb613] focus:outline-none transition-all"
            />
          </div>

          {/* Selector de Hora de Fin (Hotel si >= 03:00) */}
          <div className="space-y-2 pt-2 border-t border-white/5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/60 font-mono uppercase tracking-wider">
                Hora Estimada de Finalización
              </span>
              <span className="font-mono text-[#ecb613] font-bold">
                {endHour.toString().padStart(2, '0')}:00 {endHour >= 3 ? '(+80 € Hotel Nocturno)' : '(Sin recargo hotel)'}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={6}
              step={1}
              value={endHour}
              onChange={(e) => setEndHour(Number(e.target.value))}
              aria-label="Hora estimada de finalización"
              aria-valuetext={`${endHour.toString().padStart(2, '0')}:00`}
              className="w-full accent-[#ecb613]"
            />
            <div className="flex justify-between text-[10px] text-white/30 font-mono">
              <span>00:00 (Estándar)</span>
              <span>02:00</span>
              <span className="text-rose-400">03:00 (Límite Hotel)</span>
              <span>06:00 (Madrugada)</span>
            </div>
          </div>
        </div>

        {/* TICKET DE COTIZACIÓN Y Reserva Garantizada */}
        <div className="lg:col-span-5 rounded-[2rem] border border-[#ecb613]/30 bg-[#030305] p-6 md:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-[0.3em] text-[#ecb613]">
                  EAR OS TICKET OFICIAL
                </span>
                <h3 className="text-lg font-bold text-white font-syne">Desglose Transparente</h3>
              </div>
              <ShieldCheck size={24} className="text-[#ecb613]" />
            </div>

            <div className="space-y-2 text-xs font-mono">
              <div className="flex justify-between text-white/70">
                <span>Formato Seleccionado:</span>
                <span className="text-white font-bold">{quote.format.name}</span>
              </div>
              <div className="flex justify-between text-white/70">
                <span>Tarifa Base del Músico:</span>
                <span className="text-white font-bold">{quote.basePrice.toLocaleString('es-ES')} €</span>
              </div>
              <div className="flex justify-between text-white/70">
                <span>Sede Origen Asignada:</span>
                <span className="text-[#00E5FF] font-bold">{quote.hub.city}</span>
              </div>
              <div className="flex justify-between text-white/70">
                <span>Distancia Calculada:</span>
                <span className="text-white font-bold">{quote.distanceKm} km</span>
              </div>
              <div className="flex justify-between text-white/70">
                <span>Kilometraje Facturable (&gt;50km):</span>
                <span className="text-white">{quote.logistics.billableKm} km ({quote.logistics.kmCost} €)</span>
              </div>
              {quote.logistics.requiresLodging && (
                <div className="flex justify-between text-rose-400 font-bold">
                  <span>Suplemento Hotel Nocturno:</span>
                  <span>+80 €</span>
                </div>
              )}
              <div className="flex justify-between text-white/70 pt-2 border-t border-white/5">
                <span>Subtotal Logística + Show:</span>
                <span className="text-white font-bold">{quote.subtotal.toLocaleString('es-ES')} €</span>
              </div>
              {extrasEur > 0 && (
                <div className="flex justify-between text-[#ecb613] font-bold">
                  <span>Extras Seleccionados ({selectedExtras.length}):</span>
                  <span>+{extrasEur.toLocaleString('es-ES')} €</span>
                </div>
              )}
              <div className="flex justify-between text-white/50">
                <span>IVA 21%:</span>
                <span>{quote.vatAmount.toLocaleString('es-ES')} €</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1">
              <div className="text-[10px] text-white/40 uppercase font-mono tracking-widest">
                Precio Total Cerrado (Sin Sorpresas)
              </div>
              <div className="text-3xl font-black text-[#ecb613] font-mono">
                {totalWithExtrasEur.toLocaleString('es-ES')} €
              </div>
              <div className="text-[11px] text-emerald-400 font-mono pt-1 flex items-center gap-1.5">
                <CheckCircle2 size={12} />
                Fianza para Reserva Garantizada: <strong>100,00 €</strong> (Resto a liquidar el día del evento)
              </div>
            </div>

            {/* PILA DE VALOR HORMOZI (GRAND SLAM OFFER) */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/10 via-black/40 to-transparent border border-[#ecb613]/30 space-y-2.5 text-xs font-mono">
              <div className="text-[#ecb613] font-bold text-[10px] uppercase tracking-widest flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Sparkles size={13} className="text-[#ecb613]" /> Pila de Valor S-Class (0 € Extra)
                </span>
                <span className="px-2 py-0.5 rounded bg-[#ecb613]/20 text-[#ecb613] text-[9px] font-bold">
                  VALOR REAL +245 €
                </span>
              </div>
              <div className="space-y-1.5 text-white/90 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle2 size={13} /> Microfonía Shure Inalámbrica Dedicatorias
                  </span>
                  <span className="text-zinc-500 line-through">150 €</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle2 size={13} /> Pista Master Grabada en Audio HD
                  </span>
                  <span className="text-zinc-500 line-through">95 €</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle2 size={13} /> Llegada 30 min antes para pruebas
                  </span>
                  <span className="text-[#ecb613] font-bold">GRATIS</span>
                </div>
              </div>
              <div className="pt-2 border-t border-white/10 text-[10px] text-zinc-400 leading-tight">
                🛡️ <strong>Garantía Incondicional de Elegancia:</strong> Traje de charro de gala impecable. Si el mariachi no está en el recinto a la hora fijada, el servicio es 100% gratuito.
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleStripeDeposit}
              disabled={isProcessingStripe}
              className="w-full min-h-[48px] py-4 rounded-2xl bg-[#ecb613] hover:bg-amber-300 text-black font-black font-syne uppercase tracking-wider text-sm flex items-center justify-center gap-2 transition-all shadow-xl shadow-[#ecb613]/20 cursor-pointer disabled:opacity-50"
            >
              <CreditCard size={18} aria-hidden="true" />
              <span>{isProcessingStripe ? 'Conectando Stripe...' : 'Pagar Fianza 100 € en 1 Clic (Stripe)'}</span>
            </button>

            <MariachiCtaLink
              href={whatsappHref}
              channel="whatsapp"
              intent="mariachi_dispatch_wa"
              surface="inline"
              origin="/mariachis"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[48px] py-3 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold font-syne uppercase tracking-wider text-xs flex items-center justify-center gap-2 transition-all"
            >
              <MessageCircle size={16} aria-hidden="true" />
              <span>Centralita WhatsApp (+34 693 693 048)</span>
            </MariachiCtaLink>

            {/* Contenedor con altura reservada (min-h-[24px]) para error fail-closed sin CLS */}
            <div className="min-h-[24px]" aria-live="polite">
              {stripeError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-red-950/70 border border-red-500/50 text-red-200 text-xs font-medium"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                  <span>{stripeError}</span>
                </div>
              )}
            </div>

            <p className="text-[10px] text-center text-white/40 leading-relaxed font-sans">
              Pago 100% seguro con Stripe. Tras el depósito, se activa tu radar GPS y recibes el contacto directo del mariachi.
            </p>
          </div>
        </div>
      </div>

      {/* SECCIÓN 3: RADAR UBER EN VIVO ("VER POR DÓNDE VA") */}
      <MariachiUberLiveTracker
        quote={quote}
        destinationCoords={{ lat: activeDestination.lat, lng: activeDestination.lng }}
        arrivalNotes={arrivalNotes}
        totalWithExtrasEur={totalWithExtrasEur}
      />

      {/* SECCIÓN 4: REPERTORIO INTERACTIVO */}
      <div>
        <MariachiRepertoireSelector
          selectedSongIds={selectedSongs}
          maxSelectable={quote.format.repertoireCount}
          onToggleSong={handleToggleSong}
        />
      </div>
    </div>
  );
}