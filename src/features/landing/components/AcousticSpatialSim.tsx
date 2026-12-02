'use client';

// src/features/landing/components/AcousticSpatialSim.tsx
//
// SIMULADOR ACÚSTICO & ESPACIAL INTERACTIVO
// Slider 50-500 pax -> potencia RMS calibrada (pax * 12 W), límite SPL < 75 dB,
// dispersión acústica en OffscreenCanvas (Web Worker con fallback 2D) y
// preescucha Web Audio API con ganancia suave y parada automática en segundo plano.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square, Volume2 } from 'lucide-react';
import { calculateAcousticPower, SPL_LIMIT_DB, WATTS_PER_PAX } from '@/lib/seo/searchIntentEngine';
import type {
  AcousticWorkerInbound,
  AcousticWorkerOutbound,
} from '@/components/sclass/acousticDispersion.worker';

const ACCENT = '#ecb613';
const MAX_DPR = 2;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

interface AcousticSpatialSimProps {
  maxPax?: number;
}

interface DispersionParams {
  amplitude: number;
  pax: number;
  maxPax: number;
  isSplCompliant: boolean;
  audioActive: boolean;
}

interface FallbackParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
  phase: number;
}

interface AudioEngineHandle {
  ctx: AudioContext;
  masterGain: GainNode;
  voiceGains: GainNode[];
  oscillators: OscillatorNode[];
  stopTimerId: number | null;
}

function supportsOffscreenWorker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.transferControlToOffscreen === 'function'
  );
}

