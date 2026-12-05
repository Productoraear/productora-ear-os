'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MESA DE MANDO · MARCO DE PANEL (MOVER, ORDENAR, AGRANDAR)
 * ═══════════════════════════════════════════════════════════════════════════════
 * Controles REALES en cada panel:
 *   · Subir / bajar: mueve el panel en el tablero y guarda el orden elegido.
 *   · Arrastre: `draggable` nativo más zonas de destino (sin librerías nuevas).
 *   · `⤢` Agrandar: el panel ocupa toda la pantalla con su vista detallada.
 *   · `Esc` o «Volver al tablero»: restaura el tablero SIN perder el estado, porque
 *     el contenido no se desmonta: solo se oculta el resto de paneles.
 *
 * Accesibilidad: cada control declara `aria-label` y un área táctil mínima de
 * 44×44 px (objetivo móvil real, no de escritorio).
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import React, { useEffect, useRef } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, Maximize2, GripVertical } from 'lucide-react';
import type { CockpitPanelId, ReaderProfile } from './cockpit-preferences';
import { PANEL_TITLES } from './cockpit-preferences';

export interface PanelShellProps {
  readonly id: CockpitPanelId;
  readonly step: number;
  readonly total: number;
  readonly expanded: boolean;
  readonly dragging: boolean;
  readonly profile: ReaderProfile;
  readonly onMove: (id: CockpitPanelId, direction: 'UP' | 'DOWN') => void;
  readonly onExpand: (id: CockpitPanelId | null) => void;
  readonly onDragStart: (id: CockpitPanelId) => void;
  readonly onDragOver: (id: CockpitPanelId) => void;
  readonly onDragEnd: () => void;
  readonly children: React.ReactNode;
}

const CONTROL_BASE =
  'inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border transition-colors';

export default function PanelShell({
  id,
  step,
  total,
  expanded,
  dragging,
  profile,
  onMove,
  onExpand,
  onDragStart,
  onDragOver,
  onDragEnd,
  children,
}: PanelShellProps) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const headingId = `panel-heading-${id.toLowerCase()}`;

  /** `Esc` cierra la vista ampliada (determinista, sin capturar otros atajos). */
  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onExpand(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded, onExpand]);

  /** Al ampliar, el foco viaja al panel: teclado y lectores lo encuentran. */
  useEffect(() => {
    if (expanded && shellRef.current) shellRef.current.focus();
  }, [expanded]);

  return (
    <div
      ref={shellRef}
      id={`mesa-panel-${id.toLowerCase()}`}
      data-panel-id={id}
      data-panel-expanded={expanded ? 'true' : 'false'}
      tabIndex={-1}
      role="region"
      aria-labelledby={headingId}
      onDragOver={(event) => {
        event.preventDefault();
        onDragOver(id);
      }}
      className={[
        expanded
          ? 'fixed inset-0 z-[60] overflow-y-auto bg-[#030305] p-3 sm:p-6'
          : 'flex min-w-0 flex-col rounded-3xl border border-white/10 bg-[#07070b]/80',
        dragging ? 'ring-2 ring-[#ecb613]/60' : '',
      ].join(' ')}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 ${
          expanded
            ? 'mb-4 rounded-2xl border border-white/10 bg-[#0b0b11] p-2'
            : 'border-b border-white/10 p-2'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="flex min-h-[44px] min-w-[32px] cursor-grab items-center justify-center text-zinc-600"
            draggable
            onDragStart={() => onDragStart(id)}
            onDragEnd={onDragEnd}
            title="Arrastra para reordenar"
            aria-label={`Arrastrar ${PANEL_TITLES[id]}`}
            role="button"
          >
            <GripVertical className="h-4 w-4" aria-hidden="true" />
          </span>

          <h2 id={headingId} className="truncate text-sm font-bold text-white">
            {PANEL_TITLES[id]}
          </h2>

          <span className="shrink-0 rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-zinc-500">
            {expanded ? 'vista ampliada' : `${step + 1}/${total}`}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {expanded ? (
            <button
              type="button"
              onClick={() => onExpand(null)}
              className={`${CONTROL_BASE} gap-1.5 border-white/15 bg-white/[0.06] px-3 text-[11px] font-bold text-zinc-200 hover:bg-white/10`}
              aria-label="Volver al tablero"
              data-testid="panel-collapse"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Volver al tablero
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onMove(id, 'UP')}
                disabled={step === 0}
                className={`${CONTROL_BASE} border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10 disabled:opacity-30`}
                aria-label={`Subir ${PANEL_TITLES[id]}`}
                data-testid={`panel-up-${id.toLowerCase()}`}
              >
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onMove(id, 'DOWN')}
                disabled={step === total - 1}
                className={`${CONTROL_BASE} border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10 disabled:opacity-30`}
                aria-label={`Bajar ${PANEL_TITLES[id]}`}
                data-testid={`panel-down-${id.toLowerCase()}`}
              >
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onExpand(id)}
                className={`${CONTROL_BASE} border-[#ecb613]/40 bg-[#ecb613]/10 text-[#ecb613] hover:bg-[#ecb613]/20`}
                aria-label={`Agrandar ${PANEL_TITLES[id]} a pantalla completa`}
                data-testid={`panel-expand-${id.toLowerCase()}`}
              >
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
              </button>

              <span
                className="hidden items-center rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-zinc-500 sm:inline-flex"
                title="Perfil de lectura activo"
              >
                {profile === 'CEO'
                  ? 'Control total'
                  : profile === 'FAMILIA'
                    ? 'Sin acciones sensibles'
                    : 'Solo lectura'}
              </span>
            </>
          )}
        </div>
      </div>

      <div className={expanded ? 'min-w-0' : 'min-w-0 p-3 sm:p-4'}>{children}</div>
    </div>
  );
}
