'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MESA DE MANDO HUMANA Y DETERMINISTA · TABLERO ELÁSTICO DE `/admin`
 * ═══════════════════════════════════════════════════════════════════════════════
 * Sustituye la vitrina técnica por una mesa tranquila y 100% clicable:
 *
 *   · Modo de despliegue persistido por usuario:
 *       Calma      → 4 bloques esenciales (voz, caja, agenda, contactos)
 *       Operación  → suma flota, propuestas y call center
 *       Dirección  → suma documentos ejecutivos y el cajón técnico
 *   · Perfil de lectura (CEO / Familia-Administración / Proveedor): retira las
 *     acciones destructivas a quien no debe tocarlas.
 *   · Cada panel se mueve, se reordena y se agranda a pantalla completa con `Esc`.
 *   · El contexto (evento / cliente / proveedor) se propaga a todos los paneles.
 *
 * Lenguaje: cero tecnicismos en la vista principal (prueba familiar).
 * Datos: solo los que responden los endpoints reales; si no hay, se dice.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { RefreshCcw, X } from 'lucide-react';
import MasterVoiceForgePanel from '@/components/admin/MasterVoiceForgePanel';
import PanelShell from './PanelShell';
import FinancePanel from './FinancePanel';
import AgendaPanel from './AgendaPanel';
import DirectoryPanel from './DirectoryPanel';
import FleetPanel from './FleetPanel';
import ProposalsPanel from './ProposalsPanel';
import CallCenterPanel from './CallCenterPanel';
import SkillsPanel from './SkillsPanel';
import DiagnosticsPanel from './DiagnosticsPanel';
import { COCKPIT_MODES, READER_PROFILES, canOperate, useCockpitPreferences } from './cockpit-preferences';
import type { CockpitPanelId } from './cockpit-preferences';

interface MesaDeMandoProps {
  /** Cifras ya sondeadas en el servidor (no se vuelven a pedir). */
  readonly dataMode: 'REAL' | 'DB_OFFLINE';
}

