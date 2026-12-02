/**
 * ══════════════════════════════════════════════════════════════════════════════
 * ACOUSTIC DISPERSION & VOLUMETRIC PARTICLES — WEB WORKER + OFFSCREENCANVAS
 * ══════════════════════════════════════════════════════════════════════════════
 * Renderiza partículas acústicas y ondas de dispersión espacial 2D sobre un
 * `OffscreenCanvas` transferido desde el hilo principal (`transferControlToOffscreen`).
 * Mantiene el hilo de UI libre de cálculos de animación y pausa el bucle rAF
 * cuando el componente sale del viewport o la pestaña pasa a segundo plano.
 *
 * Contrato de mensajes tipado (0 `any`):
 *   main → worker : init · resize · params · pointer · scroll · animate · dispose
 *   worker → main : ready {mode} · unsupported {reason} · error {message}
 */

declare const self: unknown;

export type AcousticRenderMode = 'dispersion' | 'particles';

export interface AcousticWorkerInitMessage {
  readonly type: 'init';
  readonly canvas: OffscreenCanvas;
  readonly mode: AcousticRenderMode;
  readonly width: number;
  readonly height: number;
  readonly devicePixelRatio: number;
  readonly particleCount: number;
  readonly rgb?: string;
  readonly amplitude?: number;
  readonly pax?: number;
  readonly maxPax?: number;
  readonly isSplCompliant?: boolean;
  readonly audioActive?: boolean;
  readonly targetFps?: number;
}

export type AcousticWorkerInbound =
  | AcousticWorkerInitMessage
  | { readonly type: 'resize'; readonly width: number; readonly height: number; readonly devicePixelRatio: number }
  | {
      readonly type: 'params';
      readonly amplitude?: number;
      readonly pax?: number;
      readonly maxPax?: number;
      readonly isSplCompliant?: boolean;
      readonly audioActive?: boolean;
    }
  | { readonly type: 'pointer'; readonly x: number; readonly y: number; readonly active: boolean }
  | { readonly type: 'scroll'; readonly scrollY: number }
  | { readonly type: 'animate'; readonly running: boolean }
  | { readonly type: 'dispose' };

export type AcousticWorkerOutbound =
  | { readonly type: 'ready'; readonly mode: AcousticRenderMode }
  | { readonly type: 'unsupported'; readonly reason: string }
  | { readonly type: 'error'; readonly message: string };

interface WorkerParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
  phase: number;
}

interface WorkerSceneState {
  readonly canvas: OffscreenCanvas;
  readonly ctx: OffscreenCanvasRenderingContext2D;
  readonly mode: AcousticRenderMode;
  readonly rgb: string;
  readonly particleCount: number;
  readonly targetFps: number;
  width: number;
  height: number;
  dpr: number;
  amplitude: number;
  pax: number;
  maxPax: number;
  isSplCompliant: boolean;
  audioActive: boolean;
  pointerX: number;
  pointerY: number;
  pointerActive: boolean;
  scrollOffset: number;
  particles: WorkerParticle[];
  phase: number;
  running: boolean;
  frameId: number;
  lastFrameMs: number;
}

const MIN_PARTICLES = 24;
const MAX_PARTICLES = 120;
const POINTER_RADIUS = 120;
const POINTER_FORCE = 0.6;
const SCROLL_DRIFT = 0.15;
const MAX_DPR = 2;

const workerScope = self as unknown as {
  postMessage: (message: AcousticWorkerOutbound) => void;
  addEventListener: (
    type: 'message',
    listener: (event: MessageEvent<AcousticWorkerInbound>) => void,
  ) => void;
  requestAnimationFrame: (callback: (timestamp: number) => void) => number;
  cancelAnimationFrame: (handle: number) => void;
  close: () => void;
};

let activeState: WorkerSceneState | null = null;

function post(message: AcousticWorkerOutbound): void {
  workerScope.postMessage(message);
}

function clampParticleCount(count: number): number {
  return Math.min(MAX_PARTICLES, Math.max(MIN_PARTICLES, Math.round(count)));
}

