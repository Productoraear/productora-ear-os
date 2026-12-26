import React from 'react';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';

export interface SpectorTeamMemberItem {
  id: string;
  name: string;
  roleLabel: string;
  bio: string;
  isFeaturedContact: boolean;
}

interface SpectorTeamProps {
  members: SpectorTeamMemberItem[];
}

const FALLBACK_TEAM: ReadonlyArray<SpectorTeamMemberItem> = [
  {
    id: 'edwin-agudelo',
    name: 'Edwin Agudelo',
    roleLabel: 'Dirección General & Solista',
    bio: 'Dirección artística, interpretación en directo y coordinación estratégica para bodas, eventos privados y celebraciones en toda España.',
    isFeaturedContact: true,
  },
  {
    id: 'produccion-ear',
    name: 'Equipo de Producción EAR',
    roleLabel: 'Sonido, Logística & Directo',
    bio: 'Planificación técnica, montaje puntual y acompañamiento por escrito en las 52 provincias desde nuestro Hub en Méntrida.',
    isFeaturedContact: false,
  },
];

export function SpectorTeam({ members }: SpectorTeamProps): React.JSX.Element {
  const list = members.length > 0 ? members : FALLBACK_TEAM;

  return (
    <section
      className="w-full bg-[#FFFFFF] text-[#262A2D] py-20 lg:py-28 border-b border-black/10"
      data-spector-section="team"
    >
      <div className="mx-auto max-w-[1440px] px-6 lg:px-10 space-y-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#F94137] mb-3">
              Equipo EAR
            </p>
            <h3 className="text-[32px] sm:text-[56px] lg:text-[80px] font-normal leading-[1.1] tracking-[-0.06em] text-[#262A2D]">
              EL EQUIPO
            </h3>
          </div>
          <p className="text-[18px] leading-[1.25] tracking-[-0.04em] text-[#262A2D]/75 max-w-md">
            Primera y última mirada en cada evento. Atención directa en la Centralita {CENTRALITA_EAR_OS}.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {list.map((member) => (
            <article
              key={member.id}
              className="border border-black/15 p-8 flex flex-col justify-between gap-6 bg-[#FFFFFF]"
            >
              <div className="space-y-3">
                <p className="spector-mono text-[11px] uppercase tracking-[0.08em] text-[#F94137]">
                  {member.roleLabel}
                </p>
                <div className="text-[28px] font-medium tracking-[-0.04em] text-[#262A2D]">
                  {member.name}
                </div>
                <p className="text-[16px] leading-[1.4] tracking-[-0.02em] text-[#262A2D]/75">
                  {member.bio}
                </p>
              </div>
              {member.isFeaturedContact && (
                <p className="spector-mono text-[12px] text-[#262A2D]/80 border-t border-black/10 pt-4">
                  Centralita: {CENTRALITA_EAR_OS}
                </p>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
