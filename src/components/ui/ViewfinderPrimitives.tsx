'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { Crosshair, Volume2, VolumeX } from 'lucide-react';
import { useOptionalSceneDirector } from '@/components/home/SceneDirectorProvider';
import { PublicCommandPalette } from '@/components/search/PublicCommandPalette';

/**
 * Mira de enfoque GPU (translate3d) en dispositivos con puntero fino (@media (pointer: fine)):
 * - Sobre tarjetas multimedia, CTAs o enlaces de imagen: retícula 64×64px (scale 2.4 -> 1),
 *   velo backdrop-filter: blur(18px), 4 esquinas #FFEEC8 y etiqueta AF Lock.
 * - Lejos de medios/enlaces: mira limpia discreta.
 */
export function ViewfinderCursor(): React.JSX.Element | null {
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const reticleRef = useRef<HTMLDivElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const finePointer = window.matchMedia('(pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const updateState = () => {
      setEnabled(finePointer.matches && !reducedMotion.matches);
    };
    updateState();

    finePointer.addEventListener('change', updateState);
    reducedMotion.addEventListener('change', updateState);
    return () => {
      finePointer.removeEventListener('change', updateState);
      reducedMotion.removeEventListener('change', updateState);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let rafId = 0;
    let targetX = -120;
    let targetY = -120;
    let locked = false;
    let lockCategory = 'AF Lock';
    let insideViewport = false;

    const render = () => {
      rafId = 0;
      const el = cursorRef.current;
      const reticle = reticleRef.current;
      const label = labelRef.current;
      if (!el || !reticle || !label) return;
      el.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
      el.style.opacity = insideViewport ? '1' : '0';
      reticle.style.transform = locked ? 'scale(1)' : 'scale(2.4)';
      reticle.style.backdropFilter = locked ? 'blur(18px)' : 'none';
      reticle.style.opacity = locked ? '1' : '0';
      label.textContent = lockCategory;
      label.style.opacity = locked ? '1' : '0';
    };

    const onMove = (e: PointerEvent) => {
      if (document.visibilityState !== 'visible') return;
      const target = e.target;
      let mediaEl: HTMLElement | null = null;
      if (target instanceof HTMLElement && !target.closest('[role="dialog"], [data-no-focus-pull="true"]')) {
        const candidate = target.closest<HTMLElement>('a, button, img, video, [data-viewfinder-media="true"]');
        if (candidate) {
          if (candidate.tagName === 'IMG' || candidate.tagName === 'VIDEO') {
            const rect = candidate.getBoundingClientRect();
            if (rect.width >= 48 && rect.height >= 48) {
              mediaEl = candidate;
            }
          } else {
            mediaEl = candidate;
          }
        }
      }
      insideViewport = true;
      targetX = e.clientX;
      targetY = e.clientY;
      locked = Boolean(mediaEl);
      lockCategory =
        mediaEl?.getAttribute('data-viewfinder-label') || 'AF Lock';
      if (!rafId) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    const onLeave = () => {
      insideViewport = false;
      if (!rafId) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseleave', onLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div
      ref={cursorRef}
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[90] -ml-8 -mt-8 hidden h-16 w-16 items-center justify-center opacity-0 transition-opacity duration-200 md:flex"
      style={{ willChange: 'transform, opacity' }}
    >
      <div
        ref={reticleRef}
        className="relative flex h-16 w-16 items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{ transform: 'scale(2.4)' }}
      >
        <span className="absolute left-0 top-0 h-2.5 w-2.5 border-l border-t border-[#FFEEC8]" />
        <span className="absolute right-0 top-0 h-2.5 w-2.5 border-r border-t border-[#FFEEC8]" />
        <span className="absolute bottom-0 left-0 h-2.5 w-2.5 border-b border-l border-[#FFEEC8]" />
        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 border-b border-r border-[#FFEEC8]" />
        <Crosshair strokeWidth={1.25} className="h-3.5 w-3.5 text-[#FFEEC8]/85" />
      </div>
      <span
        ref={labelRef}
        className="pointer-events-none absolute -bottom-5 whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.14em] text-[#FFEEC8] opacity-0 transition-opacity duration-200"
      >
        AF Lock
      </span>
    </div>
  );
}

interface ScrollTelemetryRulerProps {
  sectionIds?: string[];
}

const DEFAULT_SECTIONS = [
  'interprete',
  'videos',
  'formatos',
  'galeria',
  'contratacion-epk',
];

/**
 * Reglas HUD laterales duales (izquierda y derecha, hidden xl:flex) con progreso SC 01 / 05
 * moviéndose en sentidos opuestos al hacer scroll (GPU translate3d, respects reduced-motion).
 */
export function ScrollTelemetryRuler({
  sectionIds = DEFAULT_SECTIONS,
}: ScrollTelemetryRulerProps): React.JSX.Element | null {
  const pathname = usePathname() || '/';
  const isExcluded =
    pathname.startsWith('/admin') ||
    pathname.startsWith('/portal') ||
    pathname.startsWith('/panel') ||
    pathname.startsWith('/login');
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const userInteractedRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastSoundIndexRef = useRef(0);

  const playSubtleShutterTick = useCallback(() => {
    if (muted || !userInteractedRef.current || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try {
      const AudioCtx = window.AudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1150, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(420, ctx.currentTime + 0.028);
      gain.gain.setValueAtTime(0.015, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.03);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.032);
    } catch {
      // Ignore Web Audio restrictions cleanly
    }
  }, [muted]);

  useEffect(() => {
    const markInteracted = () => {
      userInteractedRef.current = true;
    };
    window.addEventListener('pointerdown', markInteracted, { once: true, passive: true });
    window.addEventListener('keydown', markInteracted, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', markInteracted);
      window.removeEventListener('keydown', markInteracted);
    };
  }, []);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let rafId = 0;
    const onScroll = () => {
      if (rafId || document.visibilityState !== 'visible') return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const maxScroll = Math.max(
          1,
          document.documentElement.scrollHeight - window.innerHeight
        );
        const pct = Math.min(1, Math.max(0, window.scrollY / maxScroll));
        setScrollProgress(pct);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (document.visibilityState !== 'visible') return;
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = sectionIds.indexOf(entry.target.id);
            if (idx !== -1) {
              setActiveIndex(idx);
              if (idx !== lastSoundIndexRef.current) {
                lastSoundIndexRef.current = idx;
                playSubtleShutterTick();
              }
            }
          }
        }
      },
      { rootMargin: '-35% 0px -45% 0px', threshold: 0.01 }
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [sectionIds, playSubtleShutterTick]);

  const sceneCtx = useOptionalSceneDirector();
  if (isExcluded) return null;
  const total = sceneCtx ? sceneCtx.totalScenes : sectionIds.length;
  const currentLabel = String(sceneCtx ? sceneCtx.activeSceneIndex : activeIndex + 1).padStart(2, '0');
  const totalLabel = String(total).padStart(3, '0');

  const leftTranslateY = Math.round(-scrollProgress * 514);
  const rightTranslateY = Math.round(-1100 + scrollProgress * 514);
  const hudMarks = Array.from({ length: 48 }, (_, idx) => {
    const val = idx * 5;
    const isMajor = val % 10 === 0 && val <= 220;
    return { idx, val, isMajor };
  });

  return (
    <>
      {/* Barra Lateral Izquierda (Camera HUD 0..220 · Counter-Scroll hacia arriba) */}
      <aside
        aria-hidden="true"
        className="pointer-events-none fixed left-3 top-1/2 z-30 hidden h-[382px] w-[30px] -translate-y-1/2 overflow-hidden opacity-55 lg:block xl:left-[18px]"
      >
        <div
          className="flex h-[2208px] w-[30px] flex-col justify-between py-2 motion-reduce:transform-none"
          style={{ transform: `translate3d(0, ${leftTranslateY}px, 0)` }}
        >
          {hudMarks.map((mark) => (
            <div key={`hud-l-${mark.idx}`} className="flex items-center gap-1">
              <span
                className="h-[1px] bg-[#FFFBF2]/70"
                style={{ width: mark.isMajor ? '10px' : '5px' }}
              />
              {mark.isMajor && (
                <span className="font-mono text-[10px] leading-[1.2] tracking-[0.08em] text-[#BDBAB3] tabular-nums">
                  {mark.val}
                </span>
              )}
            </div>
          ))}
        </div>
      </aside>

      {/* Barra Lateral Derecha (Camera HUD 0..220 · Counter-Scroll hacia abajo) */}
      <aside
        aria-hidden="true"
        className="pointer-events-none fixed right-3 top-1/2 z-30 hidden h-[382px] w-[30px] -translate-y-1/2 overflow-hidden opacity-55 lg:block xl:right-[18px]"
      >
        <div
          className="flex h-[2208px] w-[30px] flex-col justify-between py-2 motion-reduce:transform-none"
          style={{ transform: `translate3d(0, ${rightTranslateY}px, 0)` }}
        >
          {hudMarks.map((mark) => (
            <div key={`hud-r-${mark.idx}`} className="flex items-center justify-end gap-1">
              {mark.isMajor && (
                <span className="font-mono text-[10px] leading-[1.2] tracking-[0.08em] text-[#BDBAB3] tabular-nums">
                  {mark.val}
                </span>
              )}
              <span
                className="h-[1px] bg-[#FFFBF2]/70"
                style={{ width: mark.isMajor ? '10px' : '5px' }}
              />
            </div>
          ))}
        </div>
      </aside>

      {/* Control discreto de micro-sonido de cámara + Timecode Scrubber + CTA Contextual */}
      <div className="fixed bottom-6 left-5 z-30 hidden items-center gap-2 lg:flex">
        <button
          type="button"
          onClick={() => sceneCtx?.toggleScrubber()}
          className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-[#2B2A26] bg-[#080807]/90 px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#FFEEC8] hover:border-[#FFEEC8]/60"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#FFEEC8]" />
          <span className="tabular-nums">SC {currentLabel} / {totalLabel}</span>
        </button>
        {sceneCtx?.activeScene && (
          <Link
            href={sceneCtx.activeScene.ctaHref}
            className="inline-flex h-7 items-center rounded-[2px] border border-[#2B2A26] bg-[#11110F]/90 px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#FFFBF2] hover:border-[#FFEEC8]/60 hover:text-[#FFEEC8]"
          >
            {sceneCtx.activeScene.ctaLabel}
          </Link>
        )}
        <button
          type="button"
          onClick={() => setMuted((prev) => !prev)}
          aria-label={muted ? 'Activar micro-sonido de cámara' : 'Silenciar micro-sonido de cámara'}
          className="inline-flex h-7 w-7 items-center justify-center rounded-[2px] border border-white/15 bg-[#080807]/85 text-[#FFFBF2]/70 transition-colors hover:border-[#FFEEC8]/60 hover:text-[#FFEEC8]"
        >
            {muted ? (
              <VolumeX strokeWidth={1.5} className="h-3.5 w-3.5" />
            ) : (
              <Volume2 strokeWidth={1.5} className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
    </>
  );
}

interface FocusPullFrameProps {
  children: React.ReactNode;
  className?: string;
  label?: string;
  categoryCode?: string;
  isHeroLcp?: boolean;
}

/**
 * Contenedor Focus Pull (reposo con blur(16px) opcional en no-LCP -> enfoque nítido
 * blur(0px) en 1.4s cubic-bezier(0.16, 1, 0.3, 1), velo backdrop-filter blur(18px) que
 * se desvanece a opacity 0 en hover/focus, retícula 64x64 scale(2.4)->scale(1) y AF Lock).
 * Nunca desenfoca al hacer hover.
 */
export function FocusPullFrame({
  children,
  className = '',
  label,
  categoryCode,
  isHeroLcp = false,
}: FocusPullFrameProps): React.JSX.Element {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [focused, setFocused] = useState(isHeroLcp);
  const [inView, setInView] = useState(isHeroLcp);

  useEffect(() => {
    if (isHeroLcp) {
      setFocused(true);
      setInView(true);
      return;
    }
    const el = frameRef.current;
    if (!el) return;
    if (
      typeof IntersectionObserver === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setFocused(true);
      setInView(true);
      return;
    }

    let revealed = false;
    let scrollFallbackTimer: number | null = null;

    const reveal = () => {
      if (revealed) return;
      revealed = true;
      setInView(true);
      setFocused(true);
      observer.disconnect();
      window.removeEventListener('scroll', onScrollFallback);
      if (scrollFallbackTimer !== null) {
        window.clearTimeout(scrollFallbackTimer);
        scrollFallbackTimer = null;
      }
    };

    // Autofoco cinematográfico Vareno: solo revela al entrar en viewport.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            reveal();
            break;
          }
        }
      },
      { threshold: 0.06, rootMargin: '0px 0px -30px 0px' }
    );

    const onScrollFallback = () => {
      if (revealed || scrollFallbackTimer !== null) return;
      scrollFallbackTimer = window.setTimeout(() => {
        scrollFallbackTimer = null;
        if (revealed) return;
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight + 80 && rect.bottom > -80) {
          reveal();
        }
      }, 350);
    };

    observer.observe(el);
    window.addEventListener('scroll', onScrollFallback, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScrollFallback);
      if (scrollFallbackTimer !== null) {
        window.clearTimeout(scrollFallbackTimer);
      }
    };
  }, [isHeroLcp]);

  const badgeText = categoryCode || label || 'AF Lock';

  return (
    <div
      ref={frameRef}
      data-focus-pull-frame="true"
      data-focused={focused ? 'true' : 'false'}
      data-af-inview={inView ? 'true' : 'false'}
      data-viewfinder-media="true"
      data-viewfinder-label={badgeText}
      className={`ear-focus-pull-frame group relative overflow-hidden bg-[#080807] ${className}`}
    >
      <div className="ear-focus-media h-full w-full">
        {children}
      </div>

      <div
        aria-hidden="true"
        className="ear-focus-veil pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080807]/82 via-[#080807]/20 to-[#080807]/25"
      />

      <div
        aria-hidden="true"
        className="ear-focus-reticle pointer-events-none absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
      >
        <span className="absolute left-0 top-0 h-2.5 w-2.5 border-l border-t border-[#FFEEC8]" />
        <span className="absolute right-0 top-0 h-2.5 w-2.5 border-r border-t border-[#FFEEC8]" />
        <span className="absolute bottom-0 left-0 h-2.5 w-2.5 border-b border-l border-[#FFEEC8]" />
        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 border-b border-r border-[#FFEEC8]" />
      </div>

      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-2.5 h-3 w-3 border-l border-t border-[#FFEEC8]/85 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 top-2.5 h-3 w-3 border-r border-t border-[#FFEEC8]/85 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 left-2.5 h-3 w-3 border-b border-l border-[#FFEEC8]/85 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 right-2.5 h-3 w-3 border-b border-r border-[#FFEEC8]/85 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100"
      />

      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-4 top-3.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#FFEEC8] opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100"
      >
        {badgeText} · AF Lock
      </span>
    </div>
  );
}

export const FocusPullMedia = FocusPullFrame;

const PRIVATE_PREFIXES = ['/admin', '/portal', '/panel', '/login'];

/** Banda de autofoco Vareno (Fase 0): 64 % central del viewport, 35 % visible. */
const AF_INVIEW_ROOT_MARGIN = '-18% 0px -18% 0px';
const AF_INVIEW_THRESHOLD = 0.35;

/**
 * Montaje global único en capa pública para activar ViewfinderCursor y Focus Pull
 * en todas las fotografías y vídeos (>= 48px), excluyendo paneles privados y modales.
 */
export function ViewfinderGlobalMount(): React.JSX.Element | null {
  const pathname = usePathname() || '/';
  const isPrivate = PRIVATE_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  useEffect(() => {
    if (isPrivate) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const inViewObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const visible = entry.isIntersecting && entry.intersectionRatio >= AF_INVIEW_THRESHOLD;
          (entry.target as HTMLElement).setAttribute('data-af-inview', visible ? 'true' : 'false');
        }
      },
      { rootMargin: AF_INVIEW_ROOT_MARGIN, threshold: [0, AF_INVIEW_THRESHOLD] }
    );
    const tagPublicMedia = () => {
      const nodes = document.querySelectorAll<HTMLElement>('main img, main video');
      for (const node of nodes) {
        if (node.closest('[role="dialog"], [data-no-focus-pull="true"], [data-focus-pull-frame="true"]')) {
          continue;
        }
        const rect = node.getBoundingClientRect();
        if ((rect.width > 0 && rect.width < 48) || (rect.height > 0 && rect.height < 48)) {
          continue;
        }
        if (node.classList.contains('ear-public-media-item')) continue;
        node.classList.add('ear-public-media-item');
        if (!node.getAttribute('data-viewfinder-media')) {
          node.setAttribute('data-viewfinder-media', 'true');
        }
        if (reduceMotion) {
          node.setAttribute('data-af-inview', 'true');
        } else {
          inViewObserver.observe(node);
        }
      }
    };

    tagPublicMedia();
    const observer = new MutationObserver(() => {
      tagPublicMedia();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      inViewObserver.disconnect();
    };
  }, [isPrivate, pathname]);

  if (isPrivate) return null;
  return (
    <>
      <ViewfinderCursor />
      <ScrollTelemetryRuler />
      <PublicCommandPalette />
    </>
  );
}
