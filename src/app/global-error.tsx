'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Home, RefreshCw, ShieldAlert } from 'lucide-react';

type GlobalErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error('[EAR_GLOBAL_ERROR]', error?.digest ?? 'unknown');
  }, [error]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#080807] text-[#F4F1EA] flex flex-col items-center justify-center p-6 text-center font-sans selection:bg-[#FFEEC8] selection:text-[#080807]">
      <div className="relative z-10 w-full max-w-lg space-y-6 rounded-[2px] border border-[#FFEEC8]/40 bg-[#080807] p-8 md:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[2px] border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 text-[#FFEEC8]">
          <ShieldAlert size={28} aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.26em] text-[#FFEEC8]">
            Productora EAR · Recuperación
          </span>
          <h1 className="font-serif text-3xl text-[#FFFBF2] md:text-4xl">
            Incidencia temporal contenida
          </h1>
          <p className="text-sm leading-relaxed text-[#BDBAB3]">
            Hemos interceptado una incidencia momentánea para proteger tu sesión. Puedes reintentar o continuar directamente por nuestro catálogo y configurador.
          </p>
        </div>

        {error?.digest ? (
          <div className="rounded-[2px] border border-white/10 bg-black/50 px-3 py-1.5 font-mono text-[10px] text-[#8E8A80]">
            Referencia: {error.digest}
          </div>
        ) : null}

        <div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            onClick={() => reset()}
            className="flex w-full items-center justify-center gap-2 rounded-[2px] bg-[#FFEEC8] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[#080807] transition-colors hover:bg-[#f5c83b] sm:w-auto"
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Reintentar</span>
          </button>

          <Link
            href="/"
            className="flex w-full items-center justify-center gap-2 rounded-[2px] border border-white/15 px-5 py-3 font-mono text-xs uppercase tracking-wider text-[#F4F1EA] transition-colors hover:border-[#FFEEC8] sm:w-auto"
          >
            <Home size={14} aria-hidden="true" />
            <span>Inicio</span>
          </Link>

          <Link
            href="/proveedores"
            className="flex w-full items-center justify-center rounded-[2px] border border-white/15 px-5 py-3 font-mono text-xs uppercase tracking-wider text-[#F4F1EA] transition-colors hover:border-[#FFEEC8] sm:w-auto"
          >
            Proveedores
          </Link>

          <Link
            href="/presupuesto"
            className="flex w-full items-center justify-center rounded-[2px] border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 px-5 py-3 font-mono text-xs uppercase tracking-wider text-[#FFEEC8] transition-colors hover:bg-[#FFEEC8]/20 sm:w-auto"
          >
            Presupuesto
          </Link>
        </div>
      </div>
    </div>
  );
}
