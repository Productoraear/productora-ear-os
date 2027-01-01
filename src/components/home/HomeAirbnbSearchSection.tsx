'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Calendar, MapPin, Search, Sparkles, Users } from 'lucide-react';
import { SPAIN_PROVINCES } from '@/lib/constants/spain-regions-and-categories';
import { DynamicIntentSelector } from '@/components/catalog/DynamicIntentSelector';

export type SearchProfile = 'particular' | 'empresa' | 'ayuntamiento';

interface ServiceOption {
  readonly value: string;
  readonly label: string;
  readonly defaultProfile?: SearchProfile;
}

const SERVICE_OPTIONS: readonly ServiceOption[] = Object.freeze([
  { value: 'boda_gala', label: 'Boda completa', defaultProfile: 'particular' },
  { value: 'serenata_intima', label: 'Mariachis de gala', defaultProfile: 'particular' },
  { value: 'sonido-iluminacion', label: 'Sonido e iluminación' },
  { value: 'luces-navidad', label: 'Luces de Navidad (652 refs.)' },
  { value: 'artistas', label: 'Artista en directo' },
  { value: 'corporativo', label: 'Evento corporativo', defaultProfile: 'empresa' },
  { value: 'b2g_fiestas', label: 'Programación municipal (B2G)', defaultProfile: 'ayuntamiento' },
]);

const PROFILE_OPTIONS: ReadonlyArray<{
  readonly id: SearchProfile;
  readonly label: string;
}> = Object.freeze([
  { id: 'particular', label: 'Particular' },
  { id: 'empresa', label: 'Empresa' },
  { id: 'ayuntamiento', label: 'Ayuntamiento' },
]);

const GUEST_OPTIONS: ReadonlyArray<{
  readonly value: string;
  readonly label: string;
}> = Object.freeze([
  { value: '60', label: 'Hasta 80 invitados' },
  { value: '120', label: '80 – 150 invitados' },
  { value: '220', label: '150 – 300 invitados' },
  { value: '350', label: 'Más de 300 invitados' },
]);

