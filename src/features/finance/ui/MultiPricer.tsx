/**
 * 💰 MULTIPRICER S-CLASS - ADVANCED COST ARCHITECTURE & VALUE-FIRST QUOTATION ENGINE
 * Basado en el Framework de Reencuadre de Valor de la Incubadora Despegue / Midas & UX Tipo Airbnb:
 * Jerarquía: [1. Calculadora Interactiva de Ocasión & Ensamble] -> [2. Túnel Neural / Filtros Ultra-Detallados Airbnb] -> [3. Sidebar Inversión & Depósito Stripe] -> [4. Diagnóstico de Riesgo Técnico & Blindaje S-Class].
 */

"use client";

import React, { useState, useEffect, Suspense, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield, Zap, Boxes, Loader2, Users, Activity,
  Mail, User, MapPin, FileText, CheckCircle2, XCircle,
  Sparkles, CreditCard, Clock, Truck, Award, Phone, MessageCircle,
  Volume2, ShieldAlert,
  ChevronDown, SlidersHorizontal,
  Camera, Gamepad2, Tv
} from 'lucide-react';
import {
  EDWIN_AGUDELO_POLYMORPHIC_FORMATS,
  PRICING_CATALOG,
} from '@/lib/constants/pricing-catalog';
import { SClassPricingEngine, SClassQuote } from '@/lib/pricing-engine';
import { PriceLockBadge } from '@/features/finance/ui/PriceLockBadge';
import { createDossierFromLead } from '@/app/actions/dossierActions';
import { CENTRALITA } from '@/lib/phone-constants';
import { generateWhatsAppLink } from '@/lib/whatsapp';
import { SClassUltraFilters, DEFAULT_ULTRA_FILTERS, calculateFilterSurcharges } from '@/features/finance/types/filters';
import { AirbnbUltraFiltersModal } from '@/features/finance/ui/AirbnbUltraFiltersModal';
import { CartDrawer, type CartExtraServiceItem } from '@/components/checkout/CartDrawer';
import { ALL_SPANISH_PROVINCES } from '@/lib/geo/spanish-provinces';
import { geocodeAddressSync } from '@/lib/services/geo/geocoder';
import {
  DEPOSITO_STRIPE_EUR,
  HUB_MENTRIDA_COORDINATES,
  TARIFA_BASE_SOLISTA_EUR,
  LOGISTICA_KM_EXENTOS,
  LOGISTICA_KM_HOTEL,
  LOGISTICA_EUR_PER_KM,
  SUPLEMENTO_HOTEL_EUR,
  WATTS_PER_PAX,
} from '@/lib/constants/ear-os-ssot';
import {
  SUPLEMENTO_TRIO,
  SUPLEMENTO_QUINTETO,
} from '@/lib/pricing/logistics';

/**
 * 📐 BASE TARIFARIA EN CÉNTIMOS ENTEROS (ZERO FLOATS).
 * Fuente única del price-anchor del cotizador: el título de cada ficha, el
 * desglose «Figura Artística», el depósito y la barra fija móvil leen de aquí.
 * Cruce 1:1 con `src/lib/pricing/logistics.ts::basePriceForFormat` (sin duplicar
 * cifras: todas nacen del tarifa oficial sellado).
 */
const BOOKING_SERVICE_TO_CATALOG_ID: Record<string, string> = {
  'booking-solista': 'edwin-solista-350',
  'booking-cuarteto': 'grupo-6-mariachi',
  'booking-quinteto': 'quinteto-750-mariachi',
  'booking-ensamble-9': 'grupo-9-mariachi-pro',
  'booking-monumental-13': 'grupo-13-mariachi-premium',
  'booking-ecuestre': 'edwin-show-caballo',
  'booking-sinfonico': 'sinfonico-royal',
  'booking-octeto': 'octeto-magistral',
  'booking-banda': 'banda-monumental',
};

const CATALOG_ID_TO_BOOKING_SERVICE: Record<string, string> = {
  'solista': 'booking-solista',
  'solista-350': 'booking-solista',
  'clasico-esencial': 'booking-solista',
  'edwin-solista-350': 'booking-solista',
  'grupo-6': 'booking-cuarteto',
  'grupo-6-mariachi': 'booking-cuarteto',
  'cuarteto-imperial': 'booking-cuarteto',
  'quinteto': 'booking-quinteto',
  'quinteto-honor': 'booking-quinteto',
  'quinteto-750-mariachi': 'booking-quinteto',
  'grupo-9': 'booking-ensamble-9',
  'grupo-9-mariachi-pro': 'booking-ensamble-9',
  'grupo-13': 'booking-monumental-13',
  'grupo-13-mariachi-premium': 'booking-monumental-13',
  'sinfonico-royal': 'booking-monumental-13',
  'banda-monumental': 'booking-monumental-13',
  'edwin-show-caballo': 'booking-ecuestre',
};

const BOOKING_CARD_IDS = new Set<string>([
  'booking-solista',
  'booking-cuarteto',
  'booking-quinteto',
  'booking-ensamble-9',
  'booking-monumental-13',
  'booking-ecuestre',
]);

const EDWIN_AGUDELO_SERVICE_IDS = new Set<string>([
  'solista',
  'solista-350',
  'solista-edwin-agudelo',
  'edwin-solista-350',
  'trio',
  'quinteto',
  'clasico-esencial',
  'cuarteto-imperial',
  'quinteto-honor',
  'quinteto-750-mariachi',
  'grupo-6-mariachi',
  'grupo-9-mariachi-pro',
  'grupo-13-mariachi-premium',
  'edwin-show-caballo',
  'booking-solista',
  'booking-cuarteto',
  'booking-quinteto',
  'booking-ensamble-9',
  'booking-monumental-13',
  'booking-ecuestre',
  'booking-sinfonico',
  'booking-octeto',
  'booking-banda',
]);

function basePriceEurForFormat(formatId: string): number {
  const canonicalId = BOOKING_SERVICE_TO_CATALOG_ID[formatId] ?? formatId;
  if (canonicalId === 'trio') return TARIFA_BASE_SOLISTA_EUR + SUPLEMENTO_TRIO;
  if (canonicalId === 'quinteto') return TARIFA_BASE_SOLISTA_EUR + SUPLEMENTO_QUINTETO;

  const catalogEntry = PRICING_CATALOG[canonicalId];
  if (catalogEntry && typeof catalogEntry.basePrice === 'number') {
    // Suelo canónico de Edwin Agudelo: ninguna figura por debajo de 350,00 €.
    return Math.max(catalogEntry.basePrice, TARIFA_BASE_SOLISTA_EUR);
  }

  return TARIFA_BASE_SOLISTA_EUR;
}

function resolveServicePriceEur(serviceId: string): number {
  const canonicalId = BOOKING_SERVICE_TO_CATALOG_ID[serviceId] ?? serviceId;
  if (canonicalId === 'trio' || canonicalId === 'quinteto' || PRICING_CATALOG[canonicalId]) {
    return basePriceEurForFormat(canonicalId);
  }

  for (const items of Object.values(SERVICES_CATALOG)) {
    const found = items.find((item) => item.id === serviceId);
    if (found && Number.isFinite(found.price) && found.price > 0) {
      return found.price;
    }
  }

  return TARIFA_BASE_SOLISTA_EUR;
}

/** Distancia vial estimada (Haversine × 1.2) desde base logística central a cualquiera de las 52 provincias. */
function computeProvinceDistanceKm(province: string): number {
  const dest = geocodeAddressSync(province);
  if (!dest) return 0;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = rad(dest.latitude - HUB_MENTRIDA_COORDINATES.latitude);
  const dLon = rad(dest.longitude - HUB_MENTRIDA_COORDINATES.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(HUB_MENTRIDA_COORDINATES.latitude)) *
    Math.cos(rad(dest.latitude)) *
    Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(earthRadiusKm * c * 1.2);
}

function matchProvinceOption(input: string): string {
  const norm = (v: string) =>
    v
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  const needle = norm(input);
  if (!needle) return 'Madrid';
  if (needle === 'bizkaia') return 'Vizcaya';
  if (needle === 'gipuzkoa') return 'Guipúzcoa';
  if (needle === 'girona') return 'Gerona';
  if (needle === 'lleida') return 'Lérida';
  if (needle === 'acoruna') return 'La Coruña';
  return ALL_SPANISH_PROVINCES.find((prov) => norm(prov) === needle) ?? 'Madrid';
}

/** Desglose en céntimos enteros para la barra fija y el sidebar. */
export interface MobilePriceBreakdown {
  /** Figuras artísticas + hardware seleccionado, en céntimos. */
  readonly conceptCents: number;
  /** Suplemento de recinto/protocolo (ultra-filtros), en céntimos. */
  readonly filtersCents: number;
  /** Desplazamiento + pernocta canónicos, en céntimos. */
  readonly logisticsCents: number;
  /** Total cotizado, en céntimos enteros. */
  readonly totalCents: number;
  /** Fianza de bloqueo (100,00 € fijos del tarifa oficial), en céntimos. */
  readonly depositCents: number;
  /** 50% de reserva exacto al céntimo, en céntimos. */
  readonly reserveCents: number;
  /** 50% de saldo restante, en céntimos. */
  readonly balanceCents: number;
  /** Enlace profundo a la Centralita con el contexto del presupuesto. */
  readonly whatsappHref: string;
}

