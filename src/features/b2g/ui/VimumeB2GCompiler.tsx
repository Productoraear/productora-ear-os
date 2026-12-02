'use client';

import React, { useMemo, useState } from 'react';
import {
  generateVimumeTender,
  B2GTenderInput,
  B2GTenderOutput,
  B2G_PRESETS
} from '@/lib/vimume/b2g-tender-engine';
import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  LIMITE_B2G_LCSP_EUR,
  LIMITE_SPL_DB,
  SPLIT_SOBERANO,
  WATTS_PER_PAX
} from '@/lib/constants/ear-os-ssot';
import {
  assertMinorContractPreventiveCeiling,
  OFFICIAL_B2G_CPV_CODES,
  type OfficialCpvCode
} from '@/lib/b2g/municipal-fast-track-engine';
import {
  ShieldCheck,
  Copy,
  Download,
  Printer,
  AlertTriangle,
  Building2,
  Scale,
  Volume2,
  HeartHandshake
} from 'lucide-react';

type CompilerTabId = 'DRAFT' | 'LEGAL' | 'CLINICAL' | 'SROI' | 'RIDER' | 'SECRETARY';

const COMPILER_TABS: ReadonlyArray<{ id: CompilerTabId; label: string }> = [
  { id: 'DRAFT', label: 'Dossier Completo' },
  { id: 'LEGAL', label: 'Art. 118 LCSP & CPV' },
  { id: 'CLINICAL', label: 'Evidencia 40Hz' },
  { id: 'SROI', label: 'Split & VIMUME 10%' },
  { id: 'RIDER', label: `Rider <${LIMITE_SPL_DB} dB` },
  { id: 'SECRETARY', label: 'Intervención DIR3' }
];