export const HomeAirbnbSearchSection: React.FC = () => {
  const router = useRouter();
  const [perfil, setPerfil] = useState<SearchProfile>('particular');
  const [tipo, setTipo] = useState<string>('boda_gala');
  const [provincia, setProvincia] = useState<string>('');
  const [fecha, setFecha] = useState<string>('');
  const [invitados, setInvitados] = useState<string>('120');

  const handleIntentChange = (intentId: string) => {
    setTipo(intentId);
    if (intentId === 'b2g_fiestas' || intentId === 'vimume_clinico') {
      setPerfil('ayuntamiento');
    } else if (intentId === 'corporativo' || intentId === 'gran_aforo') {
      setPerfil('empresa');
    } else {
      setPerfil('particular');
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const params = new URLSearchParams();
    params.set('tipo', tipo);
    if (provincia) params.set('provincia', provincia);
    if (fecha) params.set('fecha', fecha);
    if (invitados) params.set('invitados', invitados);
    params.set('perfil', perfil);

    if (tipo === 'luces-navidad') {
      const luzParams = new URLSearchParams();
      if (provincia) luzParams.set('provincia', provincia);
      luzParams.set('perfil', perfil);
      router.push(`/arsenal/luces-navidad?${luzParams.toString()}`);
      return;
    }

    if (perfil === 'ayuntamiento' || tipo === 'b2g_fiestas') {
      params.set('perfil', 'ayuntamiento');
      router.push(`/b2g?${params.toString()}`);
      return;
    }

    if (tipo === 'vimume_clinico') {
      router.push(`/vimume?${params.toString()}`);
      return;
    }

    router.push(`/presupuesto?${params.toString()}`);
  };

  return (
    <section
      aria-label="Buscador rápido de eventos y servicios"
      data-home-search="true"
      className="w-full space-y-4"
    >
      {/* Selector de perfil */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="radiogroup"
          aria-label="Tipo de cliente"
          className="inline-flex items-center rounded-[2px] border border-black/12 bg-[#F9F9F9] p-0.5"
        >
          {PROFILE_OPTIONS.map((opt) => {
            const active = perfil === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setPerfil(opt.id);
                  if (opt.id === 'ayuntamiento' && tipo !== 'luces-navidad') {
                    setTipo('b2g_fiestas');
                  } else if (opt.id === 'empresa' && tipo === 'b2g_fiestas') {
                    setTipo('corporativo');
                  } else if (opt.id === 'particular' && tipo === 'b2g_fiestas') {
                    setTipo('boda_gala');
                  }
                }}
                className={`spector-mono rounded-[2px] px-3 py-1.5 text-[11px] uppercase tracking-[0.06em] transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#050609] text-[#FFFFFF]'
                    : 'text-[#050609]/70 hover:text-[#E5412D]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <Link
          href="/arsenal/luces-navidad"
          className="spector-mono inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em] text-[#E5412D] hover:underline whitespace-nowrap"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>652 luces de Navidad con precio</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>

      {/* Barra de búsqueda compacta Spector Luminoso */}
      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-0 rounded-[2px] border border-black/15 bg-[#FFFFFF] shadow-sm overflow-hidden"
      >
        {/* Qué necesitas */}
        <label className="lg:col-span-3 flex flex-col justify-center gap-1 px-4 py-3 border-b sm:border-r border-black/10 lg:border-b-0">
          <span className="spector-mono flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] text-[#050609]/60">
            <Search className="h-3 w-3 text-[#E5412D]" aria-hidden="true" />
            ¿Qué necesitas?
          </span>
          <select
            value={tipo}
            onChange={(e) => {
              const val = e.target.value;
              setTipo(val);
              const match = SERVICE_OPTIONS.find((s) => s.value === val);
              if (match?.defaultProfile) setPerfil(match.defaultProfile);
            }}
            className="w-full bg-transparent text-sm font-medium text-[#050609] focus:outline-none cursor-pointer"
          >
            {SERVICE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {/* Provincia */}
        <label className="lg:col-span-3 flex flex-col justify-center gap-1 px-4 py-3 border-b lg:border-r border-black/10 lg:border-b-0">
          <span className="spector-mono flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] text-[#050609]/60">
            <MapPin className="h-3 w-3 text-[#E5412D]" aria-hidden="true" />
            Provincia
          </span>
          <select
            value={provincia}
            onChange={(e) => setProvincia(e.target.value)}
            className="w-full bg-transparent text-sm font-medium text-[#050609] focus:outline-none cursor-pointer"
          >
            <option value="">Toda España (52 prov.)</option>
            {SPAIN_PROVINCES.map((p) => (
              <option key={p.code} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
        </label>

        {/* Fecha */}
        <label className="lg:col-span-2 flex flex-col justify-center gap-1 px-4 py-3 border-b sm:border-r border-black/10 lg:border-b-0">
          <span className="spector-mono flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] text-[#050609]/60">
            <Calendar className="h-3 w-3 text-[#E5412D]" aria-hidden="true" />
            Fecha
          </span>
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="w-full bg-transparent text-sm font-medium text-[#050609] focus:outline-none"
          />
        </label>

        {/* Invitados */}
        <label className="lg:col-span-2 flex flex-col justify-center gap-1 px-4 py-3 border-b lg:border-r border-black/10 lg:border-b-0">
          <span className="spector-mono flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] text-[#050609]/60">
            <Users className="h-3 w-3 text-[#E5412D]" aria-hidden="true" />
            Invitados
          </span>
          <select
            value={invitados}
            onChange={(e) => setInvitados(e.target.value)}
            className="w-full bg-transparent text-sm font-medium text-[#050609] focus:outline-none cursor-pointer"
          >
            {GUEST_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {/* Botón CTA 1 clic */}
        <div className="lg:col-span-2 flex">
          <button
            type="submit"
            className="spector-mono flex min-h-[52px] w-full items-center justify-center gap-2 bg-[#E5412D] px-5 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#FFFFFF] transition-colors hover:bg-[#c83523] cursor-pointer whitespace-nowrap"
          >
            <span>
              {perfil === 'ayuntamiento' || tipo === 'b2g_fiestas'
                ? 'Ver B2G'
                : tipo === 'luces-navidad'
                  ? 'Ver luces'
                  : 'Calcular'}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </form>

      {/* Chips de intención rápida */}
      <DynamicIntentSelector
        vertical="all"
        activeIntent={tipo}
        onIntentChange={handleIntentChange}
        compact
        showBadges={false}
      />
    </section>
  );
};