/** Formato monetario español de una cifra en céntimos enteros (sin floats). */
const formatCents = (cents: number): string =>
  `${(Math.round(cents) / 100).toFixed(2).replace('.', ',')} €`;

/**
 * Franquicia logística del base logística central: los primeros 100 km son 0,00 €.
 * Espejo isomorfo de `computeSovereignLogistics` para no arrastrar criptografía de servidor
 * al bundle cliente (el motor soberano firma con SHA-256 server-side).
 */
function canonicalTravelCostEur(distanceKm: number): number {
  return Math.round(Math.max(0, distanceKm - LOGISTICA_KM_EXENTOS) * LOGISTICA_EUR_PER_KM);
}

/** Pernocta canónica (+80,00 €) si el destino supera los 200 km del Hub. */
function canonicalHotelEur(distanceKm: number): number {
  return distanceKm > LOGISTICA_KM_HOTEL ? SUPLEMENTO_HOTEL_EUR : 0;
}

interface ServiceItem {
  id: string;
  name: string;
  /** @deprecated Conservado por compatibilidad: el precio se deriva de `basePriceEurForFormat`. */
  price: number;
  icon: React.ReactNode;
  desc: string;
  category: string;
}

const SERVICES_CATALOG: Record<string, ServiceItem[]> = {
  'BOOKING ARTÍSTICO DE GALA': [
    { id: 'booking-solista', name: EDWIN_AGUDELO_POLYMORPHIC_FORMATS[0].name, price: basePriceEurForFormat('edwin-solista-350'), icon: <Sparkles size={20} />, desc: EDWIN_AGUDELO_POLYMORPHIC_FORMATS[0].description, category: 'BOOKING' },
    { id: 'booking-cuarteto', name: EDWIN_AGUDELO_POLYMORPHIC_FORMATS[1].name, price: basePriceEurForFormat('grupo-6-mariachi'), icon: <Award size={20} />, desc: EDWIN_AGUDELO_POLYMORPHIC_FORMATS[1].description, category: 'BOOKING' },
    { id: 'booking-quinteto', name: EDWIN_AGUDELO_POLYMORPHIC_FORMATS[2].name, price: basePriceEurForFormat('quinteto-750-mariachi'), icon: <Activity size={20} />, desc: EDWIN_AGUDELO_POLYMORPHIC_FORMATS[2].description, category: 'BOOKING' },
    { id: 'booking-ensamble-9', name: EDWIN_AGUDELO_POLYMORPHIC_FORMATS[3].name, price: basePriceEurForFormat('grupo-9-mariachi-pro'), icon: <Users size={20} />, desc: EDWIN_AGUDELO_POLYMORPHIC_FORMATS[3].description, category: 'BOOKING' },
    { id: 'booking-monumental-13', name: EDWIN_AGUDELO_POLYMORPHIC_FORMATS[4].name, price: basePriceEurForFormat('grupo-13-mariachi-premium'), icon: <Boxes size={20} />, desc: EDWIN_AGUDELO_POLYMORPHIC_FORMATS[4].description, category: 'BOOKING' },
    { id: 'booking-ecuestre', name: EDWIN_AGUDELO_POLYMORPHIC_FORMATS[5].name, price: basePriceEurForFormat('edwin-show-caballo'), icon: <Sparkles size={20} />, desc: EDWIN_AGUDELO_POLYMORPHIC_FORMATS[5].description, category: 'BOOKING' },
  ],
  'ARSENAL & EQUIPAMIENTO AUDIOVISUAL (STOCK MADRID)': [
    { id: 'arsenal-fotomaton-360', name: 'Fotomatón 360º Vídeo Slow-Motion (3h)', price: 390, icon: <Camera size={20} />, desc: 'Plataforma motorizada, iPad Pro, descarga instantánea QR y atrezo.', category: 'ARSENAL' },
    { id: 'arsenal-fotomaton-vintage', name: 'Fotomatón Clásico Tótem Impresión Ilimitada', price: 350, icon: <Camera size={20} />, desc: 'Cámara réflex DSLR, tiras personalizadas y libro de firmas.', category: 'ARSENAL' },
    { id: 'arsenal-monitor-98', name: 'Monitor Gran Formato 98" 4K HDR + Peana', price: 450, icon: <Tv size={20} />, desc: 'Pantalla gigante profesional 24/7 antirreflejos para galas y ferias.', category: 'ARSENAL' },
    { id: 'arsenal-monitor-85', name: 'Monitor Profesional 85" 4K Ultra Slim', price: 320, icon: <Tv size={20} />, desc: 'Pantalla 4K con peana regulable de diseño y conexión wireless.', category: 'ARSENAL' },
    { id: 'arsenal-pantalla-tactil', name: 'Tótem / Monitor Táctil Interactivo 65"', price: 220, icon: <Tv size={20} />, desc: 'Pantalla táctil 20 puntos con Windows 11 / Android para stands.', category: 'ARSENAL' },
    { id: 'arsenal-muro-led', name: 'Muro Pantalla LED Interior P2.6 (Módulo)', price: 120, icon: <Boxes size={20} />, desc: 'Resolución ultra alta y brillo calibrado para escenarios y congresos.', category: 'ARSENAL' },
    { id: 'arsenal-simulador-f1', name: 'Simulador Conducción F1 / Rally Fanatec', price: 380, icon: <Gamepad2 size={20} />, desc: 'Cockpit con baquet deportivo, volante Force Feedback y pantalla curva.', category: 'ARSENAL' },
    { id: 'arsenal-gafas-vr', name: 'Puesto Realidad Virtual VR Meta Quest 3', price: 190, icon: <Gamepad2 size={20} />, desc: 'Gafas VR sin cables con pantalla réplica externa para el público.', category: 'ARSENAL' },
    { id: 'arsenal-videoconsolas', name: 'Puesto Gaming PS5 / Nintendo Switch + TV 4K', price: 140, icon: <Gamepad2 size={20} />, desc: 'Consola, 4 mandos inalámbricos, TV 55" y catálogo de juegos.', category: 'ARSENAL' },
    { id: 'arsenal-karaoke', name: 'Karaoke Profesional 50.000 Temas + Micros', price: 195, icon: <Sparkles size={20} />, desc: 'Sistema de karaoke con pantalla para letras y 2 micros inalámbricos.', category: 'ARSENAL' },
    { id: 'arsenal-humo-chispas', name: 'Efectos: Humo Bajo (Nube) + Chispas Frías', price: 120, icon: <Sparkles size={20} />, desc: 'Efectos homologados seguros para interior (baile nupcial / galas).', category: 'ARSENAL' },
    { id: 'arsenal-streaming', name: 'Kit Streaming Broadcast 4K + ATEM Mini', price: 320, icon: <Tv size={20} />, desc: 'Cámaras Blackmagic 4K, switcher y set de realización en vivo.', category: 'ARSENAL' }
  ],
  'PRODUCCIÓN & SONORIZACIÓN S-CLASS': [
    { id: 'pa-lacoustics', name: 'Sonorización L-Acoustics / Bose F1', price: 1800, icon: <Activity size={20} />, desc: 'Presión acústica cristalina calibrada a sonido calibrado sin distorsión.', category: 'PRODUCCION' },
    { id: 'light-dmx', name: 'Iluminación Robótica & Cabezas Móviles', price: 1200, icon: <Zap size={20} />, desc: 'Show lumínico sincronizado Beam / Wash de alta potencia.', category: 'PRODUCCION' },
    { id: 'trussing-stage', name: 'Tarima & Estructuras Trussing Homologadas', price: 1500, icon: <Boxes size={20} />, desc: 'Infraestructura de carga y rigging visada por técnico.', category: 'PRODUCCION' },
    { id: 'wireless-axient', name: 'Microfonía Shure Axient Digital', price: 650, icon: <Shield size={20} />, desc: 'Zero interferencias con escaneo de frecuencias UHF.', category: 'PRODUCCION' }
  ],
  'LOGÍSTICA & DIRECCIÓN INSTITUCIONAL': [
    { id: 'musical-direction', name: 'Dirección Musical & Arreglos de Autor', price: 850, icon: <Sparkles size={20} />, desc: 'Partituras y adaptación de repertorio a medida del cliente.', category: 'LOGISTICA' },
    { id: 'tactical-fleet', name: 'Flota Táctica & Desplazamiento Seguro', price: 350, icon: <Truck size={20} />, desc: 'Transporte de instrumentos de alta gama y artistas con puntualidad militar.', category: 'LOGISTICA' },
    { id: 'civil-insurance', name: 'Póliza RC 1.000.000€ & Alta Seguridad Social', price: 250, icon: <Shield size={20} />, desc: 'Cumplimiento legal estricto para recintos protegidos y galas.', category: 'LOGISTICA' },
    { id: 'b2g-tender', name: 'Pliegos Técnicos & Licitación B2G', price: 950, icon: <FileText size={20} />, desc: 'Documentación homologada para Ayuntamientos y Sector Público.', category: 'LOGISTICA' }
  ]
};

