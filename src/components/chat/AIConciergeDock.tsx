'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Sparkles,
  MessageSquare,
  X,
  Send,
  Star,
  CheckCircle2,
  ArrowRight,
  Zap,
  Loader2,
  Minimize2,
  Maximize2,
  RotateCcw,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  Music,
  LayoutList,
  CalendarClock,
  type LucideIcon,
} from 'lucide-react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import { ProviderRecord } from '@/lib/data/vampire-service';
import {
  resolveWelcomeActions,
  type ConciergeQuickAction,
  type ConciergeQuickActionIcon,
} from '@/lib/concierge/quick-actions';
import { resolveTaxonomyMatch } from '@/lib/search/taxonomy-index';
import { buildClientWhatsAppHandoffUrl } from '@/lib/whatsapp/client-handoff';

import {
  speakNatural,
  stopSpeaking,
  isSpeechSupported,
  primeSpeechSynthesis,
  listenOnce,
  isListeningSupported,
} from '@/lib/voice/naturalVoice';

interface ChatMessage {
  id: string;
  sender: 'user' | 'concierge';
  text: string;
  providers?: ProviderRecord[];
  rosterRecommendation?: {
    artist: string;
    soundSystem: string;
    startingPrice: number;
    split: string;
    holdDeposit: number;
    claimText: string;
  };
  /** Consultas sugeridas devueltas por el motor (texto libre, se envían tal cual). */
  suggestedChips?: string[];
  /** Acciones rápidas contextuales: navegan a una URL real o inyectan una consulta. */
  quickActions?: ConciergeQuickAction[];
  /**
   * Enlaces de cierre calculados por el MOTOR (catálogo del género resuelto +
   * presupuesto). Nunca los inventa el modelo (BLOQUE 4).
   */
  actionLinks?: ConciergeActionLink[];
  whatsappHref?: string;
  timestamp: string;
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
  return {
    asin: el?.dataset.earAsin?.trim() || metaAsin || null,
    entityName: el?.dataset.earEntityName?.trim() || metaName || null,
    category: el?.dataset.earCategory?.trim() || metaCategory || null,
  };
}

interface ProviderWithPrice extends ProviderRecord {
  price?: number;
}

const STORAGE_KEY = 'ear_concierge_history';
const MAX_HISTORY = 15;

/** Icono por familia de acción (lucide-react, sin emojis — INV-21). */
const QUICK_ACTION_ICONS: Readonly<Record<ConciergeQuickActionIcon, LucideIcon>> = {
  music: Music,
  mic: Mic,
  layout: LayoutList,
  calendar: CalendarClock,
};

