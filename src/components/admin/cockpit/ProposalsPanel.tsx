'use client';

/**
 * 📄 PANEL · PROPUESTAS (Modo Operación)
 * ───────────────────────────────────────────────────────────────────────────
 * No inventa: la lista de propuestas vive en `/admin/propuestas` (ruta viva con
 * su propio filtrado y detalle). Aquí se ofrece la acción real de crear una
 * nueva con el dictado de campo (`/admin/propuestas/nueva`) y el atajo al listado.
 */

import React from 'react';
import { FileText, Mic } from 'lucide-react';
import type { CockpitContext } from './cockpit-preferences';

export default function ProposalsPanel({ context }: { context: CockpitContext | null }) {
  const seed = context ? `?contexto=${encodeURIComponent(context.label)}` : '';

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[11px] leading-relaxed text-zinc-400">
        Crea una propuesta dictándola en voz alta o revísalas todas en su pantalla dedicada. Cada
        propuesta genera un enlace propio que el cliente puede abrir.
      </p>

      <div className="grid gap-2 sm:grid-cols-2">
        <a
          href={`/admin/propuestas/nueva${seed}`}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#ecb613] px-3 text-xs font-bold text-black hover:bg-[#d8a40f]"
        >
          <Mic className="h-4 w-4" aria-hidden="true" />
          Nueva propuesta dictada
        </a>
        <a
          href="/admin/propuestas"
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-3 text-xs font-bold text-zinc-100 hover:bg-white/10"
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          Ver todas las propuestas
        </a>
      </div>

      {context ? (
        <p className="rounded-lg border border-[#ecb613]/30 bg-[#ecb613]/[0.06] px-2.5 py-2 text-[11px] text-[#ecb613]">
          Se abrirá con el contexto «{context.label}» ya cargado.
        </p>
      ) : (
        <p className="rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-2 text-[11px] text-zinc-500">
          Selecciona un evento o un proveedor en otro panel para pre-cargar la propuesta.
        </p>
      )}
    </div>
  );
}
