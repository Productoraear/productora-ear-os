'use client';

/**
 * 🎙️ MASTER VOICE FORGE PANEL — TRADUCTOR DE ÓRDENES POR VOZ (0 TOKENS EN CABECERA)
 * ═══════════════════════════════════════════════════════════════════════════════
 * Devuelve al CEO su herramienta estrella: dictar (o escribir) una orden en
 * lenguaje natural y recibir un PROMPT MAESTRO listo para copiar o descargar.
 *
 * Motor real: `POST /api/admin/compile-intent`, que invoca `forgeMasterPrompt()`
 * (`src/lib/compiler/prompt-maestro-forge.ts`) con caída garantizada a
 * `DETERMINISTIC_FALLBACK`. Nunca devuelve vacío.
 *
 * Reglas de esta pantalla:
 *  - Voz: Web Speech API `es-ES` con dictado continuo (mismo motor que
 *    `VoiceProposalRecorder.tsx`, sin tocarlo ni romper `/admin/propuestas/nueva`).
 *  - Lenguaje HUMANO: cero tecnicismos en la interfaz.
 *  - Cero adornos: si no hay micrófono disponible, se dice y se escribe a mano.
 *  - `0 tokens` no es un fallo: se anuncia como «Modo Seguro 0 Tokens».
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Sparkles,
  Copy,
  Download,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Cpu,
  Cloud,
  ShieldCheck,
  Eraser,
} from 'lucide-react';

/* ──────────────────────────────────────────────────────────────────────────── */
/* 1 · Tipos del contrato del servidor                                          */
/* ──────────────────────────────────────────────────────────────────────────── */

/** Intenciones humanas del selector → ejes REALES de la Guía Maestra del Forge. */
export type MasterVoiceIntentId =
  | 'MEJORAR_WEB'
  | 'CONTRATO_PLIEGO'
  | 'INCIDENCIA'
  | 'ESTRATEGIA_COMERCIAL';

interface VoiceIntentOption {
  readonly id: MasterVoiceIntentId;
  readonly label: string;
  readonly hint: string;
  /** Eje cerrado de `master-guide.ts` que viaja al servidor. */
  readonly objective: 'VENTAS' | 'FINCAS' | 'B2G' | 'ARQUITECTURA';
  /** Táctica cerrada de `master-guide.ts`. */
  readonly tactic: 'SOBREDEMANDA' | 'VENTA_ELEGANTE' | 'MIDAS_SPLIT' | 'CAMALEON_GEO';
  /** Modo del compilador (`/api/admin/compile-intent`). */
  readonly mode: 'QUIRURGICO' | 'OMEGA_FULLSTACK';
}

export const MASTER_VOICE_INTENTS: readonly VoiceIntentOption[] = [
  {
    id: 'MEJORAR_WEB',
    label: 'Mejorar web / ventas',
    hint: 'Cambios en páginas, textos y embudos que traen clientes.',
    objective: 'VENTAS',
    tactic: 'VENTA_ELEGANTE',
    mode: 'OMEGA_FULLSTACK',
  },
  {
    id: 'CONTRATO_PLIEGO',
    label: 'Preparar contrato / pliego',
    hint: 'Documentos de boda, finca o concurso público municipal.',
    objective: 'B2G',
    tactic: 'MIDAS_SPLIT',
    mode: 'OMEGA_FULLSTACK',
  },
  {
    id: 'INCIDENCIA',
    label: 'Resolver incidencia',
    hint: 'Algo se ha roto o no cuadra: arreglo puntual y verificado.',
    objective: 'ARQUITECTURA',
    tactic: 'CAMALEON_GEO',
    mode: 'QUIRURGICO',
  },
  {
    id: 'ESTRATEGIA_COMERCIAL',
    label: 'Estrategia comercial',
    hint: 'Precios, márgenes, campañas y decisiones de negocio.',
    objective: 'FINCAS',
    tactic: 'SOBREDEMANDA',
    mode: 'OMEGA_FULLSTACK',
  },
] as const;