export default function MesaDeMando({ dataMode }: MesaDeMandoProps) {
  const prefs = useCockpitPreferences();
  const [dragging, setDragging] = useState<CockpitPanelId | null>(null);
  const [draggingOver, setDraggingOver] = useState<CockpitPanelId | null>(null);
  const operator = canOperate(prefs.profile);

  const orderedPanels = useMemo(() => [...prefs.order], [prefs.order]);

  const renderPanel = (id: CockpitPanelId): React.ReactNode => {
    // Un panel agrandado sigue montado aunque el resto se oculte: así no pierde
    // el estado (búsquedas, formularios) al volver al tablero.
    switch (id) {
      case 'VOICE':
        return <MasterVoiceForgePanel contextHint={prefs.context?.label ?? null} />;
      case 'FINANCE':
        return <FinancePanel enabled />;
      case 'AGENDA':
        return (
          <AgendaPanel
            enabled
            canOperate={operator}
            context={prefs.context}
            onSelectContext={prefs.selectContext}
          />
        );
      case 'DIRECTORY':
        return (
          <DirectoryPanel enabled context={prefs.context} onSelectContext={prefs.selectContext} />
        );
      case 'FLEET':
        return <FleetPanel enabled />;
      case 'PROPOSALS':
        return <ProposalsPanel context={prefs.context} />;
      case 'CALL_CENTER':
        return <CallCenterPanel enabled canOperate={operator} />;
      case 'SKILLS':
        return <SkillsPanel enabled canOperate={operator} />;
      case 'DIAGNOSTICS':
        return <DiagnosticsPanel enabled />;
      default:
        return null;
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section
        className="rounded-3xl border border-white/10 bg-[#09090d]/80 p-3 sm:p-4"
        aria-labelledby="mesa-cabecera"
        data-testid="mesa-cabecera"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 id="mesa-cabecera" className="text-xl font-bold text-white sm:text-2xl">
              Tu mesa de mando
            </h1>
            <p className="mt-1 max-w-2xl text-xs text-zinc-400">
              Todo lo que hace falta para decidir hoy, en lenguaje normal. Puedes mover los bloques,
              agrandarlos y trabajar desde el móvil.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-lg border px-2 py-1 text-[10px] font-semibold ${
                dataMode === 'REAL'
                  ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300'
                  : 'border-amber-400/40 bg-amber-400/10 text-amber-300'
              }`}
            >
              {dataMode === 'REAL' ? 'Datos en vivo' : 'Caja sin conexión'}
            </span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-[11px] font-semibold text-zinc-300 hover:bg-white/10"
            >
              <RefreshCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Refrescar
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-3 border-t border-white/10 pt-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-zinc-500">
              Qué quieres ver
            </p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Modo de la mesa">
              {COCKPIT_MODES.map((option) => {
                const active = option.id === prefs.mode;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => prefs.setMode(option.id)}
                    aria-pressed={active}
                    data-testid={`mesa-mode-${option.id.toLowerCase()}`}
                    className={`flex min-h-[44px] flex-col items-start justify-center rounded-xl border px-3 py-1.5 text-left ${
                      active
                        ? 'border-[#ecb613]/60 bg-[#ecb613]/15 text-white'
                        : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    <span className="text-xs font-semibold">{option.label}</span>
                    <span className="text-[10px] text-zinc-500">{option.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0">
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-zinc-500">
              Quién está delante
            </p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Perfil de lectura">
              {READER_PROFILES.map((option) => {
                const active = option.id === prefs.profile;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => prefs.setProfile(option.id)}
                    aria-pressed={active}
                    data-testid={`mesa-profile-${option.id.toLowerCase()}`}
                    className={`flex min-h-[44px] flex-col items-start justify-center rounded-xl border px-3 py-1.5 text-left ${
                      active
                        ? 'border-cyan-400/60 bg-cyan-400/15 text-white'
                        : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    <span className="text-xs font-semibold">{option.label}</span>
                    <span className="text-[10px] text-zinc-500">{option.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {!operator ? (
          <p className="mt-3 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-2 text-[11px] text-cyan-200">
            Estás en lectura acompañada: puedes consultarlo todo, pero las acciones que mueven
            dinero o datos quedan reservadas a Dirección.
          </p>
        ) : null}

        {prefs.storageBlocked ? (
          <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-2 text-[11px] text-amber-200">
            Este navegador no permite recordar tus preferencias: el orden que elijas durará solo
            mientras la página esté abierta.
          </p>
        ) : null}

        {prefs.context ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ecb613]/30 bg-[#ecb613]/[0.08] px-2.5 py-2">
            <p className="min-w-0 text-[11px] text-[#ecb613]">
              Contexto activo: <strong className="text-white">{prefs.context.label}</strong>
            </p>
            <button
              type="button"
              onClick={() => prefs.selectContext(null)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/15 px-2 text-[10px] font-semibold text-zinc-200 hover:bg-white/10"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              Quitar contexto
            </button>
          </div>
        ) : null}

        <p className="mt-2 text-[10px] text-zinc-600">
          {prefs.storageBlocked ? 'Preferencias de esta sesión.' : 'Preferencias guardadas en este navegador.'}{' '}
          <Link href="/admin/command-center" className="underline hover:text-zinc-400">
            Abrir el centro de mando avanzado
          </Link>
        </p>
      </section>

      <div
        data-testid="mesa-tablero"
        className="grid grid-cols-1 gap-4 xl:grid-cols-2"
        onDragEnd={() => {
          setDragging(null);
          setDraggingOver(null);
        }}
      >
        {orderedPanels.map((id, step) => {
          const isExpanded = prefs.expanded === id;
          const hidden = prefs.expanded !== null && !isExpanded;
          return (
            <div
              key={id}
              className={hidden ? 'hidden' : isExpanded ? 'xl:col-span-2' : 'min-w-0'}
              onDragEnter={() => {
                if (dragging && dragging !== id) setDraggingOver(id);
              }}
            >
              <PanelShell
                id={id}
                step={step}
                total={orderedPanels.length}
                expanded={isExpanded}
                dragging={draggingOver === id && dragging !== null}
                profile={prefs.profile}
                onMove={prefs.movePanel}
                onExpand={prefs.expandPanel}
                onDragStart={setDragging}
                onDragOver={(target) => {
                  if (dragging && dragging !== target) prefs.movePanelTo(dragging, target);
                }}
                onDragEnd={() => {
                  setDragging(null);
                  setDraggingOver(null);
                }}
              >
                {renderPanel(id)}
              </PanelShell>
            </div>
          );
        })}
      </div>
    </div>
  );
}