export function VimumeB2GCompiler() {
  const [formData, setFormData] = useState<B2GTenderInput>({
    entityName: 'Ayuntamiento de Toledo',
    department: 'Concejalía de Asuntos Sociales y Tercera Edad',
    dir3Code: 'L01450078',
    programPreset: 'PILOTO_TRIMESTRAL',
    customBudget: B2G_PRESETS.PILOTO_TRIMESTRAL.basePrice
  });

  const [selectedCpvCodes, setSelectedCpvCodes] = useState<OfficialCpvCode[]>([
    '92312000-1',
    '92312100-2',
    '79952100-3',
    '85312100-0'
  ]);
  const [activeTab, setActiveTab] = useState<CompilerTabId>('DRAFT');
  const [copied, setCopied] = useState(false);

  const requestedBudget =
    formData.customBudget !== undefined
      ? formData.customBudget
      : (B2G_PRESETS[formData.programPreset]?.basePrice ?? B2G_PRESETS.PILOTO_TRIMESTRAL.basePrice);

  const evaluation = useMemo((): {
    output: B2GTenderOutput | null;
    guardError: string | null;
  } => {
    try {
      assertMinorContractPreventiveCeiling(requestedBudget);
    } catch (err: unknown) {
      return {
        output: null,
        guardError:
          err instanceof Error
            ? err.message
            : `PRESUPUESTO_EXCEDE_TECHO_PREVENTIVO_B2G: Supera ${AJUSTE_PREVENTIVO_B2G_EUR.toFixed(2)} €`
      };
    }
    return {
      output: generateVimumeTender(formData),
      guardError: null
    };
  }, [formData, requestedBudget]);

  const output = evaluation.output;
  const guardError = evaluation.guardError;
  const vimumePct = Math.round(SPLIT_SOBERANO.vimume * 100);
  const vimumeReturnEur = output
    ? output.financialSummary.splitDistribution.vimumeResearch10
    : 0;

  const activeCpvEntries = useMemo(
    () =>
      OFFICIAL_B2G_CPV_CODES.filter((entry) =>
        selectedCpvCodes.includes(entry.code)
      ),
    [selectedCpvCodes]
  );

  const cpvBlockMarkdown = useMemo(() => {
    const lines = activeCpvEntries.map(
      (entry) => `- **${entry.code}:** ${entry.title} — ${entry.scope}`
    );
    return [
      '### Vinculación Oficial CPV, Acústica y Retorno Social VIMUME',
      ...lines,
      `- **Memoria Técnica Acústica (Ley 37/2003):** ${WATTS_PER_PAX} W/pax · limitación < ${LIMITE_SPL_DB} dB SPL homologada.`,
      `- **Cláusula Retorno Social VIMUME (${vimumePct}% Split Soberano):** ${vimumeReturnEur.toLocaleString('es-ES', { minimumFractionDigits: 2 })} € asignados bajo CPV 85312100-0.`
    ].join('\n');
  }, [activeCpvEntries, vimumePct, vimumeReturnEur]);

  const enrichedDossierMarkdown = output
    ? `${output.sections.dossierCompletoMarkdown}\n\n${cpvBlockMarkdown}`
    : '';

  const toggleCpvCode = (code: OfficialCpvCode) => {
    setSelectedCpvCodes((prev) => {
      if (prev.includes(code)) {
        return prev.length > 1 ? prev.filter((item) => item !== code) : prev;
      }
      return [...prev, code];
    });
  };

  const handlePresetSelect = (presetKey: keyof typeof B2G_PRESETS) => {
    const preset = B2G_PRESETS[presetKey];
    setFormData(prev => ({
      ...prev,
      programPreset: presetKey,
      customBudget: preset.basePrice
    }));
  };

  const handleBudgetChange = (val: number) => {
    setFormData(prev => ({
      ...prev,
      customBudget: val
    }));
  };

  const handleCopy = () => {
    if (!output) return;
    navigator.clipboard.writeText(enrichedDossierMarkdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = (format: 'md' | 'txt') => {
    if (!output) return;
    const element = document.createElement('a');
    const file = new Blob([enrichedDossierMarkdown], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = `${output.expedienteId}_PLIEGO_OFICIAL_VIMUME.${format}`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const handlePrint = () => {
    if (!output) return;
    window.print();
  };

  return (
    <div className="w-full max-w-7xl mx-auto p-4 md:p-6 space-y-6 bg-[#050505] text-white font-sans">
      <div className="border border-[#1f1f1f] bg-[#0a0a0a] rounded-xl p-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-blue-900/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 relative z-10">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="px-3 py-1 bg-emerald-950/80 text-emerald-400 border border-emerald-800/50 rounded-full text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" /> Homologado Art. 118 LCSP (Techo {AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} € &lt; {LIMITE_B2G_LCSP_EUR.toLocaleString('es-ES')} €)
              </span>
              <span className="px-3 py-1 bg-blue-950/80 text-blue-400 border border-blue-800/50 rounded-full text-xs font-semibold tracking-wider">
                {WATTS_PER_PAX} W/pax · &lt; {LIMITE_SPL_DB} dB SPL · VIMUME {vimumePct}%
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-white">
              Compilador de Expedientes B2G VIMUME
            </h1>
            <p className="text-gray-400 text-sm mt-1">
              Generador de pliegos técnicos, códigos CPV oficiales, memoria acústica Ley 37/2003 y cláusula de retorno social VIMUME ({vimumePct}% Split Soberano).
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopy}
              disabled={!output}
              className="px-4 py-2 bg-[#1a1a1a] hover:bg-[#252525] border border-gray-800 rounded-lg text-xs font-medium flex items-center gap-2 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Copy className="w-4 h-4 text-gray-400" />
              {copied ? '¡Copiado!' : 'Copiar Dossier'}
            </button>
            <button
              type="button"
              onClick={() => handleDownload('md')}
              disabled={!output}
              className="px-4 py-2 bg-[#1a1a1a] hover:bg-[#252525] border border-gray-800 rounded-lg text-xs font-medium flex items-center gap-2 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              Descargar .MD
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={!output}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-xs font-medium flex items-center gap-2 transition-all text-white shadow-lg shadow-blue-900/30 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Printer className="w-4 h-4" />
              Imprimir A4
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-4 bg-[#0a0a0a] border border-[#1f1f1f] rounded-xl p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-400 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-400" /> Parámetros del Municipio
          </h2>

          <div className="space-y-3 text-sm">
            <div>
              <label className="block text-xs text-gray-400 mb-1">Entidad Municipal / Proponente</label>
              <input
                type="text"
                value={formData.entityName}
                onChange={e => setFormData({ ...formData, entityName: e.target.value })}
                className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1">Concejalía / Departamento</label>
              <input
                type="text"
                value={formData.department}
                onChange={e => setFormData({ ...formData, department: e.target.value })}
                className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1">Código DIR3 (Intervención Municipal)</label>
              <input
                type="text"
                value={formData.dir3Code || ''}
                onChange={e => setFormData({ ...formData, dir3Code: e.target.value })}
                placeholder="Ej: L01450078"
                className="w-full bg-[#121212] border border-gray-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1">Selección de Preset Institucional</label>
              <div className="space-y-2">
                {(Object.keys(B2G_PRESETS) as Array<keyof typeof B2G_PRESETS>).map(key => {
                  const preset = B2G_PRESETS[key];
                  const isSelected = formData.programPreset === key;
                  return (
                    <button
                      type="button"
                      key={key}
                      onClick={() => handlePresetSelect(key)}
                      className={`w-full text-left p-2.5 rounded-lg border transition-all text-xs ${
                        isSelected
                          ? 'bg-blue-950/40 border-blue-500 text-white'
                          : 'bg-[#121212] border-gray-800 text-gray-400 hover:border-gray-700'
                      }`}
                    >
                      <div className="font-semibold">{preset.name}</div>
                      <div className="text-[11px] text-gray-500">{preset.basePrice.toLocaleString('es-ES')} € (IVA excl.)</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1">
                Importe Personalizado (€ IVA excl. · Máx. {AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} €)
              </label>
              <input
                type="number"
                value={formData.customBudget ?? ''}
                onChange={e => handleBudgetChange(Number(e.target.value))}
                className={`w-full bg-[#121212] border rounded-lg px-3 py-2 text-white focus:outline-none text-sm font-mono ${
                  guardError ? 'border-red-500 focus:border-red-400' : 'border-gray-800 focus:border-blue-500'
                }`}
              />
            </div>

            <div>
              <label className="block text-xs text-gray-400 mb-1.5 flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5 text-emerald-400" /> Códigos CPV Oficiales Vinculados
              </label>
              <div className="space-y-1.5">
                {OFFICIAL_B2G_CPV_CODES.map((entry) => {
                  const active = selectedCpvCodes.includes(entry.code);
                  return (
                    <button
                      type="button"
                      key={entry.code}
                      onClick={() => toggleCpvCode(entry.code)}
                      className={`w-full text-left px-2.5 py-2 rounded-lg border text-[11px] transition-all ${
                        active
                          ? 'bg-emerald-950/30 border-emerald-700/60 text-emerald-200'
                          : 'bg-[#121212] border-gray-800 text-gray-500 hover:border-gray-700'
                      }`}
                    >
                      <span className="font-mono font-bold text-white">{entry.code}</span> · {entry.title}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {guardError && (
            <div role="alert" className="p-3 bg-red-950/50 border border-red-700/70 rounded-lg flex items-start gap-2.5 text-xs text-red-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <div>
                <span className="font-semibold block mb-0.5">Bloqueo Fail-Closed Techo Art. 118 LCSP</span>
                <p className="leading-relaxed">{guardError}</p>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-2 space-y-4 flex flex-col">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 bg-[#0a0a0a] border border-[#1f1f1f] rounded-xl text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-blue-300 uppercase tracking-wider">
                <Volume2 className="w-4 h-4" /> Memoria Técnica Acústica
              </div>
              <p className="text-gray-300">
                Dimensionamiento <strong className="text-white">{WATTS_PER_PAX} W/pax</strong> con limitación homologada <strong className="text-white">&lt; {LIMITE_SPL_DB} dB SPL</strong> conforme a Ley 37/2003 del Ruido.
              </p>
            </div>
            <div className="p-3.5 bg-[#0a0a0a] border border-[#1f1f1f] rounded-xl text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-300 uppercase tracking-wider">
                <HeartHandshake className="w-4 h-4" /> Retorno Social VIMUME ({vimumePct}%)
              </div>
              <p className="text-gray-300">
                Cláusula vinculante: <strong className="text-white">{vimumePct}% del Split Soberano</strong> ({vimumeReturnEur.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €) bajo CPV <span className="font-mono text-emerald-300">85312100-0</span>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1 border-b border-gray-800 pb-2">
            {COMPILER_TABS.map(tab => (
              <button
                type="button"
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  activeTab === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-[#121212] text-gray-400 hover:text-white hover:bg-[#1a1a1a]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {guardError || !output ? (
            <div role="alert" className="flex-1 bg-red-950/20 border border-red-800/60 rounded-xl p-6 flex flex-col justify-center gap-3 text-sm text-red-200">
              <div className="flex items-center gap-2 font-bold text-red-300 uppercase tracking-wider text-xs">
                <AlertTriangle className="w-5 h-5 text-red-400" />
                Expediente bloqueado por Guard Fail-Closed (Art. 118 LCSP)
              </div>
              <p className="font-mono text-xs leading-relaxed">{guardError}</p>
              <p className="text-xs text-gray-400">
                Introduce un importe válido igual o inferior a {AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES', { minimumFractionDigits: 2 })} € (límite legal &lt; {LIMITE_B2G_LCSP_EUR.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €) para compilar el expediente.
              </p>
            </div>
          ) : (
            <>
              <div className="flex-1 bg-[#0a0a0a] border border-[#1f1f1f] rounded-xl p-6 font-mono text-xs leading-relaxed text-gray-300 overflow-y-auto max-h-[600px] whitespace-pre-wrap selection:bg-blue-900 selection:text-white">
                {activeTab === 'DRAFT' && enrichedDossierMarkdown}
                {activeTab === 'LEGAL' && `${output.sections.justificacionJuridicaLCSP}\n\n${cpvBlockMarkdown}`}
                {activeTab === 'CLINICAL' && output.sections.fundamentacionNeuroclinica}
                {activeTab === 'SROI' && `${output.sections.desgloseSROI}\n\n- **Cláusula Retorno Social VIMUME (${vimumePct}% Split Soberano · CPV 85312100-0):** ${vimumeReturnEur.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €`}
                {activeTab === 'RIDER' && `${output.sections.prescripcionesTecnicas}\n\n- **Normativa Acústica SSOT:** ${WATTS_PER_PAX} W/pax · < ${LIMITE_SPL_DB} dB SPL (Ley 37/2003 del Ruido).`}
                {activeTab === 'SECRETARY' && output.sections.fichaIntervencionMunicipal}
              </div>

              <div className="p-3 bg-[#0a0a0a] border border-[#1f1f1f] rounded-lg flex flex-col sm:flex-row justify-between items-center gap-2 text-[11px] text-gray-500 font-mono">
                <div>EXPEDIENTE: <span className="text-gray-300">{output.expedienteId}</span></div>
                <div>CPV: <span className="text-blue-300">{activeCpvEntries.map((c) => c.code).join(' · ')}</span></div>
                <div>SHA-256: <span className="text-emerald-400">{output.sha256Hash.substring(0, 24)}...</span></div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default VimumeB2GCompiler;
