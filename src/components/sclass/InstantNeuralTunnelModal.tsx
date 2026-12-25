'use client';

import React, { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useNeuralTunnelStore } from '@/store/useNeuralTunnelStore';
import { useEarStore } from '@/store/useEarStore';
import { playAnalogClick } from '@/lib/audio/AnalogClickSynth';
import {
  ArrowUpRight,
  Compass,
  Sliders,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

// Lazy loading del viaje jugable de 5 actos: se monta solo al abrir el modal.
const SequentialFunnelSClass = dynamic(
  () => import('@/components/mobile-fusion/SequentialFunnelSClass'),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[540px] w-full rounded-3xl bg-white/[0.02] border border-white/10" />
    ),
  }
);

// Lazy loading del túnel termodinámico directo: se monta solo al cambiar de modo.
const ThermodynamicNeuralTunnel = dynamic(
  () =>
    import('@/features/bodas/ui/ThermodynamicNeuralTunnel').then((mod) => ({
      default: mod.ThermodynamicNeuralTunnel,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[540px] w-full rounded-3xl bg-white/[0.02] border border-white/10" />
    ),
  }
);

export type TunnelProfile = 'solista' | 'mariachi' | 'productora' | 'vimume' | 'b2b' | string;
type TunnelMode = 'playable' | 'direct';

export interface InstantNeuralTunnelModalProps {
  activeProfile?: TunnelProfile;
  isOpen?: boolean;
  onClose?: () => void;
}

interface RankStatus {
  readonly label: 'Explorador' | 'Curador' | 'Arquitecto S-Class';
  readonly nextThreshold: number;
  readonly ratio: number;
}

function resolveRankStatus(xp: number): RankStatus {
  if (xp >= 175) {
    return { label: 'Arquitecto S-Class', nextThreshold: 200, ratio: 1 };
  }
  if (xp >= 75) {
    return {
      label: 'Curador',
      nextThreshold: 175,
      ratio: Math.min(1, Math.max(0.08, (xp - 75) / 100)),
    };
  }
  return {
    label: 'Explorador',
    nextThreshold: 75,
    ratio: Math.min(1, Math.max(0.06, xp / 75)),
  };
}

export function InstantNeuralTunnelModal({
  activeProfile = 'solista',
  isOpen: propIsOpen,
  onClose: propOnClose,
}: InstantNeuralTunnelModalProps = {}) {
  const { isOpen: storeIsOpen, closeTunnel } = useNeuralTunnelStore();
  const xpArtista = useEarStore((s) => s.xpArtista);
  const [mode, setMode] = useState<TunnelMode>('playable');
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);

  const isOpen = propIsOpen !== undefined ? propIsOpen : storeIsOpen;
  const handleClose = propOnClose || closeTunnel;

  const rankStatus = useMemo(() => resolveRankStatus(xpArtista), [xpArtista]);

  const handleToggleAudio = () => {
    setAudioEnabled((prev) => {
      const next = !prev;
      if (next) {
        try {
          playAnalogClick({ frequency: 660, durationMs: 32, volume: 0.08 });
        } catch {
          // Fallback silencioso
        }
      }
      return next;
    });
  };

  const handleSelectMode = (nextMode: TunnelMode) => {
    setMode(nextMode);
    if (audioEnabled) {
      try {
        playAnalogClick({
          frequency: nextMode === 'playable' ? 587 : 494,
          durationMs: 26,
          volume: 0.07,
        });
      } catch {
        // Fallback silencioso
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[99999] bg-black/95 backdrop-blur-2xl flex flex-col items-center justify-start overflow-y-auto p-3 sm:p-6 md:p-8">
      {/* Barra HUD Táctica S-Class (altura reservada shrink-0, CLS = 0) */}
      <div className="w-full max-w-6xl shrink-0 rounded-2xl bg-[#09090d]/95 border border-white/10 p-3.5 sm:p-4 mb-5 shadow-[0_20px_50px_rgba(0,0,0,0.85)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Identidad & Telemetría XP en vivo */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative w-9 h-9 shrink-0 rounded-full bg-[#FFEEC8]/15 border border-[#FFEEC8]/40 flex items-center justify-center text-[#FFEEC8] shadow-[0_0_20px_rgba(236,182,19,0.3)]">
              <Sliders size={18} className="motion-safe:animate-pulse" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-mono font-bold text-[#FFEEC8] uppercase tracking-[0.2em] bg-[#FFEEC8]/10 px-2 py-0.5 rounded border border-[#FFEEC8]/25">
                  HUD de alta gama // {activeProfile.toUpperCase()}
                </span>
                <span className="text-[10px] font-mono font-bold text-white/80 uppercase tracking-wider">
                  {rankStatus.label} · {xpArtista} XP
                </span>
              </div>
              {/* Barra visual de progreso de rango (solo scaleX, CLS = 0) */}
              <div
                className="mt-1.5 h-1.5 w-44 sm:w-64 rounded-full bg-white/10 overflow-hidden"
                role="progressbar"
                aria-valuenow={xpArtista}
                aria-valuemin={0}
                aria-valuemax={rankStatus.nextThreshold}
                aria-label="Progreso de rango de alta gama"
              >
                <div
                  className="h-full w-full origin-left bg-[#FFEEC8] transition-transform duration-300 motion-reduce:transition-none"
                  style={{ transform: `scaleX(${rankStatus.ratio})` }}
                />
              </div>
            </div>
          </div>

          {/* Controles HUD: Audio FX + Cerrar */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleAudio}
              aria-pressed={audioEnabled}
              className={`px-3 py-2 rounded-xl border text-[11px] font-mono font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer ${
                audioEnabled
                  ? 'bg-[#FFEEC8]/15 border-[#FFEEC8]/40 text-[#FFEEC8]'
                  : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              {audioEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              <span>Audio FX: {audioEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={handleClose}
              aria-label="Cerrar túnel neural"
              className="p-2 sm:px-3 sm:py-2 rounded-xl bg-white/5 hover:bg-white/15 text-white/80 hover:text-white transition-colors border border-white/10 flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider cursor-pointer"
            >
              <span className="hidden sm:inline">Cerrar</span>
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Selector de Modo + Acceso Directo Golden Path */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-white/10">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Modo del túnel neural">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'playable'}
              onClick={() => handleSelectMode('playable')}
              className={`px-3 py-1.5 rounded-xl font-mono text-[11px] font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer ${
                mode === 'playable'
                  ? 'bg-[#FFEEC8] text-black shadow-[0_0_18px_rgba(236,182,19,0.35)]'
                  : 'bg-white/5 text-zinc-300 hover:text-white hover:bg-white/10 border border-white/10'
              }`}
            >
              <Sparkles size={13} />
              <span>Viaje Jugable (5 Actos)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'direct'}
              onClick={() => handleSelectMode('direct')}
              className={`px-3 py-1.5 rounded-xl font-mono text-[11px] font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 cursor-pointer ${
                mode === 'direct'
                  ? 'bg-[#FFEEC8] text-black shadow-[0_0_18px_rgba(236,182,19,0.35)]'
                  : 'bg-white/5 text-zinc-300 hover:text-white hover:bg-white/10 border border-white/10'
              }`}
            >
              <Compass size={13} />
              <span>Asistente Directo</span>
            </button>
          </div>

          <Link
            href="/presupuesto"
            onClick={handleClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25 font-mono text-[11px] font-bold uppercase tracking-wider transition-colors"
          >
            <span>Saltar al Cierre (3 clics)</span>
            <ArrowUpRight size={13} />
          </Link>
        </div>
      </div>

      {/* Contenedor Principal del Modo Seleccionado */}
      <div className="w-full max-w-6xl pb-16">
        {mode === 'playable' ? (
          <SequentialFunnelSClass audioEnabled={audioEnabled} />
        ) : (
          <ThermodynamicNeuralTunnel
            initialProvince="Madrid"
            initialService="Experiencia Integral"
          />
        )}
      </div>
    </div>
  );
}

export default InstantNeuralTunnelModal;