"use client";

/**
 * ════════════════════════════════════════════════════════════════════════════
 * CONTROL GENERAL DEL MODO DEL ASISTENTE — PANEL DE ADMINISTRACIÓN
 * ════════════════════════════════════════════════════════════════════════════
 * Permite al Director elegir CUALQUIER rol (proveedor, artista, terapeuta,
 * afiliado u otros) por su identificador y encender o apagar el agente
 * operativo en un clic, sin tocar el plan del rol.
 *
 * El selector de la lista es sólo un atajo cómodo: el campo de texto admite
 * cualquier slug del ecosistema, de modo que un rol que aún no esté paginado en
 * la tabla también puede recibir su muestra puntual.
 *
 * La verdad la dicta el servidor: `AssistantModeSelector` pinta el modo
 * EFECTIVO devuelto por el punto de enlace protegido, nunca una suposición.
 * ════════════════════════════════════════════════════════════════════════════
 */

import React, { useMemo, useState } from 'react';
import { AssistantModeSelector } from './AssistantModeSelector';

interface RoleOptionSource {
  readonly id?: string | undefined;
  readonly slug?: string | undefined;
  readonly name?: string | undefined;
}

interface RoleOption {
  readonly slug: string;
  readonly name: string;
}

interface AssistantGeneralRolePickerProps {
  readonly providers: readonly RoleOptionSource[];
}

/** Espejo de la normalización del servidor (presentación, no fuente de verdad). */
function toRoleSlug(primary: string | undefined, fallback: string): string {
  const source = primary !== undefined && primary.trim().length > 0 ? primary : fallback;
  return source
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function AssistantGeneralRolePicker({ providers }: AssistantGeneralRolePickerProps): React.ReactElement {
  const options = useMemo<readonly RoleOption[]>(() => {
    const seen = new Set<string>();
    const list: RoleOption[] = [];
    for (const item of providers) {
      const name: string = typeof item.name === 'string' ? item.name.trim() : '';
      if (name.length === 0) continue;
      const slug: string = toRoleSlug(item.slug ?? item.id, name);
      if (slug.length < 2 || seen.has(slug)) continue;
      seen.add(slug);
      list.push({ slug, name });
      if (list.length >= 300) break;
    }
    return list;
  }, [providers]);

  const [selectedSlug, setSelectedSlug] = useState<string>('');
  const [manualSlug, setManualSlug] = useState<string>('');

  const activeSlug: string = manualSlug.trim().length > 0 ? toRoleSlug(manualSlug, '') : selectedSlug;
  const activeName: string =
    options.find((option) => option.slug === activeSlug)?.name ?? (manualSlug.trim().length > 0 ? manualSlug.trim() : '');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      <div className="space-y-2 font-mono">
        <label className="text-[10px] text-zinc-400 uppercase tracking-wider block" htmlFor="assistant-role-select">
          Rol del ecosistema (proveedor, artista, terapeuta, afiliado…)
        </label>
        <select
          id="assistant-role-select"
          value={selectedSlug}
          onChange={(event) => {
            setSelectedSlug(event.target.value);
            setManualSlug('');
          }}
          className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-xs text-white focus:outline-none focus:border-[#ecb613]"
        >
          <option value="">— Selecciona un rol de la lista —</option>
          {options.map((option) => (
            <option key={option.slug} value={option.slug}>
              {option.name}
            </option>
          ))}
        </select>
        <label className="text-[10px] text-zinc-400 uppercase tracking-wider block" htmlFor="assistant-role-slug">
          O escribe el identificador de cualquier rol
        </label>
        <input
          id="assistant-role-slug"
          type="text"
          value={manualSlug}
          onChange={(event) => {
            setManualSlug(event.target.value);
            setSelectedSlug('');
          }}
          placeholder="ej. edwin-agudelo"
          className="w-full px-3 py-2 rounded-xl bg-black/60 border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#ecb613]"
        />
      </div>

      {activeSlug.length >= 2 ? (
        <AssistantModeSelector key={activeSlug} slug={activeSlug} label={activeName} />
      ) : (
        <div className="p-4 rounded-2xl bg-[#09090d]/80 border border-white/10 font-mono text-[11px] text-zinc-500 flex items-center">
          Selecciona o escribe un rol para ver su modo vigente y activar el agente en pruebas.
        </div>
      )}
    </div>
  );
}

export default AssistantGeneralRolePicker;