/** Motores declarados por el Forge → etiqueta humana (sin jerga técnica). */
const ENGINE_LABEL: Record<string, string> = {
  GEMINI_CLOUD: 'Nube',
  DEEPSEEK_CLOUD: 'Nube',
  OLLAMA_GPU: 'Motor Local',
  DETERMINISTIC_FALLBACK: 'Modo Seguro 0 Tokens',
  DISABLED: 'Sin motor (respuesta directa)',
};

type EngineTone = 'local' | 'cloud' | 'safe';

function engineView(engine: string | null): { label: string; tone: EngineTone } {
  const key = engine ?? '';
  const label = ENGINE_LABEL[key] ?? (key ? key : 'Sistema');
  if (key === 'OLLAMA_GPU') return { label, tone: 'local' };
  if (key === 'GEMINI_CLOUD' || key === 'DEEPSEEK_CLOUD') return { label, tone: 'cloud' };
  return { label, tone: 'safe' };
}

const TONE_CLASS: Record<EngineTone, string> = {
  local: 'border-cyan-400/40 bg-cyan-400/10 text-cyan-300',
  cloud: 'border-violet-400/40 bg-violet-400/10 text-violet-300',
  safe: 'border-[#ecb613]/40 bg-[#ecb613]/10 text-[#ecb613]',
};

const TONE_ICON: Record<EngineTone, typeof Cpu> = {
  local: Cpu,
  cloud: Cloud,
  safe: ShieldCheck,
};

interface ForgeResponse {
  readonly success?: boolean;
  readonly error?: string;
  readonly masterPrompt?: string | null;
  readonly forgeEngine?: string | null;
  readonly latencyMs?: number;
  readonly motor?: string;
}

/* ──────────────────────────────────────────────────────────────────────────── */
/* 2 · Tipos del navegador (Web Speech API, prefijada en Chromium)              */
/* ──────────────────────────────────────────────────────────────────────────── */

interface SpeechAlternativeLike {
  readonly transcript: string;
}

interface SpeechResultLike {
  readonly length: number;
  readonly [index: number]: SpeechAlternativeLike;
}

interface SpeechResultListLike {
  readonly length: number;
  readonly [index: number]: SpeechResultLike;
}

interface SpeechResultEventLike {
  readonly results: SpeechResultListLike;
}

