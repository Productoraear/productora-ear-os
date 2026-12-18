'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, X } from 'lucide-react';

export interface SceneDescriptor {
  readonly id: string;
  readonly slug: string;
  readonly label: string;
  readonly ctaLabel: string;
  readonly ctaHref: string;
}

interface RegisteredScene extends SceneDescriptor {
  readonly element: HTMLElement;
}

interface SceneDirectorContextValue {
  readonly scenes: readonly SceneDescriptor[];
  readonly activeSceneIndex: number;
  readonly totalScenes: number;
  readonly formattedCode: string;
  readonly activeScene: SceneDescriptor | null;
  readonly isScrubberOpen: boolean;
  readonly registerScene: (scene: SceneDescriptor, element: HTMLElement) => void;
  readonly unregisterScene: (id: string) => void;
  readonly openScrubber: () => void;
  readonly closeScrubber: () => void;
  readonly toggleScrubber: () => void;
  readonly jumpToScene: (id: string) => void;
}

const SceneDirectorContext = createContext<SceneDirectorContextValue | null>(null);

export function useOptionalSceneDirector(): SceneDirectorContextValue | null {
  return useContext(SceneDirectorContext);
}

function formatSceneCode(index1Based: number, total: number): string {
  const cur = String(Math.max(1, index1Based)).padStart(2, '0');
  const tot = String(Math.max(1, total)).padStart(3, '0');
  return `SC ${cur} / ${tot}`;
}

