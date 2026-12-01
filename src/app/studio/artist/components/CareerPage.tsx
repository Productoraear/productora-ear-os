/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · CROMO DE VISTA (W53_T19..T23) · Server Component reutilizable
 * ════════════════════════════════════════════════════════════════════════════
 * Presentación compartida de los departamentos del estudio: estado honesto (AF-1),
 * tarjetas KPI y secciones con cabecera. Sin hooks → seguro en Server Components.
 * Estética: fondo #030305, un acento (#ecb613), cero emojis (INV-21), cero `any`.
 * ════════════════════════════════════════════════════════════════════════════
 */
import type { ReactNode } from 'react';

export type SourceState = 'live' | 'demo' | 'unavailable';

export function StatusBadge({ source }: { source: SourceState }) {
  if (source === 'live') {
    return (
      <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 font-mono text-[10px] font-bold text-emerald-400">
        source: live
      </span>
    );
  }
  if (source === 'demo') {
    return (
      <span className="rounded-full border border-[#ecb613]/25 bg-[#ecb613]/10 px-3 py-1 font-mono text-[10px] font-bold text-[#ecb613]">
        source: demo
      </span>
    );
  }
  return (
    <span className="rounded-full border border-red-500/20 bg-red-500/10 px-3 py-1 font-mono text-[10px] font-bold text-red-400">
      source: unavailable
    </span>
  );
}

export function Card({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-3xl border border-white/5 bg-white/[0.02] p-5">
      {icon !== undefined && (
        <div className="mb-4 inline-flex rounded-xl bg-white/5 p-2.5 text-[#ecb613]">{icon}</div>
      )}
      {children}
    </div>
  );
}

export function KpiLabel({ children }: { children: ReactNode }) {
  return <p className="text-[9px] font-black uppercase tracking-widest text-white/40">{children}</p>;
}

export function KpiValue({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-2xl font-black italic tracking-tighter">{children}</p>;
}

export function KpiHint({ children }: { children: ReactNode }) {
  return <p className="mt-1 text-[9px] text-white/30">{children}</p>;
}

export function SectionCard({
  icon,
  title,
  footer,
  children,
}: {
  icon?: ReactNode;
  title: string;
  footer?: string;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-3xl border border-white/5 bg-white/[0.02]">
      <header className="flex items-center gap-2.5 border-b border-white/5 px-5 py-4">
        {icon !== undefined && <span className="text-[#ecb613]">{icon}</span>}
        <h3 className="text-xs font-black uppercase tracking-wider">{title}</h3>
      </header>
      <div className="p-5">{children}</div>
      {footer !== undefined && (
        <footer className="border-t border-white/5 bg-white/[0.01] px-5 py-3 text-[9px] leading-relaxed text-white/30">
          {footer}
        </footer>
      )}
    </section>
  );
}

export function EmptyInline({ message }: { message: string }) {
  return <p className="text-xs leading-relaxed text-white/35">{message}</p>;
}

export const FIELD_CLASS =
  'w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white/80 placeholder:text-white/30 outline-none focus:border-[#ecb613]/50';

/** Formateador monetario determinista para céntimos (0 `any`, sin Intl). */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(cents));
  const units = Math.floor(abs / 100);
  const decimals = abs % 100;
  return `${sign}${units},${decimals.toString().padStart(2, '0')} €`;
}

export function formatDateOnly(iso: string | null): string {
  if (iso === null) return 'Sin fecha';
  const date = new Date(iso);
  return `${date.getDate().toString().padStart(2, '0')}/${(date.getMonth() + 1)
    .toString()
    .padStart(2, '0')}/${date.getFullYear()}`;
}

/** Skeleton genérico de geometría fija (INV-18), usado por todas las vistas. */
export function CareerSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-8" aria-busy="true">
      <div className="animate-pulse space-y-2">
        <div className="h-8 w-64 rounded-lg bg-white/[0.06]" />
        <div className="h-3 w-80 rounded-lg bg-white/[0.06]" />
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="animate-pulse rounded-3xl border border-white/5 bg-white/[0.02] p-5">
            <div className="mb-4 h-10 w-10 rounded-xl bg-white/[0.06]" />
            <div className="h-3 w-28 rounded-lg bg-white/[0.06]" />
            <div className="mt-3 h-7 w-20 rounded-lg bg-white/[0.06]" />
          </div>
        ))}
      </div>
      <div className="animate-pulse rounded-3xl border border-white/5 bg-white/[0.02] p-5">
        <div className="mb-4 h-3 w-40 rounded-lg bg-white/[0.06]" />
        <div className="space-y-3">
          {Array.from({ length: rows }).map((_, index) => (
            <div key={index} className="h-9 w-full rounded-lg bg-white/[0.06]" />
          ))}
        </div>
      </div>
    </div>
  );
}