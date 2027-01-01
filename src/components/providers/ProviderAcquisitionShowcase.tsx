'use client';

import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { UniversalProviderSimulatorCard } from '@/components/providers/UniversalProviderSimulatorCard';
import { TrojanOnboardingModal } from '@/components/providers/TrojanOnboardingModal';
import { TARIFA_BASE_SOLISTA_EUR } from '@/lib/constants/ear-os-ssot';
import type { ProviderProfileCategory } from '@/lib/providers/trojan-horse-schema';

export function ProviderAcquisitionShowcase(): React.JSX.Element {
  const [modalOpen, setModalOpen] = useState(false);
  const [registeredMsg, setRegisteredMsg] = useState<string | null>(null);

  return (
    <section
      data-provider-acquisition="true"
      className="mx-auto max-w-7xl px-4 py-12 sm:px-6 space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[2px] border border-black/12 bg-[#FFFFFF] p-6">
        <div className="space-y-1">
          <p className="spector-mono text-[11px] uppercase tracking-[0.1em] text-[#E5412D]">
            Captación de Proveedores y Artistas
          </p>
          <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#050609]">
            Simula tus ingresos y activa tu ficha en 2 minutos
          </h2>
          <p className="text-sm text-[#050609]/70">
            Prueba el simulador de presupuesto o inicia el alta guiada gratuita para recibir encargos cualificados.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="spector-mono inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-[#E5412D] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#c83523] cursor-pointer"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>Dar de alta mi empresa</span>
        </button>
      </div>

      {registeredMsg && (
        <div className="rounded-[2px] border border-emerald-600/30 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          {registeredMsg}
        </div>
      )}

      <div className="rounded-[2px] border border-black/12 bg-[#F9F9F9] p-4 sm:p-6">
        <UniversalProviderSimulatorCard
          provider={{
            id: 'ear-provider-demo',
            slug: 'productora-ear',
            name: 'Proveedor Verificado (Ejemplo)',
            category: 'musica',
            province: 'Madrid',
            basePriceEur: TARIFA_BASE_SOLISTA_EUR,
            minPax: 30,
            maxPax: 400,
          }}
        />
      </div>

      <TrojanOnboardingModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onRegistered={(_slug: string, name: string, _cat: ProviderProfileCategory) => {
          setModalOpen(false);
          setRegisteredMsg(`Alta registrada correctamente para "${name}".`);
        }}
      />
    </section>
  );
}
