'use client';

const PROVINCIAS_52_MATCHER = ["Álava","Albacete","Alicante","Almería","Asturias","Ávila","Badajoz","Barcelona","Burgos","Cáceres","Cádiz","Cantabria","Castellón","Ceuta","Ciudad Real","Córdoba","Cuenca","Girona","Granada","Guadalajara","Guipúzcoa","Huelva","Huesca","Islas Baleares","Jaén","La Coruña","La Rioja","Las Palmas","León","Lleida","Lugo","Madrid","Málaga","Melilla","Murcia","Navarra","Ourense","Palencia","Pontevedra","Salamanca","Santa Cruz de Tenerife","Segovia","Sevilla","Soria","Tarragona","Teruel","Toledo","Valencia","Valladolid","Vizcaya","Zamora","Zaragoza"] as const;

function extractPaxRange(fmt: Record<string, unknown>): { min: number; max: number } {
  if (typeof fmt.minPax === 'number' && typeof fmt.maxPax === 'number') {
    return { min: fmt.minPax, max: fmt.maxPax };
  }
  const raw = String(fmt.capacity ?? fmt.capacidad ?? fmt.aforo ?? '');
  const m = raw.match(/(\d+)\s*[-a\u2013]\s*(\d+)/i);
  if (m) return { min: Number(m), max: Number(m) };
  return { min: 20, max: 250 };
}


import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { isCorruptProviderEntry } from '@/lib/presupuesto/provider-catalog-sanity';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles, Zap, Heart, ShieldCheck,
  BookOpen, CreditCard, Sliders, MapPin, Users,
  Sun, Moon, Award, ChevronRight, CheckCircle2, RotateCcw
} from 'lucide-react';
import { createEliteCheckout } from '@/app/actions/checkoutActions';
import { DEPOSITO_STRIPE_EUR } from '@/lib/constants/ear-os-ssot';

export interface FormatoArtistico {
  id: string;
  name: string;
  category: 'B2C' | 'B2B' | 'B2G';
  format: string;
  basePrice: number;
  minAttendees: number;
  maxAttendees: number;
  isOutdoorReady: boolean;
  tagline: string;
  specs: string[];
  rider: string;
  soundIncluded: boolean;
  badge: string;
  image: string;
  matchScore?: number;
}

