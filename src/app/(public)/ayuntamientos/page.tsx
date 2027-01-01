'use client';

import React, { useState } from 'react';
import { B2GMunicipalFastTrackPortal } from '@/components/b2g/B2GMunicipalFastTrackPortal';
import TownhallInstitutionalFastTrack from '@/components/b2g/TownhallInstitutionalFastTrack';
import {
  Building2,
  ShieldCheck,
  FileText,
  CheckCircle2,
  Award,
  Zap,
  Landmark,
  Users2,
  ArrowRight,
  PhoneCall,
  Scale,
  HeartHandshake
} from 'lucide-react';
import Link from 'next/link';
import { SovereignWhatsAppButton } from '@/components/shared/SovereignWhatsAppButton';
import { useNeuralTunnelStore } from '@/store/useNeuralTunnelStore';
import {
  CENTRALITA_EAR_OS,
  AJUSTE_PREVENTIVO_B2G_EUR,
  LIMITE_B2G_LCSP_EUR,
  DEPOSITO_STRIPE_EUR
} from '@/lib/constants/ear-os-ssot';


import { B2GFaqJsonLd } from '@/components/seo/GeoStructuredData';
import { SpectorNavbar } from '@/components/spector/SpectorNavbar';
import { SpectorFooter } from '@/components/spector/SpectorFooter';
type InstType = 'gobiernos' | 'ayuntamientos' | 'fundaciones';

/** Destino del expediente administrativo (tripleta documental del portal). */
const FACe_TRIPLETA_HREF = '#tripleta-lcsp';
/** Destino del bloqueo preventivo institucional (fianza Stripe deducible). */
const FIANZA_HREF = '/b2g#bloqueo-preventivo';
const FIANZA_100_LABEL = `${DEPOSITO_STRIPE_EUR.toFixed(2).replace('.', ',')} €`;