function formatTimestamp(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * Turnos que viajan al servidor para mantener el hilo conductor.
 * `providers`/`rosterRecommendation`/`suggestedChips` son estado de UI: al
 * backend sólo van el rol y el texto (cero payload bloat, INV-20).
 */
interface OutboundTurn {
  role: 'user' | 'assistant';
  content: string;
}

/**
 * MEMORIA ÍNTEGRA DE SESIÓN (BLOQUE 4).
 *
 * El array de mensajes previos viaja COMPLETO en cada petición (hasta el techo
 * `MAX_HISTORY` que también aplica el servidor): se eliminan únicamente los
 * turnos vacíos y se acota cada turno a 2.000 caracteres. Antes se recortaba un
 * turno de más (`MAX_HISTORY - 1`) y el último intercambio se perdía del hilo.
 */
function toOutboundHistory(messages: readonly ChatMessage[]): OutboundTurn[] {
  return messages
    .filter((msg) => msg.text.trim().length > 0)
    .slice(-MAX_HISTORY)
    .map((msg) => ({
      role: msg.sender === 'user' ? 'user' : 'assistant',
      content: msg.text.slice(0, 2000),
    }));
}

/** Enlace accionable calculado por el motor (nunca por el modelo). */
interface ConciergeActionLink {
  readonly label: string;
  readonly href: string;
}

/** Rutas oficiales del cierre comercial (existen en disco). */
const QUOTE_HREF = '/presupuesto';
const CATALOG_MUSIC_HREF = '/proveedores?categoria=musica';

/**
 * Calcula los enlaces de cierre del turno.
 * Prioridad: lo que devuelve el servidor; si no llega nada, la taxonomía local
 * resuelve el género y, en último término, se ofrece presupuesto + catálogo.
 */
function buildActionLinks(
  serverLinks: unknown,
  serverTaxonomy: unknown,
  query: string
): ConciergeActionLink[] {
  if (Array.isArray(serverLinks)) {
    const fromServer = serverLinks
      .filter((entry): entry is { label: string; href: string } =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as { label?: unknown }).label === 'string' &&
        typeof (entry as { href?: unknown }).href === 'string' &&
        (entry as { href: string }).href.startsWith('/')
      )
      .map((entry) => ({ label: entry.label, href: entry.href }));
    if (fromServer.length > 0) return fromServer.slice(0, 3);
  }

  if (typeof serverTaxonomy === 'object' && serverTaxonomy !== null) {
    const record = serverTaxonomy as { matched?: unknown; label?: unknown; catalogHref?: unknown };
    if (record.matched === true && typeof record.catalogHref === 'string') {
      const label = typeof record.label === 'string' && record.label.length > 0 ? record.label : 'el catálogo';
      return [
        { label: `Ver ${label} en el catálogo`, href: record.catalogHref },
        { label: 'Calcular presupuesto', href: QUOTE_HREF },
      ];
    }
  }

  // Red de seguridad local: misma taxonomía que usa el servidor.
  const local = resolveTaxonomyMatch(query);
  if (local.facet !== null) {
    return [
      { label: `Ver ${local.label} en el catálogo`, href: local.href },
      { label: 'Calcular presupuesto', href: QUOTE_HREF },
    ];
  }

  return [
    { label: 'Ver música en directo', href: CATALOG_MUSIC_HREF },
    { label: 'Calcular presupuesto', href: QUOTE_HREF },
  ];
}



