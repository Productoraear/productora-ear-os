'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export interface VarenoFocusMediaProps {
  readonly img?: string;
  readonly alt?: string;
  readonly videoSrc?: string;
  readonly poster?: string;
  readonly width?: number;
  readonly height?: number;
  readonly priority?: boolean;
  readonly aspectClass?: string;
  readonly className?: string;
  readonly mediaClassName?: string;
  readonly badgeLabel?: string;
  readonly children?: React.ReactNode;
}

/**
 * Excepción 10 % Vareno: contenedor óptico exclusivo para imágenes y vídeos.
 * - Marco `rounded-none` (`0px`), imagen/vídeo limpio en reposo (`filter: none`).
 * - Entrada por scroll (`IntersectionObserver`, `threshold: 0.15`, `rootMargin: '300px 0px'`):
 *   de `blur(16px)` a `blur(0px)` en `1.4s cubic-bezier(0.16, 1, 0.3, 1)`.
 * - En `:hover` / `:focus-within`: capa `Shade` + visor `Focus Pull` (`backdrop-filter: blur(18px)`,
 *   retícula `64px × 64px` `scale(2.4) -> scale(1)` con esquinas `#FFEEC8`, punto central `4px × 4px`
 *   y etiqueta `AF LOCK` en `Fragment Mono`).
 */
export function VarenoFocusMedia({
  img,
  alt = '',
  videoSrc,
  poster,
  width = 800,
  height = 500,
  priority = false,
  aspectClass = 'aspect-[16/10]',
  className = '',
  mediaClassName = 'h-full w-full object-cover object-center transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]',
  badgeLabel = 'AF LOCK',
  children,
}: VarenoFocusMediaProps): React.JSX.Element {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [focused, setFocused] = useState(priority);

  useEffect(() => {
    if (priority) {
      setFocused(true);
      return;
    }
    const el = frameRef.current;
    if (!el) return;
    if (
      typeof IntersectionObserver === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setFocused(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setFocused(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.15, rootMargin: '300px 0px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [priority]);

  return (
    <div
      ref={frameRef}
      data-focus-pull-frame="true"
      data-focused={focused ? 'true' : 'false'}
      data-viewfinder-media="true"
      data-viewfinder-label={badgeLabel}
      className={`ear-focus-pull-frame group relative w-full overflow-hidden rounded-none bg-[#F9F9F9] ${aspectClass} ${className}`}
    >
      <div className="ear-focus-media h-full w-full">
        {children ? (
          children
        ) : videoSrc ? (
          <video
            src={videoSrc}
            poster={poster ?? img}
            muted
            loop
            playsInline
            autoPlay={priority}
            preload={priority ? 'auto' : 'metadata'}
            className={mediaClassName}
            style={{ filter: 'none' }}
          />
        ) : img ? (
          <img
            src={img}
            alt={alt}
            width={width}
            height={height}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : undefined}
            decoding={priority ? 'sync' : 'async'}
            className={mediaClassName}
            style={{ filter: 'none' }}
          />
        ) : null}
      </div>

      {/* Capa Shade en :hover / :focus-within */}
      <div
        aria-hidden="true"
        className="ear-focus-shade pointer-events-none absolute inset-0 bg-[#050609]/30"
      />

      {/* Retícula óptica Focus Pull 64x64px + punto central 4x4px #FFEEC8 */}
      <div
        aria-hidden="true"
        className="ear-focus-reticle pointer-events-none absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-none"
      >
        <span className="absolute left-0 top-0 h-2.5 w-2.5 border-l border-t border-[#FFEEC8]" />
        <span className="absolute right-0 top-0 h-2.5 w-2.5 border-r border-t border-[#FFEEC8]" />
        <span className="absolute bottom-0 left-0 h-2.5 w-2.5 border-b border-l border-[#FFEEC8]" />
        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 border-b border-r border-[#FFEEC8]" />
        <span className="h-1 w-1 rounded-none bg-[#FFEEC8]" />
      </div>

      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-3 rounded-[2px] border border-[#FFEEC8]/75 bg-[#050609]/85 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#FFEEC8] opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100"
      >
        {badgeLabel}
      </span>
    </div>
  );
}

export interface VarenoFocusCardProps {
  readonly href: string;
  readonly code: string;
  readonly category: string;
  readonly title: string;
  readonly summary: string;
  readonly img: string;
  readonly alt: string;
  readonly videoSrc?: string;
  readonly poster?: string;
  readonly width?: number;
  readonly height?: number;
  readonly priority?: boolean;
  readonly aspectClass?: string;
}

/**
 * Tarjeta editorial híbrida: 90 % base Spector luminosa (`#FFFFFF` / `#F9F9F9` / `#050609` / `#E5412D`
 * con `Plus Jakarta Sans` + `Fragment Mono`) + 10 % Vareno Focus Pull en la pieza de imagen/vídeo.
 */
export function VarenoFocusCard({
  href,
  code,
  category,
  title,
  summary,
  img,
  alt,
  videoSrc,
  poster,
  width = 800,
  height = 500,
  priority = false,
  aspectClass = 'aspect-[16/10]',
}: VarenoFocusCardProps): React.JSX.Element {
  return (
    <Link
      href={href}
      className="group block rounded-none border border-black/10 bg-[#FFFFFF] text-[#050609] transition-colors duration-300 hover:border-[#E5412D]/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5412D]"
    >
      <VarenoFocusMedia
        img={img}
        alt={alt}
        videoSrc={videoSrc}
        poster={poster}
        width={width}
        height={height}
        priority={priority}
        aspectClass={aspectClass}
      />

      <div className="flex items-start justify-between gap-4 border-t border-black/10 bg-[#FFFFFF] p-6">
        <div className="min-w-0 space-y-2">
          <span className="inline-block rounded-[2px] border border-[#E5412D]/25 bg-[#F9F9F9] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[#E5412D]">
            {code} / {category}
          </span>
          <h3 className="font-sans text-[24px] sm:text-[28px] font-semibold leading-[1.12] tracking-[-0.03em] text-[#050609] transition-colors duration-300 group-hover:text-[#E5412D]">
            {title}
          </h3>
          <p className="font-sans text-[15px] leading-[1.5] text-[#52565E]">
            {summary}
          </p>
        </div>
        <ArrowRight
          strokeWidth={1.5}
          aria-hidden="true"
          className="mt-2 h-5 w-5 shrink-0 text-[#050609]/50 transition-colors duration-300 group-hover:text-[#E5412D]"
        />
      </div>
    </Link>
  );
}