function createParticles(count: number, width: number, height: number): WorkerParticle[] {
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);
  const list: WorkerParticle[] = [];
  for (let i = 0; i < count; i += 1) {
    list.push({
      x: Math.random() * safeWidth,
      y: Math.random() * safeHeight,
      vx: (Math.random() - 0.5) * 0.22,
      vy: -0.05 - Math.random() * 0.18,
      r: 0.7 + Math.random() * 1.4,
      a: 0.16 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return list;
}

function renderParticlesMode(state: WorkerSceneState): void {
  const { ctx, width, height, rgb, particles } = state;
  ctx.clearRect(0, 0, width, height);

  for (const p of particles) {
    if (state.pointerActive) {
      const dx = p.x - state.pointerX;
      const dy = p.y - state.pointerY;
      const dist = Math.hypot(dx, dy);
      if (dist > 0 && dist < POINTER_RADIUS) {
        const force = (1 - dist / POINTER_RADIUS) * POINTER_FORCE;
        p.x += (dx / dist) * force;
        p.y += (dy / dist) * force;
      }
    }

    p.x += p.vx;
    p.y += p.vy;
    if (p.y < -4) p.y = height + 4;
    if (p.x < -4) p.x = width + 4;
    if (p.x > width + 4) p.x = -4;

    const shiftedY = p.y - state.scrollOffset * SCROLL_DRIFT;
    const drawY = ((shiftedY % height) + height) % height;

    ctx.beginPath();
    ctx.arc(p.x, drawY, p.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${rgb},${p.a})`;
    ctx.fill();
  }
}

function renderDispersionMode(state: WorkerSceneState): void {
  const { ctx, width, height, rgb, particles } = state;
  ctx.clearRect(0, 0, width, height);

  const midY = height * 0.5;
  const centerX = width * 0.5;
  const paxRatio = Math.min(1, Math.max(0.1, state.pax / Math.max(1, state.maxPax)));
  const energyBoost = state.audioActive ? 1.25 : 1;
  const accentRgb = state.isSplCompliant ? '0,229,255' : '255,43,68';

  // 1 · Anillos concéntricos de dispersión acústica
  const ringCount = 4;
  const maxRadius = Math.max(width, height) * 0.55;
  for (let i = 0; i < ringCount; i += 1) {
    const progress = ((state.phase * 0.14 + i / ringCount) % 1);
    const radius = 14 + progress * maxRadius * (0.55 + paxRatio * 0.45);
    const alpha = (1 - progress) * (state.audioActive ? 0.22 : 0.12);
    ctx.beginPath();
    ctx.arc(centerX, midY, radius, 0, Math.PI * 2);
    ctx.strokeStyle = i % 2 === 0 ? `rgba(${rgb},${alpha.toFixed(3)})` : `rgba(${accentRgb},${alpha.toFixed(3)})`;
    ctx.lineWidth = state.audioActive ? 1.5 : 1;
    ctx.stroke();
  }

  // 2 · Partículas de presión acústica con deriva senoidal
  const speedScale = (0.7 + paxRatio * 1.1) * energyBoost;
  for (const p of particles) {
    if (state.pointerActive) {
      const dx = p.x - state.pointerX;
      const dy = p.y - state.pointerY;
      const dist = Math.hypot(dx, dy);
      if (dist > 0 && dist < POINTER_RADIUS) {
        const force = (1 - dist / POINTER_RADIUS) * POINTER_FORCE;
        p.x += (dx / dist) * force;
        p.y += (dy / dist) * force;
      }
    }

    p.x += (p.vx + 0.35 * speedScale) * 0.7;
    p.y += Math.sin(state.phase * 1.4 + p.phase) * 0.25 * energyBoost + p.vy * 0.3;

    if (p.x > width + 4) p.x = -4;
    if (p.x < -4) p.x = width + 4;
    if (p.y > height + 4) p.y = -4;
    if (p.y < -4) p.y = height + 4;

    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * (state.audioActive ? 1.15 : 1), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${rgb},${(p.a * 0.85).toFixed(3)})`;
    ctx.fill();
  }

  // 3 · Onda senoidal calibrada (glow + núcleo nítido)
  const effectiveAmp = Math.min(height * 0.4, state.amplitude * (state.audioActive ? 1.12 : 1));
  const cycles = 3;
  const step = 4;

  const drawWave = (strokeStyle: string, lineWidth: number, phaseShift: number): void => {
    ctx.beginPath();
    for (let x = 0; x <= width; x += step) {
      const angle = (x / Math.max(1, width)) * Math.PI * 2 * cycles - state.phase * 2.2 + phaseShift;
      const envelope = 0.65 + 0.35 * Math.sin((x / Math.max(1, width)) * Math.PI);
      const y = midY - Math.sin(angle) * effectiveAmp * envelope;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.stroke();
  };

  drawWave(`rgba(${rgb},0.22)`, 8, 0);
  drawWave(`rgba(${accentRgb},0.35)`, 2, Math.PI * 0.35);
  drawWave(`rgba(${rgb},0.95)`, 2.5, 0);

  state.phase += 0.028 * speedScale;
}

function renderFrame(state: WorkerSceneState): void {
  if (state.mode === 'particles') {
    renderParticlesMode(state);
    return;
  }
  renderDispersionMode(state);
}

function scheduleLoop(state: WorkerSceneState): void {
  if (state.frameId !== 0) return;

  const tick = (timestamp: number): void => {
    if (!state.running) {
      state.frameId = 0;
      return;
    }
    state.frameId = workerScope.requestAnimationFrame(tick);

    const minFrameMs = state.targetFps > 0 ? 1000 / state.targetFps : 1000 / 60;
    if (timestamp - state.lastFrameMs < minFrameMs) return;
    state.lastFrameMs = timestamp;

    renderFrame(state);
  };

  state.frameId = workerScope.requestAnimationFrame(tick);
}

function disposeState(state: WorkerSceneState): void {
  state.running = false;
  if (state.frameId !== 0) {
    workerScope.cancelAnimationFrame(state.frameId);
    state.frameId = 0;
  }
  state.particles = [];
}

function applyCanvasSize(state: WorkerSceneState, width: number, height: number, devicePixelRatio: number): void {
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);
  const safeDpr = Math.min(Math.max(1, devicePixelRatio || 1), MAX_DPR);

  state.width = safeWidth;
  state.height = safeHeight;
  state.dpr = safeDpr;
  state.canvas.width = Math.max(1, Math.round(safeWidth * safeDpr));
  state.canvas.height = Math.max(1, Math.round(safeHeight * safeDpr));
  state.ctx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
  state.particles = createParticles(state.particleCount, safeWidth, safeHeight);
}

workerScope.addEventListener('message', (event: MessageEvent<AcousticWorkerInbound>) => {
  const payload = event.data;

  try {
    switch (payload.type) {
      case 'init': {
        if (activeState !== null) {
          disposeState(activeState);
          activeState = null;
        }

        if (typeof workerScope.requestAnimationFrame !== 'function') {
          post({ type: 'unsupported', reason: 'worker-raf-unavailable' });
          return;
        }

        const ctx = payload.canvas.getContext('2d');
        if (ctx === null) {
          post({ type: 'unsupported', reason: 'offscreen-2d-context-unavailable' });
          return;
        }

        const count = clampParticleCount(payload.particleCount);
        const state: WorkerSceneState = {
          canvas: payload.canvas,
          ctx,
          mode: payload.mode,
          rgb: payload.rgb ?? '236,182,19',
          particleCount: count,
          targetFps: payload.targetFps ?? 60,
          width: Math.max(1, payload.width),
          height: Math.max(1, payload.height),
          dpr: Math.min(Math.max(1, payload.devicePixelRatio || 1), MAX_DPR),
          amplitude: payload.amplitude ?? 18,
          pax: payload.pax ?? 150,
          maxPax: payload.maxPax ?? 500,
          isSplCompliant: payload.isSplCompliant ?? true,
          audioActive: payload.audioActive ?? false,
          pointerX: 0,
          pointerY: 0,
          pointerActive: false,
          scrollOffset: 0,
          particles: [],
          phase: 0,
          running: false,
          frameId: 0,
          lastFrameMs: 0,
        };

        applyCanvasSize(state, payload.width, payload.height, payload.devicePixelRatio);
        renderFrame(state);
        activeState = state;
        post({ type: 'ready', mode: state.mode });
        break;
      }
      case 'resize': {
        const state = activeState;
        if (state === null) return;
        applyCanvasSize(state, payload.width, payload.height, payload.devicePixelRatio);
        if (!state.running) renderFrame(state);
        break;
      }
      case 'params': {
        const state = activeState;
        if (state === null) return;
        if (payload.amplitude !== undefined) state.amplitude = payload.amplitude;
        if (payload.pax !== undefined) state.pax = payload.pax;
        if (payload.maxPax !== undefined) state.maxPax = payload.maxPax;
        if (payload.isSplCompliant !== undefined) state.isSplCompliant = payload.isSplCompliant;
        if (payload.audioActive !== undefined) state.audioActive = payload.audioActive;
        if (!state.running) renderFrame(state);
        break;
      }
      case 'pointer': {
        const state = activeState;
        if (state === null) return;
        state.pointerX = payload.x;
        state.pointerY = payload.y;
        state.pointerActive = payload.active;
        break;
      }
      case 'scroll': {
        const state = activeState;
        if (state === null) return;
        state.scrollOffset = payload.scrollY;
        break;
      }
      case 'animate': {
        const state = activeState;
        if (state === null) return;
        if (payload.running && !state.running) {
          state.running = true;
          scheduleLoop(state);
        } else if (!payload.running) {
          state.running = false;
          if (state.frameId !== 0) {
            workerScope.cancelAnimationFrame(state.frameId);
            state.frameId = 0;
          }
        }
        break;
      }
      case 'dispose': {
        if (activeState !== null) {
          disposeState(activeState);
          activeState = null;
        }
        workerScope.close();
        break;
      }
      default:
        break;
    }
  } catch (error) {
    post({
      type: 'error',
      message: error instanceof Error ? error.message : 'acoustic-worker-failure',
    });
  }
});
