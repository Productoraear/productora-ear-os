'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Sparkles, X, ChevronRight, Zap, Bot, Loader2, Send } from 'lucide-react';
import { usePathname } from 'next/navigation';

const IDLE_TIMEOUT_MS = 12000;

interface TrojanTelemetrySummary {
  enterpriseFieldsActive?: number;
  enterpriseFieldsTarget?: number;
  clientFieldsActive?: number;
  clientFieldsTarget?: number;
  overallProgressPct?: number;
  commitSha?: string;
}

interface RagPreviewHit {
  id: string;
  title: string;
  snippet: string;
}

export default function GlobalAdminCopilot(): React.JSX.Element {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [contextMessage, setContextMessage] = useState<string>(
    'Analizando contexto operativo del sistema...',
  );
  const [quickOptions, setQuickOptions] = useState<string[]>([]);
  const [telemetry, setTelemetry] = useState<TrojanTelemetrySummary | null>(null);
  const [customQuery, setCustomQuery] = useState<string>('');
  const [busyAction, setBusyAction] = useState<boolean>(false);
  const [actionResult, setActionResult] = useState<string | null>(null);

  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const toggleButtonRef = useRef<HTMLButtonElement | null>(null);

  const evaluateContext = useCallback((path: string): void => {
    if (path.includes('/admin/sourcing')) {
      setContextMessage(
        'Módulo Sourcing activo. Supervisión de tesorería y red de proveedores homologados.',
      );
      setQuickOptions([
        'Rider estándar para evento de 120 invitados',
        'Presupuesto multi-servicio con fianza protegida',
        'Verificar checklist de producción en finca',
      ]);
    } else if (path.includes('/admin/directorio')) {
      setContextMessage('Cabina de Directorio Homologado Productora EAR activa.');
      setQuickOptions([
        'Auditar seguros de responsabilidad civil próximos a caducar',
        'Importar y normalizar nuevos registros de catálogo',
        'Checklist documental para onboarding de fincas',
      ]);
    } else if (path.includes('/admin/artistas')) {
      setContextMessage('Consola de Control Multimedia de Artistas activa.');
      setQuickOptions([
        'Requisitos de ficha artística y caché mínimo oficial',
        'Protocolo acústico preventivo en recintos',
        'Calendario y bloqueo de fechas por depósito',
      ]);
    } else {
      setContextMessage('Centro de mando Productora EAR conectado a telemetría y RAG.');
      setQuickOptions([
        'Contratación menor municipal Art. 118 LCSP',
        'Protocolo social VIMUME para residencias',
        'Flujo de retención 24 h y liberación post-evento',
      ]);
    }
  }, []);

  const loadTelemetry = useCallback(async (): Promise<void> => {
    try {
      const res = await fetch('/api/admin/trojan-progress', {
        method: 'GET',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return;
      const data = (await res.json()) as TrojanTelemetrySummary;
      setTelemetry(data);
    } catch {
      // Silencioso si el endpoint admin aún está cargando o sin sesión
    }
  }, []);

  useEffect(() => {
    evaluateContext(pathname);

    const triggerIdle = (): void => {
      setIsOpen(true);
    };

    const resetIdleTimer = (): void => {
      if (idleTimerRef.current !== null) {
        clearTimeout(idleTimerRef.current);
      }
      idleTimerRef.current = setTimeout(triggerIdle, IDLE_TIMEOUT_MS);
    };

    window.addEventListener('mousemove', resetIdleTimer);
    window.addEventListener('keydown', resetIdleTimer);
    window.addEventListener('click', resetIdleTimer);

    idleTimerRef.current = setTimeout(triggerIdle, IDLE_TIMEOUT_MS);

    return () => {
      if (idleTimerRef.current !== null) {
        clearTimeout(idleTimerRef.current);
      }
      window.removeEventListener('mousemove', resetIdleTimer);
      window.removeEventListener('keydown', resetIdleTimer);
      window.removeEventListener('click', resetIdleTimer);
    };
  }, [pathname, evaluateContext]);

  useEffect(() => {
    if (!isOpen) return;
    void loadTelemetry();

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
        toggleButtonRef.current?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, loadTelemetry]);

  const executeQuery = useCallback(async (queryText: string): Promise<void> => {
    const clean = queryText.trim();
    if (!clean) return;
    setBusyAction(true);
    setActionResult(null);
    try {
      const res = await fetch('/api/rag/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: clean, limit: 3 }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        setActionResult(`Consulta completada con código HTTP ${res.status}.`);
        return;
      }
      const data = (await res.json()) as {
        results?: RagPreviewHit[];
        source?: string;
      };
      const hits = data.results ?? [];
      if (hits.length === 0) {
        setActionResult(`Sin coincidencias directas en el índice para "${clean}".`);
      } else {
        setActionResult(
          hits
            .map((hit, i) => `${i + 1}. ${hit.title}: ${hit.snippet}`)
            .join('\n'),
        );
      }
    } catch {
      setActionResult('Tiempo de espera agotado al consultar el índice de conocimiento.');
    } finally {
      setBusyAction(false);
    }
  }, []);

  const handleOptionClick = useCallback(
    (option: string): void => {
      setCustomQuery(option);
      void executeQuery(option);
    },
    [executeQuery],
  );

  const handleToggle = useCallback((): void => {
    evaluateContext(pathname);
    setIsOpen((prev) => !prev);
  }, [evaluateContext, pathname]);

  const handleClose = useCallback((): void => {
    setIsOpen(false);
    toggleButtonRef.current?.focus();
  }, []);

  return (
    <>
      <button
        ref={toggleButtonRef}
        type="button"
        onClick={handleToggle}
        className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-full bg-[#FFEEC8] text-neutral-950 hover:bg-amber-300 font-mono font-bold text-xs shadow-2xl shadow-amber-400/30 transition-all cursor-pointer border border-amber-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080807]"
        title="Copiloto Global EAR OS"
        aria-expanded={isOpen}
        aria-controls="global-admin-copilot-panel"
        aria-haspopup="dialog"
        aria-label={isOpen ? 'Cerrar Copiloto Global EAR OS' : 'Abrir Copiloto Global EAR OS'}
      >
        <Sparkles className="w-4 h-4" aria-hidden="true" focusable="false" />
        <span>Copiloto IA</span>
      </button>

      {isOpen && (
        <div
          ref={panelRef}
          id="global-admin-copilot-panel"
          role="dialog"
          aria-modal="false"
          aria-label="Copiloto Global EAR OS"
          aria-labelledby="global-admin-copilot-title"
          aria-describedby="global-admin-copilot-context"
          className="fixed bottom-24 right-6 z-50 max-w-md w-full animate-in fade-in slide-in-from-bottom-4 duration-300"
        >
          <div className="p-4 rounded-2xl bg-neutral-950 border border-amber-500/40 shadow-2xl shadow-amber-500/10 text-neutral-100 backdrop-blur-xl space-y-3">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-2.5">
              <div className="flex items-center gap-2">
                <div
                  className="w-7 h-7 rounded-xl bg-[#FFEEC8] text-neutral-950 flex items-center justify-center font-bold shadow-md shadow-amber-400/20"
                  aria-hidden="true"
                >
                  <Bot className="w-4 h-4" aria-hidden="true" focusable="false" />
                </div>
                <div>
                  <span
                    id="global-admin-copilot-title"
                    className="text-xs font-mono font-bold text-amber-400 block"
                  >
                    COPILOTO OPERATIVO EAR OS
                  </span>
                  <span className="text-[10px] text-neutral-400 font-mono">
                    {telemetry?.overallProgressPct !== undefined
                      ? `Progreso: ${telemetry.overallProgressPct}% · Emp ${telemetry.enterpriseFieldsActive ?? 0}/${telemetry.enterpriseFieldsTarget ?? 397} · Cli ${telemetry.clientFieldsActive ?? 0}/${telemetry.clientFieldsTarget ?? 604}`
                      : 'Asistencia Contextual en Vivo'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="text-neutral-500 hover:text-white transition-colors p-1 cursor-pointer rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080807]"
                aria-label="Cerrar Copiloto Global"
              >
                <X className="w-4 h-4" aria-hidden="true" focusable="false" />
              </button>
            </div>

            <p
              id="global-admin-copilot-context"
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="text-xs text-neutral-200 font-sans leading-relaxed bg-neutral-900/60 p-3 rounded-xl border border-neutral-800/80"
            >
              {contextMessage}
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void executeQuery(customQuery);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={customQuery}
                onChange={(e) => setCustomQuery(e.target.value)}
                placeholder="Consultar base RAG o protocolos..."
                aria-label="Consulta al Copiloto Admin"
                className="flex-1 rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busyAction}
                aria-label="Enviar consulta al Copiloto"
                className="inline-flex items-center justify-center rounded-lg bg-[#FFEEC8] p-2 text-neutral-950 hover:bg-amber-300 disabled:opacity-50"
              >
                {busyAction ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </form>

            {actionResult && (
              <pre className="whitespace-pre-wrap rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3 text-[11px] font-sans text-emerald-200 max-h-40 overflow-y-auto">
                {actionResult}
              </pre>
            )}

            <div className="space-y-1.5 pt-1">
              <span
                id="global-admin-copilot-options-label"
                className="text-[10px] font-mono text-neutral-400 uppercase tracking-wider block"
              >
                Consultas rápidas recomendadas:
              </span>
              <div
                role="group"
                aria-labelledby="global-admin-copilot-options-label"
                className="space-y-1.5"
              >
                {quickOptions.map((opt, idx) => (
                  <button
                    type="button"
                    key={`${idx}-${opt}`}
                    onClick={() => handleOptionClick(opt)}
                    aria-label={`Ejecutar acción recomendada: ${opt}`}
                    className="w-full text-left flex items-center justify-between gap-2 p-2.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-amber-400/50 text-xs font-mono text-neutral-200 hover:text-white transition-all cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080807]"
                  >
                    <span className="flex items-center gap-2">
                      <Zap
                        className="w-3.5 h-3.5 text-amber-400 shrink-0 group-hover:scale-110 transition-transform"
                        aria-hidden="true"
                        focusable="false"
                      />
                      {opt}
                    </span>
                    <ChevronRight
                      className="w-3.5 h-3.5 text-neutral-500 group-hover:translate-x-0.5 transition-transform shrink-0"
                      aria-hidden="true"
                      focusable="false"
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