function provinceOptionLabel(province: string): string {
  const distanceKm = computeProvinceDistanceKm(province);
  const travelEur = canonicalTravelCostEur(distanceKm);
  const hotelEur = canonicalHotelEur(distanceKm);
  const logisticsEur = travelEur + hotelEur;
  if (logisticsEur === 0) {
    return `${province} · ~${distanceKm} km (Incluido 100 km Hub)`;
  }
  return `${province} · ~${distanceKm} km (+${logisticsEur} €${hotelEur > 0 ? ' inc. pernocta' : ''})`;
}

// 🏨 MATRIZ RELACIONAL & GRUPOS DE OCASIÓN TIPO AIRBNB
interface OccasionItem {
  id: string;
  name: string;
  badge?: string;
  description: string;
  defaultEnsemble?: string;
}

interface OccasionCategory {
  id: string;
  label: string;
  icon: string;
  items: OccasionItem[];
}

const OCCASIONS_CATEGORIES: OccasionCategory[] = [
  {
    id: 'familia',
    label: 'Familia & Emocional',
    icon: '💖',
    items: [
      { id: 'cumpleanos-madre', name: 'Cumpleaños Madre / Mamá', badge: 'MÁS POPULAR', description: 'Serenata sorpresa con violines y ramo de flores.', defaultEnsemble: 'cuarteto-imperial' },
      { id: 'cumpleanos-padre', name: 'Cumpleaños Padre / Papá', description: 'Brindis charro con trompetas y canciones de honor.', defaultEnsemble: 'cuarteto-imperial' },
      { id: 'cumpleanos-abuelos', name: 'Cumpleaños Abuela / Abuelo', description: 'Calibración acústica suave y música dorada.', defaultEnsemble: 'clasico-esencial' },
      { id: 'boda-oro-plata', name: 'Bodas de Oro / Plata (25 y 50 Años)', badge: 'GALA', description: 'Homenaje a una vida entera juntos con ensamble imperial.', defaultEnsemble: 'quinteto-honor' },
      { id: 'bautizo-comunion', name: 'Bautizo / Primera Comunión VIP', description: 'Música alegre y distinguida para reunión familiar.', defaultEnsemble: 'clasico-esencial' }
    ]
  },
  {
    id: 'bodas',
    label: 'Bodas & Parejas',
    icon: '💍',
    items: [
      { id: 'boda-nupcial', name: 'Boda VIP / Entrada Nupcial & Banquete', badge: 'PREMIUM', description: 'Entrada solemne de novios, cóctel y fiesta de gala.', defaultEnsemble: 'quinteto-honor' },
      { id: 'pedida-mano', name: 'Pedida de Mano / Anillo Sorpresa', badge: 'ROMÁNTICO', description: 'Aparición íntima con el tenor Edwin Agudelo.', defaultEnsemble: 'clasico-esencial' },
      { id: 'aniversario-pareja', name: 'Aniversario de Pareja / Esposa', description: 'Serenata nocturna de alta distinción.', defaultEnsemble: 'cuarteto-imperial' },
      { id: 'reconciliacion-pareja', name: 'Reconciliación & Detalle de Amor', description: 'Música del corazón para tender puentes inolvidables.', defaultEnsemble: 'clasico-esencial' }
    ]
  },
  {
    id: 'amigos',
    label: 'Amigos & Hitos',
    icon: '🎉',
    items: [
      { id: 'cumpleanos-amigo', name: 'Cumpleaños Amiga / Amigo VIP', description: 'Fiesta charra de pura diversión y alegría grupal.', defaultEnsemble: 'cuarteto-imperial' },
      { id: 'jubilacion-homenaje', name: 'Jubilación & Despedida de Honor', badge: 'HOMENAJE', description: 'Reconocimiento a una gran trayectoria vital y laboral.', defaultEnsemble: 'cuarteto-imperial' },
      { id: 'graduacion-hijo', name: 'Graduación & Éxito Académico', description: 'Celebración de fin de grado y metas cumplidas.', defaultEnsemble: 'clasico-esencial' },
      { id: 'despedida-soltero', name: 'Despedida de Soltera / Soltero', description: 'Show festivo de alta energía y diversión.', defaultEnsemble: 'premium-gala' }
    ]
  },
  {
    id: 'b2b',
    label: 'Corporativo & Empresa',
    icon: '🏢',
    items: [
      { id: 'gala-empresa', name: 'Cena de Gala / Convención Anual', badge: 'B2B ÉLITE', description: 'Sonorización sonido calibrado y show musical corporativo de impacto.', defaultEnsemble: 'octeto-magistral' },
      { id: 'entrega-premios', name: 'Entrega de Premios & Gala de Honor', description: 'Protocolo de etiqueta con dirección musical y fanfarrias.', defaultEnsemble: 'sinfonico-royal' },
      { id: 'lanzamiento-producto', name: 'Lanzamiento de Marca / Cóctel VIP', description: 'Música en vivo sincronizada con iluminación espectacular.', defaultEnsemble: 'quinteto-honor' }
    ]
  },
  {
    id: 'b2g',
    label: 'Ayuntamientos & B2G',
    icon: '🏛️',
    items: [
      { id: 'fiestas-patronales', name: 'Fiestas Patronales & Semanas Culturales', badge: 'ART. 118 LCSP', description: 'Pliegos técnicos homologados y facturación FacturaE (DIR3).', defaultEnsemble: 'banda-monumental' },
      { id: 'circuito-vimume-senior', name: 'Ciclo Musical Tercera Edad (Plan VIMUME)', badge: 'ODS 2030', description: 'Estimulación neuroacústica y bienestar emocional para mayores.', defaultEnsemble: 'cuarteto-imperial' },
      { id: 'gala-navidad-reyes', name: 'Concierto de Navidad / Reyes Magos', description: 'Repertorio solemne y festivo para plazas y auditorios.', defaultEnsemble: 'sinfonico-royal' }
    ]
  }
];

