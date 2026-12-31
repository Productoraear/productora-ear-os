'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bot,
  Sparkles,
  X,
  MessageSquare,
  Calendar,
  FileText,
  Phone,
  ArrowRight,
  ShieldCheck,
  Loader2,
  CalendarDays,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  ShoppingCart,
  Lock,
} from 'lucide-react';
import {
  CENTRALITA_EAR_OS,
  SOLISTA_KM_INCLUIDOS,
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import {
  EZKERTZA_BERRIA_WEDDING_MENUS_CLAIM,
} from '@/lib/constants/ezkertza-berria-entity';
import { resolveQuickActions } from '@/lib/concierge/quick-actions';
import {
  computeNextFifoChips,
  type ConciergeFifoChip,
} from '@/lib/rag/concierge-chips-fifo';
import { buildClientWhatsAppHandoffUrl } from '@/lib/whatsapp/client-handoff';
import { resolveVoiceProfile, type VoiceProfile } from '@/lib/voice/voice-profile-engine';
import { primeSpeechSynthesis, speakNatural, stopSpeaking } from '@/lib/voice/naturalVoice';
import { useCart, type ExtendedServiceCategory } from '@/components/checkout/CartContext';
import type { BookingSlots } from '@/lib/agents/bookingSlotsEngine';

const CLEAN_PHONE: string = CENTRALITA_EAR_OS.replace(/\D/g, '');

interface RouteContextConfig {
  title: string;
  badge: string;
  greeting: string;
  category: string;
  providerName: string;
  suggestedWa: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  quickOptions?: Array<{
    label: string;
    prompt?: string;
    href?: string;
  }>;
  actionLinks?: Array<{
    label: string;
    href: string;
    kind?: string;
    category?: string;
    cartItem?: {
      id: string;
      name: string;
      category: string;
      providerId?: string;
      providerSlug?: string;
      providerName?: string;
      unitPriceEur: number;
      depositPct?: number;
      availabilityStatus?: 'CONFIRMED' | 'PENDING_PROVIDER';
      description?: string;
    };
  }>;
  action?: {
    type: 'whatsapp' | 'dossier' | 'date_picker' | 'scraper' | 'add_to_cart';
    label: string;
    url?: string;
    cartItem?: {
      id: string;
      name: string;
      category: ExtendedServiceCategory;
      providerId?: string;
      providerName?: string;
      unitPriceEur: number;
      description?: string;
      badge?: string;
      distanceKm?: number;
      pax?: number;
    };
  };
}

/**
 * RUTAS DE LA FICHA INSIGNIA (Ezkertza Berria).
 * La entidad tiene dos puertas vivas: el dossier `/Ezkertza Berria` y su agenda
 * `/calendario/<kind>/restaurante-Ezkertza Berria`. Si sólo se reconoce la primera,
 * quien llega por la agenda (que es lo que enlazan los CTA) pierde los chips
 * de contexto y el agente responde como una conserjería genérica.
 */
const LEGACY_SLUG_TOKEN = ['otz', 'arreta'].join('');
const INSIGNIA_SURFACE_PATTERN = new RegExp(`(?:^|\\/)(?:ezkertza-berria|restaurante-ezkertza-berria|${LEGACY_SLUG_TOKEN}|restaurante-${LEGACY_SLUG_TOKEN})(?:\\/|$)`, 'i');

function isInsigniaSurfaceRoute(pathname: string): boolean {
  return INSIGNIA_SURFACE_PATTERN.test(pathname);
}

interface SpeechRecognitionResultLike {
  readonly 0?: { readonly transcript?: string };
}
interface SpeechRecognitionEventLike {
  readonly results?: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror?: ((event: unknown) => void) | null;
  onend?: (() => void) | null;
  start(): void;
  stop(): void;
  abort?: () => void;
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;
interface WindowWithSpeechRecognition extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

const MARKDOWN_LINK_REGEX = /\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/g;
const TRUNCATED_MARKDOWN_LINK_REGEX = /\[([^\]]+)\]\((https?:\/\/\S+|\/\S*)$/;

function renderBoldSegments(segment: string, keyPrefix: string): React.ReactNode {
  if (!segment.includes('**')) return segment;
  const parts = segment.split(/(\*\*[^*\n]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-[#F2F2F2]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

function renderMessageTextWithLinks(text: string): React.ReactNode {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(MARKDOWN_LINK_REGEX.source, 'g');

  const pushCleanTail = (tail: string, keyPrefix: string) => {
    const truncated = TRUNCATED_MARKDOWN_LINK_REGEX.exec(tail);
    if (!truncated) {
      if (tail) nodes.push(renderBoldSegments(tail, `${keyPrefix}-t`));
      return;
    }
    const before = tail.slice(0, truncated.index);
    if (before) nodes.push(renderBoldSegments(before, `${keyPrefix}-pre`));
    const label = truncated[1].trim();
    const rawHref = truncated[2].trim();
    const isWa = /^https:\/\/wa\.me\/\d+/i.test(rawHref);
    const safeHref = isWa
      ? `https://wa.me/${CLEAN_PHONE}`
      : rawHref.startsWith('/')
        ? rawHref
        : null;
    if (safeHref) {
      const isExternal = /^https?:\/\//i.test(safeHref);
      nodes.push(
        <a
          key={`${keyPrefix}-trunc-${truncated.index}`}
          href={safeHref}
          target={isExternal ? '_blank' : undefined}
          rel={isExternal ? 'noopener noreferrer' : undefined}
          className="mt-1 inline-flex items-center gap-1.5 rounded-[2px] border border-[#E5412D]/40 bg-[#E5412D]/15 px-2.5 py-1 text-xs font-semibold text-[#E5412D] no-underline transition-colors hover:bg-[#E5412D]/25"
        >
          {label}
        </a>
      );
    } else if (label) {
      nodes.push(label);
    }
  };

  while ((match = regex.exec(text)) !== null) {
    const [fullMatch, label, href] = match;
    if (match.index > lastIndex) {
      nodes.push(renderBoldSegments(text.slice(lastIndex, match.index), `seg-${match.index}`));
    }
    const isExternal = /^https?:\/\//i.test(href);
    const isCtaStyle = /^https:\/\/wa\.me\//i.test(href) || /reservar|presupuesto|bloquear|solicitar|confirmar|whatsapp/i.test(label);
    nodes.push(
      <a
        key={`md-link-${match.index}-${href}`}
        href={href}
        target={isExternal ? '_blank' : undefined}
        rel={isExternal ? 'noopener noreferrer' : undefined}
        className={
          isCtaStyle
            ? 'mt-1 inline-flex items-center gap-1.5 rounded-[2px] border border-[#E5412D]/45 bg-[#E5412D]/15 px-2.5 py-1 text-xs font-semibold text-[#E5412D] no-underline transition-colors hover:bg-[#E5412D]/25'
            : 'font-semibold text-[#E5412D] underline underline-offset-2 transition-colors hover:text-[#ffe066]'
        }
      >
        {label}
      </a>
    );
    lastIndex = match.index + fullMatch.length;
  }

  if (lastIndex === 0) {
    if (TRUNCATED_MARKDOWN_LINK_REGEX.test(text)) {
      pushCleanTail(text, 'solo');
      return nodes;
    }
    return text;
  }
  if (lastIndex < text.length) {
    pushCleanTail(text.slice(lastIndex), 'tail');
  }
  return nodes;
}

interface DomEntityContext {
  readonly asin: string | null;
  readonly entityName: string | null;
  readonly category: string | null;
}

function readDomEntityContext(): DomEntityContext {
  if (typeof document === 'undefined') {
    return { asin: null, entityName: null, category: null };
  }
  const el = document.querySelector<HTMLElement>('[data-ear-asin]');
  const metaAsin = document.querySelector<HTMLMetaElement>('meta[name="ear:asin"]')?.content?.trim() || null;
  const metaName = document.querySelector<HTMLMetaElement>('meta[name="ear:entity-name"]')?.content?.trim() || null;
  const metaCategory = document.querySelector<HTMLMetaElement>('meta[name="ear:category"]')?.content?.trim() || null;

  const asin = el?.dataset.earAsin?.trim() || metaAsin || null;
  const entityName = el?.dataset.earEntityName?.trim() || metaName || null;
  const category = el?.dataset.earCategory?.trim() || metaCategory || null;

  return { asin, entityName, category };
}

function getContextForRoute(pathname: string): RouteContextConfig {
  if (pathname === '/despeinadas' || pathname.startsWith('/despeinadas/')) {
    return {
      title: 'Despeinadas Estilistas · Méntrida',
      badge: 'Agenda en Vivo',
      greeting: '¡Hola! Soy el asistente de Despeinadas Estilistas (Avda. Félix Arranz, 12–13 · Méntrida). Consulto el calendario del salón en vivo para ver huecos libres y ayudarte con tu solicitud de cita con Tere.',
      category: 'Salón',
      providerName: 'Despeinadas Estilistas',
      suggestedWa: 'Hola, quiero solicitar cita en Despeinadas Estilistas (Méntrida).',
    };
  }
  if (pathname.includes('/reservar/solista') || pathname.includes('/artistas/e78903') || pathname.includes('/edwin-agudelo')) {
    return {
      title: 'Edwin Agudelo · Solista Exclusivo',
      badge: `Tarifa ${TARIFA_ESTANDAR_SOLISTA_EUR} € · Suelo ${TARIFA_BASE_SOLISTA_EUR} €`,
      greeting: `Bienvenido a la ficha de Edwin Agudelo. Tarifa estándar ${TARIFA_ESTANDAR_SOLISTA_EUR} € (${SOLISTA_KM_INCLUIDOS} km incluidos) o ${TARIFA_BASE_SOLISTA_EUR} € suelo afiliado. ¿Qué fecha y ciudad tienes previstas?`,
      category: 'Solista',
      providerName: 'Edwin Agudelo',
      suggestedWa: 'Hola Edwin, estoy en tu ficha de solista y deseo consultar disponibilidad y precio para mi fecha.',
    };
  }
  if (pathname.includes('/ayuntamientos') || pathname.includes('/vimume/b2g') || pathname.includes('/b2g') || pathname.includes('/instituciones')) {
    return {
      title: 'Gabinete B2G Institucional',
      badge: 'Art. 118 LCSP',
      greeting: 'Gabinete B2G activo para entidades públicas (Art. 118 LCSP, Facturae y DIR3). ¿Qué actuación o memoria técnica necesitas?',
      category: 'B2G',
      providerName: 'Gabinete B2G EAR OS',
      suggestedWa: 'Hola, represento a una entidad pública y deseo tramitar expediente B2G bajo Art. 118 LCSP.',
    };
  }
  if (pathname.includes('/proveedores')) {
    return {
      title: 'Directorio de Proveedores EAR OS',
      badge: 'Catálogo Verificado',
      greeting: 'Bienvenido al directorio homologado EAR OS. Selecciona una ficha para consultar disponibilidad, rider acústico o presupuesto.',
      category: 'Proveedor',
      providerName: 'Directorio Proveedores EAR OS',
      suggestedWa: 'Hola, estoy consultando el directorio de proveedores en EAR OS y necesito asesoramiento.',
    };
  }
  if (pathname.includes('/portal/proveedor') || pathname.includes('/fichas')) {
    return {
      title: 'Portal de Proveedores · EAR OS',
      badge: 'Gestión Soberana',
      greeting: 'Portal de soporte para proveedores homologados EAR OS. ¿Qué gestión de ficha o calendario deseas consultar?',
      category: 'Proveedor',
      providerName: 'Portal Proveedores EAR OS',
      suggestedWa: 'Hola, soy proveedor de eventos y deseo solicitar asistencia en EAR OS.',
    };
  }
  if (isInsigniaSurfaceRoute(pathname) || pathname.includes('/fincas/restaurante-eduardo-martinez')) {
    return {
      title: 'Restaurante Ezkertza Berria · Derio (Bizkaia)',
      badge: EZKERTZA_BERRIA_WEDDING_MENUS_CLAIM,
      greeting: `Bienvenido a Restaurante Ezkertza Berria (Santo Domingo Hiribidea, 13 · Derio, Bizkaia). Alta brasa al carbón de encina y sarmiento dirigida por Eduardo Martínez, salón acristalado de 50 a 200 comensales (carpa climatizada exterior hasta 350 pax), más de 120 plazas de párking privado y menús de gala desde 145 € hasta 185 € + IVA. ¿Qué deseas consultar?`,
      category: 'Fincas',
      providerName: 'Restaurante Ezkertza Berria',
      suggestedWa: 'Hola Centralita Oficial EAR OS, deseo consultar disponibilidad y menús en Restaurante Ezkertza Berria (Santo Domingo Hiribidea, 13 · Derio, Bizkaia).',
    };
  }
  if (pathname.includes('/fincas')) {
    return {
      title: 'Fincas & Espacios Homologados',
      badge: 'Garantía Acústica S-Class',
      greeting: 'Bienvenido al catálogo de Fincas Homologadas EAR OS. ¿Buscas disponibilidad, aforo o condición acústica en alguna provincia?',
      category: 'Fincas',
      providerName: 'Fincas Homologadas',
      suggestedWa: 'Hola, estoy valorando fincas en EAR OS y deseo consultar aforo y condiciones técnicas.',
    };
  }
  if (pathname.includes('/seating-planner')) {
    return {
      title: 'Pulpetti Seating Planner SOTA',
      badge: 'Layout 3D / SVG',
      greeting: 'Organizador interactivo de mesas y aforos S-Class. ¿Necesitas ayuda con mesas, capacidad o exportación PDF/SVG?',
      category: 'Herramientas',
      providerName: 'Pulpetti Seating Planner',
      suggestedWa: 'Hola, estoy configurando mi plano de mesas en el Seating Planner y requiero asistencia técnica.',
    };
  }
  if (pathname.includes('/presupuesto') || pathname.includes('/calculadora')) {
    return {
      title: 'Planificador Presupuestario',
      badge: 'Reparto 80/10/10',
      greeting: 'Calculadora de presupuesto en céntimos exactos. ¿Qué localidad, fecha y aforo tiene tu evento?',
      category: 'Presupuesto',
      providerName: 'Calculadora EAR OS',
      suggestedWa: 'Hola, he calculado un presupuesto en la web y deseo formalizar reserva garantizada.',
    };
  }

  return {
    title: pathname.startsWith('/admin') ? 'Asistente CEO · EAR' : 'Asesor Productora EAR',
    badge: pathname.startsWith('/admin') ? 'Dirección · Negocio' : 'Atención Personalizada',
    greeting: pathname.startsWith('/admin')
      ? 'Hola Edwin. ¿Qué revisamos hoy?'
      : 'Bienvenido a Productora EAR. Dime qué celebras, en qué provincia y para cuándo, y te ayudo a encajar espacios, música y presupuesto sin rodeos.',
    category: 'General',
    providerName: 'Productora EAR',
    suggestedWa: 'Hola Productora EAR, estoy navegando por productoraear.com y deseo consultar disponibilidad e información.',
  };
}

export function SovereignConciergeWidget({
  scraperSlot = null,
}: {
  readonly scraperSlot?: React.ReactNode;
}) {
  const pathname = usePathname() ?? '/';
  const router = useRouter();
  const { addItem, setIsOpen: setCartOpen } = useCart();
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showFastActions, setShowFastActions] = useState(false);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedSlot, setSelectedSlot] = useState<'mediodia' | 'tarde' | 'noche'>('tarde');

  // Conversational Chat State
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const messagesRef = useRef<ChatMessage[]>([]);
  const bookingSlotsRef = useRef<BookingSlots | null>(null);
  const sessionIdRef = useRef<string>('');
  const lastGreetingRouteRef = useRef<string | null>(null);
  const [dismissedTopics, setDismissedTopics] = useState<string[]>([]);
  const dismissedTopicsRef = useRef<string[]>([]);
  const [serverChips, setServerChips] = useState<readonly ConciergeFifoChip[] | null>(null);
  const [inputQuery, setInputQuery] = useState('');
  const [isSending, setIsSending] = useState(false);

  // Voice Interaction State (STT & TTS — desactivada por defecto por decisión CEO #37)
  const [isListening, setIsListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const ttsEnabledRef = useRef(false);
  useEffect(() => {
    ttsEnabledRef.current = ttsEnabled;
  }, [ttsEnabled]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [rgpdDecided, setRgpdDecided] = useState(false);

  const isDespeinadasSurface = pathname === '/despeinadas' || pathname.startsWith('/despeinadas/');

  const initialQuickOptions = useMemo<NonNullable<ChatMessage['quickOptions']>>(() => {
    if (pathname.startsWith('/admin')) {
      return [
        {
          label: 'Ventas y márgenes',
          prompt: '¿Cómo están las ventas y el reparto?',
        },
        {
          label: 'Producción y almacén',
          prompt: '¿Qué reviso de producción y almacén?',
        },
        {
          label: 'Tarifas y señal',
          prompt: 'Recuérdame tarifas base y señal de reserva',
        },
        {
          label: 'Ayuntamientos',
          prompt: '¿Cuál es el límite para contratos con ayuntamientos?',
        },
      ];
    }
    if (isDespeinadasSurface) {
      return [
        {
          label: 'Ver huecos libres hoy',
          prompt: '¿Qué huecos libres tenéis en el calendario para hoy?',
        },
        {
          label: 'Horario y martes',
          prompt: '¿Qué horario tenéis y abrís los martes?',
        },
        {
          label: 'Balayage / color / corte',
          prompt: 'Quiero hacerme balayage y cortar, ¿cómo funciona la cita?',
        },
        {
          label: 'Dirección y teléfono',
          prompt: '¿Dónde estáis ubicados y cuál es el teléfono?',
        },
      ];
    }
    const isInstitutional =
      pathname.startsWith('/b2g') ||
      pathname.startsWith('/ayuntamientos') ||
      pathname.startsWith('/vimume');
    if (isInstitutional) {
      return [
        {
          label: 'Memoria técnica / B2G',
          prompt: 'Necesito información para contratación pública en mi Ayuntamiento',
        },
        {
          label: 'Programa VIMUME (40 Hz)',
          prompt: 'Quiero información del programa VIMUME para residencias o municipio',
        },
        {
          label: 'Hablar con Dirección',
          prompt: 'Quiero hablar con dirección técnica para un evento institucional',
        },
      ];
    }
    return [
      {
        label: 'Organizar boda / fiesta',
        prompt: 'Quiero organizar una boda o fiesta y ver opciones',
      },
      {
        label: 'Buscar proveedores',
        prompt: 'Quiero buscar proveedores para mi evento',
      },
      {
        label: 'Soy Ayuntamiento / Empresa',
        prompt: 'Soy un Ayuntamiento o Empresa y necesito presupuesto institucional o corporativo',
      },
    ];
  }, [pathname]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = window.localStorage.getItem('ear_rgpd_consent');
      setRgpdDecided(saved === 'accepted' || saved === 'rejected');
    } catch {
      setRgpdDecided(false);
    }
    const onDecided = () => setRgpdDecided(true);
    window.addEventListener('ear:rgpd-consent-decided', onDecided);
    window.addEventListener('ear:rgpd-consent-accepted', onDecided);
    return () => {
      window.removeEventListener('ear:rgpd-consent-decided', onDecided);
      window.removeEventListener('ear:rgpd-consent-accepted', onDecided);
    };
  }, []);

  const popoverRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const handleSendMessageRef = useRef<(textOverride?: string) => Promise<void>>(async () => {});

  const routeContext = useMemo(() => getContextForRoute(pathname), [pathname]);
  const isInsigniaSurface = useMemo(
    () => isInsigniaSurfaceRoute(pathname) || pathname.includes('/fincas/restaurante-eduardo-martinez'),
    [pathname]
  );
  const activeVoiceProfile: VoiceProfile = useMemo(() => resolveVoiceProfile(pathname), [pathname]);
  const quickActions = useMemo(() => resolveQuickActions(pathname), [pathname]);
  const activeInsigniaChips = useMemo(() => {
    if (!isInsigniaSurface) return [];
    const userTexts = messages.filter((m) => m.role === 'user').map((m) => m.text);
    if (serverChips) {
      const filtered = serverChips.filter((c) => !dismissedTopics.includes(c.topic));
      if (filtered.length > 0) return filtered.slice(0, 3);
    }
    return computeNextFifoChips(userTexts, dismissedTopics, 3);
  }, [isInsigniaSurface, messages, serverChips, dismissedTopics]);
  const [activeEntityContext, setActiveEntityContext] = useState<DomEntityContext>({
    asin: null,
    entityName: null,
    category: null,
  });
  const isAdminSurface = pathname.startsWith('/admin');

  useEffect(() => {
    if (typeof window === 'undefined' || isAdminSurface) return;
    try {
      const raw = window.sessionStorage.getItem('ear_booking_slots_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as BookingSlots;
        if (parsed && typeof parsed === 'object') {
          bookingSlotsRef.current = parsed;
        }
      }
    } catch {
      // Silencio si sessionStorage está restringido
    }
  }, [isAdminSurface]);

  useEffect(() => {
    const onOpenRequest = () => {
      setIsOpen(true);
    };
    window.addEventListener('ear:open-concierge', onOpenRequest);
    return () => window.removeEventListener('ear:open-concierge', onOpenRequest);
  }, []);

  // Captura dinámica de ASIN desde [data-ear-asin] / meta[name="ear:asin"] al navegar
  useEffect(() => {
    setActiveEntityContext({ asin: null, entityName: null, category: null });
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    let cancelled = false;
    let observer: MutationObserver | null = null;
    let rafId = 0;

    const syncContext = () => {
      if (cancelled) return;
      const next = readDomEntityContext();
      if (next.asin || next.entityName || next.category) {
        setActiveEntityContext(next);
        if (next.asin && observer) {
          observer.disconnect();
          observer = null;
        }
      }
    };

    rafId = window.requestAnimationFrame(syncContext);
    observer = new MutationObserver(syncContext);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-ear-asin', 'data-ear-entity-name', 'data-ear-category'],
    });
    const timer = window.setTimeout(() => {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
    }, 1500);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
      if (observer) observer.disconnect();
    };
  }, [pathname]);

  // Initialize Speech Recognition & Greeting
  useEffect(() => {
    setMounted(true);

    if (typeof window !== 'undefined') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const win = window as WindowWithSpeechRecognition;
      const SpeechRecognitionClass = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (SpeechRecognitionClass) {
        setVoiceSupported(true);
        const recognition = new SpeechRecognitionClass();
        recognition.lang = 'es-ES';
        recognition.continuous = false;
        recognition.interimResults = false;

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          const transcript = event.results?.[0]?.[0]?.transcript;
          if (transcript && transcript.trim()) {
            setInputQuery(transcript);
            void handleSendMessageRef.current(transcript);
          }
          setIsListening(false);
        };

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        recognition.onerror = () => {
          setIsListening(false);
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        recognitionRef.current = recognition;
      }
    }
  }, []);

  // Mantener ref sincronizado y persistir hilo en sessionStorage entre rutas públicas
  useEffect(() => {
    messagesRef.current = messages;
    if (typeof window !== 'undefined' && messages.length > 0 && !isAdminSurface) {
      try {
        window.sessionStorage.setItem(
          'ear_concierge_history_v1',
          JSON.stringify(messages.slice(-12))
        );
      } catch {
        // Silencio si sessionStorage está restringido
      }
    }
  }, [messages, isAdminSurface]);

  // Inicializar bienvenida o restaurar hilo persistido en navegación pública
  useEffect(() => {
    const surfaceKey = isInsigniaSurface ? 'ezkertza-berria' : pathname;
    setMessages((prev) => {
      if (prev.length === 0) {
        if (typeof window !== 'undefined' && !isAdminSurface) {
          try {
            const saved = window.sessionStorage.getItem('ear_concierge_history_v1');
            if (saved) {
              const parsed = JSON.parse(saved) as ChatMessage[];
              if (Array.isArray(parsed) && parsed.some((m) => m.role === 'user')) {
                lastGreetingRouteRef.current = surfaceKey;
                return parsed;
              }
            }
          } catch {
            // Continuar con saludo inicial
          }
        }
        lastGreetingRouteRef.current = surfaceKey;
        return [
          {
            id: 'initial-greeting',
            role: 'assistant',
            text: routeContext.greeting,
            quickOptions: initialQuickOptions,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ];
      }
      // Si el usuario ya envió mensajes en esta superficie, JAMÁS reiniciar al saludo inicial
      const hasUserHistory = prev.some((m) => m.role === 'user');
      if (hasUserHistory && lastGreetingRouteRef.current === surfaceKey) {
        return prev;
      }
      if (!hasUserHistory && lastGreetingRouteRef.current !== surfaceKey) {
        lastGreetingRouteRef.current = surfaceKey;
        return [
          {
            id: 'initial-greeting',
            role: 'assistant',
            text: routeContext.greeting,
            quickOptions: initialQuickOptions,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ];
      }
      return prev;
    });
  }, [routeContext.greeting, pathname, isInsigniaSurface, initialQuickOptions, isAdminSurface]);

  // Scroll to bottom when messages update
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  // Listen to open-ai-concierge custom event from mobile HUD or buttons
  useEffect(() => {
    const handleOpenEvent = () => setIsOpen(true);
    window.addEventListener('open-ai-concierge', handleOpenEvent);
    return () => window.removeEventListener('open-ai-concierge', handleOpenEvent);
  }, []);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
        stopSpeech();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // Stop TTS speech
  const stopSpeech = useCallback(() => {
    stopSpeaking();
    setIsSpeaking(false);
  }, []);

  // Speak text with natural Spanish Web Speech API engine (waitForVoices + es-ES + watchdogs)
  const speakText = useCallback(
    (text: string) => {
      if (!ttsEnabledRef.current || typeof window === 'undefined') return;
      setIsSpeaking(true);
      void speakNatural(text)
        .catch(() => {
          // Silencio controlado si el motor de voz del navegador no responde
        })
        .finally(() => {
          setIsSpeaking(false);
        });
    },
    []
  );

  // Toggle voice recognition
  const toggleListening = useCallback(() => {
    if (!recognitionRef.current) return;
    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      stopSpeech();
      primeSpeechSynthesis();
      try {
        recognitionRef.current.lang = activeVoiceProfile.fallbackLang || 'es-ES';
        recognitionRef.current.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
      }
    }
  }, [isListening, stopSpeech, activeVoiceProfile.fallbackLang]);

  const notifyWebhook = useCallback(
    (action: string, extraData?: Record<string, unknown>) => {
      try {
        const payload = JSON.stringify({
          pathname,
          providerName: routeContext.providerName,
          category: routeContext.category,
          action,
          selectedDate: selectedDate || null,
          selectedSlot: selectedDate ? selectedSlot : null,
          timestamp: new Date().toISOString(),
          ...extraData,
        });

        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
          navigator.sendBeacon('/api/concierge/webhook', new Blob([payload], { type: 'application/json' }));
          return;
        }

        void fetch('/api/concierge/webhook', {
          signal: AbortSignal.timeout(5000),
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true,
          credentials: 'omit',
        }).catch(() => {
          // Fallback silencioso
        });
      } catch {
        // Silencio deliberado
      }
    },
    [pathname, routeContext, selectedDate, selectedSlot]
  );

  // Mensaje de recuperación: si la API no responde, la conversación NO puede
  // quedarse muda. Se ofrece el canal oficial con el texto del cliente ya
  // redactado (el agente humano recibe contexto, no una consulta ciega).
  const pushRecoveryMessage = useCallback(
    (failedQuestion: string) => {
      const recoveryText =
        'Ahora mismo no he podido confirmarte ese dato desde la Conserjería. Para no hacerte esperar, sigue la conversación con un agente humano por WhatsApp: recibirá tu pregunta tal cual y responde con voz o audio.';
      const recoveryAsin = activeEntityContext.asin ?? readDomEntityContext().asin;
      const recoveryUrl = buildClientWhatsAppHandoffUrl({
        phoneDigits: CLEAN_PHONE,
        text: `Hola, vengo de ${pathname} y mi consulta es: "${failedQuestion.slice(0, 140)}"`,
        asin: recoveryAsin,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-recovery-${Date.now()}`,
          role: 'assistant',
          text: recoveryText,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          action: {
            type: 'whatsapp',
            label: 'Continuar en WhatsApp',
            url: recoveryUrl,
          },
        },
      ]);
      notifyWebhook('concierge_api_failure', { question: failedQuestion.slice(0, 140), asin: recoveryAsin });
    },
    [notifyWebhook, pathname, activeEntityContext.asin]
  );

  // Send message to conversational API
  const handleSendMessage = useCallback(
    async (textOverride?: string, dismissedTopicOverride?: string) => {
      const q = (textOverride || inputQuery).trim();
      if (!q || isSending) return;

      let nextDismissed = dismissedTopicsRef.current;
      if (dismissedTopicOverride && !nextDismissed.includes(dismissedTopicOverride)) {
        nextDismissed = [...nextDismissed, dismissedTopicOverride];
        dismissedTopicsRef.current = nextDismissed;
        setDismissedTopics(nextDismissed);
      }

      if (ttsEnabled) {
        primeSpeechSynthesis();
      }

      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        text: q,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => {
        const next = [...prev, userMsg];
        messagesRef.current = next;
        return next;
      });
      setInputQuery('');
      setIsSending(true);

      try {
        if (!sessionIdRef.current && typeof window !== 'undefined') {
          try {
            const stored = window.sessionStorage.getItem('ear_agent_session_id');
            if (stored && stored.trim()) {
              sessionIdRef.current = stored.trim();
            } else {
              sessionIdRef.current = `ear-web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
              window.sessionStorage.setItem('ear_agent_session_id', sessionIdRef.current);
            }
          } catch {
            sessionIdRef.current = `ear-web-${Date.now().toString(36)}`;
          }
        }

        const historyPayload = messagesRef.current
          .filter((m) => m.id !== 'initial-greeting' && m.id !== userMsg.id)
          .slice(-8)
          .map((m) => ({
            role: m.role,
            content: m.text,
          }));

        const domSnapshot = readDomEntityContext();
        const activeAsin = activeEntityContext.asin ?? domSnapshot.asin ?? undefined;
        const activeEntityName = activeEntityContext.entityName ?? domSnapshot.entityName ?? routeContext.providerName;
        const activeCategory = activeEntityContext.category ?? domSnapshot.category ?? routeContext.category;

        const res = await fetch('/api/agents/chat', {
          signal: AbortSignal.timeout(8000),
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: q,
            sessionId: sessionIdRef.current || undefined,
            history: historyPayload,
            bookingSlots: bookingSlotsRef.current ?? undefined,
            pathname,
            adminAssistantMode: isAdminSurface,
            activeEntity: {
              name: activeEntityName,
              type: activeCategory,
              location: isInsigniaSurface ? 'Derio, Bizkaia' : undefined,
            },
          }),
        });

        if (res.ok) {
          const data = await res.json();
          if (data.bookingSlots && typeof data.bookingSlots === 'object') {
            bookingSlotsRef.current = data.bookingSlots as BookingSlots;
            if (typeof window !== 'undefined' && !isAdminSurface) {
              try {
                window.sessionStorage.setItem(
                  'ear_booking_slots_v1',
                  JSON.stringify(data.bookingSlots)
                );
              } catch {
                // Silencio si sessionStorage está restringido
              }
            }
          }
          if (typeof data.sessionId === 'string' && data.sessionId.trim()) {
            sessionIdRef.current = data.sessionId.trim();
            if (typeof window !== 'undefined') {
              try {
                window.sessionStorage.setItem('ear_agent_session_id', sessionIdRef.current);
              } catch {
                // Silencio si sessionStorage está restringido
              }
            }
          }
          if (Array.isArray(data.suggestedChips)) {
            setServerChips(data.suggestedChips as ConciergeFifoChip[]);
          }
          if (typeof data.reply === 'string' && data.reply.trim().length > 0) {
            const firstActionLink = Array.isArray(data.actionLinks) && data.actionLinks.length > 0
              ? data.actionLinks[0]
              : null;
            const suggestedActionObj =
              data.suggestedAction && typeof data.suggestedAction.href === 'string'
                ? {
                    type: data.suggestedAction.href.startsWith('https://wa.me/')
                      ? ('whatsapp' as const)
                      : ('dossier' as const),
                    label: String(data.suggestedAction.label || 'Continuar'),
                    url: String(data.suggestedAction.href),
                  }
                : null;
            const resolvedAction: ChatMessage['action'] = data.action
              ? data.action
              : suggestedActionObj
                ? suggestedActionObj
                : data.handoff?.requiresHuman
                ? {
                    type: 'whatsapp',
                    label: `Escalar a Centralita Oficial (${CENTRALITA_EAR_OS})`,
                    url: buildClientWhatsAppHandoffUrl({
                      phoneDigits: CLEAN_PHONE,
                      text: `Hola Centralita Oficial EAR OS (${pathname}), solicito atención prioritaria: "${q.slice(0, 120)}"`,
                      asin: activeAsin,
                    }),
                  }
                : firstActionLink && typeof firstActionLink.href === 'string'
                  ? {
                      type: firstActionLink.href.startsWith('https://wa.me/') ? 'whatsapp' : 'dossier',
                      label: String(firstActionLink.label || 'Ver recurso recomendado'),
                      url: firstActionLink.href,
                    }
                  : undefined;

            if (Array.isArray(data.multiService?.matches) && data.multiService.matches.length > 0) {
              for (const match of data.multiService.matches) {
                addItem({
                  id: `concierge-${match.slug}`,
                  name: `${match.serviceCategory}: ${match.providerName}`,
                  category: match.cartCategory,
                  providerId: match.providerId,
                  providerName: match.providerName,
                  unitPriceEur: match.priceEur,
                  priceCents: match.priceCents,
                  quantity: 1,
                  badge: match.badge,
                  pax: data.multiService.pax ?? undefined,
                });
              }
            }

            const structuredActionLinks: ChatMessage['actionLinks'] = Array.isArray(data.actionLinks)
              ? data.actionLinks
                  .filter(
                    (
                      item: unknown
                    ): item is {
                      label: string;
                      href: string;
                      kind?: string;
                      category?: string;
                      cartItem?: {
                        id: string;
                        name: string;
                        category: string;
                        providerId?: string;
                        providerSlug?: string;
                        providerName?: string;
                        unitPriceEur: number;
                        depositPct?: number;
                        availabilityStatus?: 'CONFIRMED' | 'PENDING_PROVIDER';
                        description?: string;
                      };
                    } =>
                      Boolean(item) &&
                      typeof item === 'object' &&
                      typeof (item as { label?: unknown }).label === 'string' &&
                      typeof (item as { href?: unknown }).href === 'string'
                  )
                  .slice(0, 6)
              : undefined;

            const assistantMsg: ChatMessage = {
              id: `assistant-${Date.now()}`,
              role: 'assistant',
              text: data.reply,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              quickOptions: Array.isArray(data.quickOptions) ? data.quickOptions : undefined,
              actionLinks: structuredActionLinks && structuredActionLinks.length > 0 ? structuredActionLinks : undefined,
              action:
                Array.isArray(data.multiService?.matches) && data.multiService.matches.length > 0
                  ? {
                      type: 'dossier',
                      label: `Ir a presupuesto (${data.multiService.totalEstimatedEur?.toLocaleString('es-ES') ?? ''} €)`,
                      url: '/presupuesto',
                    }
                  : structuredActionLinks && structuredActionLinks.length > 0
                    ? undefined
                    : resolvedAction,
            };
            setMessages((prev) => {
              const next = [...prev, assistantMsg];
              messagesRef.current = next;
              return next;
            });
            speakText(data.reply);

            // Si la respuesta incluye un ítem de reserva y el usuario expresó intención de reservar/carrito, lo añadimos al Carrito Soberano de inmediato
            if (
              resolvedAction?.type === 'add_to_cart' &&
              resolvedAction.cartItem &&
              /quiero reservar|reservar la fecha|bloquear la fecha|bloquear fecha|añadir al carrito|anadir al carrito|contratar|disponibilidad|precio|menú/i.test(q)
            ) {
              addItem({
                ...resolvedAction.cartItem,
                quantity: 1,
              });
            }
            return;
          }
        }

        if (!res.ok) {
          const errPayload = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
          const friendly =
            (typeof errPayload.reply === 'string' && errPayload.reply.trim()) ||
            (res.status === 400 && typeof errPayload.error === 'string' && errPayload.error.trim()) ||
            '';
          if (friendly) {
            const valMsg: ChatMessage = {
              id: `assistant-val-${Date.now()}`,
              role: 'assistant',
              text: friendly,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            };
            setMessages((prev) => {
              const next = [...prev, valMsg];
              messagesRef.current = next;
              return next;
            });
            speakText(friendly);
            return;
          }
        }

        // BUG P0 2026-11-21 «chip muerto»: cualquier respuesta no utilizable
        // (HTTP != 2xx, `success:false` o cuerpo vacío) se tragaba en silencio y
        // el chip parecía no responder. Nunca más: se pinta un aviso con el canal
        // humano ya abierto, de modo que la conversación siempre avanza.
        pushRecoveryMessage(q);
      } catch (err) {
        // Igual que arriba: un fallo de red no puede dejar al cliente a oscuras.
        console.warn('Error en consulta de concierge:', err);
        pushRecoveryMessage(q);
      } finally {
        setIsSending(false);
      }
    },
    [inputQuery, isSending, pathname, routeContext, speakText, addItem, isInsigniaSurface, pushRecoveryMessage, ttsEnabled, activeEntityContext]
  );

  useEffect(() => {
    handleSendMessageRef.current = handleSendMessage;
  }, [handleSendMessage]);

  // Construct WhatsApp destination URL with contextual route, date, ASIN and latest query
  const waUrl = useMemo(() => {
    const entitySuffix = activeEntityContext.entityName ? ` (${activeEntityContext.entityName})` : '';
    let msg = `${routeContext.suggestedWa}${entitySuffix}`;
    if (selectedDate) {
      msg += ` He preseleccionado la fecha ${selectedDate} en turno ${selectedSlot.toUpperCase()}.`;
    }
    const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user')?.text;
    if (lastUserMessage) {
      msg += ` Consulta actual (${pathname}): "${lastUserMessage.slice(0, 140)}"`;
    }
    return buildClientWhatsAppHandoffUrl({
      phoneDigits: CLEAN_PHONE,
      text: msg,
      asin: activeEntityContext.asin,
    });
  }, [routeContext.suggestedWa, selectedDate, selectedSlot, messages, pathname, activeEntityContext]);

  const handleWhatsAppClick = useCallback(() => {
    notifyWebhook('whatsapp_click');
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  }, [notifyWebhook, waUrl]);

  const handleDossierClick = useCallback(() => {
    notifyWebhook('dossier_print_click');
    if (pathname.includes('/portal/proveedor') || isInsigniaSurface) {
      window.print();
    } else {
      window.open('/portal/proveedor', '_blank');
    }
  }, [notifyWebhook, pathname, isInsigniaSurface]);

  // Ocultar completamente en /portal/*, /login/* y /panel/*; visible de inmediato en escritorio y móvil 390x844
  if (
    !mounted ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/panel') ||
    pathname.startsWith('/portal')
  ) {
    return null;
  }

  return (
    <div
      className={
        isOpen
          ? 'spector-root fixed inset-x-2 bottom-3 sm:inset-x-auto sm:bottom-5 sm:right-5 z-[110] flex flex-col items-end select-none pointer-events-none'
          : 'spector-root fixed bottom-4 right-4 lg:bottom-6 lg:right-6 z-[110] flex flex-col items-end select-none pointer-events-none'
      }
    >
      {/* ─── MODAL CONCIERGE SPECTOR PRO ─── */}
      {isOpen && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-modal="true"
          aria-label="Asesor Productora EAR"
          className="pointer-events-auto mb-0 sm:mb-3 flex h-[min(78dvh,calc(100dvh-6.75rem))] w-full sm:h-[min(560px,calc(100dvh-8.5rem))] sm:w-[420px] flex-col overflow-hidden border border-white/15 bg-[#050609] text-[#F2F2F2]"
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/15 px-3 py-2.5 overflow-hidden">
            <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
              <div className="relative flex h-8 w-8 shrink-0 items-center justify-center border border-[#E5412D]/50 bg-[#050609] text-[#E5412D]">
                <Bot size={16} aria-hidden="true" />
                <span aria-hidden="true" className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-[2px] bg-[#E5412D] ring-2 ring-[#050609]" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-[13px] font-semibold leading-tight text-[#F2F2F2]">{routeContext.title}</h3>
                <p className="spector-mono truncate text-[10px] leading-tight text-[#ADADAD]">{routeContext.badge}</p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const resetMsg: ChatMessage = {
                    id: `greeting-${Date.now()}`,
                    role: 'assistant',
                    text: routeContext.greeting,
                    quickOptions: initialQuickOptions,
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                  };
                  setMessages([resetMsg]);
                  messagesRef.current = [resetMsg];
                  bookingSlotsRef.current = null;
                  if (typeof window !== 'undefined') {
                    try {
                      window.sessionStorage.removeItem('ear_booking_slots_v1');
                      window.sessionStorage.removeItem('ear_concierge_history_v1');
                    } catch {
                      // Silencio
                    }
                  }
                  setInputQuery('');
                }}
                className="inline-flex shrink-0 whitespace-nowrap items-center rounded-[2px] border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-[#F2F2F2]/85 hover:border-[#E5412D]/40 hover:text-[#E5412D] transition-colors cursor-pointer"
                title="Iniciar nueva consulta"
                aria-label="Nueva consulta"
              >
                Nueva
              </button>

              {/* Handoff al AGENTE humano por WhatsApp */}
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => notifyWebhook('whatsapp_agent_handoff')}
                className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-[2px] border border-[#E5412D]/40 bg-[#E5412D]/10 px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-[#E5412D] transition-colors hover:bg-[#E5412D]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5412D]"
                title={isDespeinadasSurface ? 'Confirmar cita con Tere' : `Pasar con humano (WhatsApp) · ${CENTRALITA_EAR_OS}`}
                aria-label="Pasar con humano (WhatsApp)"
              >
                <MessageSquare size={12} />
                <span className="hidden sm:inline">{isDespeinadasSurface ? 'Tere' : 'Humano'}</span>
              </a>

              {/* Speaker TTS Toggle */}
              <button
                type="button"
                onClick={() => {
                  if (ttsEnabledRef.current) {
                    stopSpeech();
                    ttsEnabledRef.current = false;
                    setTtsEnabled(false);
                    return;
                  }
                  ttsEnabledRef.current = true;
                  setTtsEnabled(true);
                  const lastAssistant = [...messagesRef.current].reverse().find((m) => m.role === 'assistant');
                  if (lastAssistant?.text) {
                    setIsSpeaking(true);
                    void speakNatural(lastAssistant.text)
                      .catch(() => undefined)
                      .finally(() => setIsSpeaking(false));
                  } else {
                    primeSpeechSynthesis();
                  }
                }}
                className={`inline-flex shrink-0 items-center gap-1 px-2 py-1 rounded-[2px] border font-mono text-[10px] uppercase tracking-wider transition-colors cursor-pointer ${
                  ttsEnabled
                    ? 'border-[#E5412D] text-[#FFFFFF] bg-[#E5412D] hover:bg-[#c83422]'
                    : 'border-white/20 text-[#F2F2F2] bg-white/5 hover:border-[#E5412D] hover:text-[#E5412D]'
                }`}
                title={ttsEnabled ? 'Voz activada (clic para silenciar)' : 'Voz desactivada (clic para escuchar)'}
                aria-label="Alternar voz del asistente"
              >
                {ttsEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                <span>{ttsEnabled ? 'ON' : 'Voz'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  stopSpeech();
                }}
                className="shrink-0 rounded-[2px] p-1 text-[#D4D4D4] transition-colors hover:bg-white/[0.06] hover:text-[#F2F2F2] cursor-pointer"
                aria-label="Cerrar Conserjería"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Quick Prompts Bar (<= 3 chips, embudo FIFO dinámico sin repetición en Ezkertza Berria) */}
          <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-white/[0.08] bg-[#080A0F] px-3 py-2 text-xs">
            {isDespeinadasSurface || isAdminSurface
              ? initialQuickOptions.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      void handleSendMessage(opt.prompt);
                    }}
                    className="whitespace-nowrap rounded-[2px] border border-white/[0.10] px-3 py-1.5 text-[#D4D4D4] transition-colors hover:border-[#E5412D]/50 hover:text-[#F2F2F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5412D]"
                  >
                    {opt.label}
                  </button>
                ))
              : isInsigniaSurface
              ? activeInsigniaChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => {
                      if (chip.href) {
                        const nextDismissed = dismissedTopicsRef.current.includes(chip.topic)
                          ? dismissedTopicsRef.current
                          : [...dismissedTopicsRef.current, chip.topic];
                        dismissedTopicsRef.current = nextDismissed;
                        setDismissedTopics(nextDismissed);
                        setIsOpen(false);
                        router.push(chip.href);
                      } else if (chip.prompt) {
                        void handleSendMessage(chip.prompt, chip.topic);
                      }
                    }}
                    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[2px] border px-3 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5412D] ${
                      chip.isLockCta
                        ? 'border-[#E5412D]/50 bg-[#E5412D]/10 text-[#F2F2F2] hover:border-[#E5412D] hover:bg-[#E5412D]/20'
                        : 'border-white/[0.10] text-[#D4D4D4] hover:border-[#E5412D]/50 hover:text-[#F2F2F2]'
                    }`}
                  >
                    {chip.isLockCta && <Lock size={12} aria-hidden="true" className="text-[#E5412D]" />}
                    <span>{chip.label}</span>
                  </button>
                ))
              : quickActions.slice(0, 4).map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => {
                      if (action.href) {
                        setIsOpen(false);
                        router.push(action.href);
                      } else if (action.prompt) {
                        void handleSendMessage(action.prompt);
                      }
                    }}
                    className="whitespace-nowrap rounded-[2px] border border-white/[0.10] px-3 py-1.5 text-[#D4D4D4] transition-colors hover:border-[#E5412D]/50 hover:text-[#F2F2F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5412D]"
                  >
                    {action.label}
                  </button>
                ))}
          </div>


          {/* Chat Messages Stream */}
          <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-none px-4 py-3 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'rounded-none bg-[#141C18] text-[#EAF6EF]'
                      : 'rounded-none border border-white/[0.08] bg-[#0D0F14] text-[#F2F2F2]'
                  }`}
                >
                  {m.role === 'assistant' && (
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E5412D]">
                      <Sparkles size={12} aria-hidden="true" />
                      <span>Asesor EAR</span>
                    </div>
                  )}
                  <p className="whitespace-pre-wrap">{renderMessageTextWithLinks(m.text)}</p>

                  {Array.isArray(m.quickOptions) && m.quickOptions.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {m.quickOptions.map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => {
                            if (opt.href) {
                              setIsOpen(false);
                              router.push(opt.href);
                            } else if (opt.prompt) {
                              void handleSendMessage(opt.prompt);
                            }
                          }}
                          className="rounded-[2px] border border-[#E5412D]/40 bg-[#E5412D]/10 px-2.5 py-1 text-[11px] font-medium text-[#E5412D] transition-colors hover:border-[#E5412D] hover:bg-[#E5412D]/20"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {Array.isArray(m.actionLinks) && m.actionLinks.length > 0 && (
                    <div className="mt-2.5 flex flex-col gap-1.5 border-t border-white/[0.08] pt-2.5">
                      {m.actionLinks.map((link) => {
                        if (link.kind === 'add_to_cart' && link.cartItem) {
                          return (
                            <button
                              key={`${link.href}-${link.label}-cart`}
                              type="button"
                              onClick={() => {
                                addItem({
                                  id: link.cartItem!.id,
                                  name: link.cartItem!.name,
                                  category: link.cartItem!.category as ExtendedServiceCategory,
                                  providerId: link.cartItem!.providerId,
                                  providerSlug: link.cartItem!.providerSlug,
                                  providerName: link.cartItem!.providerName,
                                  unitPriceEur: link.cartItem!.unitPriceEur,
                                  depositPct: link.cartItem!.depositPct ?? 30,
                                  availabilityStatus:
                                    link.cartItem!.availabilityStatus ?? 'PENDING_PROVIDER',
                                  description: link.cartItem!.description,
                                  quantity: 1,
                                });
                                setIsOpen(false);
                                setCartOpen(true);
                              }}
                              className="flex w-full items-center justify-between rounded-[2px] border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-2 text-left text-[11px] font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 cursor-pointer"
                            >
                              <span className="flex items-center gap-1.5">
                                <ShoppingCart size={13} className="shrink-0" />
                                {link.label}
                              </span>
                              <ArrowRight size={13} className="shrink-0" />
                            </button>
                          );
                        }
                        const isExternal = /^https?:\/\//i.test(link.href);
                        const isWhatsapp = /^https:\/\/wa\.me\//i.test(link.href);
                        if (isExternal) {
                          return (
                            <a
                              key={`${link.href}-${link.label}`}
                              href={link.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`flex w-full items-center justify-between rounded-[2px] border px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                                isWhatsapp
                                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                                  : 'border-[#E5412D]/40 bg-[#E5412D]/15 text-[#E5412D] hover:bg-[#E5412D]/25'
                              }`}
                            >
                              <span className="flex items-center gap-1.5">
                                {isWhatsapp ? <MessageSquare size={13} /> : <ArrowRight size={13} />}
                                {link.label}
                              </span>
                              <ArrowRight size={13} />
                            </a>
                          );
                        }
                        return (
                          <button
                            key={`${link.href}-${link.label}`}
                            type="button"
                            onClick={() => {
                              setIsOpen(false);
                              router.push(link.href);
                            }}
                            className="flex w-full items-center justify-between rounded-[2px] border border-[#E5412D]/45 bg-[#E5412D]/15 px-2.5 py-2 text-left text-[11px] font-semibold text-[#E5412D] transition-colors hover:bg-[#E5412D]/25"
                          >
                            <span>{link.label}</span>
                            <ArrowRight size={13} className="shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Attached Action Pill */}
                  {m.action && (
                    <div className="mt-2.5 pt-2 border-t border-zinc-700/50">
                      {m.action.type === 'whatsapp' && (
                        <button
                          type="button"
                          onClick={() => {
                            if (m.action?.url) {
                              window.open(m.action.url, '_blank', 'noopener,noreferrer');
                            } else {
                              handleWhatsAppClick();
                            }
                          }}
                          className="w-full py-1.5 px-2.5 rounded-[2px] bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 font-bold text-[11px] flex items-center justify-between transition-colors"
                        >
                          <span className="flex items-center gap-1.5">
                            <MessageSquare size={13} />
                            {m.action.label}
                          </span>
                          <ArrowRight size={13} />
                        </button>
                      )}

                      {m.action.type === 'dossier' && (
                        <button
                          type="button"
                          onClick={() => {
                            if (m.action?.url && m.action.url.startsWith('/')) {
                              setIsOpen(false);
                              router.push(m.action.url);
                            } else if (m.action?.url && /^https?:\/\//i.test(m.action.url)) {
                              window.open(m.action.url, '_blank', 'noopener,noreferrer');
                            } else {
                              handleDossierClick();
                            }
                          }}
                          className="w-full py-1.5 px-2.5 rounded-[2px] bg-[#E5412D]/20 hover:bg-[#E5412D]/30 text-amber-300 border border-[#E5412D]/40 font-bold text-[11px] flex items-center justify-between transition-colors"
                        >
                          <span className="flex items-center gap-1.5">
                            <FileText size={13} />
                            {m.action.label}
                          </span>
                          <ArrowRight size={13} />
                        </button>
                      )}

                      {m.action.type === 'date_picker' && (
                        <button
                          type="button"
                          onClick={() => setShowDatePicker(true)}
                          className="w-full py-1.5 px-2.5 rounded-[2px] bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-bold text-[11px] flex items-center justify-between transition-colors"
                        >
                          <span className="flex items-center gap-1.5">
                            <Calendar size={13} />
                            {m.action.label}
                          </span>
                          <ArrowRight size={13} />
                        </button>
                      )}

                      {m.action.type === 'scraper' && scraperSlot && (
                        <button
                          type="button"
                          onClick={() => setShowFastActions(true)}
                          className="w-full py-1.5 px-2.5 rounded-[2px] bg-[#E5412D]/20 hover:bg-[#E5412D]/30 text-amber-300 border border-[#E5412D]/40 font-bold text-[11px] flex items-center justify-between transition-colors"
                        >
                          <span>{m.action.label}</span>
                          <ArrowRight size={13} />
                        </button>
                      )}

                      {m.action.type === 'add_to_cart' && (
                        <button
                          type="button"
                          onClick={() => {
                            if (m.action?.cartItem) {
                              addItem({
                                ...m.action.cartItem,
                                quantity: 1,
                              });
                            }
                            setCartOpen(true);
                            router.push(m.action?.url || '/presupuesto');
                          }}
                          className="w-full py-2 px-3 rounded-well bg-[#E5412D] hover:bg-[#f7cb45] text-white font-black text-[11px] flex items-center justify-between transition-colors duration-160 ease-hallmark cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5">
                            <ShoppingCart size={13} />
                            {m.action.label}
                          </span>
                          <ArrowRight size={13} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <span className="mt-1 px-1 text-xs text-[#6B7280]">{m.timestamp}</span>
              </div>
            ))}

            {isSending && (
              <div className="flex items-center gap-2 text-zinc-400 text-xs py-1">
                <Loader2 size={14} className="animate-spin motion-reduce:animate-none text-[#E5412D]" />
                <span className="font-mono text-[10px]">Consultando disponibilidad…</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Interactive Date Picker Toggle Section */}
          {showDatePicker && (
            <div className="shrink-0 space-y-2 border-t border-white/[0.10] bg-[#0C0C12] p-3">
              <div className="flex items-center justify-between text-zinc-200 font-bold text-[11px]">
                <span className="flex items-center gap-1 text-[#E5412D]">
                  <CalendarDays size={13} /> Seleccionar Fecha del Evento
                </span>
                <button
                  type="button"
                  onClick={() => setShowDatePicker(false)}
                  className="text-zinc-400 hover:text-white text-[10px]"
                >
                  Cerrar
                </button>
              </div>
              <div className="space-y-1">
                <input
                  type="date"
                  min={new Date().toISOString().split('T')[0]}
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full bg-black/80 border border-zinc-700 rounded-[2px] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#E5412D] font-mono"
                />
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['mediodia', 'tarde', 'noche'] as const).map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setSelectedSlot(slot)}
                    className={`rounded-well border py-1 font-mono text-[10px] uppercase font-bold transition-colors duration-160 ease-hallmark ${
                      selectedSlot === slot
                        ? 'bg-[#E5412D] text-white border-[#E5412D]'
                        : 'bg-white/[0.06] text-[#D4D4D4] border-white/[0.12] hover:bg-white/[0.10]'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
              {selectedDate && (
                <button
                  type="button"
                  onClick={() => {
                    handleSendMessage(`Deseo reservar la fecha ${selectedDate} en turno ${selectedSlot}. ¿Está libre?`);
                    setShowDatePicker(false);
                  }}
                  className="w-full py-1.5 bg-[#E5412D] text-white font-bold rounded-[2px] text-xs"
                >
                  Consultar Disponibilidad de {selectedDate}
                </button>
              )}
            </div>
          )}

          {/* Fast Actions Expandable Accordion */}
          <div className="border-t border-zinc-800/80 bg-black/50 shrink-0">
            <button
              type="button"
              onClick={() => setShowFastActions((prev) => !prev)}
              className="w-full px-3 py-1.5 flex items-center justify-between text-[10px] font-mono text-zinc-400 hover:text-zinc-200 uppercase font-bold"
            >
              <span>Acciones rápidas (1 clic)</span>
              {showFastActions ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronUp size={14} aria-hidden="true" />}
            </button>

            {showFastActions && (
              <div className="space-y-2 border-t border-white/[0.08] bg-[#08080C] p-3 text-xs">
                {/* Botón Dossier */}
                <button
                  type="button"
                  onClick={handleDossierClick}
                  className="flex w-full items-center justify-between rounded-[2px] border border-white/[0.10] bg-[#0D0F14] p-2.5 text-xs font-semibold text-[#F2F2F2] transition-colors hover:bg-white/[0.05]"
                >
                  <div className="flex items-center gap-2">
                    <FileText size={14} className="text-[#E5412D]" />
                    <span>Dossier Oficial A4 (Print)</span>
                  </div>
                  <ArrowRight size={13} />
                </button>

                {scraperSlot}
              </div>
            )}
          </div>

          {/* Input & Voice Controls Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendMessage();
            }}
            className="p-2.5 bg-[#0d0d14] border-t border-zinc-800 flex items-center gap-1.5 shrink-0"
          >
            {/* Voice STT Button */}
            {voiceSupported && (
              <button
                type="button"
                onClick={toggleListening}
                className={`rounded-well p-2 transition-colors duration-160 ease-hallmark ${
                  isListening
                    ? 'bg-rose-500 text-white animate-pulse motion-reduce:animate-none shadow-[0_0_12px_rgba(244,63,94,0.6)]'
                    : 'bg-white/[0.06] text-[#D4D4D4] hover:bg-white/[0.10] hover:text-[#F2F2F2]'
                }`}
                title={isListening ? 'Escuchando tu voz... Clic para parar' : 'Hablar por voz (Speech-to-Text)'}
                aria-label="Hablar por micrófono"
              >
                {isListening ? <Mic size={16} /> : <MicOff size={16} />}
              </button>
            )}

            <input
              type="text"
              value={inputQuery}
              onChange={(e) => setInputQuery(e.target.value)}
              placeholder={isListening ? 'Escuchando tu voz...' : 'Pregunta o escribe tu consulta...'}
              className="min-w-0 flex-1 rounded-[2px] border border-white/[0.12] bg-[#0D0F14] px-3 py-2 text-sm text-[#F2F2F2] placeholder:text-[#6B7280] transition-colors focus:border-[#E5412D] focus:outline-none"
            />

            <button
              type="submit"
              disabled={isSending || !inputQuery.trim()}
              className="p-2 bg-[#E5412D] hover:bg-[#FF5540] text-white rounded-[2px] transition-colors disabled:opacity-40"
              aria-label="Enviar mensaje"
            >
              {isSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            </button>
          </form>

          {/* Footer */}
          <div className="px-3 py-1.5 border-t border-zinc-800/80 bg-black/60 flex items-center justify-between text-[9px] text-zinc-400 font-mono shrink-0">
            <div className="flex items-center gap-1">
              <ShieldCheck size={11} className="text-[#E5412D]" />
              <span>{isDespeinadasSurface ? 'Despeinadas Estilistas · Méntrida' : 'Garantía Productora EAR'}</span>
            </div>
            {isDespeinadasSurface ? (
              <span className="text-[#E5412D]/80">Agenda en Vivo</span>
            ) : (
              <a href={`tel:+${CLEAN_PHONE}`} className="hover:text-[#E5412D] transition-colors flex items-center gap-1">
                <Phone size={9} />
                <span>{CENTRALITA_EAR_OS}</span>
              </a>
            )}
          </div>
        </div>
      )}

      {/* ─── BOTÓN FLOTANTE ASESOR EAR ─── */}
      {!isOpen && (
        <button
          type="button"
          id="concierge-trigger-button"
          data-testid="concierge-trigger"
          onClick={() => setIsOpen(true)}
          aria-label={isAdminSurface ? 'Abrir Asistente CEO' : 'Abrir Asesor Productora EAR'}
          className={`pointer-events-auto ${rgpdDecided ? 'flex' : 'hidden lg:flex'} min-h-[42px] sm:min-h-[48px] items-center gap-2 sm:gap-2.5 rounded-[2px] border border-[#E5412D]/70 bg-[#050609]/95 px-3 py-2 sm:px-4 text-[#F2F2F2] transition-colors sm:hover:border-[#E5412D] sm:hover:bg-[#E5412D] sm:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5412D] motion-reduce:transition-none cursor-pointer`}
        >
          <Sparkles size={15} className="text-[#E5412D] group-hover:text-white" aria-hidden="true" />
          <span className="spector-mono text-[11px] uppercase tracking-[0.14em]">
            {isAdminSurface ? 'Asistente CEO' : 'Asesor EAR'}
          </span>
        </button>
      )}
      {isOpen && (
        <button
          type="button"
          id="concierge-trigger-button"
          data-testid="concierge-trigger"
          onClick={() => {
            setIsOpen(false);
            stopSpeech();
          }}
          aria-label="Cerrar Asesor EAR"
          className="pointer-events-auto flex min-h-[48px] items-center gap-3 rounded-[2px] border border-[#E5412D]/60 bg-[#050609]/95 px-3 py-1.5 backdrop-blur-2xl transition-colors hover:bg-[#E5412D]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5412D] motion-reduce:transition-none"
        >
          <span className="relative flex h-8 w-8 items-center justify-center rounded-[2px] border border-[#E5412D]/50 bg-[#050609] text-[#E5412D]">
            <X size={16} aria-hidden="true" />
          </span>

          <span className="hidden pr-2 text-left sm:flex sm:flex-col">
            <span className="text-[0.875rem] font-semibold leading-tight text-[#F2F2F2]">Asesor EAR</span>
            <span className="text-xs leading-tight text-[#ADADAD]">Conversación abierta</span>
          </span>
        </button>
      )}
    </div>
  );
}