function getAudioContextConstructor(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

export default function AcousticSpatialSim({ maxPax = 500 }: AcousticSpatialSimProps) {
  const [pax, setPax] = useState(150);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);

  const profile = useMemo(() => calculateAcousticPower(pax), [pax]);
  const amplitude = 8 + (pax / maxPax) * 34;

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const fallbackRedrawRef = useRef<(() => void) | null>(null);
  const audioEngineRef = useRef<AudioEngineHandle | null>(null);
  const paramsRef = useRef<DispersionParams>({
    amplitude,
    pax,
    maxPax,
    isSplCompliant: profile.isSplCompliant,
    audioActive: isAudioPlaying,
  });

  paramsRef.current = {
    amplitude,
    pax,
    maxPax,
    isSplCompliant: profile.isSplCompliant,
    audioActive: isAudioPlaying,
  };

  const stopWebAudio = useCallback((immediate = false) => {
    const engine = audioEngineRef.current;
    if (!engine) {
      setIsAudioPlaying(false);
      return;
    }

    if (engine.stopTimerId !== null) {
      window.clearTimeout(engine.stopTimerId);
      engine.stopTimerId = null;
    }

    const { ctx, masterGain, voiceGains, oscillators } = engine;
    const teardown = () => {
      for (const osc of oscillators) {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // Oscilador ya detenido
        }
      }
      for (const vg of voiceGains) {
        try {
          vg.disconnect();
        } catch {
          // Nodo ya desconectado
        }
      }
      try {
        masterGain.disconnect();
      } catch {
        // Nodo ya desconectado
      }
      if (ctx.state !== 'closed') {
        void ctx.suspend().catch(() => undefined);
      }
    };

    try {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(masterGain.gain.value, now);

      if (immediate || ctx.state !== 'running') {
        masterGain.gain.setValueAtTime(0, now);
        teardown();
        audioEngineRef.current = null;
        if (ctx.state !== 'closed') {
          void ctx.close().catch(() => undefined);
        }
      } else {
        masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.18);
        engine.stopTimerId = window.setTimeout(() => {
          teardown();
          audioEngineRef.current = null;
          if (ctx.state !== 'closed') {
            void ctx.close().catch(() => undefined);
          }
        }, 200);
      }
    } catch {
      teardown();
      audioEngineRef.current = null;
    }

    setIsAudioPlaying(false);
  }, []);

  const toggleAudioPreview = useCallback(() => {
    if (isAudioPlaying) {
      stopWebAudio(false);
      return;
    }

    const AudioCtxCtor = getAudioContextConstructor();
    if (!AudioCtxCtor) return;

    try {
      stopWebAudio(true);
      const ctx = new AudioCtxCtor();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }

      const masterGain = ctx.createGain();
      const now = ctx.currentTime;
      const targetGain = Math.min(0.09, 0.035 + (paramsRef.current.pax / Math.max(1, paramsRef.current.maxPax)) * 0.045);

      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.gain.linearRampToValueAtTime(targetGain, now + 0.35);
      masterGain.connect(ctx.destination);

      const freqs = [220, 329.63, 440];
      const voiceGains: GainNode[] = [];
      const oscillators: OscillatorNode[] = freqs.map((freq, idx) => {
        const osc = ctx.createOscillator();
        const voiceGain = ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        voiceGain.gain.setValueAtTime(idx === 0 ? 0.55 : idx === 1 ? 0.25 : 0.18, now);
        osc.connect(voiceGain);
        voiceGain.connect(masterGain);
        osc.start(now);
        voiceGains.push(voiceGain);
        return osc;
      });

      audioEngineRef.current = {
        ctx,
        masterGain,
        voiceGains,
        oscillators,
        stopTimerId: null,
      };
      setIsAudioPlaying(true);
    } catch {
      setIsAudioPlaying(false);
    }
  }, [isAudioPlaying, stopWebAudio]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && audioEngineRef.current) {
        stopWebAudio(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      stopWebAudio(true);
    };
  }, [stopWebAudio]);

  useEffect(() => {
    const engine = audioEngineRef.current;
    if (!engine || engine.ctx.state !== 'running') return;
    const now = engine.ctx.currentTime;
    const targetGain = Math.min(0.09, 0.035 + (pax / Math.max(1, maxPax)) * 0.045);
    engine.masterGain.gain.setTargetAtTime(targetGain, now, 0.08);
  }, [pax, maxPax]);

  useEffect(() => {
    const worker = workerRef.current;
    if (worker) {
      const message: AcousticWorkerInbound = {
        type: 'params',
        amplitude,
        pax,
        maxPax,
        isSplCompliant: profile.isSplCompliant,
        audioActive: isAudioPlaying,
      };
      worker.postMessage(message);
      return;
    }
    fallbackRedrawRef.current?.();
  }, [amplitude, pax, maxPax, profile.isSplCompliant, isAudioPlaying]);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return undefined;

    const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    let disposed = false;
    let worker: Worker | null = null;
    let fallbackCanvas: HTMLCanvasElement | null = null;
    let fallbackFrameId = 0;
    let fallbackRunning = false;
    let inView = true;

    const createManagedCanvas = (): HTMLCanvasElement => {
      const el = document.createElement('canvas');
      el.setAttribute('aria-hidden', 'true');
      el.className = 'block h-full w-full';
      host.replaceChildren(el);
      return el;
    };

    const startMainThreadFallback = (): void => {
      if (disposed) return;
      const canvas = createManagedCanvas();
      fallbackCanvas = canvas;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      let width = Math.max(1, host.clientWidth);
      let height = Math.max(1, host.clientHeight);
      let phase = 0;
      const particles: FallbackParticle[] = Array.from({ length: 36 }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: 0.25 + Math.random() * 0.35,
        vy: (Math.random() - 0.5) * 0.2,
        r: 0.8 + Math.random() * 1.3,
        a: 0.18 + Math.random() * 0.42,
        phase: Math.random() * Math.PI * 2,
      }));

      const syncSize = () => {
        const rect = host.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
        width = Math.max(1, rect.width);
        height = Math.max(1, rect.height);
        canvas.width = Math.max(1, Math.round(width * dpr));
        canvas.height = Math.max(1, Math.round(height * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };

      const drawFallbackFrame = () => {
        const current = paramsRef.current;
        const midY = height * 0.5;
        const centerX = width * 0.5;
        const accentRgb = current.isSplCompliant ? '0,229,255' : '255,43,68';
        const paxRatio = Math.min(1, Math.max(0.1, current.pax / Math.max(1, current.maxPax)));

        ctx.clearRect(0, 0, width, height);

        for (let i = 0; i < 3; i += 1) {
          const progress = (phase * 0.14 + i / 3) % 1;
          const radius = 14 + progress * Math.max(width, height) * 0.45 * (0.6 + paxRatio * 0.4);
          const alpha = (1 - progress) * (current.audioActive ? 0.22 : 0.12);
          ctx.beginPath();
          ctx.arc(centerX, midY, radius, 0, Math.PI * 2);
          ctx.strokeStyle = i % 2 === 0 ? `rgba(236,182,19,${alpha.toFixed(3)})` : `rgba(${accentRgb},${alpha.toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        for (const p of particles) {
          p.x += p.vx * (0.8 + paxRatio);
          p.y += Math.sin(phase + p.phase) * 0.25 + p.vy;
          if (p.x > width + 4) p.x = -4;
          if (p.y > height + 4) p.y = -4;
          if (p.y < -4) p.y = height + 4;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(236,182,19,${p.a})`;
          ctx.fill();
        }

        const effectiveAmp = Math.min(height * 0.4, current.amplitude * (current.audioActive ? 1.12 : 1));
        ctx.beginPath();
        for (let x = 0; x <= width; x += 4) {
          const angle = (x / Math.max(1, width)) * Math.PI * 6 - phase * 2.2;
          const y = midY - Math.sin(angle) * effectiveAmp;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = ACCENT;
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.stroke();
        phase += 0.028;
      };

      const tick = () => {
        if (!fallbackRunning || disposed || document.hidden || !inView || reducedMotion) {
          fallbackRunning = false;
          fallbackFrameId = 0;
          return;
        }
        drawFallbackFrame();
        fallbackFrameId = window.requestAnimationFrame(tick);
      };

      const stopFallback = () => {
        fallbackRunning = false;
        if (fallbackFrameId !== 0) {
          window.cancelAnimationFrame(fallbackFrameId);
          fallbackFrameId = 0;
        }
      };

      const startFallback = () => {
        if (fallbackRunning || reducedMotion || document.hidden || !inView) return;
        fallbackRunning = true;
        fallbackFrameId = window.requestAnimationFrame(tick);
      };

      syncSize();
      drawFallbackFrame();
      startFallback();
      fallbackRedrawRef.current = () => {
        if (!fallbackRunning) drawFallbackFrame();
      };

      const fallbackResizeObserver = new ResizeObserver(() => {
        syncSize();
        if (!fallbackRunning) drawFallbackFrame();
      });
      fallbackResizeObserver.observe(host);

      const fallbackIntersectionObserver = new IntersectionObserver((entries) => {
        inView = entries.some((entry) => entry.isIntersecting);
        if (inView) startFallback();
        else stopFallback();
      });
      fallbackIntersectionObserver.observe(host);

      const fallbackVisibility = () => {
        if (document.hidden) {
          stopFallback();
        } else {
          startFallback();
        }
      };
      document.addEventListener('visibilitychange', fallbackVisibility);

      cleanupFallback = () => {
        stopFallback();
        fallbackRedrawRef.current = null;
        fallbackResizeObserver.disconnect();
        fallbackIntersectionObserver.disconnect();
        document.removeEventListener('visibilitychange', fallbackVisibility);
      };
    };

    let cleanupFallback: (() => void) | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let intersectionObserver: IntersectionObserver | null = null;
    let activeCanvas: HTMLCanvasElement | null = null;
    let visibilityListener: (() => void) | null = null;

    if (supportsOffscreenWorker()) {
      try {
        activeCanvas = createManagedCanvas();
        const offscreen = activeCanvas.transferControlToOffscreen();
        worker = new Worker(
          new URL('../../../components/sclass/acousticDispersion.worker.ts', import.meta.url),
          { type: 'module' },
        );
        workerRef.current = worker;

        const rect = host.getBoundingClientRect();
        const initMsg: AcousticWorkerInbound = {
          type: 'init',
          canvas: offscreen,
          mode: 'dispersion',
          width: Math.max(1, rect.width || host.clientWidth || 600),
          height: Math.max(1, rect.height || host.clientHeight || 112),
          devicePixelRatio: Math.min(window.devicePixelRatio || 1, MAX_DPR),
          particleCount: 48,
          rgb: '236,182,19',
          amplitude: paramsRef.current.amplitude,
          pax: paramsRef.current.pax,
          maxPax: paramsRef.current.maxPax,
          isSplCompliant: paramsRef.current.isSplCompliant,
          audioActive: paramsRef.current.audioActive,
          targetFps: 60,
        };

        const syncWorkerAnimation = () => {
          if (!worker) return;
          const shouldRun = !reducedMotion && inView && !document.hidden;
          worker.postMessage({ type: 'animate', running: shouldRun } satisfies AcousticWorkerInbound);
        };

        const fallbackFromWorker = () => {
          if (disposed) return;
          if (visibilityListener) {
            document.removeEventListener('visibilitychange', visibilityListener);
            visibilityListener = null;
          }
          if (resizeObserver) {
            resizeObserver.disconnect();
            resizeObserver = null;
          }
          if (intersectionObserver) {
            intersectionObserver.disconnect();
            intersectionObserver = null;
          }
          if (worker) {
            worker.terminate();
            worker = null;
            workerRef.current = null;
          }
          startMainThreadFallback();
        };

        worker.addEventListener('message', (event: MessageEvent<AcousticWorkerOutbound>) => {
          if (disposed) return;
          if (event.data.type === 'ready') {
            syncWorkerAnimation();
          } else if (event.data.type === 'unsupported' || event.data.type === 'error') {
            fallbackFromWorker();
          }
        });

        worker.addEventListener('error', () => {
          fallbackFromWorker();
        });

        worker.postMessage(initMsg, [offscreen]);

        resizeObserver = new ResizeObserver(() => {
          if (!worker) return;
          const nextRect = host.getBoundingClientRect();
          worker.postMessage({
            type: 'resize',
            width: Math.max(1, nextRect.width),
            height: Math.max(1, nextRect.height),
            devicePixelRatio: Math.min(window.devicePixelRatio || 1, MAX_DPR),
          } satisfies AcousticWorkerInbound);
        });
        resizeObserver.observe(host);

        intersectionObserver = new IntersectionObserver((entries) => {
          inView = entries.some((entry) => entry.isIntersecting);
          syncWorkerAnimation();
        });
        intersectionObserver.observe(host);

        visibilityListener = () => {
          syncWorkerAnimation();
        };
        document.addEventListener('visibilitychange', visibilityListener);
      } catch {
        if (worker) {
          worker.terminate();
          worker = null;
          workerRef.current = null;
        }
        startMainThreadFallback();
      }
    } else {
      startMainThreadFallback();
    }

    return () => {
      disposed = true;
      if (visibilityListener) {
        document.removeEventListener('visibilitychange', visibilityListener);
      }
      if (resizeObserver) resizeObserver.disconnect();
      if (intersectionObserver) intersectionObserver.disconnect();
      if (worker) {
        try {
          worker.postMessage({ type: 'dispose' } satisfies AcousticWorkerInbound);
        } catch {
          // Worker ya cerrado
        }
        worker.terminate();
        workerRef.current = null;
      }
      if (cleanupFallback) {
        cleanupFallback();
      }
      if (activeCanvas) {
        activeCanvas.remove();
      }
      if (fallbackCanvas) {
        fallbackCanvas.remove();
      }
    };
  }, []);

  return (
    <section className="w-full overflow-x-hidden border border-white/10 rounded-2xl bg-[#050507] p-6 md:p-8">
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.25em]" style={{ color: ACCENT }}>
            Acoustic Spatial Sim
          </p>
          <h3 className="font-display text-xl md:text-2xl font-bold text-white mt-1" style={{ fontFamily: 'Syne, sans-serif' }}>
            Calibra tu evento al vatio exacto
          </h3>
        </div>
        <span className="shrink-0 font-mono text-3xl font-bold" style={{ color: ACCENT }}>
          {pax}
          <span className="text-sm text-white/50 font-normal"> pax</span>
        </span>
      </div>

      <input
        type="range"
        min={50}
        max={maxPax}
        step={10}
        value={pax}
        onChange={e => setPax(Number(e.target.value))}
        aria-label="Número de invitados"
        className="w-full h-2 appearance-none rounded-full bg-white/10 accent-[#ecb613] cursor-pointer"
      />

      <div className="grid grid-cols-3 gap-3 mt-6 font-mono">
        <div className="rounded-xl bg-[#030305] border border-white/10 p-4">
          <p className="text-[10px] uppercase tracking-wider text-white/40">Potencia RMS</p>
          <p className="text-lg md:text-xl text-white font-bold mt-1">
            {profile.wattsRms.toLocaleString('es-ES')} <span className="text-white/40 text-sm">W</span>
          </p>
          <p className="text-[10px] text-white/40 mt-1">{WATTS_PER_PAX} W/pax calibrados</p>
        </div>
        <div className="rounded-xl bg-[#030305] border border-white/10 p-4">
          <p className="text-[10px] uppercase tracking-wider text-white/40">SPL estimado</p>
          <p className="text-lg md:text-xl text-white font-bold mt-1">
            {profile.estimatedSplDb} <span className="text-white/40 text-sm">dB</span>
          </p>
          <p className="text-[10px] text-white/40 mt-1">límite municipal</p>
        </div>
        <div className="rounded-xl bg-[#030305] border border-white/10 p-4">
          <p className="text-[10px] uppercase tracking-wider text-white/40">Cumplimiento</p>
          <p className="text-lg md:text-xl font-bold mt-1" style={{ color: profile.isSplCompliant ? '#00E5FF' : '#FF2B44' }}>
            {profile.isSplCompliant ? 'OK' : 'Riesgo'}
          </p>
          <p className="text-[10px] text-white/40 mt-1">≤ {SPL_LIMIT_DB} dB SPL</p>
        </div>
      </div>

      <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="font-mono text-xs text-white/60">
          {profile.recommendedSystem} · Bose F1 812 / S1 Pro + Shure Beta 87A
        </p>

        <button
          type="button"
          onClick={toggleAudioPreview}
          aria-pressed={isAudioPlaying}
          className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-mono text-xs font-bold uppercase tracking-wider border transition-all cursor-pointer shrink-0 ${
            isAudioPlaying
              ? 'bg-[#ecb613] text-black border-[#ecb613] shadow-lg shadow-[#ecb613]/20'
              : 'bg-[#030305] text-white border-white/15 hover:border-[#ecb613]/60 hover:text-[#ecb613]'
          }`}
        >
          {isAudioPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
          <Volume2 className="w-3.5 h-3.5" />
          <span>{isAudioPlaying ? 'Detener Preescucha' : 'Preescucha Acústica'}</span>
        </button>
      </div>

      <div
        ref={canvasHostRef}
        role="img"
        aria-label="Onda senoidal y dispersión acústica en tiempo real"
        className="mt-6 rounded-xl bg-[#030305] border border-white/10 overflow-hidden h-28 relative"
      />
    </section>
  );
}