const MultiPricerContent = () => {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Estados de Configuración
  const [activeOccasionCategory, setActiveOccasionCategory] = useState<string>('familia');
  const [selectedOccasion, setSelectedOccasion] = useState<string>('Cumpleaños Madre / Mamá');
  const [activeCategory, setActiveCategory] = useState<string>('BOOKING ARTÍSTICO DE GALA');
  const [selectedServices, setSelectedServices] = useState<string[]>(['booking-solista']);
  const [selectedProvince, setSelectedProvince] = useState<string>('Madrid');
  const [urgencyLevel, setUrgencyLevel] = useState<'ESTANDAR' | 'PRIORITARIA' | 'EXPRESS'>('ESTANDAR');
  const [pax, setPax] = useState<number>(150);
  const [quote, setQuote] = useState<SClassQuote | null>(null);

  // 🎛️ ESTADO DE FILTROS ULTRA-DETALLADOS AIRBNB STYLE
  const [ultraFilters, setUltraFilters] = useState<SClassUltraFilters>(DEFAULT_ULTRA_FILTERS);
  const [showUltraFiltersModal, setShowUltraFiltersModal] = useState<boolean>(false);
  const [showCartDrawer, setShowCartDrawer] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [showLeadForm, setShowLeadForm] = useState<boolean>(false);
  const [showGuarantees, setShowGuarantees] = useState<boolean>(false);

  // Form State
  const [leadData, setLeadData] = useState({
    name: '',
    email: '',
    phone: '',
    occasion: 'Cumpleaños Madre / Mamá',
    eventDate: ''
  });

  const [artistTarget, setArtistTarget] = useState<string | null>(null);

  const stressServiceCount = useMemo(() => {
    const raw = searchParams?.get('stressServices');
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? Math.min(25, parsed) : 0;
  }, [searchParams]);

  const extraCartItems = useMemo<readonly CartExtraServiceItem[]>(() => {
    if (stressServiceCount <= 0) return [];
    return Array.from({ length: stressServiceCount }, (_, idx) => ({
      id: `stress-svc-${idx + 1}`,
      label: `Servicio Modular S-Class #${String(idx + 1).padStart(2, '0')}`,
      priceCents: Math.round(DEPOSITO_STRIPE_EUR * 100), // 1,00 € en céntimos enteros
    }));
  }, [stressServiceCount]);

  // Cálculo de Métricas de Filtros
  const filterMetrics = useMemo(() => calculateFilterSurcharges(ultraFilters), [ultraFilters]);

  const isEdwinBooking = useMemo<boolean>(() => {
    if (stressServiceCount > 0) return false;
    return Boolean(
      (artistTarget && /edwin|agudelo/i.test(artistTarget)) ||
      selectedServices.some((id) => EDWIN_AGUDELO_SERVICE_IDS.has(id)),
    );
  }, [stressServiceCount, artistTarget, selectedServices]);

  // 💰 DESGLOSE EN CÉNTIMOS ENTEROS (ZERO FLOATS) — fuente única de la barra fija y del sidebar.
  const mobilePrice = useMemo<MobilePriceBreakdown>(() => {
    const conceptCents = selectedServices.reduce(
      (sum, id) => sum + Math.round(resolveServicePriceEur(id) * 100),
      0,
    );
    const filtersCents = Math.round(
      (quote?.acousticSurcharge || 0) + (filterMetrics.surchargeAmount || 0),
    ) * 100;
    const distanceKm = computeProvinceDistanceKm(selectedProvince);
    const logisticsEur = canonicalTravelCostEur(distanceKm) + canonicalHotelEur(distanceKm);
    const logisticsCents = Math.round(logisticsEur * 100);

    const urgencyMultiplier =
      urgencyLevel === 'PRIORITARIA' ? 1.10 : urgencyLevel === 'EXPRESS' ? 1.25 : 1;
    const subtotalCents = conceptCents + filtersCents + logisticsCents;
    const totalCents = Math.round(subtotalCents * urgencyMultiplier);
    const depositCents = Math.round(DEPOSITO_STRIPE_EUR * 100);
    // Sutura comercial 50/50 exacta al céntimo: el saldo absorbe el redondeo.
    const reserveCents = Math.round(totalCents * 0.5);
    const balanceCents = totalCents - reserveCents;

    const whatsappHref = `${CENTRALITA.whatsapp}?text=${encodeURIComponent(
      `Hola, referencia de mi cotización en productoraear.com/cotizador: ${selectedOccasion} · ${pax} PAX · ${selectedProvince} · Total ${formatCents(totalCents)} · ${isEdwinBooking ? `Reserva 50% ${formatCents(reserveCents)}` : `Fianza de bloqueo ${formatCents(depositCents)}`}.`,
    )}`;

    return {
      conceptCents,
      filtersCents,
      logisticsCents,
      totalCents,
      depositCents,
      reserveCents,
      balanceCents,
      whatsappHref,
    };
  }, [selectedServices, quote, filterMetrics, selectedOccasion, pax, selectedProvince, urgencyLevel, isEdwinBooking]);

  const chargeNowCents = useMemo<number>(() => {
    if (mobilePrice.totalCents <= 0) return 0;
    return isEdwinBooking
      ? mobilePrice.reserveCents
      : Math.min(mobilePrice.totalCents, mobilePrice.depositCents);
  }, [isEdwinBooking, mobilePrice]);

  // 📱 Barra fija móvil: se eleva por encima del teclado virtual o de un slider
  // activo (visualViewport) para que el total y el CTA nunca queden fuera de
  // cuadro. En iOS el layout viewport NO encoge; en Android `interactive-widget`
  // (`resizes-visual`) deja el viewport visual como única referencia fiable.
  const [keyboardInsetPx, setKeyboardInsetPx] = useState<number>(0);

  useEffect(() => {
    const vv: VisualViewport | null = typeof window === 'undefined' ? null : window.visualViewport;
    if (vv === null) return;

    const sync = (): void => {
      const rawInset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      // Umbral de 120 px: descarta el chrome del navegador y evita saltos de CLS.
      setKeyboardInsetPx(prev => (Math.abs(prev - rawInset) < 4 ? prev : rawInset < 120 ? 0 : Math.round(rawInset)));
    };

    sync();
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    return () => {
      vv.removeEventListener('resize', sync);
      vv.removeEventListener('scroll', sync);
    };
  }, []);

  const activeCatalogFormat = useMemo(() => {
    const firstBookingId =
      selectedServices.find((id) => BOOKING_CARD_IDS.has(id)) ?? selectedServices[0] ?? 'booking-solista';
    const canonicalId = BOOKING_SERVICE_TO_CATALOG_ID[firstBookingId] ?? firstBookingId;
    return PRICING_CATALOG[canonicalId] ?? EDWIN_AGUDELO_POLYMORPHIC_FORMATS[0];
  }, [selectedServices]);

  const liveSplit = useMemo(() => {
    const artistCents = Math.round(mobilePrice.totalCents * 0.8);
    const platformCents = Math.round(mobilePrice.totalCents * 0.1);
    const vimumeCents = mobilePrice.totalCents - artistCents - platformCents;
    return {
      artist: Math.round(artistCents / 100),
      platform: Math.round(platformCents / 100),
      vimume: Math.round(vimumeCents / 100),
    };
  }, [mobilePrice.totalCents]);

  // Especificaciones Técnicas Combinadas (dinámicas según formato activo y PAX)
  const combinedSpecs = useMemo(() => {
    const requiredWatts = Math.max(1200, Math.round((pax || 10) * WATTS_PER_PAX));
    return [
      `Formación activa: ${activeCatalogFormat.members} integrante${activeCatalogFormat.members > 1 ? 's' : ''} · ${activeCatalogFormat.duration}`,
      `Presión Sonora Auditada: ${requiredWatts} W (${WATTS_PER_PAX} calibrado para ${pax} PAX)`,
      `Rider técnico: ${activeCatalogFormat.rider}`,
      ...filterMetrics.riderSpecs,
    ];
  }, [activeCatalogFormat, pax, filterMetrics]);

  // 📥 AUTO-LOAD FROM URL PARAMS (ITEMS, OCASIÓN, PROVINCIA & ARTISTA TARGET)
  useEffect(() => {
    const provParam = searchParams.get('provincia') || searchParams.get('province');
    if (provParam) {
      setSelectedProvince(matchProvinceOption(provParam));
    }

    const artista = searchParams.get('artista') || searchParams.get('artist');
    if (artista && (artista.toLowerCase().includes('edwin') || artista.toLowerCase().includes('agudelo'))) {
      setArtistTarget('Edwin Agudelo (Tenor Lírico / Mariachi Imperial)');
      setSelectedServices(['booking-cuarteto']);
      setActiveCategory('BOOKING ARTÍSTICO DE GALA');
      if (!provParam) setSelectedProvince('Madrid');
    }

    const oc = searchParams.get('ocasion') || searchParams.get('occasion');
    if (oc) {
      setSelectedOccasion(oc);
      setLeadData(prev => ({ ...prev, occasion: oc }));
    }

    const items = searchParams.get('items');
    if (items) {
      const ids = items.split(',');
      setSelectedServices(ids);
      const firstId = ids[0];
      for (const [cat, svcs] of Object.entries(SERVICES_CATALOG)) {
        if (svcs.some(s => s.id === firstId)) {
          setActiveCategory(cat);
          break;
        }
      }
    }
  }, [searchParams]);

  // Actualizar leadData.occasion cuando cambia selectedOccasion
  useEffect(() => {
    setLeadData(prev => ({ ...prev, occasion: selectedOccasion }));
  }, [selectedOccasion]);

  // --- ADVANCED FORMULA ENGINE (S-CLASS) ---
  useEffect(() => {
    let isActive = true;

    const fetchQuote = async () => {
      try {
        const distanceKm = computeProvinceDistanceKm(selectedProvince);

        const mappedUrgency = urgencyLevel === 'ESTANDAR' ? 'STANDARD' :
          urgencyLevel === 'PRIORITARIA' ? 'PRIORITY' : 'EXPRESS';

        const primaryCandidate = BOOKING_SERVICE_TO_CATALOG_ID[selectedServices[0]] ?? selectedServices[0];
        const formatId = PRICING_CATALOG[primaryCandidate] ? primaryCandidate : 'clasico-esencial';

        const q = await SClassPricingEngine.generateQuote({
          formatId,
          pax,
          distanceKm,
          urgency: mappedUrgency
        });

        if (isActive) {
          setQuote(q);
        }
      } catch (err) {
        console.error("Error generating quote:", err);
      }
    };

    fetchQuote();

    return () => { isActive = false; };
  }, [selectedServices, selectedProvince, urgencyLevel, pax]);

  const toggleService = (id: string) => {
    setSelectedServices(prev => {
      if (BOOKING_CARD_IDS.has(id)) {
        const nonBooking = prev.filter((item) => !BOOKING_CARD_IDS.has(item));
        return [id, ...nonBooking];
      }
      return prev.includes(id)
        ? prev.length > 1
          ? prev.filter((s) => s !== id)
          : prev
        : [...prev, id];
    });
  };

  const handleSelectOccasion = (item: OccasionItem) => {
    setSelectedOccasion(item.name);
    if (item.defaultEnsemble) {
      const mappedCard =
        CATALOG_ID_TO_BOOKING_SERVICE[item.defaultEnsemble] ??
        (BOOKING_CARD_IDS.has(item.defaultEnsemble) ? item.defaultEnsemble : null);
      if (mappedCard) {
        setSelectedServices((prev) => [
          mappedCard,
          ...prev.filter((s) => !BOOKING_CARD_IDS.has(s) && s !== item.defaultEnsemble && !PRICING_CATALOG[s]),
        ]);
      }
    }
  };

  const handleInstantStripeDeposit = async () => {
    setLoading(true);
    setCheckoutError(null);
    try {
      const serviceObj = Object.values(SERVICES_CATALOG).flat().find(s => selectedServices.includes(s.id));
      const serviceName = serviceObj?.name || 'Mariachi Cuarteto Imperial';
      const chargeLabel = isEdwinBooking
        ? `Reserva 50% Edwin Agudelo (${formatCents(chargeNowCents)})`
        : `Fianza precio garantizado 72h (${formatCents(chargeNowCents)})`;
      const chargeAmountEur = chargeNowCents / 100;

      const res = await fetch('/api/payments/checkout', {
        signal: AbortSignal.timeout(10000),
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: chargeAmountEur,
          concept: `${chargeLabel} (${quote?.sha256Token || '72H-LOCK'})`,
          metadata: {
            productName: `${chargeLabel} · ${serviceName}`,
            serviceName: serviceName,
            description: `${serviceName} (${formatCents(mobilePrice.totalCents)}) • ${selectedOccasion} | ${pax} PAX | ${selectedProvince} | Hash: ${quote?.sha256Token || '72H-LOCK'}`,
            sha256Token: quote?.sha256Token || '',
            formatId: BOOKING_SERVICE_TO_CATALOG_ID[selectedServices[0]] ?? (selectedServices[0] || 'clasico-esencial'),
            pax: pax,
            province: selectedProvince,
            occasion: selectedOccasion,
            isEdwinAgudelo: String(isEdwinBooking),
            finalTotal: mobilePrice.totalCents / 100,
            totalCents: mobilePrice.totalCents,
            deposit: chargeAmountEur,
            depositCents: mobilePrice.depositCents,
            reserveCents: mobilePrice.reserveCents,
            chargeNowCents,
            ultraFiltersCount: filterMetrics.activeCount
          }
        })
      });
      const data = (await res.json()) as {
        ok?: boolean;
        url?: string;
        error?: string;
        details?: string;
      };
      if (res.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      setCheckoutError(
        data.details ||
        data.error ||
        'No se pudo iniciar la pasarela Stripe. Contacta con Centralita (+34 693 693 048).',
      );
    } catch (err) {
      console.error(err);
      setCheckoutError('Error de conexión con la pasarela Stripe. Puedes cerrar tu fecha vía Centralita (+34 693 693 048).');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const allServices = Object.values(SERVICES_CATALOG).flat();
      const selectedNames = allServices
        .filter(s => selectedServices.includes(s.id))
        .map(s => s.name);

      const combinedAssets = [
        ...selectedNames,
        ...filterMetrics.riderSpecs.slice(0, 3)
      ];

      const result = await createDossierFromLead({
        contactName: leadData.name,
        contactEmail: leadData.email,
        occasion: `${selectedOccasion} [${selectedProvince}] (${filterMetrics.activeCount} filtros técnicos) - Total: ${formatCents(mobilePrice.totalCents)}`,
        selectedAssets: combinedAssets
      });

      if (result.success && result.dossierId) {
        router.push(`/dossier/${result.dossierId}`);
      } else {
        alert(result.error || "Generación de propuesta técnica en curso.");
      }
    } catch (err) {
      console.error("Lead submission error:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-8 relative text-white space-y-10 pb-36 lg:pb-16 font-sans">

      {/* 🏛️ ENCABEZADO DE ENTRADA DIRECTA (FIRST VIEWPORT) */}
      <div className="text-center max-w-3xl mx-auto py-2">
        <h1 className="text-2xl sm:text-4xl md:text-5xl font-black uppercase tracking-tight font-syne leading-tight text-white">
          Configura tu evento en vivo y congela tu tarifa con <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#ecb613] via-amber-200 to-white">garantía oficial.</span>
        </h1>
      </div>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* 🌟 PASO 1: SELECTOR DE OCASIÓN & EVENTO TIPO AIRBNB (FIRST VIEWPORT) */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <div className="p-6 sm:p-8 rounded-[2.5rem] bg-[#09090d] border border-[#ecb613]/25 shadow-[0_20px_60px_rgba(0,0,0,0.85)] space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-white/5 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-[#ecb613] text-black font-black text-xs flex items-center justify-center font-mono">
              1
            </span>
            <div>
              <span className="text-[9px] font-mono font-bold uppercase text-[#ecb613] tracking-widest block">
                Propósito del Evento
              </span>
              <h2 className="text-lg font-black uppercase text-white font-syne">
                ¿Qué Ocasión o Celebración Vamos a Blindar?
              </h2>
            </div>
          </div>
          <div className="text-[11px] font-mono text-white/50 bg-white/5 px-3 py-1 rounded-xl border border-white/10">
            Seleccionado: <span className="text-[#ecb613] font-bold">{selectedOccasion}</span>
          </div>
        </div>

        {/* Categorías Tipo Airbnb (Tabs Principales) */}
        <div className="flex overflow-x-auto pb-2 gap-2 scrollbar-none border-b border-white/5">
          {OCCASIONS_CATEGORIES.map(cat => {
            const isActive = activeOccasionCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveOccasionCategory(cat.id)}
                className={`flex items-center gap-2 px-4 py-3 rounded-2xl text-xs font-black uppercase tracking-wider whitespace-nowrap transition-all ${isActive
                  ? 'bg-gradient-to-r from-[#ecb613] to-amber-400 text-black shadow-lg shadow-[#ecb613]/25 scale-105'
                  : 'bg-white/5 text-white/60 hover:text-white hover:bg-white/10 border border-white/5'
                  }`}
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tarjetas / Chips de Ocasión Activa */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 pt-2">
          {OCCASIONS_CATEGORIES.find(c => c.id === activeOccasionCategory)?.items.map(item => {
            const isSelected = selectedOccasion === item.name;
            return (
              <div
                key={item.id}
                onClick={() => handleSelectOccasion(item)}
                className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between space-y-2 relative overflow-hidden group ${isSelected
                  ? 'bg-[#ecb613]/15 border-[#ecb613] shadow-md shadow-[#ecb613]/10 scale-[1.02]'
                  : 'bg-black/40 border-white/5 hover:border-white/20 hover:bg-white/5'
                  }`}
              >
                {item.badge && (
                  <span className="absolute top-2.5 right-2.5 text-[8px] font-mono font-black uppercase px-2 py-0.5 rounded-full bg-[#ecb613]/20 text-[#ecb613] border border-[#ecb613]/30">
                    {item.badge}
                  </span>
                )}
                <div>
                  <h4 className="text-xs font-black uppercase text-white font-syne group-hover:text-[#ecb613] transition-colors">
                    {item.name}
                  </h4>
                  <p className="text-[10px] text-white/50 leading-relaxed mt-1">
                    {item.description}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 text-[10px] font-mono border-t border-white/5">
                  <span className="text-white/40">Elegir</span>
                  <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] ${isSelected ? 'bg-[#ecb613] text-black font-bold' : 'border border-white/20 text-transparent'
                    }`}>
                    ✓
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* 🎛️ TÚNEL NEURAL: BOTÓN MODAL ESPECIFICACIONES TÉCNICAS */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <div className="p-5 sm:p-6 rounded-[2rem] bg-gradient-to-r from-black via-[#0d0d14] to-black border border-[#ecb613]/35 shadow-[0_10px_40px_rgba(236,182,19,0.08)] flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#ecb613]/15 border border-[#ecb613]/40 flex items-center justify-center text-[#ecb613] shrink-0">
            <SlidersHorizontal size={22} />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[9px] font-mono font-bold uppercase text-[#ecb613] tracking-widest">
                Túnel Neural de Especificaciones
              </span>
              <span className="text-[8px] font-mono px-2.5 py-0.5 rounded-full bg-[#ecb613]/20 text-[#ecb613] border border-[#ecb613]/30 font-black">
                {filterMetrics.activeCount} Filtros Activos
              </span>
            </div>
            <p className="text-white font-bold text-xs sm:text-sm">
              ¿Tu recinto tiene escaleras, limitador acústico OPCAT, o requiere grupo electrógeno?
            </p>
            <p className="text-white/50 text-[11px]">
              Personaliza acústica, microfonía, estructuras truss, momentos del show y protocolo de contratación.
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowUltraFiltersModal(true)}
          className="w-full sm:w-auto px-6 py-3.5 bg-gradient-to-r from-[#ecb613] to-amber-400 hover:brightness-110 text-black font-black uppercase text-xs tracking-wider rounded-2xl flex items-center justify-center gap-2.5 shadow-xl shadow-[#ecb613]/25 transition-all active:scale-95 whitespace-nowrap shrink-0"
        >
          <SlidersHorizontal size={15} />
          <span>Especificaciones del Recinto y Protocolo</span>
          {filterMetrics.surchargeAmount > 0 && (
            <span className="bg-black text-[#ecb613] text-[9px] px-2 py-0.5 rounded-full font-mono font-black">
              +{filterMetrics.surchargeAmount}€
            </span>
          )}
        </button>
      </div>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* 🌟 PASO 2: CALCULADORA DE SERVICIOS & PARÁMETROS + SIDEBAR */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

        {/* Columna Izquierda: Catálogo Interactivo */}
        <div className="lg:col-span-8 space-y-6">

          <div className="flex items-center gap-2.5 border-b border-white/5 pb-3">
            <span className="w-6 h-6 rounded-full bg-[#ecb613] text-black font-black text-xs flex items-center justify-center font-mono">
              2
            </span>
            <h2 className="text-base sm:text-lg font-black uppercase text-white font-syne">
              Selección de Ensamble Artístico & Producción Técnica
            </h2>
          </div>

          {/* Selector de Categorías de Servicio */}
          <div className="flex flex-wrap gap-2">
            {Object.keys(SERVICES_CATALOG).map(cat => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${activeCategory === cat
                  ? 'bg-[#ecb613] text-black shadow-lg shadow-[#ecb613]/20'
                  : 'bg-white/5 text-white/60 hover:text-white border border-white/5'
                  }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Grid de Ítems de Servicio */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SERVICES_CATALOG[activeCategory].map(service => {
              const isSelected = selectedServices.includes(service.id);
              return (
                <div
                  key={service.id}
                  onClick={() => toggleService(service.id)}
                  className={`p-5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between space-y-3 ${isSelected
                    ? 'bg-[#ecb613]/10 border-[#ecb613] shadow-lg shadow-[#ecb613]/10'
                    : 'bg-[#09090d] border-white/10 hover:border-white/20'
                    }`}
                >
                  <div className="space-y-2">
                    <div className="flex justify-between items-start">
                      <div className={`p-2.5 rounded-xl ${isSelected ? 'bg-[#ecb613] text-black' : 'bg-white/5 text-white/60'}`}>
                        {service.icon}
                      </div>
                      <div className={`w-5 h-5 rounded-full border flex items-center justify-center text-[10px] ${isSelected ? 'bg-[#ecb613] border-[#ecb613] text-black font-bold' : 'border-white/20 text-transparent'
                        }`}>
                        ✓
                      </div>
                    </div>
                    <h4 className="text-sm font-black uppercase text-white font-syne">{service.name}</h4>
                    <p className="text-[11px] text-white/50 leading-relaxed">{service.desc}</p>
                  </div>

                  <div className="flex justify-between items-center pt-3 border-t border-white/5 text-xs font-mono">
                    <span className="text-white/40 uppercase text-[10px]">Tarifa Base</span>
                    <span className="font-bold text-white text-sm">{formatCents(Math.round(resolveServicePriceEur(service.id) * 100))}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Ajustes de Aforo, Ubicación y Plazo */}
          <div className="p-6 rounded-2xl bg-[#09090d] border border-white/10 space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-white/5">
              <span className="w-5 h-5 rounded-full bg-[#ecb613] text-black font-black text-[10px] flex items-center justify-center font-mono">
                3
              </span>
              <h3 className="text-xs font-black uppercase text-white font-syne tracking-wider">
                Parámetros Logísticos & Aforo
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-mono font-bold uppercase text-[#ecb613] flex items-center gap-1.5">
                  <Users size={14} /> Asistentes (PAX)
                </label>
                <input
                  type="number"
                  min="10"
                  max="10000"
                  value={pax}
                  onChange={e => setPax(parseInt(e.target.value) || 0)}
                  className="w-full bg-black/50 border border-white/10 rounded-xl p-2.5 text-white font-bold font-mono text-sm outline-none focus:border-[#ecb613]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-mono font-bold uppercase text-[#ecb613] flex items-center gap-1.5">
                  <MapPin size={14} /> Provincia
                </label>
                <select
                  value={selectedProvince}
                  onChange={e => setSelectedProvince(e.target.value)}
                  className="w-full bg-black/50 border border-white/10 rounded-xl p-2.5 text-white font-bold font-mono text-xs outline-none focus:border-[#ecb613]"
                >
                  {ALL_SPANISH_PROVINCES.map((prov) => (
                    <option key={prov} value={prov} className="bg-black">
                      {provinceOptionLabel(prov)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-mono font-bold uppercase text-[#ecb613] flex items-center gap-1.5">
                  <Clock size={14} /> Plazo de Activación
                </label>
                <select
                  value={urgencyLevel}
                  onChange={e => setUrgencyLevel(e.target.value as 'ESTANDAR' | 'PRIORITARIA' | 'EXPRESS')}
                  className="w-full bg-black/50 border border-white/10 rounded-xl p-2.5 text-white font-bold font-mono text-xs outline-none focus:border-[#ecb613]"
                >
                  <option value="ESTANDAR" className="bg-black">Estándar (&gt; 30 días)</option>
                  <option value="PRIORITARIA" className="bg-black">Prioritaria (&lt; 15 días / +10%)</option>
                  <option value="EXPRESS" className="bg-black">Express Inmediata (&lt; 72h / +25%)</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
        {/* SIDEBAR: INVERSIÓN, DESGLOSE DE TRANQUILIDAD & STRIPE ESCROW */}
        {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
        <div className="lg:col-span-4 sticky top-28 space-y-6">
          <div className="bg-[#09090d] border border-white/10 rounded-[2.5rem] p-6 lg:p-8 space-y-6 shadow-2xl">
            <div className="flex justify-between items-center border-b border-white/5 pb-4">
              <div className="space-y-0.5">
                <span className="text-[9px] font-mono font-bold uppercase text-[#ecb613] block">
                  Garantía de Inversión
                </span>
                <h3 className="text-lg font-black uppercase text-white font-syne">
                  Presupuesto S-Class
                </h3>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-white/60">
                {selectedServices.length} Conceptos
              </span>
            </div>

            {quote ? (
              <div className="space-y-4">
                <div className="flex items-baseline justify-between border-b border-white/5 pb-3">
                  <span className="text-xs text-white/50 uppercase font-mono">Inversión Estimada:</span>
                  <div className="text-right">
                    <span className="text-3xl font-black text-white italic tracking-tight font-mono">
                      {formatCents(mobilePrice.totalCents)}
                    </span>
                    <span className="text-[10px] text-white/40 block font-mono">
                      {filterMetrics.surchargeAmount > 0 ? `(Inc. +${formatCents(mobilePrice.filtersCents)} filtros)` : 'IVA excluido'}
                    </span>
                  </div>
                </div>

                {/* 🧾 Desglose en céntimos enteros: Figura Artística · Logística · Reserva 50% */}
                <div className="p-3.5 rounded-2xl border border-[#ecb613]/25 bg-[#ecb613]/[0.06] space-y-1.5 font-mono text-[11px]">
                  <div className="flex justify-between text-white/70">
                    <span>Figura Artística</span>
                    <span className="text-white font-bold">{formatCents(mobilePrice.conceptCents)}</span>
                  </div>
                  {mobilePrice.filtersCents > 0 && (
                    <div className="flex justify-between text-white/70">
                      <span>Recinto & Protocolo</span>
                      <span className="text-white font-bold">{formatCents(mobilePrice.filtersCents)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-white/70">
                    <span>Logística</span>
                    <span className="text-white font-bold">{formatCents(mobilePrice.logisticsCents)}</span>
                  </div>
                  {isEdwinBooking ? (
                    <>
                      <div className="flex justify-between items-baseline pt-1.5 border-t border-white/10">
                        <span className="text-[#ecb613] font-bold">Reserva 50% (Edwin Agudelo)</span>
                        <span className="text-[#ecb613] font-black">{formatCents(mobilePrice.reserveCents)}</span>
                      </div>
                      <div className="flex justify-between text-white/50">
                        <span>Saldo a 72h del evento</span>
                        <span>{formatCents(mobilePrice.balanceCents)}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between items-baseline pt-1.5 border-t border-white/10">
                      <span className="text-[#ecb613] font-bold">Fianza de bloqueo (precio garantizado)</span>
                      <span className="text-[#ecb613] font-black">{formatCents(mobilePrice.depositCents)}</span>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 bg-black/40 p-3.5 rounded-2xl border border-white/5 text-xs font-mono">
                  <div className="flex justify-between text-white/60">
                    <span>Ocasión:</span>
                    <span className="text-[#ecb613] font-bold truncate max-w-[170px]">{selectedOccasion}</span>
                  </div>
                  <div className="flex justify-between text-white/60">
                    <span>Aforo & Ubicación:</span>
                    <span className="text-white">{pax} PAX • {selectedProvince}</span>
                  </div>
                  <div className="flex justify-between text-white/60">
                    <span>Filtros Técnicos:</span>
                    <span className="text-emerald-400 font-bold">{filterMetrics.activeCount} Especificaciones</span>
                  </div>
                  {!isEdwinBooking && (
                    <div className="flex justify-between text-white/60">
                      <span>Fianza de Bloqueo:</span>
                      <span className="text-emerald-400 font-bold">{formatCents(mobilePrice.depositCents)}</span>
                    </div>
                  )}
                </div>

                {/* Especificaciones Técnicas */}
                <div className="space-y-1 bg-white/5 p-3 rounded-xl border border-white/5">
                  <div className="text-[10px] font-mono text-white/40 uppercase font-bold mb-1">
                    Blindaje Incluido & Rider:
                  </div>
                  {combinedSpecs.slice(0, 5).map((spec, i) => (
                    <div key={i} className="flex items-start gap-2 text-white/70 text-[11px]">
                      <span className="text-[#ecb613]">&gt;</span>
                      <span>{spec}</span>
                    </div>
                  ))}
                </div>

                <PriceLockBadge
                  hash={quote.sha256Token}
                  total={mobilePrice.totalCents / 100}
                  split={liveSplit}
                />
              </div>
            ) : (
              <div className="p-6 text-center text-white/30 font-mono text-xs">
                Calculando físicas acústicas...
              </div>
            )}

            {/* Botones de Acción */}
            <div className="space-y-3 pt-2">
              <button
                onClick={handleInstantStripeDeposit}
                disabled={loading}
                className="w-full py-4 bg-[#ecb613] hover:bg-amber-300 text-black font-black uppercase text-xs tracking-widest rounded-2xl transition-all flex items-center justify-center gap-2 shadow-xl shadow-[#ecb613]/20 active:scale-95 disabled:opacity-60"
              >
                {loading ? <Loader2 size={16} className="animate-spin" /> : <CreditCard size={16} />}
                <span>
                  {isEdwinBooking
                    ? `Reservar 50% Edwin (${formatCents(chargeNowCents)})`
                    : `Bloquear Fecha con Fianza (${formatCents(chargeNowCents)})`}
                </span>
              </button>

              <div
                className="min-h-[24px]"
                role="alert"
                aria-live="polite"
              >
                {checkoutError ? (
                  <p className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-[11px] font-mono text-rose-200">
                    {checkoutError}
                  </p>
                ) : null}
              </div>

              <p className="text-[10px] font-mono text-white/40 leading-relaxed text-center">
                Exención del 50%: la fianza de {formatCents(mobilePrice.depositCents)} se descuenta íntegra del total si el evento se celebra en los 7 días siguientes.
              </p>

              <button
                onClick={() => setShowLeadForm(true)}
                className="w-full py-3.5 bg-white/5 hover:bg-white/10 text-white font-bold uppercase text-xs tracking-widest rounded-2xl transition-all flex items-center justify-center gap-2 border border-white/10"
              >
                <FileText size={16} /> Emitir Dossier Oficial PDF
              </button>
            </div>

            {/* Click-to-call & WhatsApp */}
            <div className="grid grid-cols-2 gap-3 pt-2">
              <a
                href={CENTRALITA.tel}
                className="flex items-center justify-center gap-2 bg-white/5 hover:bg-white/10 text-white py-3 rounded-2xl font-bold transition-colors uppercase text-xs tracking-wider border border-white/10"
              >
                <Phone className="w-4 h-4 text-[#ecb613]" />
                Llamar
              </a>
              <a
                href={artistTarget ? `https://wa.me/34693693048?text=${encodeURIComponent(`Hola Edwin, quiero consultar disponibilidad para mi evento (${selectedOccasion}) en ${selectedProvince} con ${filterMetrics.activeCount} especificaciones técnicas a través de Productora EAR.`)}` : generateWhatsAppLink({
                  profile: 'cotizador',
                  service: `Presupuesto Personalizado - ${selectedOccasion}`,
                  location: selectedProvince,
                  intent: `solicito viabilidad para ${selectedOccasion} con presupuesto total estimado de ${formatCents(mobilePrice.totalCents)} y ${filterMetrics.activeCount} especificaciones de recinto`,
                  slug: 'presupuesto'
                }).url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 bg-[#25D366]/10 hover:bg-[#25D366]/20 text-[#25D366] border border-[#25D366]/30 py-3 rounded-2xl font-bold transition-colors uppercase text-xs tracking-wider"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </a>
            </div>

          </div>
        </div>

      </div>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* 🌟 BLOQUE DE REFUERZO DE VALOR DESPLEGABLE S-CLASS */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <div className="pt-2">
        <button
          onClick={() => setShowGuarantees(!showGuarantees)}
          className="w-full py-4 px-6 rounded-2xl bg-[#0b0b10] border border-white/10 hover:border-[#ecb613]/40 flex items-center justify-between text-xs font-mono uppercase tracking-wider text-zinc-300 hover:text-white transition-all shadow-lg cursor-pointer group"
        >
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg bg-[#ecb613]/10 border border-[#ecb613]/30 flex items-center justify-center text-[#ecb613]">
              <Shield size={15} />
            </div>
            <span className="font-bold font-syne text-sm text-white group-hover:text-[#ecb613] transition-colors">
              Blindaje Técnico S-Class & Protocolo de Cero Fallos (sonido calibrado · RC 1M€ · OPCAT)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-zinc-500 font-bold hidden sm:inline">
              {showGuarantees ? 'Ocultar Auditoría' : 'Desplegar Auditoría'}
            </span>
            <ChevronDown size={16} className={`transition-transform duration-300 text-[#ecb613] ${showGuarantees ? 'rotate-180' : ''}`} />
          </div>
        </button>

        <AnimatePresence>
          {showGuarantees && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.3 }}
              className="space-y-6 pt-4 overflow-hidden"
            >
              {/* FASE 1: DIAGNÓSTICO DE RIESGO TÉCNICO & BLINDAJE sonido calibrado */}
              <div className="p-6 sm:p-8 rounded-[2.5rem] bg-[#09090d] border border-white/10 space-y-6">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-white/5 pb-4">
                  <div>
                    <span className="text-[9px] font-mono font-bold uppercase text-[#ecb613] tracking-widest block">
                      Garantía Técnica Inmutable
                    </span>
                    <h2 className="text-xl font-black uppercase text-white font-syne">
                      ¿Por Qué Contratar el Estándar S-Class de Productora EAR?
                    </h2>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 rounded-full">
                    Blindaje 100% Certificado
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/5 space-y-2">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                      <Volume2 size={18} />
                    </div>
                    <h3 className="text-xs font-black uppercase text-white">Acústica profesional calibrada</h3>
                    <p className="text-[11px] text-white/60 leading-relaxed">
                      Cero zonas sordas o volumen hiriente. Cobertura homogénea Bose F1 sin fatiga auditiva.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-white/5 border border-white/5 space-y-2">
                    <div className="w-9 h-9 rounded-xl bg-[#ecb613]/10 border border-[#ecb613]/30 flex items-center justify-center text-[#ecb613]">
                      <ShieldAlert size={18} />
                    </div>
                    <h3 className="text-xs font-black uppercase text-white">Normativa Local (OPCAT)</h3>
                    <p className="text-[11px] text-white/60 leading-relaxed">
                      Cero multas o precintos policiales por sobrepasar los límites de dB del ayuntamiento.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-white/5 border border-white/5 space-y-2">
                    <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400">
                      <Shield size={18} />
                    </div>
                    <h3 className="text-xs font-black uppercase text-white">Póliza RC 1.000.000 €</h3>
                    <p className="text-[11px] text-white/60 leading-relaxed">
                      Cobertura legal e indemnizatoria completa requerida por fincas y recintos protegidos.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-white/5 border border-white/5 space-y-2">
                    <div className="w-9 h-9 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
                      <Zap size={18} />
                    </div>
                    <h3 className="text-xs font-black uppercase text-white">Shure Axient Anti-Acoples</h3>
                    <p className="text-[11px] text-white/60 leading-relaxed">
                      Microfonía digital con escaneo de frecuencias. Cero pitidos ni cortes en momentos clave.
                    </p>
                  </div>
                </div>
              </div>

              {/* FASE 2: TABLA COMPARATIVA RIESGO AMATEUR VS. ESTÁNDAR S-CLASS */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                {/* LA OPCIÓN CONVENCIONAL / AMATEUR */}
                <div className="p-6 sm:p-8 rounded-[2.5rem] bg-rose-950/10 border border-rose-500/20 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
                      <XCircle size={18} />
                    </div>
                    <h3 className="text-base font-black uppercase text-rose-400 font-syne">
                      Riesgo de Contratación Amateur
                    </h3>
                  </div>
                  <ul className="space-y-2.5 text-xs text-white/70">
                    <li className="flex items-start gap-2">
                      <span className="text-rose-400 font-mono">✕</span>
                      <span>Músicos sin rider homologado ni ensayo técnico previo.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-rose-400 font-mono">✕</span>
                      <span>Riesgo de acoples y micrófonos que fallan durante los votos o discursos.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-rose-400 font-mono">✕</span>
                      <span>Volumen descontrolado que obliga a los invitados a gritar para conversar.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-rose-400 font-mono">✕</span>
                      <span>Posible corte de luz o salto de limitador acústico con sanción municipal.</span>
                    </li>
                  </ul>
                </div>

                {/* EL ESTÁNDAR EAR OS S-CLASS */}
                <div className="p-6 sm:p-8 rounded-[2.5rem] bg-emerald-950/10 border border-emerald-500/20 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                      <CheckCircle2 size={18} />
                    </div>
                    <h3 className="text-base font-black uppercase text-emerald-400 font-syne">
                      Estándar Productora EAR (S-Class)
                    </h3>
                  </div>
                  <ul className="space-y-2.5 text-xs text-white/70">
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-400 font-mono">✓</span>
                      <span>Tenor lírico de gala (Edwin Agudelo) con vestuario bordado y botonadura de plata.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-400 font-mono">✓</span>
                      <span>Sonorización calibrada a sonido calibrado con sistemas Bose F1 y DSP digital.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-400 font-mono">✓</span>
                      <span>Puntualidad garantizada con llegada T-120 min antes del inicio del evento.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-400 font-mono">✓</span>
                      <span>95% de satisfacción auditada y custodia de depósito en Stripe Live.</span>
                    </li>
                  </ul>
                </div>

              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 🚀 MODAL ULTRA-FILTROS AIRBNB STYLE */}
      <AirbnbUltraFiltersModal
        isOpen={showUltraFiltersModal}
        onClose={() => setShowUltraFiltersModal(false)}
        filters={ultraFilters}
        onChange={setUltraFilters}
      />

      {/* 🚀 FORM OVERLAY (DOSSIER & PROCESAMIENTO LEAD) */}
      <AnimatePresence>
        {showLeadForm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/90 backdrop-blur-3xl"
          >
            <motion.div
              initial={{ scale: 0.9, y: 40 }}
              animate={{ scale: 1, y: 0 }}
              className="w-full max-w-xl bg-[#0e0e0e] border border-[#ecb613]/30 rounded-[2.5rem] p-6 sm:p-10 relative overflow-y-auto max-h-[90vh] shadow-2xl space-y-5"
            >
              <button
                onClick={() => setShowLeadForm(false)}
                className="absolute top-6 right-6 text-white/40 hover:text-white font-mono text-xs uppercase p-2"
              >
                Cerrar ✕
              </button>

              <div>
                <span className="text-[9px] font-mono text-[#ecb613] uppercase tracking-widest block">
                  Propuesta Formal & Dossier RAG
                </span>
                <h3 className="text-2xl font-black uppercase italic tracking-tight text-white mt-1 font-syne">
                  Emitir Presupuesto Oficial
                </h3>
              </div>

              <form onSubmit={handleSubmitLead} className="space-y-4 text-xs">
                <div className="space-y-1.5">
                  <label className="text-[9px] font-black uppercase tracking-widest text-white/60">Organización / Nombre Completo</label>
                  <div className="relative">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 text-[#ecb613]" size={16} />
                    <input
                      required
                      type="text"
                      value={leadData.name}
                      onChange={e => setLeadData({ ...leadData, name: e.target.value })}
                      placeholder="Ej. Carmen & Alejandro / Ayuntamiento"
                      className="w-full h-12 bg-white/5 border border-white/10 rounded-xl pl-11 pr-4 text-white focus:border-[#ecb613] outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-black uppercase tracking-widest text-white/60">Email de Contacto</label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-[#ecb613]" size={16} />
                    <input
                      required
                      type="email"
                      value={leadData.email}
                      onChange={e => setLeadData({ ...leadData, email: e.target.value })}
                      placeholder="contacto@organizacion.es"
                      className="w-full h-12 bg-white/5 border border-white/10 rounded-xl pl-11 pr-4 text-white focus:border-[#ecb613] outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-black uppercase tracking-widest text-white/60">Teléfono (WhatsApp)</label>
                  <div className="relative">
                    <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-[#ecb613]" size={16} />
                    <input
                      type="tel"
                      value={leadData.phone}
                      onChange={e => setLeadData({ ...leadData, phone: e.target.value })}
                      placeholder="+34 600 000 000"
                      className="w-full h-12 bg-white/5 border border-white/10 rounded-xl pl-11 pr-4 text-white focus:border-[#ecb613] outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase tracking-widest text-white/60">Ocasión Seleccionada</label>
                    <input
                      type="text"
                      readOnly
                      value={selectedOccasion}
                      className="w-full h-12 bg-black/60 border border-white/10 rounded-xl px-3 text-[#ecb613] font-bold outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase tracking-widest text-white/60">Fecha Estimada</label>
                    <input
                      type="date"
                      value={leadData.eventDate}
                      onChange={e => setLeadData({ ...leadData, eventDate: e.target.value })}
                      className="w-full h-12 bg-white/5 border border-white/10 rounded-xl px-3 text-white focus:border-[#ecb613] outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-4 rounded-xl bg-[#ecb613] text-black font-black uppercase tracking-wider text-xs hover:bg-amber-300 transition-all flex items-center justify-center gap-2"
                >
                  {loading ? <Loader2 className="animate-spin" size={16} /> : <FileText size={16} />}
                  <span>Generar y Enviar Dossier Oficial</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 📱 MOBILE STICKY BAR — HUD DE COBRO SIEMPRE VISIBLE (< lg screens)
          · `bottom` = dock del HUD + teclado/slider activo (visualViewport).
          · Altura bloqueada por líneas fijas: CLS 0.000 al hidratar el quote.
          · Total y reserva en céntimos enteros (Math.round), nunca floats. */}
      <div
        role="region"
        aria-label="Resumen de presupuesto y bloqueo de fecha"
        style={{ bottom: `${keyboardInsetPx}px` }}
        className="lg:hidden fixed inset-x-0 z-[55] bg-[#121212]/95 backdrop-blur-xl border-t border-[#ecb613]/30 px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-10px_30px_rgba(0,0,0,0.8)]">
        <div className="flex items-baseline justify-between gap-2 font-mono">
          <div className="min-w-0">
            <span className="text-[8px] uppercase tracking-[0.25em] text-white/40 block truncate">
              {selectedOccasion}
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[20px] leading-6 font-black text-white italic">{formatCents(mobilePrice.totalCents)}</span>
              <span className="text-[9px] text-[#ecb613] whitespace-nowrap">Reserva 50% · {formatCents(mobilePrice.reserveCents)}</span>
            </div>
          </div>
          <span className="text-[9px] text-emerald-400 whitespace-nowrap shrink-0">
            Fianza {formatCents(mobilePrice.depositCents)}
          </span>
        </div>

        <div className="mt-1 flex items-center gap-2">
          <button
            onClick={() => setShowLeadForm(true)}
            aria-label="Emitir dossier oficial PDF"
            className="min-h-[44px] min-w-[44px] px-3 bg-white/10 text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-95 transition-all border border-white/10"
          >
            <FileText size={14} /> PDF
          </button>
          <button
            onClick={() => setShowUltraFiltersModal(true)}
            aria-label="Especificaciones técnicas del recinto"
            className="min-h-[44px] min-w-[44px] px-3 bg-white/10 text-[#ecb613] rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1 active:scale-95 transition-all border border-[#ecb613]/30"
          >
            <SlidersHorizontal size={14} />
          </button>
          <a
            href={mobilePrice.whatsappHref || CENTRALITA.whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Salida directa a la Centralita ${CENTRALITA.display} por WhatsApp`}
            className="min-h-[44px] min-w-[44px] px-3 bg-[#25D366]/10 text-[#25D366] border border-[#25D366]/30 rounded-xl flex items-center justify-center active:scale-95 transition-all"
          >
            <MessageCircle size={16} />
          </a>
          <button
            onClick={() => setShowCartDrawer(true)}
            data-testid="cotizador-mobile-block-date"
            disabled={loading}
            className="min-h-[44px] flex-1 bg-[#ecb613] text-black rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg shadow-[#ecb613]/25 active:scale-95 transition-all disabled:opacity-70"
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <CreditCard size={14} />}
            <span>Bloquear fecha</span>
          </button>
        </div>
      </div>
      <CartDrawer
        isOpen={showCartDrawer}
        onClose={() => setShowCartDrawer(false)}
        baseCents={stressServiceCount > 0 ? 0 : mobilePrice.totalCents}
        serviceName={
          stressServiceCount > 0
            ? `Cesta Modular (${stressServiceCount} servicios × 1,00 €)`
            : Object.values(SERVICES_CATALOG)
              .flat()
              .find((s) => selectedServices.includes(s.id))?.name || 'Servicio Musical S-Class'
        }
        formatId={selectedServices[0] || 'clasico-esencial'}
        occasion={selectedOccasion}
        province={selectedProvince}
        pax={pax}
        sha256Token={quote?.sha256Token || ''}
        isEdwinAgudelo={isEdwinBooking}
        ultraFiltersCount={filterMetrics.activeCount}
        extraItems={extraCartItems}
      />

    </div>
  );
};

export const MultiPricer = () => (
  <Suspense fallback={<div className="p-20 text-center text-white/20 font-mono text-xs">Cargando Cotizador S-Class...</div>}>
    <MultiPricerContent />
  </Suspense>
);

export default MultiPricer;