interface SpeechErrorEventLike {
  readonly error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechResultEventLike) => void) | null;
  onerror: ((event: SpeechErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionCtor {
  new (): SpeechRecognitionLike;
}

interface SpeechWindow extends Window {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

/* ──────────────────────────────────────────────────────────────────────────── */
/* 3 · Auditoría rápida pre-vuelo (lenguaje claro, sin tecnicismos)             */
/* ──────────────────────────────────────────────────────────────────────────── */

const MIN_USEFUL_CHARS = 18;

interface PreflightCheck {
  readonly key: string;
  readonly ok: boolean;
  readonly text: string;
}

const PLACE_OR_DATE = /\b(\d{1,2}[/-]\d{1,2}|\d{4}|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|madrid|toledo|finca|m[eé]ntrida|ayuntamiento|boda|gala|verbenas?)\b/i;

export function runPreflight(order: string): readonly PreflightCheck[] {
  const clean = order.trim();
  const words = clean.length === 0 ? 0 : clean.split(/\s+/).length;
  const hasPlaceOrDate = PLACE_OR_DATE.test(clean);

  return [
    {
      key: 'objetivo',
      ok: words >= 5,
      text:
        words >= 5
          ? 'Hay un objetivo claro escrito.'
          : 'Falta el objetivo: di qué quieres conseguir (mínimo 5 palabras).',
    },
    {
      key: 'contexto',
      ok: hasPlaceOrDate,
      text: hasPlaceOrDate
        ? 'Se reconoce un lugar o una fecha.'
        : 'Falta el contexto: añade dónde o cuándo (finca, municipio, fecha).',
    },
    {
      key: 'detalle',
      ok: clean.length >= MIN_USEFUL_CHARS,
      text:
        clean.length >= MIN_USEFUL_CHARS
          ? 'La orden tiene detalle suficiente.'
          : 'La orden es muy corta: cuenta el porqué o el resultado esperado.',
    },
  ];
}

/* ──────────────────────────────────────────────────────────────────────────── */
/* 4 · Componente                                                               */
/* ──────────────────────────────────────────────────────────────────────────── */

export interface MasterVoiceForgePanelProps {
  /** Contexto seleccionado en otro panel (evento, cliente o proveedor). */
  readonly contextHint?: string | null;
}

export default function MasterVoiceForgePanel({ contextHint }: MasterVoiceForgePanelProps) {
  const [order, setOrder] = useState('');
  const [intentId, setIntentId] = useState<MasterVoiceIntentId>('MEJORAR_WEB');
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [masterPrompt, setMasterPrompt] = useState<string | null>(null);
  const [engine, setEngine] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const listeningRef = useRef(false);

  const intent =
    MASTER_VOICE_INTENTS.find((option) => option.id === intentId) ?? MASTER_VOICE_INTENTS[0];
  const checks = runPreflight(order);
  const ready = checks.every((check) => check.ok);

  /** Semilla desde el contexto compartido (una sola vez, sin pisar lo escrito). */
  useEffect(() => {
    const hint = typeof contextHint === 'string' ? contextHint.trim() : '';
    if (hint.length === 0) return;
    setOrder((current) => (current.trim().length > 0 ? current : `Sobre ${hint}: `));
  }, [contextHint]);

  /** Montaje del dictado continuo en español (es-ES). */
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const speechWindow = window as SpeechWindow;
    const SpeechApi = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    setIsSupported(Boolean(SpeechApi));
    if (!SpeechApi) return;

    const reco = new SpeechApi();
    reco.lang = 'es-ES';
    reco.continuous = true;
    reco.interimResults = true;

    reco.onresult = (event: SpeechResultEventLike) => {
      let heard = '';
      for (let i = 0; i < event.results.length; i += 1) {
        const alternative = event.results[i]?.[0];
        if (alternative?.transcript) heard += `${alternative.transcript} `;
      }
      const finalText = heard.trim();
      if (finalText.length > 0) setOrder(finalText);
    };

    reco.onerror = (event: SpeechErrorEventLike) => {
      // `no-speech` es silencio, no un fallo: se mantiene la escucha.
      if (event.error !== 'no-speech') {
        listeningRef.current = false;
        setIsListening(false);
      }
    };

    reco.onend = () => {
      if (!listeningRef.current) return;
      try {
        reco.start();
      } catch {
        listeningRef.current = false;
        setIsListening(false);
      }
    };

    recognitionRef.current = reco;

    return () => {
      listeningRef.current = false;
      try {
        reco.stop();
      } catch {
        /* noop */
      }
      recognitionRef.current = null;
    };
  }, []);

  const toggleListening = useCallback(() => {
    const reco = recognitionRef.current;
    if (!reco) {
      setErrorMsg('Este navegador no ofrece dictado. Escribe la orden a mano.');
      return;
    }

    if (listeningRef.current) {
      listeningRef.current = false;
      try {
        reco.stop();
      } catch {
        /* noop */
      }
      setIsListening(false);
      return;
    }

    try {
      reco.start();
      listeningRef.current = true;
      setIsListening(true);
      setErrorMsg(null);
    } catch {
      setErrorMsg('El navegador no deja usar el micrófono ahora mismo. Escribe la orden a mano.');
    }
  }, []);

  const handleForge = useCallback(async () => {
    const cleanOrder = order.trim();
    if (cleanOrder.length === 0 || loading) return;

    if (listeningRef.current) toggleListening();

    setLoading(true);
    setErrorMsg(null);
    setMasterPrompt(null);
    setEngine(null);
    setLatencyMs(null);

    try {
      const response = await fetch('/api/admin/compile-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intent: cleanOrder,
          objective: intent.objective,
          tactic: intent.tactic,
          mode: intent.mode,
          forge: true,
        }),
      });

      if (response.status === 401) {
        setErrorMsg('Tu sesión de dirección expiró. Vuelve a entrar para generar la orden.');
        return;
      }
      if (response.status === 403) {
        setErrorMsg('Esta acción necesita el perfil de Dirección (CEO).');
        return;
      }

      const body = (await response.json().catch(() => ({}))) as ForgeResponse;

      if (!response.ok) {
        setErrorMsg(body.error ?? 'No se pudo generar la orden. Inténtalo otra vez.');
        return;
      }

      const prompt = typeof body.masterPrompt === 'string' ? body.masterPrompt.trim() : '';
      if (prompt.length === 0) {
        setErrorMsg('El sistema no devolvió texto. Prueba con una orden más concreta.');
        return;
      }

      setMasterPrompt(prompt);
      setEngine(body.forgeEngine ?? null);
      setLatencyMs(typeof body.latencyMs === 'number' ? body.latencyMs : null);
    } catch {
      setErrorMsg('Sin conexión con el sistema. Revisa la red y reinténtalo.');
    } finally {
      setLoading(false);
    }
  }, [intent, loading, order, toggleListening]);

  const handleCopy = useCallback(async () => {
    if (!masterPrompt) return;
    try {
      await navigator.clipboard.writeText(masterPrompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setErrorMsg('El navegador bloqueó el portapapeles. Selecciona el texto y cópialo a mano.');
    }
  }, [masterPrompt]);

  const handleDownload = useCallback(() => {
    if (!masterPrompt) return;
    const blob = new Blob([masterPrompt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `orden-maestra-${intent.id.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, [intent.id, masterPrompt]);

  const engineInfo = engineView(engine);
  const EngineIcon = TONE_ICON[engineInfo.tone];

  return (
    <section
      id="panel-voice-forge"
      className="flex flex-col gap-4 rounded-3xl border border-white/10 bg-[#09090d]/80 p-4 sm:p-5"
      aria-labelledby="master-voice-forge-title"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="master-voice-forge-title" className="flex items-center gap-2 text-base font-bold text-white">
            <Mic className="h-4 w-4 shrink-0 text-[#ecb613]" aria-hidden="true" />
            Habla y te preparo la orden
          </h2>
          <p className="mt-1 max-w-xl text-xs text-zinc-400">
            Dicta lo que necesitas con tus palabras. Devuelvo una orden de trabajo completa, lista
            para entregar y ejecutar.
          </p>
        </div>

        {contextHint ? (
          <span className="max-w-full truncate rounded-lg border border-[#ecb613]/30 bg-[#ecb613]/10 px-2 py-1 text-[10px] text-[#ecb613]">
            Contexto: {contextHint}
          </span>
        ) : null}
      </header>

      <fieldset className="min-w-0">
        <legend className="mb-2 text-[10px] font-bold uppercase tracking-widest text-zinc-500">
          ¿Qué quieres conseguir?
        </legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {MASTER_VOICE_INTENTS.map((option) => {
            const active = option.id === intentId;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setIntentId(option.id)}
                aria-pressed={active}
                className={`flex min-h-[44px] flex-col items-start justify-center gap-0.5 rounded-xl border px-3 py-2 text-left transition-colors ${
                  active
                    ? 'border-[#ecb613]/60 bg-[#ecb613]/15 text-white'
                    : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25 hover:bg-white/[0.06]'
                }`}
              >
                <span className="text-xs font-semibold">{option.label}</span>
                <span className="text-[10px] leading-snug text-zinc-500">{option.hint}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="relative">
        <label htmlFor="master-voice-order" className="sr-only">
          Tu orden en lenguaje natural
        </label>
        <textarea
          id="master-voice-order"
          value={order}
          onChange={(event) => setOrder(event.target.value)}
          rows={5}
          placeholder="Ejemplo: en la boda de la finca de Toledo del 14 de noviembre quiero subir el precio del solista y dejar claro el depósito de 100 euros."
          className="w-full resize-y rounded-xl border border-white/10 bg-[#050508] p-3 pb-14 text-sm leading-relaxed text-zinc-100 placeholder-zinc-600 focus:border-[#ecb613]/60 focus:outline-none"
        />

        <div className="absolute inset-x-2 bottom-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isSupported === true ? (
              <button
                type="button"
                onClick={toggleListening}
                aria-pressed={isListening}
                className={`flex min-h-[40px] min-w-[44px] items-center gap-1.5 rounded-lg px-3 text-[11px] font-bold uppercase tracking-wide transition-colors ${
                  isListening ? 'bg-rose-500 text-white' : 'bg-[#ecb613] text-black hover:bg-[#d8a40f]'
                }`}
              >
                {isListening ? (
                  <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {isListening ? 'Parar dictado' : 'Dictar'}
              </button>
            ) : (
              <span className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[10px] text-zinc-500">
                {isSupported === null ? 'Comprobando micrófono…' : 'Escribe la orden (sin micrófono aquí)'}
              </span>
            )}

            {order.length > 0 ? (
              <button
                type="button"
                onClick={() => setOrder('')}
                className="flex min-h-[40px] items-center gap-1 rounded-lg px-2.5 text-[11px] text-zinc-500 hover:text-zinc-200"
              >
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                Limpiar
              </button>
            ) : null}
          </div>

          {isListening ? (
            <span className="flex items-center gap-1.5 text-[10px] font-semibold text-rose-400">
              <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" aria-hidden="true" />
              Escuchando…
            </span>
          ) : (
            <span className="text-[10px] text-zinc-600">{order.trim().length} caracteres</span>
          )}
        </div>
      </div>

      <ul className="flex flex-col gap-1" aria-live="polite">
        {checks.map((check) => (
          <li
            key={check.key}
            className={`flex items-start gap-2 text-[11px] ${check.ok ? 'text-emerald-400' : 'text-amber-400'}`}
          >
            {check.ok ? (
              <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
            )}
            <span>{check.text}</span>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={handleForge}
        disabled={!ready || loading}
        className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors ${
          ready && !loading
            ? 'bg-[#ecb613] text-black hover:bg-[#d8a40f]'
            : 'cursor-not-allowed bg-white/[0.06] text-zinc-500'
        }`}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        )}
        {loading ? 'Preparando la orden…' : 'Generar Orden Maestra'}
      </button>

      {errorMsg ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#FF2B44]/40 bg-[#FF2B44]/10 px-3 py-2 text-[11px] text-[#FF2B44]"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </p>
      ) : null}

      {masterPrompt ? (
        <div
          data-testid="voice-forge-result"
          className="flex flex-col gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              data-testid="voice-forge-engine"
              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${TONE_CLASS[engineInfo.tone]}`}
            >
              <EngineIcon className="h-3 w-3" aria-hidden="true" />
              {engineInfo.label}
            </span>

            {latencyMs !== null ? (
              <span className="text-[10px] text-zinc-500">
                Preparada en {(latencyMs / 1000).toFixed(1)} s
              </span>
            ) : null}
          </div>

          <pre
            id="master-prompt-output"
            className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-white/10 bg-[#050508] p-3 text-[11px] leading-relaxed text-zinc-200"
          >
            {masterPrompt}
          </pre>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={handleCopy}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-white/10 text-xs font-bold text-white hover:bg-white/20"
            >
              {copied ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              {copied ? 'Copiado' : 'Copiar en 1 clic'}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] text-xs font-bold text-zinc-200 hover:bg-white/10"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Descargar
            </button>
          </div>

          {engineInfo.tone === 'safe' ? (
            <p className="text-[10px] text-zinc-500">
              El motor local y la nube no respondían: la orden se ha compuesto con la plantilla
              oficial de la casa. Es válida y no ha consumido ningún crédito.
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
