'use client';

import React, { useState, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  Users,
  Volume2,
  Sparkles,
  ShieldCheck,
  Lock,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ArrowRight,
  Sliders,
  DollarSign,
  Loader2
} from 'lucide-react';
import ArtistAvailabilityCalendar from './ArtistAvailabilityCalendar';
import {
  DEPOSITO_STRIPE_EUR,
  HORA_FIN_HOTEL,
  LOGISTICA_EUR_PER_KM,
  LOGISTICA_KM_EXENTOS,
  LOGISTICA_KM_HOTEL,
  SPLIT_SOBERANO,
  SUPLEMENTO_HOTEL_EUR,
  VAT_RATE,
} from '@/lib/constants/ear-os-ssot';

interface ArtistBookingSpecSheetProps {
  artistId: string;
  artistName: string;
  artistProvince: string;
  /**
   * Precio base del artista.
   *
   * OPCIONAL y SIN valor por defecto monetario (P0-5 · INV-10): un componente
   * de cobro no puede inventar la tarifa del solista. Si se omite, la ficha
   * declara «Cotización personalizada» y no publica importe.
   */
  basePrice?: number;
  slug?: string;
  onClose?: () => void;
}

const SHOW_FORMATS = [
  { id: 'solista', name: 'Solista Acústico / Dúo', members: '1 - 2 pax', multiplier: 1.0, desc: 'Íntimo con pistas master y sonido Bose F1 / S1 Pro.' },
  { id: 'agrupacion_4', name: 'Agrupación Reducida', members: '3 - 5 pax', multiplier: 1.7, desc: 'Instrumentación en directo con armonía y percusión viva.' },
  { id: 'banda_completa', name: 'Formato Completo de Gala', members: '6 - 9 pax', multiplier: 2.5, desc: 'Despliegue escénico completo, metales y cuerdas de concierto.' },
  { id: 'gran_ensamble', name: 'Gran Ensamble Monumental', members: '10 - 13+ pax', multiplier: 3.7, desc: 'Máxima solemnidad para grandes eventos y protocolo de élite.' }
];

const TIME_SLOTS = [
  { id: 'ceremonia', label: 'Ceremonia Religiosa / Civil', duration: '45 - 60 min', supplement: 0 },
  { id: 'coctel', label: 'Cóctel de Bienvenida', duration: '60 - 90 min', supplement: 50 },
  { id: 'banquete', label: 'Banquete & Sobremesa', duration: '60 min', supplement: 50 },
  { id: 'barra_libre', label: 'Fiesta & Barra Libre', duration: '120 - 180 min', supplement: 150 },
  { id: 'jornada_doble', label: 'Pase Doble (Cóctel + Barra Libre)', duration: 'Doble pase (60+90 min)', supplement: 250 }
];

const EVENT_TYPES = [
  { id: 'boda', label: 'Boda de gala', icon: '💍' },
  { id: 'aniversario', label: 'Aniversario / Fiesta Privada', icon: '🎉' },
  { id: 'corporativo', label: 'Gala Corporativa / Empresa', icon: '💼' },
  { id: 'publico', label: 'Festejo Público / B2G (Art. 118)', icon: '🏛️' }
];

const PAX_RANGES = [
  { id: 'pax_50', label: '< 50 invitados (Íntimo)', pax: 40, factorW: 12 },
  { id: 'pax_150', label: '50 - 150 invitados (Estándar)', pax: 100, factorW: 12 },
  { id: 'pax_300', label: '150 - 300 invitados (Gran Gala)', pax: 220, factorW: 18 },
  { id: 'pax_max', label: '> 300 invitados (Macroevento)', pax: 400, factorW: 18 }
];

const ACOUSTIC_RIDERS = [
  { id: 'interior', label: 'Interior / Salón Acústico', dba: '80 - 85 dBA', rider: 'Bose F1 Model 812 (sonido profesional calibrado)' },
  { id: 'exterior', label: 'Exterior / Finca Jardines', dba: '85 - 90 dBA', rider: 'Bose F1 Dual + Subs (sonido profesional calibrado)' },
  { id: 'plaza', label: 'Plaza Pública / Escenario Abierto', dba: '90 - 102 dBA', rider: 'Sistema Line Array + Limitador Telemático' }
];

