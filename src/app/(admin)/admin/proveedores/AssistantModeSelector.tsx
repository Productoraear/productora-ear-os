"use client";

/**
 * ════════════════════════════════════════════════════════════════════════════
 * SELECTOR «MODO DEL ASISTENTE» — INTERRUPTOR MANUAL DEL DIRECTOR (CEO)
 * ════════════════════════════════════════════════════════════════════════════
 * Un único control reutilizable para activar o desactivar el agente operativo
 * en un rol concreto (proveedor, artista, terapeuta, afiliado u otros) durante
 * una muestra puntual.
 *
 * QUÉ NO HACE ESTE COMPONENTE (y por qué):
 *   · No decide el modo: sólo pide el cambio al punto de enlace protegido
 *     `/api/admin/agents/capability-override`, que exige `requireAdmin`. El
 *     servidor responde con el modo EFECTIVO ya resuelto, y la interfaz pinta
 *     esa verdad en lugar de suponerla (AF-5: prohibido el verde por defecto).
 *   · No promete nada si la sesión no es de administrador: cualquier respuesta
 *     que no sea 2xx se muestra como aviso en rojo, sin mover el interruptor.
 *
 * Textos íntegramente en español (regla de idioma del CEO). Los términos
 * internos de la política (`CHATBOT_INFO`, `AGENT_OPERATIVE`) se traducen a
 * lenguaje de negocio antes de pintarse.
 * ════════════════════════════════════════════════════════════════════════════
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Bot, Loader2, ShieldCheck, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';

type AssistantMode = 'CHATBOT_INFO' | 'AGENT_OPERATIVE';

interface SelectorProps {
  /** Slug del rol cuya anulación se consulta y edita. */
  readonly slug: string;
  /** Nombre legible del rol (sólo presentación). */
  readonly label?: string;
  /** Se invoca tras un cambio confirmado por el servidor. */
  readonly onChanged?: (mode: AssistantMode) => void;
}

interface OverrideRow {
  readonly slug: string;
  readonly agentEnabled: boolean;
  readonly effectiveMode: AssistantMode;
}

interface ListPayload {
  readonly success?: boolean;
  readonly data?: readonly OverrideRow[];
  readonly error?: string;
}

interface TogglePayload {
  readonly success?: boolean;
  readonly active?: boolean | null;
  readonly effectiveMode?: AssistantMode;
  readonly error?: string;
}

const MODE_LABEL: Readonly<Record<AssistantMode, string>> = {
  CHATBOT_INFO: 'Asistente informativo',
  AGENT_OPERATIVE: 'Agente operativo',
};

const MODE_HINT: Readonly<Record<AssistantMode, string>> = {
  CHATBOT_INFO:
    'Responde solo con datos verificados de la ficha. Sin agenda en vivo, sin cotizacion cerrada y sin enlace de reserva.',
  AGENT_OPERATIVE:
    'Consulta disponibilidad, cierra la cotizacion oficial y entrega el enlace de reserva con el deposito deducible.',
};

const ENDPOINT = '/api/admin/agents/capability-override';

export function AssistantModeSelector({ slug, label, onChanged }: SelectorProps): React.ReactElement {
  /** `null` = sin anulación: manda la política automática. */
  const [agentEnabled, setAgentEnabled] = useState<boolean | null>(null);
  const [effectiveMode, setEffectiveMode] = useState<AssistantMode>('CHATBOT_INFO');
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(ENDPOINT, {
        method: 'GET',
        signal: AbortSignal.timeout(8000),
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        setError(
          res.status === 401 || res.status === 403
            ? 'Tu sesion no tiene permiso de administracion para cambiar el modo del asistente.'
            : `No se ha podido leer el interruptor del asistente (HTTP ${res.status}).`,
        );
        return;
      }
      const data = (await res.json()) as ListPayload;
      const rows: readonly OverrideRow[] = Array.isArray(data.data) ? data.data : [];
      const row: OverrideRow | undefined = rows.find((item) => item.slug === slug);
      setAgentEnabled(row === undefined ? null : row.agentEnabled);
      setEffectiveMode(row === undefined ? 'CHATBOT_INFO' : row.effectiveMode);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error de red al leer el interruptor.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  const apply = useCallback(
    async (next: boolean | null): Promise<void> => {
      setSaving(true);
      setError(null);
      setNotice(null);
      try {
        const res = await fetch(ENDPOINT, {
          method: 'POST',
          signal: AbortSignal.timeout(8000),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug, agentEnabled: next }),
        });
        const data = (await res.json()) as TogglePayload;
        if (!res.ok || data.success !== true) {
          setError(
            typeof data.error === 'string' && data.error.length > 0
              ? data.error
              : `No se ha podido guardar el cambio (HTTP ${res.status}).`,
          );
          return;
        }
        const mode: AssistantMode = data.effectiveMode === 'AGENT_OPERATIVE' ? 'AGENT_OPERATIVE' : 'CHATBOT_INFO';
        setAgentEnabled(next);
        setEffectiveMode(mode);
        setNotice(
          next === null
            ? 'Anulacion retirada: el rol vuelve a la politica automatica.'
            : next
              ? 'Interruptor manual activado: agente operativo en pruebas.'
              : 'Interruptor manual desactivado: asistente informativo.',
        );
        onChanged?.(mode);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Error de red al guardar el interruptor.');
      } finally {
        setSaving(false);
      }
    },
    [slug, onChanged],
  );

  const busy: boolean = loading || saving;

  return (
    <div className="p-4 rounded-2xl bg-[#09090d]/80 border border-white/10 space-y-3 font-mono">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] text-[#ecb613] uppercase font-bold tracking-wider flex items-center gap-1.5">
          <Bot className="w-3.5 h-3.5" />
          Modo del asistente
          {label !== undefined && label.length > 0 ? ` · ${label}` : ''}
        </span>
        {loading && <Loader2 className="w-3.5 h-3.5 text-zinc-400 animate-spin" />}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void apply(true)}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors disabled:opacity-40 flex items-center gap-1.5 ${
            agentEnabled === true
              ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
              : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white hover:border-emerald-500/40'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Agente operativo
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void apply(false)}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors disabled:opacity-40 flex items-center gap-1.5 ${
            agentEnabled === false
              ? 'bg-[#ecb613]/20 border-[#ecb613]/40 text-[#ecb613]'
              : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white hover:border-[#ecb613]/40'
          }`}
        >
          <Bot className="w-3.5 h-3.5" />
          Asistente informativo
        </button>
        <button
          type="button"
          disabled={busy || agentEnabled === null}
          onClick={() => void apply(null)}
          className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-400 hover:text-white hover:border-zinc-600 transition-colors disabled:opacity-30 flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Retirar anulacion
        </button>
      </div>

      <div className="space-y-1">
        <p className="text-[11px] text-zinc-300 flex flex-wrap items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#ecb613]" />
          Modo vigente: <strong className="text-white">{MODE_LABEL[effectiveMode]}</strong>
          {agentEnabled === null ? (
            <span className="text-zinc-500">(politica automatica por plan)</span>
          ) : (
            <span className="text-amber-400">(forzado a mano por el Director)</span>
          )}
        </p>
        <p className="text-[10px] text-zinc-500 leading-relaxed">{MODE_HINT[effectiveMode]}</p>
      </div>

      {notice !== null && (
        <p className="text-[11px] text-emerald-400 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {notice}
        </p>
      )}
      {error !== null && (
        <p className="text-[11px] text-red-400 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5" />
          {error}
        </p>
      )}
    </div>
  );
}

export default AssistantModeSelector;
