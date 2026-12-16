'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Sparkles, CheckCircle2, AlertTriangle } from 'lucide-react';
import { adminFetch, isAdminHttpError } from '@/lib/admin/adminFetch';
import type { VarenoEditorialConfig } from '@/lib/config/vareno-editorial-constants';

export function VarenoMatcherToggleCard(): React.JSX.Element {
  const [showTinderMatcher, setShowTinderMatcher] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadVarenoConfig() {
      try {
        const config = await adminFetch<VarenoEditorialConfig>(
          '/api/admin/vareno-config',
          { signal: AbortSignal.timeout(8000) }
        );
        if (active) {
          setShowTinderMatcher(Boolean(config.showTinderMatcher));
          setErrorMessage(null);
        }
      } catch (err: unknown) {
        if (!active) return;
        const msg = isAdminHttpError(err)
          ? err.message
          : 'No se pudo cargar la configuración editorial de /presupuesto.';
        setErrorMessage(msg);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadVarenoConfig();
    return () => {
      active = false;
    };
  }, []);

  const handleToggle = async () => {
    const nextValue = !showTinderMatcher;
    setSaving(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const updated = await adminFetch<VarenoEditorialConfig>(
        '/api/admin/vareno-config',
        {
          method: 'PATCH',
          body: { showTinderMatcher: nextValue },
          signal: AbortSignal.timeout(8000),
        }
      );
      setShowTinderMatcher(Boolean(updated.showTinderMatcher));
      setStatusMessage(
        updated.showTinderMatcher
          ? 'Selector visual activado en /presupuesto.'
          : 'Selector visual ocultado en /presupuesto (modo editorial limpio).'
      );
    } catch (err: unknown) {
      const msg = isAdminHttpError(err)
        ? err.message
        : 'No se pudo actualizar el estado del selector visual.';
      setErrorMessage(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label="Control editorial del configurador en /presupuesto"
      className="bg-[#08080c] border border-zinc-800 rounded-xl p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span className="text-xs font-mono font-bold text-amber-400 uppercase tracking-wider">
              Estética Editorial VARENO · /presupuesto
            </span>
          </div>
          <h3 className="text-sm font-semibold text-white">
            Selector visual por tarjetas (modo exploración por estilo)
          </h3>
          <p className="text-xs text-zinc-400 max-w-2xl leading-relaxed">
            Permite mostrar u ocultar el selector interactivo por tarjetas en el configurador público.
            Permanece desactivado por defecto para priorizar el flujo editorial guiado en 5 pasos.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span
            className={`text-xs font-mono px-2.5 py-1 rounded border ${
              showTinderMatcher
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-zinc-700 bg-zinc-900 text-zinc-300'
            }`}
          >
            {loading ? 'Cargando...' : showTinderMatcher ? 'VISIBLE' : 'OCULTO (DEFAULT)'}
          </span>

          <button
            type="button"
            role="switch"
            aria-checked={showTinderMatcher}
            aria-label="Alternar visibilidad del selector visual por tarjetas en /presupuesto"
            disabled={loading || saving}
            onClick={() => void handleToggle()}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-50 ${
              showTinderMatcher ? 'bg-amber-500' : 'bg-zinc-700'
            }`}
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-white mx-auto" />
            ) : (
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                  showTinderMatcher ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            )}
          </button>
        </div>
      </div>

      <div className="min-h-[24px] flex items-center text-xs font-mono">
        {errorMessage ? (
          <span className="inline-flex items-center gap-1.5 text-rose-400">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            {errorMessage}
          </span>
        ) : statusMessage ? (
          <span className="inline-flex items-center gap-1.5 text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            {statusMessage}
          </span>
        ) : (
          <span className="text-zinc-500">
            Estado persistido en configuración editorial (/api/admin/vareno-config).
          </span>
        )}
      </div>
    </section>
  );
}

export default VarenoMatcherToggleCard;