export default function AyuntamientosB2GPage() {
  const [selectedInst, setSelectedInst] = useState<InstType>('ayuntamientos');
  const { openTunnel } = useNeuralTunnelStore();
  const whatsappText = 'Hola Productora EAR, solicito pliego técnico y propuesta de contrato menor Art. 118 LCSP para nuestro municipio.';

  return (
    <div className="spector-root pt-20 sm:pt-24 min-h-screen w-full overflow-x-clip bg-[#FFFFFF] text-[#050609]">
      <SpectorNavbar activePath="/ayuntamientos" />
      <main className="w-full overflow-x-clip bg-[#FFFFFF] text-[#050609] pt-8 pb-20 px-4 md:px-8">
        <B2GFaqJsonLd />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'Service',
              name: 'Portal Institucional B2G y Licitación Menor Art. 118 LCSP',
              description: 'Pliegos técnicos y producción artística homologada para Ayuntamientos, Gobiernos y Tercer Sector.',
              provider: {
                '@type': 'Organization',
                name: 'Productora EAR',
                telephone: CENTRALITA_EAR_OS
              },
              offers: {
                '@type': 'Offer',
                price: AJUSTE_PREVENTIVO_B2G_EUR.toFixed(2),
                priceCurrency: 'EUR',
                availability: 'https://schema.org/InStock',
                url: 'https://www.productoraear.com/ayuntamientos'
              }
            })
          }}
        />
        <div className="max-w-7xl mx-auto space-y-12">

          {/* HERO SECTION INSTITUCIONAL */}
          <div className="text-center space-y-4 max-w-4xl mx-auto">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-[#06b6d4]/10 border border-[#06b6d4]/30 rounded-full text-[#06b6d4] text-[10px] font-mono uppercase tracking-[0.3em]">
              <Building2 size={12} />
              PORTAL INSTITUCIONAL B2G // GOBIERNOS, AYUNTAMIENTOS & TERCER SECTOR
            </div>

            <h1 className="text-4xl sm:text-6xl md:text-7xl font-black uppercase tracking-tight text-white font-syne leading-[1.02]">
              Contratación Menor <span className="text-[#06b6d4] italic">Art. 118 LCSP</span>
            </h1>

            <p className="text-sm sm:text-base text-zinc-300 font-light leading-relaxed max-w-2xl mx-auto">
              Ventanilla oficial para Alcaldías, Secretarías e Intervención: memorias justificativas al 95% del techo preventivo (&lt; 14.250 €), facturación electrónica Facturae v3.2.2 (DIR3), póliza de RC de 1.000.000 € y Pacto Dual con el programa social VIMUME.
            </p>

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <a
                href="#fast-track"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gradient-to-r from-[#06b6d4] to-[#0891b2] text-black font-bold text-xs font-mono uppercase tracking-wider shadow-[0_0_30px_rgba(6,182,212,0.35)] hover:scale-105 transition-all cursor-pointer"
              >
                <Zap size={15} />
                <span>Configurar Municipio en 1 Clic</span>
              </a>
              <SovereignWhatsAppButton message={whatsappText} providerName="Portal B2G Ayuntamientos" category="Contratacion Menor B2G" estimatedTotal={AJUSTE_PREVENTIVO_B2G_EUR} className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-mono uppercase tracking-wider hover:bg-emerald-500/25 transition-all">
                <PhoneCall size={14} />
                <span>Gabinete Técnico B2G: {CENTRALITA_EAR_OS}</span>
              </SovereignWhatsAppButton>
              <Link
                href="/proveedores?cat=musica"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white/5 hover:bg-white/10 text-zinc-300 border border-white/10 text-xs font-mono uppercase tracking-wider transition-all"
              >
                <Users2 size={14} className="text-[#06b6d4]" />
                <span>Catálogo de Artistas Homologados</span>
              </Link>
            </div>
          </div>

          {/* SELECTOR INTERACTIVO DE 3 NIVELES INSTITUCIONALES */}
          <div className="p-1.5 bg-[#0b0c13] border border-white/10 rounded-2xl max-w-3xl mx-auto shadow-2xl">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                onClick={() => setSelectedInst('gobiernos')}
                className={`px-4 py-3 rounded-xl text-xs font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${selectedInst === 'gobiernos'
                  ? 'bg-[#06b6d4] text-black font-bold shadow-[0_0_20px_rgba(6,182,212,0.4)]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
                  }`}
              >
                <Landmark size={15} />
                <span>1. Gobiernos</span>
              </button>

              <button
                onClick={() => setSelectedInst('ayuntamientos')}
                className={`px-4 py-3 rounded-xl text-xs font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${selectedInst === 'ayuntamientos'
                  ? 'bg-[#06b6d4] text-black font-bold shadow-[0_0_20px_rgba(6,182,212,0.4)]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
                  }`}
              >
                <Building2 size={15} />
                <span>2. Ayuntamientos</span>
              </button>

              <button
                onClick={() => setSelectedInst('fundaciones')}
                className={`px-4 py-3 rounded-xl text-xs font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${selectedInst === 'fundaciones'
                  ? 'bg-[#06b6d4] text-black font-bold shadow-[0_0_20px_rgba(6,182,212,0.4)]'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
                  }`}
              >
                <Users2 size={15} />
                <span>3. Fundaciones</span>
              </button>
            </div>
          </div>

          {/* CONTENIDO SEGÚN PERFIL INSTITUCIONAL SELECCIONADO */}
          <div className="bg-[#090a10] border border-white/10 rounded-3xl p-6 sm:p-8 space-y-6 animate-in fade-in duration-300">
            {selectedInst === 'gobiernos' && (
              <div className="space-y-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#06b6d4]/10 border border-[#06b6d4]/30 flex items-center justify-center text-[#06b6d4]">
                    <Landmark size={20} />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-syne text-white uppercase">
                      Gobiernos Estatales, Comunidades Autónomas & Diputaciones
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Grandes planes de dinamización cultural, convenios marco y despliegue de fondos europeos.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs text-zinc-300">
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-2">
                    <div className="font-bold text-white uppercase font-mono text-[#06b6d4]">Circuitos Regionales</div>
                    <p>Coordinación de giras artísticas multisede con logística centralizada desde Hub Méntrida.</p>
                  </div>
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-2">
                    <div className="font-bold text-white uppercase font-mono text-[#06b6d4]">Fondos NextGenerationEU</div>
                    <p>Planes de resiliencia y envejecimiento activo mediante el protocolo VIMUME comarcal.</p>
                  </div>
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-2">
                    <div className="font-bold text-white uppercase font-mono text-[#06b6d4]">Seguridad Jurídica Total</div>
                    <p>Seguros de RC de 1.000.000 €, pliegos técnicos certificados y cumplimiento estricto LCSP.</p>
                  </div>
                </div>
              </div>
            )}

            {selectedInst === 'ayuntamientos' && (
              <div className="space-y-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#06b6d4]/10 border border-[#06b6d4]/30 flex items-center justify-center text-[#06b6d4]">
                    <Building2 size={20} />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-syne text-white uppercase">
                      Ayuntamientos & Concejalías de Festejos
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Contratos menores Art. 118 LCSP (&lt; 15.000 €). Presupuesto sugerido preventivo al 95% ({AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} €).
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs text-zinc-300">
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-2">
                    <div className="font-bold text-white uppercase font-mono text-[#06b6d4]">Fiestas Patronales</div>
                    <p>Escenarios móviles, orquestas de gala y Mariachi imperial con sonorización Bose F1 sonido profesional calibrado.</p>
                  </div>
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-2">
                    <div className="font-bold text-white uppercase font-mono text-[#06b6d4]">FacturaE y Código DIR3</div>
                    <p>Emisión y despacho inmediato en plataforma FACe conforme a la normativa tributaria local.</p>
                  </div>
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-2">
                    <div className="font-bold text-white uppercase font-mono text-[#06b6d4]">Pacto Dual Social VIMUME</div>
                    <p>Jornada gratuita de estimulación cognitiva para la residencia municipal de mayores con cada festejo.</p>
                  </div>
                </div>

                {/* DUALIDAD DE COBRO B2G (DIRECTIVA CEO §1.2) */}
                <div className="pt-5 border-t border-white/10 space-y-3">
                  <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500">
                    Vía de formalización · elige el régimen de tu expediente
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* BOTÓN PRIMARIO · EXPEDIENTE LCSP SIN TARJETA */}
                    <a
                      href={FACe_TRIPLETA_HREF}
                      onClick={() => setSelectedInst('ayuntamientos')}
                      className="group flex flex-col gap-1.5 p-4 rounded-2xl bg-[#06b6d4] hover:bg-cyan-400 text-black transition-all shadow-[0_0_24px_rgba(6,182,212,0.28)] hover:scale-[1.01] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 font-mono text-[11px] font-black uppercase tracking-wider">
                        <FileText size={14} />
                        <span>Tramitar Pliego Menor Art. 118 LCSP (Facturación FACe / DIR3)</span>
                      </span>
                      <span className="text-[10px] leading-snug opacity-80 font-sans">
                        Genera la orden de expediente administrativo. Sin tarjeta: se emite memoria
                        justificativa, Facturae v3.2.2 y certificado de RC para Secretaría e Intervención.
                      </span>
                    </a>

                    {/* BOTÓN SECUNDARIO · BLOQUEO PREVENTIVO CON FIANZA */}
                    <a
                      href={FIANZA_HREF}
                      className="group flex flex-col gap-1.5 p-4 rounded-2xl bg-white/5 hover:bg-white/10 border border-[#06b6d4]/35 text-white transition-all hover:border-[#06b6d4] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#06b6d4]">
                        <ShieldCheck size={14} />
                        <span>Bloqueo Preventivo Institucional (Fianza {FIANZA_100_LABEL})</span>
                      </span>
                      <span className="text-[10px] leading-snug text-zinc-400 font-sans">
                        Para comisiones de fiestas o pagos de retención que necesitan inmovilizar la
                        fecha antes de la apertura del expediente. Importe deducible del contrato menor.
                      </span>
                    </a>
                  </div>
                </div>
              </div>
            )}

            {selectedInst === 'fundaciones' && (
              <div className="space-y-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#06b6d4]/10 border border-[#06b6d4]/30 flex items-center justify-center text-[#06b6d4]">
                    <Users2 size={20} />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-syne text-white uppercase">
                      Fundaciones, Tercera Edad & Asociaciones Culturales
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Acuerdos de afiliación, subvenciones del IRPF y proyectos de voluntariado e impacto social.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs text-zinc-300">
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-2">
                    <div className="font-bold text-white uppercase font-mono text-[#06b6d4]">Proyecto VIMUME 40Hz</div>
                    <p>Convenios con residencias y centros de Alzheimer con control estricto &lt; 75 dB SPL.</p>
                  </div>
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-2">
                    <div className="font-bold text-white uppercase font-mono text-[#06b6d4]">Subvenciones IRPF</div>
                    <p>Memorias justificativas de impacto social para la obtención de ayudas públicas y privadas.</p>
                  </div>
                  <div className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-2">
                    <div className="font-bold text-white uppercase font-mono text-[#06b6d4]">Red de Afiliados</div>
                    <p>Convenios solidarios y actividades comunitarias intergeneracionales con certificación de impacto.</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* COMPONENTE PRINCIPAL UNIFICADO: FAST-TRACK B2G & GENERADOR DE MEMORIAS */}
          <section id="fast-track" className="scroll-mt-24 space-y-8">
            <B2GMunicipalFastTrackPortal />
            <div className="rounded-[2px] border border-black/12 bg-[#F9F9F9] p-4 sm:p-6">
              <TownhallInstitutionalFastTrack />
            </div>
          </section>

        </div>
      </main>
      <SpectorFooter sourceRoute="/ayuntamientos" />
    </div>
  );
}
