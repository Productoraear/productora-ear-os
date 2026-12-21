'use client';

import React, { useState, useCallback } from 'react';
import VisionInput from '@/components/admin/VisionInput';
import MultiRailExecutionPanel from '@/components/admin/MultiRailExecutionPanel';
import CeoSkillsRack from '@/components/admin/CeoSkillsRack';
import DiagnosticsPanel from '@/components/admin/cockpit/DiagnosticsPanel';
import type { CeoOperationalDimensionId } from '@/lib/compiler/ceo-operational-matrix';
import type { OracleRefinedOutput } from '@/lib/oraculo/oracle-refiner';

export default function CeoCockpitHub(): React.JSX.Element {
  const [selectedDimension, setSelectedDimension] = useState<CeoOperationalDimensionId>('CLIENTES_NOVIOS');
  const [rawVision, setRawVision] = useState<string>('');
  const [refinedOutput, setRefinedOutput] = useState<OracleRefinedOutput | null>(null);
  const handleRefineComplete = useCallback((out: OracleRefinedOutput) => {
    setRefinedOutput(out);
  }, []);

  return (
    <div className="space-y-10">
      {/* 0. 5 Sondas Accionables del CEO (SIEMPRE visibles y operativas) */}
      <section
        aria-label="Sondas Accionables del CEO"
        className="rounded-2xl border border-[#2B2A26] bg-[#0B0B09] p-4 sm:p-5"
      >
        <div className="mb-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#FFEEC8]">
            Centro de Diagnóstico Ejecutivo
          </h2>
          <p className="mt-0.5 text-xs text-[#BDBAB3]">
            Estado real de producción, catálogo Tier A/B/C, centralita, sitemaps e integraciones críticas.
          </p>
        </div>
        <DiagnosticsPanel enabled />
      </section>

      {/* 1. Matriz Canónica Multi-Rol de 8 Ejes (Cockpit Vision Input) */}
      <VisionInput
        selectedDimension={selectedDimension}
        onSelectDimension={setSelectedDimension}
        rawVision={rawVision}
        onChangeRawVision={setRawVision}
        onRefineComplete={handleRefineComplete}
        showRefinerOutput={true}
        title="COCKPIT CEO · MATRIZ MULTI-ROL DE 8 EJES"
        subtitle="Selecciona cualquiera de las 8 dimensiones operativas para compilar la visión en una Pepita de Oro y Megaprompt S-Class sin perder contexto ni invariantes de negocio."
      />

      {/* 2. Plano de Despacho Multi-Rail (7 Disparadores Industriales) */}
      <MultiRailExecutionPanel
        selectedDimension={selectedDimension}
        rawVision={rawVision}
        pepitaDeOro={refinedOutput?.pepitaDeOro || ''}
      />

      {/* 3. Cartuchos Ejecutivos Locales (0 Tokens) */}
      <div className="pt-4 border-t border-neutral-800">
        <CeoSkillsRack />
      </div>
    </div>
  );
}