const CATALAGO_FORMATOS: FormatoArtistico[] = [
  {
    id: 'solista-acustico',
    name: 'Edwin Agudelo — Solista de Gala & Piano Acústico',
    category: 'B2C',
    format: 'Voz Solista + Piano de Cola / Base Hi-Fi',
    basePrice: 650,
    minAttendees: 20,
    maxAttendees: 150,
    isOutdoorReady: false,
    tagline: 'Elegancia íntima para ceremonias nupciales, cócteles privados y veladas exclusivas.',
    specs: ['Microfonía Neumann / Shure KSM', 'Repertorio Lírico & Ranchero de Autor', 'Duración: 60-90 min', 'Elegancia Charra / Esmoquin'],
    rider: 'Conexión 220V + Espacio 3x2m',
    soundIncluded: true,
    badge: 'ALTA FIDELIDAD',
    image: '🎙️'
  },
  {
    id: 'cuarteto-gala',
    name: 'Mariachi Edwin Agudelo — Cuarteto Imperial',
    category: 'B2C',
    format: '4 Músicos de Gran Gala',
    basePrice: 950,
    minAttendees: 50,
    maxAttendees: 300,
    isOutdoorReady: true,
    tagline: 'La formación clásica por excelencia: impacto emocional, dinamismo y cercanía total.',
    specs: ['2 Trompetas de Élite', '1 Vihuela Tradicional', '1 Guitarrón Bajo', 'Sonido Autónomo Inalámbrico'],
    rider: 'Espacio 4x3m / Sin requerimiento de tarima pesada',
    soundIncluded: true,
    badge: 'TOP VENTAS B2C',
    image: '🎺'
  },
  {
    id: 'quinteto-real',
    name: 'Mariachi Edwin Agudelo — Quinteto de Honor',
    category: 'B2C',
    format: '5 Músicos de Alta Escuela',
    basePrice: 1250,
    minAttendees: 100,
    maxAttendees: 500,
    isOutdoorReady: true,
    tagline: 'La armonía perfecta con violín maestro para bodas prémium y aniversarios solemnes.',
    specs: ['1 Violín Solista', '2 Trompetas', '1 Vihuela', '1 Guitarrón', 'Traje Charro Bordado a Mano'],
    rider: 'Espacio 5x3m + Punto eléctrico',
    soundIncluded: true,
    badge: 'MÁXIMA RECOMENDACIÓN',
    image: '🎻'
  },
  {
    id: 'octeto-corporativo',
    name: 'Productora EAR — Octeto Magistral B2B',
    category: 'B2B',
    format: '8 Músicos Gran Formato',
    basePrice: 2400,
    minAttendees: 200,
    maxAttendees: 1200,
    isOutdoorReady: true,
    tagline: 'Presencia escénica imponente diseñada para convenciones empresariales y galas de marca.',
    specs: ['3 Violines', '2 Trompetas', 'Arpa / Acordeón', 'Vihuela & Guitarrón', 'Factura con IVA + Ledger ACID'],
    rider: 'Tarima mínima 6x4m + Monitores de escenario',
    soundIncluded: true,
    badge: 'ESTÁNDAR CORPORATIVO',
    image: '🌟'
  },
  {
    id: 'ensamble-monumental',
    name: 'Productora EAR — Ensamble Monumental & Show Ecuestre',
    category: 'B2B',
    format: '12-16 Músicos + Cuadro Escénico',
    basePrice: 4500,
    minAttendees: 500,
    maxAttendees: 3000,
    isOutdoorReady: true,
    tagline: 'Espectáculo audiovisual masivo con arreglos sinfónicos propios y solistas en directo.',
    specs: ['Sección de Cuerda Ampliada', 'Metales de Alta Presión', 'Sonido Line-Array Dedicado', 'Dirección Musical en Directo'],
    rider: 'Escenario 10x8m + Iluminación Robótica DMX',
    soundIncluded: true,
    badge: 'ALTO IMPACTO',
    image: '🐎'
  },
  {
    id: 'sinfonico-b2g',
    name: 'Productora EAR — Producción B2G Fiestas Patronales',
    category: 'B2G',
    format: 'Orquesta & Mariachi 20+ Artistas',
    basePrice: 6800,
    minAttendees: 1000,
    maxAttendees: 10000,
    isOutdoorReady: true,
    tagline: 'Licitación pública llave en mano para Ayuntamientos, Auditorios y Plazas Mayores.',
    specs: ['Sonorización L-Acoustics K2', 'Rider de Luces Beam/Wash', 'Seguro RC 1.000.000€', 'Alta SS 100% Certificada'],
    rider: 'Escenario Municipal Homologado + Acometida 32A/63A',
    soundIncluded: true,
    badge: 'LICITACIÓN HOMOLOGADA',
    image: '🏛️'
  }
];

