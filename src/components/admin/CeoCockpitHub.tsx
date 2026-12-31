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
      {/* 0. 5 Sondas Ejecutivas del CEO */}
      <section
        aria-label="Sondas ejecutivas de dirección"
        className="rounded-none border border-black/10 bg-[#FFFFFF] p-5 sm:p-6"
      >
        <div className="mb-4 border-b border-black/10 pb-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#E5412D]">
            01 · Control en vivo
          </p>
          <h2 className="mt-1 font-sans text-2xl font-semibold tracking-[-0.03em] text-[#050609]">
            Diagnóstico Ejecutivo
          </h2>
          <p className="mt-1 font-sans text-xs text-[#52565E]">
            Estado real del servicio web, niveles de catálogo, centralita, indexación e integraciones críticas.
          </p>
        </div>
        <DiagnosticsPanel enabled />
      </section>

      {/* 1. Matriz Canónica Multi-Rol de 8 Ejes */}
      <VisionInput
        selectedDimension={selectedDimension}
        onSelectDimension={setSelectedDimension}
        rawVision={rawVision}
        onChangeRawVision={setRawVision}
        onRefineComplete={handleRefineComplete}
        showRefinerOutput={true}
        title="SALA DE MANDO · MATRIZ DE 8 EJES"
        subtitle="Selecciona cualquiera de las 8 áreas de negocio para traducir una instrucción en un plan claro y accionable sin perder las tarifas oficiales."
      />

      {/* 2. Plano de Despacho Multi-Canal */}
      <MultiRailExecutionPanel
        selectedDimension={selectedDimension}
        rawVision={rawVision}
        pepitaDeOro={refinedOutput?.pepitaDeOro || ''}
      />

      {/* 3. Herramientas Ejecutivas Locales */}
      <div className="border-t border-black/10 pt-6">
        <CeoSkillsRack />
      </div>
    </div>
  );
}