export function AIConciergeDock() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [activeSpeakingId, setActiveSpeakingId] = useState<string | null>(null);
  const stopMicRef = useRef<(() => void) | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  /**
   * Ancla de página en estado, refrescada en cliente. Se usa `usePathname()`
   * (SSR-safe) y `window.location.pathname` como refuerzo: el servidor debe
   * saber en qué página está el usuario para no venderle el roster equivocado.
   */
  const activePath = pathname || (typeof window !== 'undefined' ? window.location.pathname : '');
  const [activeEntityContext, setActiveEntityContext] = useState<DomEntityContext>({
    asin: null,
    entityName: null,
    category: null,
  });

  useEffect(() => {
    setActiveEntityContext({ asin: null, entityName: null, category: null });
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    let cancelled = false;
    let observer: MutationObserver | null = null;
    let rafId = 0;

    const sync = () => {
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

    rafId = window.requestAnimationFrame(sync);
    observer = new MutationObserver(sync);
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
  }, [activePath]);

  const buildWelcomeMessage = (entityCtx: DomEntityContext = activeEntityContext): ChatMessage => ({
    id: `welcome-${Date.now()}`,
    sender: 'concierge',
    text: entityCtx.entityName
      ? `Bienvenido a ${entityCtx.entityName}. Puedo informarte sobre disponibilidad, detalles técnicos y presupuesto.`
      : 'Buenas tardes y bienvenidos a Productora EAR. Será un placer coordinar cada detalle de vuestra celebración. ¿Qué experiencia o servicio deseáis proyectar?',
    quickActions: resolveWelcomeActions(activePath).slice(0, 3),
    whatsappHref: entityCtx.asin
      ? buildClientWhatsAppHandoffUrl({
          phoneDigits: CENTRALITA_EAR_OS,
          text: `Hola Productora EAR, consulto sobre ${entityCtx.entityName || activePath}.`,
          asin: entityCtx.asin,
        })
      : undefined,
    timestamp: formatTimestamp(),
  });


  useEffect(() => {
    return () => {
      stopSpeaking();
      if (stopMicRef.current) stopMicRef.current();
    };
  }, []);

  useEffect(() => {
    const handleOpen = () => setIsOpen(true);
    window.addEventListener('open-ai-concierge', handleOpen);
    return () => window.removeEventListener('open-ai-concierge', handleOpen);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.some((m) => m.sender === 'user')) {
          setMessages(parsed);
          return;
        }
      }
      setMessages([buildWelcomeMessage(readDomEntityContext())]);
    } catch {
      setMessages([buildWelcomeMessage(readDomEntityContext())]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-anclar bienvenida y chips (<= 3) cuando cambia la ruta o el ASIN si no hay turnos de usuario
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 0 || prev.every((m) => m.sender !== 'user')) {
        return [buildWelcomeMessage(activeEntityContext)];
      }
      return prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePath, activeEntityContext.asin, activeEntityContext.entityName]);


  useEffect(() => {
    if (messages.length > 0) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-MAX_HISTORY)));
      } catch {
        // Silently ignore storage write errors
      }
    }
  }, [messages]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const handleResetChat = () => {
    stopSpeaking();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    setMessages([buildWelcomeMessage()]);
  };


  const handleSendMessage = async (textToSend?: string) => {
    const query = (textToSend || inputMessage).trim();
    if (!query || isLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: formatTimestamp(),
    };

    // 🧵 HILO CONDUCTOR (P0): el historial previo viaja al servidor en cada turno.
    // Sin esto, el motor trataba cada mensaje como un turno aislado y el usuario
    // percibía amnesia total ("responde sin hilo conductor"). Se captura ANTES
    // de mutar el estado para no reenviar el propio turno dos veces.
    const history = toOutboundHistory(messages);

    setMessages((prev) => [...prev, userMsg]);
    setInputMessage('');
    setIsLoading(true);

    try {
      const domSnapshot = readDomEntityContext();
      const activeAsin = activeEntityContext.asin ?? domSnapshot.asin ?? undefined;
      const activeEntityName = activeEntityContext.entityName ?? domSnapshot.entityName ?? undefined;

      const response = await fetch('/api/chat/concierge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: query,
          history,
          // ── ANCLAJE DE PÁGINA (P0): sin la ruta activa, el concierge no sabe
          // que el usuario está en la ficha de un proveedor de terceros y le
          // vende el roster del solista.
          pathname: activePath,
          asin: activeAsin,
          entityName: activeEntityName,
        }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        const resolvedWhatsappHref =
          typeof data.taxonomy?.whatsappHref === 'string' && data.taxonomy.whatsappHref.startsWith('https://wa.me/')
            ? data.taxonomy.whatsappHref
            : activeAsin
              ? buildClientWhatsAppHandoffUrl({
                  phoneDigits: CENTRALITA_EAR_OS,
                  text: `Hola Productora EAR, consulto sobre ${activeEntityName || activePath}: "${query.slice(0, 100)}"`,
                  asin: activeAsin,
                })
              : undefined;
        const botMsg: ChatMessage = {
          id: `bot-${Date.now()}`,
          sender: 'concierge',
          text: data.reply,
          providers: data.providers,
          rosterRecommendation: data.rosterRecommendation,
          suggestedChips: Array.isArray(data.suggestedChips) ? data.suggestedChips.slice(0, 3) : undefined,
          // 🧭 ENRUTAMIENTO (BLOQUE 4): el motor devuelve los enlaces exactos a
          // catálogo/presupuesto; si no llegan, la taxonomía local los resuelve.
          actionLinks: buildActionLinks(data.actionLinks, data.taxonomy, query),
          quickActions: resolveWelcomeActions(activePath).slice(0, 3),
          whatsappHref: resolvedWhatsappHref,
          timestamp: formatTimestamp(),
        };
        setMessages((prev) => [...prev, botMsg]);
      } else {

        const errorMsg: ChatMessage = {
          id: `bot-err-${Date.now()}`,
          sender: 'concierge',
          text:
            data.error ||
            'Lo siento, no pude procesar tu solicitud en este momento. Inténtalo de nuevo.',
          timestamp: formatTimestamp(),
        };
        setMessages((prev) => [...prev, errorMsg]);
      }
    } catch {
      const errorMsg: ChatMessage = {
        id: `bot-err-${Date.now()}`,
        sender: 'concierge',
        text: 'Error de conexión. Verifica tu red e inténtalo nuevamente.',
        timestamp: formatTimestamp(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleSpeech = async (msgId: string, text: string) => {
    if (activeSpeakingId === msgId) {
      stopSpeaking();
      setActiveSpeakingId(null);
      return;
    }
    if (!isSpeechSupported()) {
      // §7 FRICCIÓN CERO: botón de voz sin motor = clic muerto. Fail-closed explícito.
      alert('Tu navegador no soporta la lectura en voz alta de la respuesta.');
      return;
    }
    stopSpeaking();
    // Desbloqueo del motor de voz dentro del gesto (iOS/Android silencian si llega tras un await).
    primeSpeechSynthesis();
    setActiveSpeakingId(msgId);
    try {
      await speakNatural(text);
    } finally {
      setActiveSpeakingId((current) => (current === msgId ? null : current));
    }
  };

  const handleToggleMic = () => {
    if (!isListeningSupported()) {
      alert('Tu navegador no soporta entrada de voz o requiere permisos de micrófono.');
      return;
    }
    if (isListening) {
      if (stopMicRef.current) stopMicRef.current();
      setIsListening(false);
    } else {
      setIsListening(true);
      stopMicRef.current = listenOnce(
        (transcript) => {
          setIsListening(false);
          setInputMessage(transcript);
          handleSendMessage(transcript);
        },
        () => setIsListening(false)
      );
    }
  };

  return (
    <>
      {/* Botón flotante: SOLO en escritorio (hidden lg:flex) para erradicar toques involuntarios en móvil al pellizcar o deslizar */}
      {!isOpen && (
        <div
          className="hidden lg:flex fixed bottom-6 right-6 z-50 items-center gap-3"
          role="region"
          aria-label="Acceso rápido al Concierge IA"
        >
          <div
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0c0c14]/90 border border-[#FFEEC8]/30 text-[11px] font-mono text-[#FFEEC8] shadow-2xl backdrop-blur-md animate-pulse"
            role="status"
            aria-live="polite"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" focusable="false" />
            <span>AI Concierge Territorial</span>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="w-14 h-14 rounded-full bg-gradient-to-tr from-[#FFEEC8] via-amber-400 to-amber-200 text-black font-bold flex items-center justify-center shadow-2xl shadow-[#FFEEC8]/30 hover:scale-105 transition-all group relative border-2 border-black focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080807]"
            aria-label="Abrir Asistente Conversacional del Concierge IA"
            aria-haspopup="dialog"
            aria-expanded={isOpen}
            aria-controls="ai-concierge-dialog"
          >
            <MessageSquare
              className="w-6 h-6 text-black group-hover:rotate-12 transition-transform"
              aria-hidden="true"
              focusable="false"
            />
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 border-2 border-black"
            />
            <span className="sr-only">Concierge IA disponible en línea</span>
          </button>
        </div>
      )}

      {isOpen && (
        <>
          {/* Backdrop accesible para cerrar el asistente con un solo toque en cualquier punto exterior */}
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[74] cursor-pointer"
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
          />

          <div
            id="ai-concierge-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Asistente Concierge de Productora EAR"
            aria-describedby="ai-concierge-description"
            className={`fixed z-[75] transition-all duration-300 ${
            isExpanded
              ? 'inset-4 md:inset-10'
              : 'bottom-[calc(var(--ear-dock-h)+0.5rem)] left-3 right-3 w-auto h-[640px] max-h-[72vh] lg:left-auto lg:right-4 lg:bottom-4 lg:w-[460px] lg:max-h-[88vh]'
          } rounded-[2rem] bg-[#09090f]/95 border border-[#FFEEC8]/30 shadow-2xl backdrop-blur-2xl flex flex-col overflow-hidden`}
        >
          <p id="ai-concierge-description" className="sr-only">
            Panel de conversación con el Concierge Inteligente de Productora EAR. Puedes escribir
            tu solicitud de evento y recibir recomendaciones de proveedores y artistas.
          </p>

          <div className="px-6 py-4 bg-gradient-to-r from-[#12121e] to-[#0a0a10] border-b border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-2xl bg-[#FFEEC8]/10 border border-[#FFEEC8]/30 flex items-center justify-center text-[#FFEEC8]"
                aria-hidden="true"
              >
                <Sparkles className="w-5 h-5" aria-hidden="true" focusable="false" />
              </div>
              <div>
                <h3
                  id="ai-concierge-title"
                  className="text-sm font-bold text-white font-syne flex items-center gap-1.5"
                >
                  <span>AI CONCIERGE de alta gama</span>
                  <span
                    className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono"
                    role="status"
                    aria-label="Estado: en línea"
                  >
                    LIVE
                  </span>
                </h3>
                <p className="text-[10px] font-mono text-zinc-400">
                  Oráculo Territorial · 11.690 Fincas &amp; Roster
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1" role="group" aria-label="Controles del panel">
              <button
                type="button"
                onClick={handleResetChat}
                aria-label="Reiniciar conversación y limpiar historial"
                className="p-2 rounded-xl text-zinc-400 hover:text-[#FFEEC8] hover:bg-white/5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8]"
                title="Reiniciar conversación"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" focusable="false" />
              </button>
              <button
                type="button"
                onClick={() => setIsExpanded(!isExpanded)}
                aria-label={
                  isExpanded ? 'Minimizar panel del concierge' : 'Expandir panel del concierge'
                }
                aria-pressed={isExpanded}
                className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 transition-colors hidden sm:block focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8]"
                title={isExpanded ? 'Minimizar' : 'Expandir'}
              >
                {isExpanded ? (
                  <Minimize2 className="w-4 h-4" aria-hidden="true" focusable="false" />
                ) : (
                  <Maximize2 className="w-4 h-4" aria-hidden="true" focusable="false" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Cerrar panel del concierge"
                className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8]"
                title="Cerrar"
              >
                <X className="w-5 h-5" aria-hidden="true" focusable="false" />
              </button>
            </div>
          </div>

          <div
            role="log"
            aria-live="polite"
            aria-relevant="additions text"
            aria-label="Historial de mensajes del concierge"
            className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 font-sans text-xs"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.sender === 'user' ? 'items-end' : 'items-start'
                } space-y-2`}
                role="article"
                aria-label={
                  msg.sender === 'user'
                    ? `Mensaje del usuario a las ${msg.timestamp}`
                    : `Mensaje del concierge a las ${msg.timestamp}`
                }
              >
                <div
                  className={`max-w-[88%] p-4 rounded-2xl ${
                    msg.sender === 'user'
                      ? 'bg-[#FFEEC8] text-black font-semibold rounded-tr-none'
                      : 'bg-[#12121c] text-zinc-200 border border-white/10 rounded-tl-none space-y-2'
                  }`}
                >
                  <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>

                  {msg.providers && msg.providers.length > 0 && (
                    <div
                      className="grid grid-cols-1 gap-2 pt-2"
                      role="list"
                      aria-label="Proveedores recomendados"
                    >
                      {msg.providers.map((prov) => {
                        const price = (prov as ProviderWithPrice).price ?? 650;
                        return (
                          <div
                            key={prov.id}
                            role="listitem"
                            className="p-3.5 rounded-xl bg-[#09090d] border border-white/10 hover:border-[#FFEEC8]/50 transition-all flex flex-col justify-between space-y-2.5"
                          >
                            <div className="flex justify-between items-start">
                              <div>
                                <span className="text-[9px] font-mono text-[#FFEEC8] uppercase tracking-wider block">
                                  {prov.category} · {prov.province}
                                </span>
                                <h4 className="text-xs font-bold text-white leading-tight">
                                  {prov.name}
                                </h4>
                              </div>
                              <div
                                className="flex items-center gap-1 text-[#FFEEC8] text-[10px] font-mono"
                                aria-label={`Valoración ${prov.rating ?? 4.9} sobre 5`}
                              >
                                <Star
                                  className="w-2.5 h-2.5 fill-current"
                                  aria-hidden="true"
                                  focusable="false"
                                />
                                <span aria-hidden="true">{prov.rating ?? 4.9}</span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between pt-2 border-t border-white/5 text-[10px] font-mono">
                              {prov.telephone ? (
                                <span
                                  className="text-emerald-400 flex items-center gap-1"
                                  aria-label="Teléfono verificado"
                                >
                                  <CheckCircle2
                                    className="w-3 h-3"
                                    aria-hidden="true"
                                    focusable="false"
                                  />{' '}
                                  Tel. Verificado
                                </span>
                              ) : (
                                <span className="text-zinc-500">Hold &amp; Ping Activo</span>
                              )}

                              <Link
                                href={`/checkout/presupuesto?proveedor=${encodeURIComponent(
                                  prov.name
                                )}&base=${price}`}
                                className="py-1 px-2.5 rounded-md bg-[#FFEEC8] text-black font-bold uppercase tracking-wider flex items-center gap-1 hover:bg-amber-400 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                                aria-label={`Bloquear reserva de ${prov.name} por 100 euros`}
                              >
                                <span>Bloquear 100 €</span>
                                <ArrowRight
                                  className="w-2.5 h-2.5"
                                  aria-hidden="true"
                                  focusable="false"
                                />
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {msg.rosterRecommendation && (
                    <div
                      className="p-3 rounded-xl bg-gradient-to-br from-[#1a1505] to-[#0d0b03] border border-[#FFEEC8]/40 space-y-1.5 mt-2"
                      role="region"
                      aria-label="Recomendación de venta cruzada oficial"
                    >
                      <span className="text-[9px] font-mono text-[#FFEEC8] font-bold uppercase tracking-wider flex items-center gap-1">
                        <Zap
                          className="w-3 h-3 text-[#FFEEC8]"
                          aria-hidden="true"
                          focusable="false"
                        />{' '}
                        Venta Cruzada Oficial
                      </span>
                      <p className="text-[11px] font-bold text-white">
                        {msg.rosterRecommendation.artist}
                      </p>
                      <p className="text-[10px] text-zinc-400 leading-snug">
                        {msg.rosterRecommendation.soundSystem} (Desde{' '}
                        {msg.rosterRecommendation.startingPrice} €).
                      </p>
                      <Link
                        href="/artistas/edwin-agudelo"
                        className="inline-flex items-center gap-1 text-[10px] font-mono text-[#FFEEC8] hover:underline pt-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8] rounded"
                        aria-label={`Ver dossier y repertorio lírico de ${msg.rosterRecommendation.artist}`}
                      >
                        Ver Dossier y Repertorio Lírico{' '}
                        <ArrowRight
                          className="w-2.5 h-2.5"
                          aria-hidden="true"
                          focusable="false"
                        />
                      </Link>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    {msg.sender === 'concierge' && (
                      <button
                        type="button"
                        onClick={() => handleToggleSpeech(msg.id, msg.text)}
                        className={`inline-flex items-center gap-1.5 text-[10px] font-mono px-2.5 py-0.5 rounded-full transition-all focus:outline-none focus-visible:ring-1 focus-visible:ring-[#FFEEC8] ${
                          activeSpeakingId === msg.id
                            ? 'bg-[#FFEEC8] text-black font-bold animate-pulse'
                            : 'bg-white/5 text-zinc-400 hover:text-[#FFEEC8] hover:bg-white/10'
                        }`}
                        title={activeSpeakingId === msg.id ? 'Detener voz' : 'Escuchar respuesta en voz alta'}
                        aria-label={activeSpeakingId === msg.id ? 'Detener voz' : 'Escuchar respuesta en voz alta'}
                      >
                        {activeSpeakingId === msg.id ? (
                          <>
                            <VolumeX className="w-3 h-3 text-black" aria-hidden="true" focusable="false" />
                            <span>Detener</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3 h-3 text-[#FFEEC8]" aria-hidden="true" focusable="false" />
                            <span>Escuchar voz</span>
                          </>
                        )}
                      </button>
                    )}
                    <span
                      className={`text-[9px] font-mono block ${
                        msg.sender === 'user' ? 'text-black/60 text-right w-full' : 'text-zinc-500'
                      }`}
                      aria-hidden="true"
                    >
                      {msg.timestamp}
                    </span>
                  </div>
                </div>

                {/*
                  QUICK ACTIONS CONTEXTUALES (máximo 3, cero ruido):
                  o navegan a una ruta real en disco o inyectan una consulta
                  concreta. `next/link` para que la navegación sea cliente.
                */}
                {msg.quickActions && msg.quickActions.length > 0 && (
                  <div
                    className="flex flex-wrap gap-1.5 pt-1"
                    role="group"
                    aria-label="Acciones rápidas"
                  >
                    {msg.quickActions.map((action) => {
                      const Icon = QUICK_ACTION_ICONS[action.icon];
                      const baseClass =
                        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#12121e] hover:bg-[#1a1a2c] text-zinc-300 hover:text-white border border-white/10 hover:border-[#FFEEC8]/50 text-[10px] font-mono transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8]';
                      return action.href ? (
                        <Link
                          key={action.id}
                          href={action.href}
                          onClick={() => setIsOpen(false)}
                          className={baseClass}
                          aria-label={`Ir a ${action.label}`}
                        >
                          <Icon className="w-3 h-3 text-[#FFEEC8]" strokeWidth={1.75} aria-hidden="true" />
                          <span>{action.label}</span>
                        </Link>
                      ) : (
                        <button
                          key={action.id}
                          type="button"
                          onClick={() => handleSendMessage(action.prompt ?? action.label)}
                          disabled={isLoading}
                          className={baseClass}
                          aria-label={`Consultar: ${action.label}`}
                        >
                          <Icon className="w-3 h-3 text-[#FFEEC8]" strokeWidth={1.75} aria-hidden="true" />
                          <span>{action.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 🧭 ENLACES DE CIERRE (BLOQUE 4): catálogo del género resuelto y
                    presupuesto. Los rutas las calcula el motor, nunca el modelo. */}
                {msg.actionLinks && msg.actionLinks.length > 0 && (
                  <div
                    className="flex flex-wrap gap-1.5 pt-1"
                    role="group"
                    aria-label="Enlaces de cierre al catálogo y al presupuesto"
                  >
                    {msg.actionLinks.slice(0, 2).map((link) => (
                      <Link
                        key={`${link.href}-${link.label}`}
                        href={link.href}
                        onClick={() => setIsOpen(false)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFEEC8]/10 hover:bg-[#FFEEC8]/20 text-[#FFEEC8] border border-[#FFEEC8]/40 hover:border-[#FFEEC8] text-[10px] font-mono transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8]"
                        aria-label={`Abrir ${link.label}`}
                      >
                        <ArrowRight className="w-3 h-3 text-[#FFEEC8]" strokeWidth={1.75} aria-hidden="true" />
                        <span>{link.label}</span>
                      </Link>
                    ))}
                  </div>
                )}

                {/* Sugerencias libres del motor: máximo 2 para no saturar de texto. */}
                {msg.suggestedChips && msg.suggestedChips.length > 0 && (
                  <div
                    className="flex flex-wrap gap-1.5 pt-1"
                    role="group"
                    aria-label="Sugerencias de consulta"
                  >
                    {msg.suggestedChips.slice(0, 2).map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => handleSendMessage(chip)}
                        disabled={isLoading}
                        className="px-2.5 py-1 rounded-full bg-transparent hover:bg-white/5 text-zinc-400 hover:text-zinc-200 border border-white/10 text-[10px] font-mono transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8]"
                        aria-label={`Enviar sugerencia: ${chip}`}
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                )}

                {msg.whatsappHref && (
                  <div className="pt-1">
                    <a
                      href={msg.whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 text-[10px] font-mono transition-colors"
                    >
                      <MessageSquare className="w-3 h-3" aria-hidden="true" />
                      <span>Continuar en WhatsApp</span>
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </div>
                )}

              </div>
            ))}

            {isLoading && (
              <div
                className="flex items-center gap-2 p-3.5 rounded-2xl bg-[#12121c] border border-white/10 text-zinc-400 w-fit text-xs"
                role="status"
                aria-live="polite"
                aria-label="Consultando índice territorial y disponibilidad"
              >
                <Loader2
                  className="w-4 h-4 animate-spin text-[#FFEEC8]"
                  aria-hidden="true"
                  focusable="false"
                />
                <span>Consultando índice territorial y disponibilidad...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <div className="p-3 bg-[#0c0c14] border-t border-white/10 shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="flex items-center gap-2"
              aria-label="Formulario de envío de mensaje al concierge"
            >
              <input
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                placeholder={isListening ? 'Escuchando tu voz...' : "Escribe o pulsa el micro: 'Finca en Toledo'..."}
                aria-label="Escribe tu solicitud de evento"
                aria-required="true"
                aria-disabled={isLoading}
                className={`flex-1 px-4 py-3 rounded-xl bg-white/5 border text-xs focus:outline-none transition-colors ${
                  isListening
                    ? 'border-rose-500 text-rose-300 placeholder:text-rose-400'
                    : 'border-white/10 text-white placeholder:text-zinc-500 focus:border-[#FFEEC8] focus-visible:ring-2 focus-visible:ring-[#FFEEC8]/50'
                }`}
                disabled={isLoading}
              />
              <button
                type="button"
                onClick={handleToggleMic}
                disabled={isLoading}
                className={`p-3 rounded-xl transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8] ${
                  isListening
                    ? 'bg-rose-500 text-white animate-pulse'
                    : 'bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white border border-white/10'
                }`}
                title={isListening ? 'Detener escucha' : 'Hablar por micrófono'}
                aria-label={isListening ? 'Detener escucha de micrófono' : 'Hablar por micrófono'}
              >
                {isListening ? (
                  <MicOff className="w-4 h-4 text-white" aria-hidden="true" focusable="false" />
                ) : (
                  <Mic className="w-4 h-4" aria-hidden="true" focusable="false" />
                )}
              </button>
              <button
                type="submit"
                disabled={!inputMessage.trim() || isLoading}
                className="p-3 rounded-xl bg-[#FFEEC8] hover:bg-amber-400 text-black font-bold disabled:opacity-30 disabled:cursor-not-allowed transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                aria-label="Enviar mensaje al concierge"
              >
                <Send className="w-4 h-4" aria-hidden="true" focusable="false" />
              </button>
            </form>
            <div
              className="mt-2 flex items-center justify-between text-[9px] font-mono text-zinc-500 px-1"
              role="contentinfo"
              aria-label="Información de garantía y contacto"
            >
              <span>Garantía de Depósito Stripe 100 €</span>
              <span>
                Atención directa:{' '}
                <a
                  href={`tel:+${CENTRALITA_EAR_OS.replace(/\D/g, '')}`}
                  className="hover:text-[#FFEEC8] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFEEC8] rounded"
                  aria-label={`Llamar al teléfono oficial ${CENTRALITA_EAR_OS}`}
                >
                  {CENTRALITA_EAR_OS}
                </a>
              </span>
            </div>
          </div>
        </div>
      </>
    )}
  </>
);
}