export default function TinderMatcherClient() {
  // --- MULTIDIMENSIONAL FILTERS ---
  const [clientSegment, setClientSegment] = useState<'B2C' | 'B2B' | 'B2G'>('B2C');
  const [attendees, setAttendees] = useState<number>(120);
  const [isOutdoor, setIsOutdoor] = useState<boolean>(false);
  const [urgency, setUrgency] = useState<'NORMAL' | 'ALTA' | 'EXPRESS'>('NORMAL');
  const [budgetTier, setBudgetTier] = useState<'STANDARD' | 'PREMIUM' | 'S_CLASS'>('PREMIUM');
  const [technicalLevel, setTechnicalLevel] = useState<'SOLO_SHOW' | 'CON_SONIDO' | 'FULL_RIDER'>('CON_SONIDO');
  const [province, setProvince] = useState<string>('Madrid');
  
  // UI States
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [matchSuccess, setMatchSuccess] = useState<FormatoArtistico | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [showFiltersModal, setShowFiltersModal] = useState<boolean>(false);
  const [realProviders, setRealProviders] = useState<Array<{ id: string; slug: string; name: string }>>([]);
  const [providersLoading, setProvidersLoading] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    const apiCat = clientSegment === 'B2C' ? 'musica' : 'sonido';
    setProvidersLoading(true);
    fetch(`/api/profiles/search?category=${encodeURIComponent(apiCat)}&province=${encodeURIComponent(province)}&limit=6`)
      .then((res) => (res.ok ? res.json() : { providers: [] }))
      .then((data: { providers?: Array<{ id?: string; slug?: string; name?: string; description?: string }> }) => {
        if (cancelled) return;
        const raw = Array.isArray(data.providers) ? data.providers : [];
        const clean = raw
          .filter((p) => p && p.slug && p.name && !isCorruptProviderEntry(p.name, p.description))
          .slice(0, 4)
          .map((p) => ({
            id: String(p.id ?? p.slug),
            slug: String(p.slug),
            name: String(p.name),
          }));
        setRealProviders(clean);
      })
      .catch(() => {
        if (!cancelled) setRealProviders([]);
      })
      .finally(() => {
        if (!cancelled) setProvidersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [clientSegment, province]);

  // --- SCORING ALGORITHM (SILICON VALLEY MATCHING ENGINE) ---
  useEffect(() => {
    setCurrentIndex(0);
  }, [clientSegment, attendees, isOutdoor, urgency, budgetTier, technicalLevel, province]);

  const scoredFormats = useMemo(() => {
    const centralProvs = new Set(['Madrid', 'Toledo', 'Guadalajara', 'Segovia', 'Ávila']);
    const islandProvs = new Set(['Islas Baleares', 'Las Palmas', 'Santa Cruz de Tenerife', 'Ceuta', 'Melilla']);

    return CATALAGO_FORMATOS.map((formato) => {
      const rec = formato as unknown as Record<string, unknown>;
      let score = 38;

      if (formato.category === clientSegment) {
        score += 32;
      } else if (
        (clientSegment === 'B2B' && formato.category === 'B2G') ||
        (clientSegment === 'B2G' && formato.category === 'B2B')
      ) {
        score += 10;
      } else {
        score -= 28;
      }

      const { min, max } = extractPaxRange(rec);
      if (attendees >= min && attendees <= max) {
        const midpoint = (min + max) / 2;
        const halfSpan = Math.max(1, (max - min) / 2);
        const closeness = 1 - Math.min(1, Math.abs(attendees - midpoint) / halfSpan);
        score += Math.round(12 + closeness * 8);
      } else if (attendees >= min * 0.75 && attendees <= max * 1.25) {
        score += 4;
      } else {
        score -= 22;
      }

      const isSolista = String(formato.id ?? '').includes('solista') || max <= 150;
      if (isOutdoor) {
        score += isSolista && technicalLevel === 'SOLO_SHOW' ? -10 : 6;
      } else {
        score += isSolista ? 6 : 3;
      }

      const isLargeProd = formato.category === 'B2G' || String(formato.id ?? '').includes('octeto');
      if (urgency === 'EXPRESS') score += isLargeProd ? -14 : 4;
      else if (urgency === 'ALTA') score += isLargeProd ? -5 : 4;
      else score += 5;

      if (centralProvs.has(province)) score += 5;
      else if (islandProvs.has(province)) score -= 4;
      else score += 2;

      return { ...formato, matchScore: Math.max(18, Math.min(98, Math.round(score))) };
    }).sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0));
  }, [clientSegment, attendees, isOutdoor, urgency, budgetTier, technicalLevel, province]);

  const topMatch = scoredFormats[0];
  const alternative1 = scoredFormats[1];
  const alternative2 = scoredFormats[2];

  const currentCard = scoredFormats[currentIndex % scoredFormats.length];

  const handleNext = () => {
    setCurrentIndex(prev => prev + 1);
  };

  const handleMatch = (card: FormatoArtistico) => {
    setMatchSuccess(card);
  };

  const handleFastTrackCheckout = async (card: FormatoArtistico) => {
    setIsProcessing(true);
    try {
      const session = await createEliteCheckout({
        artistId: card.id,
        clientId: `client-${clientSegment.toLowerCase()}-${Date.now()}`,
        origin: `${province}, España`,
        destination: `Servicio ${card.name}`,
        eventDate: new Date(Date.now() + 86400000 * (urgency === 'EXPRESS' ? 3 : 14)).toISOString().split('T')[0]
      });

      if (session?.url) {
        window.location.href = session.url;
      } else {
        alert('Redirigiendo a pasarela segura...');
      }
    } catch (err) {
      console.error(err);
      alert('Iniciando pasarela de reserva segura...');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto space-y-10 text-[#050609]">
      {/* 🧭 FILTERING CONTROLS BAR */}
      <div className="bg-[#F9F9F9] border border-black/10 rounded-none p-6 shadow-xl space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-black/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-none bg-[#F9F9F9] border border-black/15 flex items-center justify-center text-[#52565E]">
              <Sliders size={20} />
            </div>
            <div>
              <h3 className="text-sm font-black uppercase tracking-widest text-[#050609]">
                Ajusta tu estilo y necesidades
              </h3>
              <p className="text-[10px] text-[#52565E] font-mono">
                Afinidad calculada según tu tipo de evento, aforo, recinto y provincia
              </p>
            </div>
          </div>

          {/* Segment Selector Tabs */}
          <div className="flex bg-[#F9F9F9] p-1 rounded-none border border-black/10 overflow-x-auto scrollbar-hide">
            {(['B2C', 'B2B', 'B2G'] as const).map(seg => (
              <button
                key={seg}
                onClick={() => {
                  setClientSegment(seg);
                  setCurrentIndex(0);
                  setMatchSuccess(null);
                }}
                className={`flex-1 min-h-[44px] px-3 sm:px-5 py-2 rounded-[2px] text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap flex items-center justify-center ${
                  clientSegment === seg
                    ? 'bg-[#E5412D] text-[#FFFFFF] shadow-lg shadow-[#BDBAB3]/20'
                    : 'text-[#52565E] hover:text-[#050609]'
                }`}
              >
                {seg === 'B2C' ? '💍 Boda / Particular' : seg === 'B2B' ? '🏢 B2B' : '🏛️ B2G'}
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic Filters Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {/* Province */}
          <div className="space-y-1.5 bg-[#F9F9F9] p-3 rounded-none border border-black/10">
            <label className="text-[9px] font-black uppercase tracking-widest text-[#52565E] flex items-center gap-1">
              <MapPin size={12} className="text-[#52565E]" /> Provincia
            </label>
            <select
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  aria-label="Provincia del evento"
                  className="min-h-[48px] w-full rounded-[2px] border border-black/10 bg-[#F9F9F9] px-3.5 py-2.5 text-base sm:text-sm text-[#050609] touch-manipulation focus:border-[#E5412D] focus:outline-none"
                >
                  {PROVINCIAS_52_MATCHER.map((prov) => (
                    <option key={prov} value={prov} className="bg-[#F9F9F9] text-[#050609]">
                      {prov}
                    </option>
                  ))}
                </select>
          </div>

          {/* Attendees Slider */}
          <div className="space-y-1.5 bg-[#F9F9F9] p-3 rounded-none border border-black/10">
            <label className="text-[9px] font-black uppercase tracking-widest text-[#52565E] flex items-center justify-between">
              <span className="flex items-center gap-1"><Users size={12} className="text-[#52565E]" /> Asistentes</span>
              <span className="text-[#050609] font-mono font-bold">{attendees} pax</span>
            </label>
            <input
              type="range"
              min={20}
              max={1500}
              step={20}
              value={attendees}
              onChange={e => setAttendees(Number(e.target.value))}
              className="w-full accent-[#E5412D] bg-zinc-800 rounded-lg cursor-pointer h-2"
            />
          </div>

          {/* Space Type */}
          <div className="space-y-1.5 bg-[#F9F9F9] p-3 rounded-none border border-black/10">
            <label className="text-[9px] font-black uppercase tracking-widest text-[#52565E] flex items-center gap-1">
              {isOutdoor ? <Sun size={12} className="text-[#E5412D]" /> : <Moon size={12} className="text-blue-400" />} Espacio
            </label>
            <div className="flex gap-1">
              <button
                onClick={() => setIsOutdoor(false)}
                className={`flex-1 py-1.5 rounded-lg font-bold text-[10px] uppercase transition-all ${
                  !isOutdoor ? 'bg-[#E5412D] text-[#FFFFFF]' : 'bg-[#F9F9F9] text-[#52565E]'
                }`}
              >
                Interior
              </button>
              <button
                onClick={() => setIsOutdoor(true)}
                className={`flex-1 py-1.5 rounded-lg font-bold text-[10px] uppercase transition-all ${
                  isOutdoor ? 'bg-[#E5412D] text-[#FFFFFF]' : 'bg-[#F9F9F9] text-[#52565E]'
                }`}
              >
                Exterior
              </button>
            </div>
          </div>

          {/* Urgency */}
          <div className="space-y-1.5 bg-[#F9F9F9] p-3 rounded-none border border-black/10">
            <label className="text-[9px] font-black uppercase tracking-widest text-[#52565E] flex items-center gap-1">
              <Zap size={12} className="text-[#52565E]" /> Plazo
            </label>
            <select
              value={urgency}
              onChange={e => setUrgency(e.target.value as any)}
              className="w-full bg-[#FFFFFF] border border-black/15 rounded-[2px] px-3 py-2 text-[#050609] font-semibold outline-none focus:border-[#E5412D]"
            >
              <option value="NORMAL">Estándar (&gt; 30 días)</option>
              <option value="ALTA">Prioritario (&lt; 15 días)</option>
              <option value="EXPRESS">Express (&lt; 72 horas)</option>
            </select>
          </div>
        </div>
      </div>

      {/* 🎯 MAIN MATCHING ARENA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Arena: Swipeable Tinder Card */}
        <div className="lg:col-span-7 relative min-h-[460px] flex items-center justify-center">
          <AnimatePresence mode="wait">
            {matchSuccess ? (
              <motion.div
                key="match-success"
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="w-full bg-[#F9F9F9] border-2 border-[#050609] rounded-none p-8 text-center space-y-6 shadow-sm relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 bg-[#E5412D] text-[#FFFFFF] text-[9px] font-black px-4 py-1 rounded-bl-xl uppercase tracking-widest">
                  MATCH CERTIFICADO ({matchSuccess.matchScore}%)
                </div>

                <div className="text-6xl pt-2">{matchSuccess.image}</div>
                
                <div className="space-y-2">
                  <span className="text-[10px] font-mono uppercase tracking-[0.3em] text-[#52565E]">
                    {matchSuccess.badge}
                  </span>
                  <h3 className="text-2xl font-black uppercase italic tracking-tight text-[#050609]">
                    {matchSuccess.name}
                  </h3>
                  <p className="text-xs text-[#52565E] max-w-md mx-auto">{matchSuccess.tagline}</p>
                </div>

                {/* Pricing Summary */}
                <div className="bg-[#FFFFFF] border border-black/10 rounded-none p-4 flex justify-between items-center max-w-md mx-auto">
                  <div className="text-left">
                    <span className="text-[9px] text-zinc-500 font-mono uppercase block">Inversión Estimada</span>
                    <span className="text-2xl font-black text-[#050609]">{matchSuccess.basePrice}€ <span className="text-xs text-[#52565E] font-normal">+ IVA</span></span>
                  </div>
                  <div className="text-right">
                    <span className="text-[9px] text-[#52565E] font-mono uppercase block">Depósito de Reserva (deducible)</span>
                    <span className="text-lg font-black text-[#52565E]">{DEPOSITO_STRIPE_EUR.toFixed(2)}€</span>
                  </div>
                </div>

                {/* Dual Conversion Action Buttons */}
                <div className="space-y-3 pt-2">
                  <button
                    onClick={() => handleFastTrackCheckout(matchSuccess)}
                    disabled={isProcessing}
                    className="w-full py-4 bg-[#E5412D] hover:bg-[#c93523] text-[#FFFFFF] font-mono font-semibold uppercase text-xs tracking-widest rounded-[2px] transition-colors flex items-center justify-center gap-3 active:scale-[0.99] cursor-pointer"
                  >
                    <CreditCard size={18} />
                    {isProcessing ? 'Conectando Stripe...' : `Reserva Express 1-Click (Bloqueo ${DEPOSITO_STRIPE_EUR.toFixed(0)}€ deducible)`}
                  </button>

                  <a
                    href="#configurador-partidas"
                    className="w-full py-3.5 bg-[#F9F9F9] hover:bg-[#F9F9F9] text-[#050609] font-bold uppercase text-xs tracking-widest rounded-none transition-all flex items-center justify-center gap-2 border border-black/10"
                  >
                    <BookOpen size={16} />
                    Configurar con Extras & Rider en Presupuesto
                  </a>
                </div>

                <button
                  onClick={() => setMatchSuccess(null)}
                  className="text-[10px] text-zinc-500 hover:text-[#52565E] uppercase tracking-widest font-mono pt-2"
                >
                  ← Explorar otras alternativas
                </button>
              </motion.div>
            ) : currentCard ? (
              <motion.div
                key={currentCard.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="w-full bg-[#F9F9F9] border border-black/10 rounded-none p-8 space-y-6 shadow-sm relative"
              >
                {/* Score & Category Tag */}
                <div className="flex justify-between items-center">
                  <span className="px-3.5 py-1.5 bg-[#F9F9F9] text-[#52565E] border border-black/15 text-[10px] font-mono font-black tracking-widest uppercase rounded-full flex items-center gap-1.5">
                    <Sparkles size={12} /> {currentCard.matchScore}% ENCAJE REAL
                  </span>
                  <span className="text-3xl">{currentCard.image}</span>
                </div>

                <div>
                  <span className="text-[9px] font-mono uppercase tracking-widest text-zinc-500">
                    {currentCard.category} // {currentCard.format}
                  </span>
                  <h3 className="text-2xl font-black uppercase italic tracking-tight text-[#050609] mt-1">
                    {currentCard.name}
                  </h3>
                  <p className="text-xs text-[#52565E] italic mt-1 leading-relaxed">
                    "{currentCard.tagline}"
                  </p>
                </div>

                {/* Specs Box */}
                <div className="space-y-2.5 bg-[#FFFFFF] p-4 rounded-none border border-black/10">
                  <div className="text-[10px] font-black text-[#52565E] uppercase tracking-widest flex items-center gap-1.5">
                    <ShieldCheck size={14} /> Ficha de Rendimiento & Rider:
                  </div>
                  <ul className="grid grid-cols-2 gap-2 text-[11px] text-[#52565E] font-medium">
                    {currentCard.specs.map((spec, i) => (
                      <li key={i} className="flex items-center gap-1.5">
                        <CheckCircle2 size={13} className="text-[#52565E] shrink-0" /> {spec}
                      </li>
                    ))}
                  </ul>
                  <div className="text-[10px] text-zinc-500 pt-1 border-t border-black/10">
                    <strong>Rider Requerido:</strong> {currentCard.rider}
                  </div>
                </div>

                {/* Price & Swipe Controls */}
                <div className="flex items-center justify-between pt-2">
                  <div>
                    <span className="text-[9px] text-zinc-500 uppercase font-mono block">Tarifa Oficial Desde</span>
                    <span className="text-3xl font-black text-[#050609]">{currentCard.basePrice}€ <span className="text-xs font-normal text-[#52565E]">+ IVA</span></span>
                  </div>
                  <div className="text-[10px] text-right text-[#52565E] font-mono">
                    Provincia: <strong className="text-[#050609]">{province}</strong><br />
                    Capacidad: <strong className="text-[#050609]">{currentCard.minAttendees}-{currentCard.maxAttendees} pax</strong>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-4 pt-2 border-t border-black/10">
                  <button
                    onClick={handleNext}
                    className="flex-1 py-4 bg-[#F9F9F9] hover:bg-[#F9F9F9] text-[#52565E] font-black uppercase text-xs tracking-widest rounded-none flex items-center justify-center gap-2 border border-black/10 transition-all"
                  >
                    <RotateCcw size={16} /> Ver Otra Opción
                  </button>
                  <button
                    onClick={() => handleMatch(currentCard)}
                    className="flex-1 py-4 bg-[#E5412D] hover:bg-[#c93523] text-[#FFFFFF] font-mono font-semibold uppercase text-xs tracking-widest rounded-[2px] flex items-center justify-center gap-2 transition-colors active:scale-[0.99] cursor-pointer"
                  >
                    <Heart size={16} fill="black" /> Seleccionar Match
                  </button>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        {/* Right Arena: Prioritized Match Ranking & Alternative Breakdown */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-[#F9F9F9] border border-black/10 rounded-none p-6 space-y-4 shadow-xl">
            <h4 className="text-xs font-black uppercase tracking-widest text-[#52565E] flex items-center gap-2">
              <Award size={16} /> Mejor opción para tu evento
            </h4>
            
            {topMatch && (
              <div 
                onClick={() => setMatchSuccess(topMatch)}
                className="bg-[#FFFFFF] border border-black/15 rounded-none p-4 hover:border-[#E5412D] cursor-pointer transition-colors space-y-2 group"
              >
                <div className="flex justify-between items-start">
                  <span className="text-xs font-black text-[#050609] group-hover:text-[#52565E] transition-colors uppercase">
                    {topMatch.name}
                  </span>
                  <span className="text-xs font-black text-[#52565E] font-mono">
                    {topMatch.matchScore}%
                  </span>
                </div>
                <p className="text-[10px] text-[#52565E] line-clamp-2">{topMatch.tagline}</p>
                <div className="flex justify-between items-center text-xs pt-1">
                  <span className="font-bold text-[#050609]">{topMatch.basePrice}€</span>
                  <span className="text-[10px] text-[#52565E] uppercase font-bold flex items-center gap-1">
                    Elegir Directo <ChevronRight size={14} />
                  </span>
                </div>
              </div>
            )}

            <h5 className="text-[10px] font-black uppercase tracking-widest text-zinc-500 pt-2">
              Otras opciones compatibles:
            </h5>

            <div className="space-y-2">
              {[alternative1, alternative2].filter(Boolean).map((alt, idx) => (
                <div 
                  key={alt.id}
                  onClick={() => setMatchSuccess(alt)}
                  className="bg-[#FFFFFF] border border-black/10 rounded-none p-3.5 hover:border-[#E5412D] cursor-pointer transition-colors flex justify-between items-center text-xs group"
                >
                  <div>
                    <span className="text-[11px] font-bold text-[#52565E] group-hover:text-[#050609] block">
                      {alt.name}
                    </span>
                    <span className="text-[9px] text-zinc-500 font-mono">
                      {alt.format} • {alt.basePrice}€
                    </span>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-[#52565E] group-hover:text-[#52565E]">
                    {alt.matchScore}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