export default function ArtistBookingSpecSheet({
  artistId,
  artistName,
  artistProvince,
  basePrice,
  slug,
  onClose
}: ArtistBookingSpecSheetProps) {
  /**
   * Suelo de cálculo INTERNO (no publicado). Sin `basePrice` verificado, ninguna
   * cifra se muestra al cliente: sólo se usa para que el motor no reciba `NaN`.
   */
  const quoteBasePrice = Number.isFinite(basePrice) && (basePrice as number) > 0
    ? (basePrice as number)
    : 0;
  const hasVerifiedPrice = quoteBasePrice > 0;
  const priceLabel = hasVerifiedPrice ? `Base homologada desde ${quoteBasePrice} €` : 'Cotización personalizada';
  // 1. Estados de contratación específicos
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedFormat, setSelectedFormat] = useState(SHOW_FORMATS[0].id);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState(TIME_SLOTS[1].id); // Cóctel por defecto
  const [selectedEventType, setSelectedEventType] = useState(EVENT_TYPES[0].id); // Boda
  const [selectedHourSlot, setSelectedHourSlot] = useState<string>('18:00');
  const [selectedPax, setSelectedPax] = useState(PAX_RANGES[1].id); // 50-150 pax
  const [selectedAcoustic, setSelectedAcoustic] = useState(ACOUSTIC_RIDERS[0].id); // Interior
  const [eventMunicipality, setEventMunicipality] = useState(artistProvince || 'Madrid');
  const [distanceKm, setDistanceKm] = useState(35);
  const [finHoraTardia, setFinHoraTardia] = useState(false);
  const [necesitaMicroDiscurso, setNecesitaMicroDiscurso] = useState(true);
  const [temaPersonalizado, setTemaPersonalizado] = useState('');
  const [depositLoading, setDepositLoading] = useState(false);
  const [depositError, setDepositError] = useState<string | null>(null);

  // 2. Cálculos económicos oficial de referencia
  const formatObj = SHOW_FORMATS.find((f) => f.id === selectedFormat) || SHOW_FORMATS[0];
  const timeSlotObj = TIME_SLOTS.find((t) => t.id === selectedTimeSlot) || TIME_SLOTS[0];
  const acousticObj = ACOUSTIC_RIDERS.find((a) => a.id === selectedAcoustic) || ACOUSTIC_RIDERS[0];
  const paxObj = PAX_RANGES.find((p) => p.id === selectedPax) || PAX_RANGES[0];

  // Tarifa artística base ajustada por formato y pase
  const tarifaArtistica = Math.round(quoteBasePrice * formatObj.multiplier) + timeSlotObj.supplement;

  // Logística de referencia: 100 km de cortesía (oficial); 0,50 €/km adicional
  const kmFacturables = Math.max(0, distanceKm - LOGISTICA_KM_EXENTOS);
  const costeKm = kmFacturables * LOGISTICA_EUR_PER_KM;
  const suplementoHotel = (distanceKm > LOGISTICA_KM_HOTEL || finHoraTardia) ? SUPLEMENTO_HOTEL_EUR : 0;
  const totalLogistica = costeKm + suplementoHotel;

  // Total Presupuesto
  const totalNeto = tarifaArtistica + totalLogistica;
  const iva = totalNeto * VAT_RATE;
  const totalPresupuesto = totalNeto + iva;

  // pago directo transparente
  const splitArtista = tarifaArtistica * SPLIT_SOBERANO.artista;
  const splitEarOs = tarifaArtistica * SPLIT_SOBERANO.earOs;
  const splitVimume = tarifaArtistica * SPLIT_SOBERANO.vimume;
  const splitArtistaPct = Math.round(SPLIT_SOBERANO.artista * 100);
  const splitEarOsPct = Math.round(SPLIT_SOBERANO.earOs * 100);
  const splitVimumePct = Math.round(SPLIT_SOBERANO.vimume * 100);
  const depositoFormattedEs = DEPOSITO_STRIPE_EUR.toFixed(2).replace('.', ',');
  const eurPerKmFormattedEs = LOGISTICA_EUR_PER_KM.toFixed(2).replace('.', ',');
  const splitLabel = `${splitArtistaPct}/${splitEarOsPct}/${splitVimumePct}`;

  // Despacho del depósito vinculante de 100 € en Stripe con bloqueo de tramo
  const handleStripeDeposit = async () => {
    if (!selectedDate) {
      setDepositError('Por favor selecciona primero una fecha disponible en el calendario para fijar el pase.');
      return;
    }

    setDepositLoading(true);
    setDepositError(null);

    try {
      const res = await fetch('/api/reservar/artist-deposit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          artistId,
          artistName,
          fecha: selectedDate,
          horaTramo: selectedHourSlot,
          formato: formatObj.name,
          distanciaKm: distanceKm,
          municipio: eventMunicipality,
          totalEstimado: Math.round(totalPresupuesto)
        })
      });

      const data = await res.json();
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'No se pudo iniciar el depósito vinculante de Stripe.');
      }

      window.location.href = data.url;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al conectar con la pasarela Stripe';
      setDepositError(msg);
      setDepositLoading(false);
    }
  };

  // Mensaje para WhatsApp Directo
  const whatsappText = useMemo(() => {
    const lines = [
      `¡Hola Edwin! Deseo coordinar la contratación oficial del artista *${artistName}* con la siguiente especificación técnica:`,
      ``,
      `📅 *Fecha Seleccionada:* ${selectedDate || 'Por definir con el artista'}`,
      `⏰ *Pase Horario en Ruta:* ${selectedHourSlot} hrs (con margen de +30 min buffer)`,
      `🎭 *Formato:* ${formatObj.name} (${formatObj.members})`,
      `⏳ *Duración y Momento:* ${timeSlotObj.label} (${timeSlotObj.duration})`,
      `🥂 *Tipo de Evento:* ${EVENT_TYPES.find((e) => e.id === selectedEventType)?.label}`,
      `👥 *Aforo Estimado:* ${paxObj.label}`,
      `🔊 *Presión Acústica:* ${acousticObj.label} (${acousticObj.dba})`,
      `📍 *Ubicación:* ${eventMunicipality} (${distanceKm} km)`,
      temaPersonalizado ? `🎵 *Tema Especial Solicitado:* ${temaPersonalizado}` : null,
      ``,
      `💶 *Presupuesto Estimado:* ${totalPresupuesto.toFixed(2)} € (IVA incl.)`,
      `🔒 *Bloqueo de Tramo:* ${depositoFormattedEs} € en Stripe (reserva garantizada)`,
      `🤝 *pago directo transparente Aplicado:* ${splitArtistaPct}% Artista / ${splitEarOsPct}% EAR OS / ${splitVimumePct}% VIMUME`,
      ``,
      `Por favor confirmadme disponibilidad final para formalizar el cierre.`
    ].filter(Boolean);

    return encodeURIComponent(lines.join('\n'));
  }, [
    artistName,
    selectedDate,
    selectedHourSlot,
    formatObj,
    timeSlotObj,
    selectedEventType,
    paxObj,
    acousticObj,
    eventMunicipality,
    distanceKm,
    temaPersonalizado,
    totalPresupuesto,
    depositoFormattedEs,
    splitArtistaPct,
    splitEarOsPct,
    splitVimumePct
  ]);

  return (
    <div className="w-full bg-[#050508] border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl text-slate-100 font-sans space-y-8">
      {/* CABECERA DE CONTRATACIÓN */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-[#FFEEC8] uppercase tracking-wider mb-1 font-bold">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>Ficha de Contratación Homologada · EAR OS de alta gama</span>
          </div>
          <h3 className="text-2xl sm:text-3xl font-black text-white font-sans uppercase">
            Contratar a <span className="text-[#FFEEC8]">{artistName}</span>
          </h3>
          <p className="text-xs text-slate-400 mt-1 font-mono">
            {artistProvince} · {priceLabel} · pago directo transparente {splitLabel}
          </p>
        </div>

        <div className="flex items-center gap-2 bg-emerald-950/40 border border-emerald-500/30 px-3.5 py-1.5 rounded-full text-xs font-mono text-emerald-400">
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reserva con solo {DEPOSITO_STRIPE_EUR} €</span>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          SECCIÓN 1: CALENDARIO DE DISPONIBILIDAD Y BLOQUEO DE FECHAS
         ═══════════════════════════════════════════════════════════════════ */}
      <div className="space-y-3">
        <div className="flex justify-between items-center text-xs font-mono">
          <span className="text-slate-300 uppercase font-bold flex items-center gap-1.5">
            <CalendarIcon className="w-4 h-4 text-[#FFEEC8]" aria-hidden="true" />
            <span>1. Fecha del Evento & Calendario en Tiempo Real</span>
          </span>
          <span className="text-[11px] text-slate-500">
            {selectedDate ? `Seleccionada: ${selectedDate}` : 'Haz clic en un día disponible para bloquear'}
          </span>
        </div>

        <ArtistAvailabilityCalendar
          artistId={artistId}
          artistName={artistName}
          selectedDate={selectedDate}
          onSelectDate={(date) => setSelectedDate(date)}
          selectedTimeSlot={selectedHourSlot}
          onSelectTimeSlot={(hour) => setSelectedHourSlot(hour)}
        />
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          SECCIÓN 2: FORMATO DEL SHOW & TAMAÑO DE LA FORMACIÓN
         ═══════════════════════════════════════════════════════════════════ */}
      <div className="space-y-3">
        <label className="text-xs font-mono text-slate-300 uppercase font-bold flex items-center gap-1.5">
          <Users className="w-4 h-4 text-[#FFEEC8]" aria-hidden="true" />
          <span>2. Formato Escénico & Integrantes</span>
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
          {SHOW_FORMATS.map((fmt) => {
            const isSelected = selectedFormat === fmt.id;
            const cost = Math.round(quoteBasePrice * fmt.multiplier);
            return (
              <button
                key={fmt.id}
                type="button"
                onClick={() => setSelectedFormat(fmt.id)}
                aria-pressed={isSelected}
                className={`p-3.5 rounded-2xl border text-left transition-all duration-200 flex flex-col justify-between ${isSelected
                  ? 'bg-[#FFEEC8]/15 border-[#FFEEC8] shadow-[0_0_15px_rgba(236,182,19,0.25)]'
                  : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 text-slate-300'
                  }`}
              >
                <div>
                  <div className="flex justify-between items-start mb-1">
                    <span className="text-xs font-bold text-white font-sans uppercase">{fmt.name}</span>
                    <span className="text-[10px] text-[#FFEEC8] font-bold">{fmt.members}</span>
                  </div>
                  <p className="text-[10px] text-slate-400 font-sans leading-tight">{fmt.desc}</p>
                </div>
                <div className="mt-3 pt-2 border-t border-white/5 text-right">
                  <span className="text-xs font-black text-[#FFEEC8]">~{cost} €</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          SECCIÓN 3: FRANJA HORARIA, TIPO DE EVENTO Y AFORO
         ═══════════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-slate-800/80 font-mono text-xs">
        {/* FRANJA HORARIA */}
        <div className="space-y-2">
          <label className="text-slate-300 uppercase font-bold flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#FFEEC8]" aria-hidden="true" />
            <span>3. Franja Horaria</span>
          </label>
          <select
            value={selectedTimeSlot}
            onChange={(e) => setSelectedTimeSlot(e.target.value)}
            aria-label="Franja horaria del pase"
            className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#FFEEC8]"
          >
            {TIME_SLOTS.map((ts) => (
              <option key={ts.id} value={ts.id}>
                {ts.label} ({ts.duration})
              </option>
            ))}
          </select>
        </div>

        {/* TIPO DE EVENTO */}
        <div className="space-y-2">
          <label className="text-slate-300 uppercase font-bold flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#FFEEC8]" aria-hidden="true" />
            <span>4. Tipo de Celebración</span>
          </label>
          <select
            value={selectedEventType}
            onChange={(e) => setSelectedEventType(e.target.value)}
            aria-label="Tipo de celebración"
            className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#FFEEC8]"
          >
            {EVENT_TYPES.map((et) => (
              <option key={et.id} value={et.id}>
                {et.icon} {et.label}
              </option>
            ))}
          </select>
        </div>

        {/* AFORO ESTIMADO */}
        <div className="space-y-2">
          <label className="text-slate-300 uppercase font-bold flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#FFEEC8]" aria-hidden="true" />
            <span>5. Aforo Estimado (Pax)</span>
          </label>
          <select
            value={selectedPax}
            onChange={(e) => setSelectedPax(e.target.value)}
            aria-label="Aforo estimado"
            className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#FFEEC8]"
          >
            {PAX_RANGES.map((pr) => (
              <option key={pr.id} value={pr.id}>
                {pr.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          SECCIÓN 4: ACÚSTICA, PRESIÓN SONORA Y LOGÍSTICA KM 0
         ═══════════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-800/80 font-mono text-xs">
        {/* RIDER ACÚSTICO LEY 37/2003 */}
        <div className="space-y-2">
          <label className="text-slate-300 uppercase font-bold flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 text-[#FFEEC8]" aria-hidden="true" />
            <span>6. Rider Acústico & Espacio (Ley 37/2003)</span>
          </label>
          <select
            value={selectedAcoustic}
            onChange={(e) => setSelectedAcoustic(e.target.value)}
            aria-label="Rider acústico y espacio"
            className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#FFEEC8]"
          >
            {ACOUSTIC_RIDERS.map((ar) => (
              <option key={ar.id} value={ar.id}>
                {ar.label} · {ar.dba}
              </option>
            ))}
          </select>
          <span className="text-[10px] text-slate-500 block">
            Equipamiento sugerido: {acousticObj.rider}
          </span>
        </div>

        {/* LOGÍSTICA Y KILOMETRAJE */}
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <label className="text-slate-300 uppercase font-bold flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#FFEEC8]" aria-hidden="true" />
              <span>7. Logística Km 0 (Distancia)</span>
            </label>
            <span className="text-[#FFEEC8] font-bold">{distanceKm} km</span>
          </div>
          <input
            type="range"
            min={0}
            max={350}
            step={5}
            value={distanceKm}
            onChange={(e) => setDistanceKm(Number(e.target.value))}
            aria-label="Distancia en kilómetros"
            aria-valuetext={`${distanceKm} kilómetros`}
            className="w-full accent-[#FFEEC8] bg-slate-800 h-2 rounded-lg cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-500">
            <span>0 km (Radio local)</span>
            <span>{LOGISTICA_KM_EXENTOS} km (Cortesía incl.)</span>
            <span>+{LOGISTICA_KM_EXENTOS} km ({eurPerKmFormattedEs} €/km)</span>
          </div>
        </div>
      </div>

      {/* EXTRAS Y PERSONALIZACIÓN */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-800/80 font-mono text-xs">
        <div className="space-y-1.5">
          <label className="text-slate-400 uppercase text-[11px] block">
            Canción Especial / Vals Nupcial Personalizado
          </label>
          <input
            type="text"
            value={temaPersonalizado}
            onChange={(e) => setTemaPersonalizado(e.target.value)}
            aria-label="Canción especial o vals nupcial personalizado"
            placeholder="Ej: Si nos dejan, Bésame mucho, Vals Vienés..."
            className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFEEC8]"
          />
        </div>

        <div className="flex flex-col justify-end space-y-2">
          <label className="flex items-center gap-2 cursor-pointer text-slate-300 text-xs">
            <input
              type="checkbox"
              checked={necesitaMicroDiscurso}
              onChange={(e) => setNecesitaMicroDiscurso(e.target.checked)}
              className="accent-[#FFEEC8] w-4 h-4 rounded"
            />
            <span>Incluir microfonía inalámbrica Shure Beta para discursos</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer text-slate-300 text-xs">
            <input
              type="checkbox"
              checked={finHoraTardia}
              onChange={(e) => setFinHoraTardia(e.target.checked)}
              className="accent-[#FFEEC8] w-4 h-4 rounded"
            />
            <span>Hora de finalización después de las {String(HORA_FIN_HOTEL).padStart(2, '0')}:00 AM (+{SUPLEMENTO_HOTEL_EUR} € hotel)</span>
          </label>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          SECCIÓN 5: DESGLOSE ECONÓMICO TRANSPARENTE & pago directo transparente
         ═══════════════════════════════════════════════════════════════════ */}
      <div className="p-5 rounded-2xl bg-black/60 border border-[#FFEEC8]/40 space-y-3 font-mono text-xs">
        <div className="flex justify-between items-center border-b border-white/10 pb-2">
          <span className="font-bold text-white uppercase flex items-center gap-1.5">
            <DollarSign className="w-4 h-4 text-[#FFEEC8]" aria-hidden="true" />
            <span>Desglose Económico Transparente (pago directo transparente {splitLabel})</span>
          </span>
          <span className="text-[#FFEEC8] font-bold text-sm">
            Total Estimado: {totalPresupuesto.toFixed(2)} €
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] pt-1">
          <div>
            <span className="text-slate-500 uppercase block text-[10px]">{splitArtistaPct}% Artista Neto</span>
            <span className="font-bold text-white">{splitArtista.toFixed(2)} €</span>
          </div>
          <div>
            <span className="text-slate-500 uppercase block text-[10px]">{splitEarOsPct}% EAR OS Telemetría</span>
            <span className="font-bold text-white">{splitEarOs.toFixed(2)} €</span>
          </div>
          <div>
            <span className="text-slate-500 uppercase block text-[10px]">{splitVimumePct}% VIMUME (Deducible)</span>
            <span className="font-bold text-emerald-400">{splitVimume.toFixed(2)} €</span>
          </div>
          <div>
            <span className="text-slate-500 uppercase block text-[10px]">Logística Km + Hotel</span>
            <span className="font-bold text-[#FFEEC8]">{totalLogistica.toFixed(2)} €</span>
          </div>
        </div>

        <div className="pt-2 border-t border-white/5 text-[10px] text-slate-400 flex items-center justify-between">
          <span>* Aportación a VIMUME genera certificado de donación deducible hasta el 80% (Ley 49/2002).</span>
          <span className="text-emerald-400 font-bold">Depósito de Cierre: {depositoFormattedEs} € en Stripe</span>
        </div>
      </div>

      {/* FEEDBACK DE ERROR EN DEPÓSITO */}
      {depositError && (
        <div role="alert" className="p-3 bg-red-950/40 border border-red-500/40 rounded-2xl text-red-300 text-xs font-mono flex items-start gap-2 animate-fadeIn">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{depositError}</span>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          SECCIÓN 6: BOTONES DE ACCIÓN Y CIERRE INMEDIATO
         ═══════════════════════════════════════════════════════════════════ */}
      <div className="flex flex-col sm:flex-row gap-3 pt-2 font-mono">
        <button
          type="button"
          onClick={handleStripeDeposit}
          disabled={depositLoading}
          className="flex-1 bg-[#FFEEC8] hover:bg-white text-black font-black uppercase text-xs py-4 px-6 rounded-2xl text-center transition-all duration-200 flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(236,182,19,0.3)] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {depositLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-black" aria-hidden="true" />
              <span>Conectando con Pasarela Stripe...</span>
            </>
          ) : (
            <>
              <Lock className="w-4 h-4 fill-black" aria-hidden="true" />
              <span>Bloquear Franja {selectedHourSlot} hrs ({DEPOSITO_STRIPE_EUR} € Stripe)</span>
            </>
          )}
        </button>

        <a
          href={`https://wa.me/34693693048?text=${whatsappText}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 bg-[#25D366] hover:bg-emerald-400 text-black font-extrabold uppercase text-xs py-4 px-6 rounded-2xl text-center transition flex items-center justify-center gap-2 shadow-lg"
        >
          <MessageSquare className="w-4 h-4 fill-black" aria-hidden="true" />
          <span>Enviar Especificación por WhatsApp</span>
        </a>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-4 bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-bold rounded-2xl border border-slate-700 transition"
          >
            Cerrar Ficha
          </button>
        )}
      </div>
    </div>
  );
}