export function SceneDirectorProvider({
  children,
}: {
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const registryRef = useRef<Map<string, RegisteredScene>>(new Map());
  const [orderedScenes, setOrderedScenes] = useState<RegisteredScene[]>([]);
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null);
  const [isScrubberOpen, setIsScrubberOpen] = useState(false);

  const syncOrderedScenes = useCallback(() => {
    const list = Array.from(registryRef.current.values()).sort((a, b) => {
      if (a.element === b.element) return 0;
      const pos = a.element.compareDocumentPosition(b.element);
      return pos & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
    setOrderedScenes(list);
    setActiveSceneId((prev) => prev ?? list[0]?.id ?? null);
  }, []);

  const registerScene = useCallback(
    (scene: SceneDescriptor, element: HTMLElement) => {
      registryRef.current.set(scene.id, { ...scene, element });
      syncOrderedScenes();
    },
    [syncOrderedScenes],
  );

  const unregisterScene = useCallback(
    (id: string) => {
      if (registryRef.current.delete(id)) {
        syncOrderedScenes();
      }
    },
    [syncOrderedScenes],
  );

  useEffect(() => {
    if (orderedScenes.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (document.visibilityState !== 'visible') return;
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const matched = orderedScenes.find((s) => s.element === entry.target);
            if (matched) {
              setActiveSceneId(matched.id);
              break;
            }
          }
        }
      },
      { rootMargin: '-40% 0px -40% 0px', threshold: 0.01 },
    );

    for (const s of orderedScenes) {
      observer.observe(s.element);
    }

    return () => observer.disconnect();
  }, [orderedScenes]);

  const activeIdx0 = useMemo(() => {
    if (!activeSceneId) return 0;
    const idx = orderedScenes.findIndex((s) => s.id === activeSceneId);
    return idx >= 0 ? idx : 0;
  }, [orderedScenes, activeSceneId]);

  const activeSceneIndex = orderedScenes.length > 0 ? activeIdx0 + 1 : 1;
  const totalScenes = Math.max(1, orderedScenes.length);
  const formattedCode = formatSceneCode(activeSceneIndex, totalScenes);
  const activeScene = orderedScenes[activeIdx0] ?? null;

  // B. Precarga inteligente N+1 + telemetría ligera de entrada
  useEffect(() => {
    const nextScene = orderedScenes[activeIdx0 + 1];
    if (nextScene) {
      const imgs = nextScene.element.querySelectorAll('img');
      imgs.forEach((img) => {
        img.loading = 'eager';
        img.setAttribute('data-af-inview', 'true');
        if (typeof img.decode === 'function') {
          void img.decode().catch(() => {});
        }
      });
    }

    if (activeScene && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('ear:scene-enter', {
          detail: {
            code: formattedCode,
            id: activeScene.id,
            label: activeScene.label,
          },
        }),
      );
    }
  }, [activeIdx0, orderedScenes, activeScene, formattedCode]);

  const jumpToScene = useCallback(
    (id: string) => {
      const target = orderedScenes.find((s) => s.id === id);
      if (!target) return;
      setIsScrubberOpen(false);
      target.element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', `#${target.slug}`);
      }
    },
    [orderedScenes],
  );

  const value = useMemo<SceneDirectorContextValue>(
    () => ({
      scenes: orderedScenes,
      activeSceneIndex,
      totalScenes,
      formattedCode,
      activeScene,
      isScrubberOpen,
      registerScene,
      unregisterScene,
      openScrubber: () => setIsScrubberOpen(true),
      closeScrubber: () => setIsScrubberOpen(false),
      toggleScrubber: () => setIsScrubberOpen((prev) => !prev),
      jumpToScene,
    }),
    [
      orderedScenes,
      activeSceneIndex,
      totalScenes,
      formattedCode,
      activeScene,
      isScrubberOpen,
      registerScene,
      unregisterScene,
      jumpToScene,
    ],
  );

  return (
    <SceneDirectorContext.Provider value={value}>
      {children}

      {isScrubberOpen && orderedScenes.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Índice de Escenas"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setIsScrubberOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-[2px] border border-[#2B2A26] bg-[#080807]/95 p-5 font-mono text-xs text-[#FFFBF2] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-[#2B2A26] pb-2.5">
              <span className="text-[11px] uppercase tracking-[0.08em] text-[#FFEEC8]">
                CAMERA HUD · ÍNDICE DE ESCENAS ({formattedCode})
              </span>
              <button
                type="button"
                onClick={() => setIsScrubberOpen(false)}
                aria-label="Cerrar índice de escenas"
                className="text-[#BDBAB3] hover:text-[#FFFBF2]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="max-h-[60vh] space-y-1 overflow-y-auto pr-1">
              {orderedScenes.map((scene, idx) => {
                const isCurrent = idx === activeIdx0;
                const code = formatSceneCode(idx + 1, totalScenes);
                return (
                  <li key={scene.id}>
                    <button
                      type="button"
                      onClick={() => jumpToScene(scene.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-[2px] px-3 py-2 text-left text-[11px] uppercase tracking-[0.08em] transition-colors ${
                        isCurrent
                          ? 'border border-[#FFEEC8]/40 bg-[#1A1A17] text-[#FFEEC8]'
                          : 'text-[#BDBAB3] hover:bg-[#11110F] hover:text-[#FFFBF2]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: isCurrent ? '#FFEEC8' : '#6F6C66' }}
                        />
                        <span className="tabular-nums">{code}</span>
                      </span>
                      <span className="truncate text-right">{scene.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </SceneDirectorContext.Provider>
  );
}

export function PublicSceneDirectorShell({
  children,
}: {
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const pathname = usePathname() || '/';
  const isAdminOrPrivate =
    pathname.startsWith('/admin') ||
    pathname.startsWith('/portal') ||
    pathname.startsWith('/panel') ||
    pathname.startsWith('/login');

  if (isAdminOrPrivate) {
    return <>{children}</>;
  }

  return <SceneDirectorProvider key={pathname}>{children}</SceneDirectorProvider>;
}

interface SceneRuleProps {
  readonly scene: SceneDescriptor;
}

export function SceneRule({ scene }: SceneRuleProps): React.JSX.Element {
  const ctx = useOptionalSceneDirector();
  const markerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = markerRef.current;
    if (!ctx || !el) return;
    ctx.registerScene(scene, el);
    return () => {
      ctx.unregisterScene(scene.id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.id, scene.slug, scene.label, scene.ctaHref, scene.ctaLabel]);

  const idx0 = ctx ? ctx.scenes.findIndex((s) => s.id === scene.id) : -1;
  const displayIndex = idx0 >= 0 ? idx0 + 1 : 1;
  const displayTotal = ctx ? ctx.totalScenes : 18;
  const isActive = ctx ? ctx.activeSceneIndex === displayIndex : false;
  const code = formatSceneCode(displayIndex, displayTotal);

  return (
    <div
      id={scene.slug}
      ref={markerRef}
      className="mx-auto mb-5 max-w-[1440px] border-t border-[#2B2A26] pt-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.08em]">
        <button
          type="button"
          onClick={() => ctx?.toggleScrubber()}
          className="inline-flex items-center gap-2 text-[#FFFBF2] hover:text-[#FFEEC8] transition-colors"
          aria-label={`Abrir índice de escenas (${code})`}
        >
          <span
            className="h-1.5 w-1.5 rounded-full transition-colors"
            style={{ backgroundColor: isActive ? '#FFEEC8' : '#6F6C66' }}
          />
          <span className="tabular-nums">{code}</span>
        </button>

        <span className="text-[#BDBAB3]">{scene.label}</span>

        <Link
          href={scene.ctaHref}
          className="inline-flex items-center gap-1 text-[#FFFBF2] hover:text-[#FFEEC8] transition-colors"
        >
          <span>{scene.ctaLabel}</span>
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
