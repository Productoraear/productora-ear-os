"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck, Globe2, CheckCircle2, ArrowRight, Send, Sparkles, Award, Check,
  Lock, Music, Users, Zap, TrendingUp, AlertCircle, BadgeCheck, Wallet,
  CreditCard, MessageCircle, PhoneCall,
} from 'lucide-react';
import { MARIACHI_FORMATS } from '@/lib/mariachi/mariachi-formats';
import {
  DEPOSITO_STRIPE_EUR,
  LOGISTICA_EUR_PER_KM,
  LOGISTICA_KM_EXENTOS,
  SPLIT_SOBERANO,
} from '@/lib/constants/ear-os-ssot';
import { submitMariachiNetworkApplication } from '@/app/actions/mariachiNetworkActions';

type FormationId = 'solista' | 'trio' | 'cuarteto' | 'gala' | 'monumental' | 'otros';

interface FormState {
  groupName: string;
  leaderName: string;
  phone: string;
  province: string;
  city: string;
  formation: FormationId;
  repertoireNote: string;
}

type SubmitStatus = 'idle' | 'sending' | 'done' | 'error';

const FORMATION_OPTIONS: readonly { id: FormationId; label: string }[] = Object.freeze([
  { id: 'solista', label: 'Solista (1 músico)' },
  { id: 'trio', label: 'Trío (3 músicos)' },
  { id: 'cuarteto', label: 'Cuarteto (4 músicos)' },
  { id: 'gala', label: 'Formación de gala (6 músicos)' },
  { id: 'monumental', label: 'Monumental (8 músicos)' },
  { id: 'otros', label: 'Otra formación' },
]);

const COMPARISON_ROWS: readonly {
  label: string;
  traditional: string;
  sovereign: string;
  critical: boolean;
}[] = Object.freeze([
  {
    label: 'Cuota fija',
    traditional: '79 € el primer mes y 208–250 €/mes después, cierre o no cierre.',
    sovereign: '0 € fijos. Ni alta, ni mensualidad, ni permanencia.',
    critical: true,
  },
  {
    label: 'Coste por contacto',
    traditional: '4 € por lead aceptado en el plan gratuito.',
    sovereign: '0 € por lead. No vendemos atención: vendemos reservas cerradas.',
    critical: true,
  },
  {
    label: 'Cierre de la fecha',
    traditional: 'Formulario y espera. Nadie bloquea el calendario.',
    sovereign: `Depósito de ${DEPOSITO_STRIPE_EUR} € Reserva Garantizada y bloqueo atómico de fecha.`,
    critical: true,
  },
  {
    label: 'Tiempo de respuesta',
    traditional: 'Promesa de «hasta 24 horas» y presupuestos a ciegas.',
    sovereign: 'Cotización con precio cerrado en 60 segundos.',
    critical: false,
  },
  {
    label: 'Cobro al cliente',
    traditional: 'Sin pasarela: el grupo persigue el pago tras el bolo.',
    sovereign: 'Cobro en Stripe antes del evento. El depósito se descuenta íntegro.',
    critical: true,
  },
  {
    label: 'Reparto económico',
    traditional: 'La cuota se paga aunque no entre ninguna actuación.',
    sovereign: `${Math.round(SPLIT_SOBERANO.artista * 100)} % neto al artista; ${Math.round(SPLIT_SOBERANO.earOs * 100)} % de infraestructura solo sobre bolo cobrado.`,
    critical: true,
  },
  {
    label: 'Rider acústico',
    traditional: 'Sin ficha técnica ni control de decibelios.',
    sovereign: 'Rider adaptado al límite del recinto (Ley 37/2003) y medición in situ.',
    critical: false,
  },
  {
    label: 'Visibilidad',
    traditional: 'Orden de resultados según el plan que pagas.',
    sovereign: 'Perfil verificado por auditoría real de audio, vídeo y documentación.',
    critical: false,
  },
  {
    label: 'Plantones y cancelaciones',
    traditional: 'Riesgo alto: sin fianza no hay compromiso.',
    sovereign: 'Depósito deducible = compromiso mutuo. Cero mirones.',
    critical: true,
  },
]);

const FLOW_STEPS: readonly {
  title: string;
  text: string;
  icon: 'quote' | 'lock' | 'calendar' | 'wallet';
}[] = Object.freeze([
  {
    title: '1 · El cliente cotiza',
    text: 'Elige formato, dirección y hora. Nuestro sistema devuelve tarifa oficial garantizada con logística y rider en 60 segundos.',
    icon: 'quote',
  },
  {
    title: '2 · Deposita 100 €',
    text: 'Stripe (reserva segura) con acuerdo verificado. El importe es 100 % deducible del total del evento.',
    icon: 'lock',
  },
  {
    title: '3 · La fecha se bloquea',
    text: 'El lock atómico reserva el día. La centralita asigna la formación verificada de tu provincia.',
    icon: 'calendar',
  },
  {
    title: '4 · Cobras tu 80 %',
    text: 'Liquidación del pago directo transparente sobre base imponible. El 10 % restante sostiene infraestructura y obra social.',
    icon: 'wallet',
  },
]);

const euro = (value: number): string => `${value.toLocaleString('es-ES')} €`;

interface MariachiJoinNetworkProps {
  /** Provincia de origen cuando el alta llega desde una plaza de red. */
  defaultProvince?: string;
  /** Código opaco de la plaza: viaja al expediente, no es una marca. */
  invitationCode?: string | null;
}

export default function MariachiJoinNetwork({
  defaultProvince = '',
  invitationCode = null,
}: MariachiJoinNetworkProps) {
  const [form, setForm] = useState<FormState>({
    groupName: '',
    leaderName: '',
    phone: '',
    province: defaultProvince,
    city: '',
    formation: 'cuarteto',
    repertoireNote: invitationCode ? `Invitación de plaza ${invitationCode}` : '',
  });
  const [status, setStatus] = useState<SubmitStatus>('idle');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    applicationId: string;
    persisted: boolean;
    automationDispatched: boolean;
  } | null>(null);

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]): void => {
    setForm((previous) => ({ ...previous, [key]: value }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (status === 'sending') return;

    setStatus('sending');
    setFeedback(null);

    try {
      const result = await submitMariachiNetworkApplication(form);
      if (!result.ok) {
        setStatus('error');
        setFeedback(result.error);
        return;
      }

      setStatus('done');
      setReceipt({
        applicationId: result.applicationId,
        persisted: result.persisted,
        automationDispatched: result.automationDispatched,
      });
      setFeedback(result.message);
      window.open(result.whatsappUrl, '_blank', 'noopener,noreferrer');
    } catch (error: unknown) {
      console.error('MARIACHI_NETWORK_SUBMIT_ERROR:', error);
      setStatus('error');
      setFeedback('No se pudo completar el alta. Escríbenos por WhatsApp y lo resolvemos al momento.');
    }
  };

  return (
    <div className="w-full overflow-x-hidden max-w-6xl mx-auto space-y-16 py-4 text-[#050609]">
      {/* 1. CABECERA: CERO CUOTAS, CERO LEADS FRÍOS */}
      <header className="text-center space-y-5">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-[#F9F9F9] border border-[#E5412D]/30 rounded-[2px] text-[#E5412D] text-[11px] font-mono uppercase tracking-[0.2em]">
          <Globe2 size={14} aria-hidden="true" />
          Centralita Nacional de Mariachis · Red de directores
        </div>
        <h1 className="font-sans text-4xl sm:text-6xl font-semibold tracking-[-0.035em] leading-[1.04] text-[#050609]">
          Cero cuotas. Cero contactos fríos.{' '}
          <span className="text-[#E5412D]">80 % directo a tu grupo.</span>
        </h1>
        <p className="text-sm sm:text-base text-[#52565E] max-w-3xl mx-auto leading-relaxed">
          Edwin Agudelo no te vende una cuota: dirige la red. Él firma la voz tenor y la dirección
          artística; tú aportas la formación local de referencia en tu provincia. El cliente abona un
          depósito de {euro(DEPOSITO_STRIPE_EUR)} en Stripe y la fecha queda bloqueada antes de mover
          un solo instrumento.
        </p>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-black/10 border border-black/10 pt-0 text-[11px] font-mono">
          <div className="bg-[#FFFFFF] p-5">
            <span className="block text-[#050609] text-2xl font-semibold tabular-nums">0 €</span>
            <span className="text-[#52565E] uppercase tracking-wider">Cuota fija</span>
          </div>
          <div className="bg-[#F9F9F9] p-5">
            <span className="block text-[#050609] text-2xl font-semibold tabular-nums">0 €</span>
            <span className="text-[#52565E] uppercase tracking-wider">Por contacto</span>
          </div>
          <div className="bg-[#FFFFFF] p-5">
            <span className="block text-[#E5412D] text-2xl font-semibold tabular-nums">
              {Math.round(SPLIT_SOBERANO.artista * 100)} %
            </span>
            <span className="text-[#52565E] uppercase tracking-wider">Neto artista</span>
          </div>
          <div className="bg-[#F9F9F9] p-5">
            <span className="block text-[#050609] text-2xl font-semibold tabular-nums">60 s</span>
            <span className="text-[#52565E] uppercase tracking-wider">Cotización</span>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap justify-center gap-3 text-xs font-mono">
          <Link
            href="/studio/artist"
            className="inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 rounded-[2px] bg-[#FFFFFF] hover:border-[#E5412D] border border-black/20 text-[#050609] transition-colors"
          >
            <Lock size={13} className="text-[#E5412D]" aria-hidden="true" />
            <span>Área privada de artista</span>
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
          <a
            href="#alta-red"
            className="inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 rounded-[2px] bg-[#E5412D] hover:bg-[#c83422] text-[#FFFFFF] transition-colors"
          >
            <Sparkles size={13} aria-hidden="true" />
            <span>Dar de alta mi agrupación</span>
          </a>
        </div>
      </header>

      {/* 2. COMPARATIVA */}
      <section id="comparativa" className="space-y-6 scroll-mt-24">
        <div className="text-center space-y-2">
          <span className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-[#E5412D]">
            <TrendingUp size={13} aria-hidden="true" />
            Comparativa transparente
          </span>
          <h2 className="font-sans text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[#050609]">
            Directorio de cuotas frente a la centralita
          </h2>
          <p className="text-xs sm:text-sm text-[#52565E] max-w-2xl mx-auto">
            Comparamos el modelo tradicional de cuotas mensuales fijas con el cobro únicamente por
            actuación confirmada.
          </p>
        </div>

        <div className="rounded-none border border-black/15 bg-[#FFFFFF] overflow-hidden">
          <div className="hidden md:grid grid-cols-12 gap-4 px-6 py-4 bg-[#F9F9F9] border-b border-black/10 text-[10px] font-mono uppercase tracking-[0.2em] text-[#52565E]">
            <span className="col-span-3">Concepto</span>
            <span className="col-span-4">Directorio tradicional</span>
            <span className="col-span-5 text-[#E5412D]">Centralita Productora EAR</span>
          </div>

          {COMPARISON_ROWS.map((row) => (
            <div
              key={row.label}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 px-5 sm:px-6 py-4 border-b border-black/10 last:border-0 hover:bg-[#F9F9F9]"
            >
              <div className="md:col-span-3 flex items-center gap-2">
                <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#050609]">
                  {row.label}
                </span>
                {row.critical ? (
                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-[2px] bg-[#E5412D]/10 border border-[#E5412D]/30 text-[#E5412D]">
                    CLAVE
                  </span>
                ) : null}
              </div>
              <div className="md:col-span-4 flex items-start gap-2 text-xs text-[#52565E]">
                <span aria-hidden="true" className="mt-0.5 shrink-0 font-bold text-[#E5412D]">
                  ✕
                </span>
                <span>{row.traditional}</span>
              </div>
              <div className="md:col-span-5 flex items-start gap-2 text-xs text-[#050609]">
                <Check size={14} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>{row.sovereign}</span>
              </div>
            </div>
          ))}
        </div>

        <p className="text-[11px] font-mono text-[#52565E] leading-relaxed">
          Condiciones de referencia obtenidas de tarifas públicas de portales de intermediación en España.
        </p>
      </section>

      {/* 3. ECONOMÍA REAL */}
      <section id="economia" className="space-y-6 scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-[#E5412D]">
              <Wallet size={13} aria-hidden="true" />
              Tarifas oficiales garantizadas
            </span>
            <h2 className="font-sans text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[#050609]">
              Lo que abona el cliente, sin regateo
            </h2>
          </div>
          <p className="text-xs font-mono text-[#52565E] max-w-md">
            Precios base sin IVA. El depósito de {euro(DEPOSITO_STRIPE_EUR)} se descuenta íntegro de
            la liquidación final.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {MARIACHI_FORMATS.map((format) => (
            <article
              key={format.id}
              className="rounded-none bg-[#FFFFFF] border border-black/15 p-5 space-y-3 transition-colors hover:border-[#E5412D]/60"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-[2px] bg-[#F9F9F9] border border-black/10 text-[#E5412D]">
                  <Music size={16} aria-hidden="true" />
                </span>
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#52565E]">
                  {format.members} {format.members === 1 ? 'músico' : 'músicos'}
                </span>
              </div>
              <h3 className="font-sans text-base font-semibold text-[#050609] leading-tight">
                {format.name}
              </h3>
              <p className="font-mono text-2xl font-semibold text-[#050609] tabular-nums">{euro(format.basePrice)}</p>
              <p className="text-[10px] font-mono uppercase tracking-wider text-[#52565E]">
                Depósito {euro(format.depositAmount)} · deducible
              </p>
              <p className="text-xs text-[#52565E] leading-relaxed">{format.recommendedFor}</p>
            </article>
          ))}
        </div>

        <div className="rounded-none bg-[#F9F9F9] border border-black/15 p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 font-sans text-lg font-semibold text-[#050609]">
              <Zap size={16} className="text-[#E5412D]" aria-hidden="true" />
              Reparto transparente 80 / 10 / 10
            </h3>
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#52565E]">
              Sobre base imponible (pre-IVA)
            </span>
          </div>

          <div
            className="flex h-2.5 w-full overflow-hidden rounded-[2px] bg-black/10"
            role="img"
            aria-label={`Reparto: ${Math.round(SPLIT_SOBERANO.artista * 100)} % artista, ${Math.round(SPLIT_SOBERANO.earOs * 100)} % infraestructura, ${Math.round(SPLIT_SOBERANO.vimume * 100)} % obra social`}
          >
            <div className="bg-[#050609]" style={{ width: `${SPLIT_SOBERANO.artista * 100}%` }} />
            <div className="bg-[#E5412D]" style={{ width: `${SPLIT_SOBERANO.earOs * 100}%` }} />
            <div className="bg-emerald-700" style={{ width: `${SPLIT_SOBERANO.vimume * 100}%` }} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px] font-mono">
            <div className="rounded-none bg-[#FFFFFF] border border-black/10 p-4">
              <span className="block text-[#050609] text-lg font-semibold tabular-nums">
                {Math.round(SPLIT_SOBERANO.artista * 100)} %
              </span>
              <span className="text-[#52565E]">Artista ejecutante, el mismo día del evento.</span>
            </div>
            <div className="rounded-none bg-[#FFFFFF] border border-black/10 p-4">
              <span className="block text-[#E5412D] text-lg font-semibold tabular-nums">
                {Math.round(SPLIT_SOBERANO.earOs * 100)} %
              </span>
              <span className="text-[#52565E]">Pasarela Stripe, reserva de fecha y soporte.</span>
            </div>
            <div className="rounded-none bg-[#FFFFFF] border border-black/10 p-4">
              <span className="block text-emerald-700 text-lg font-semibold tabular-nums">
                {Math.round(SPLIT_SOBERANO.vimume * 100)} %
              </span>
              <span className="text-[#52565E]">Obra social VIMUME y certificado RSC.</span>
            </div>
          </div>

          <p className="flex items-start gap-2 text-[11px] text-[#52565E] leading-relaxed">
            <CreditCard size={14} className="mt-0.5 shrink-0 text-[#E5412D]" aria-hidden="true" />
            <span>
              Logística profesional: {euro(LOGISTICA_EUR_PER_KM).replace('.', ',')} / km a partir del km{' '}
              {LOGISTICA_KM_EXENTOS} desde la base fiscal del grupo hasta el evento.
            </span>
          </p>
        </div>
      </section>

      {/* 4. FLUJO */}
      <section className="rounded-none bg-[#FFFFFF] border border-black/15 p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-[#E5412D]">
              <Zap size={13} aria-hidden="true" />
              Coordinación rápida
            </span>
            <h2 className="font-sans text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-[#050609]">
              De la consulta al depósito en 4 pasos
            </h2>
          </div>
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#52565E]">
            Sin llamadas a ciegas
          </span>
        </div>

        <ol className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {FLOW_STEPS.map((step) => (
            <li
              key={step.title}
              className="rounded-none bg-[#F9F9F9] border border-black/10 p-5 space-y-3 hover:border-[#E5412D]/60 transition-colors"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-[2px] bg-[#FFFFFF] border border-black/10 text-[#E5412D]">
                {step.icon === 'lock' ? (
                  <Lock size={15} aria-hidden="true" />
                ) : step.icon === 'wallet' ? (
                  <Wallet size={15} aria-hidden="true" />
                ) : step.icon === 'calendar' ? (
                  <ShieldCheck size={15} aria-hidden="true" />
                ) : (
                  <Sparkles size={15} aria-hidden="true" />
                )}
              </span>
              <h3 className="text-sm font-semibold text-[#050609]">{step.title}</h3>
              <p className="text-[12px] text-[#52565E] leading-relaxed">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* 5. RECLAMACIÓN DE PERFIL VERIFICADO */}
      <section className="rounded-none border border-[#E5412D]/40 bg-[#F9F9F9] p-6 sm:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <span className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-[#E5412D]">
            <BadgeCheck size={14} aria-hidden="true" />
            Alta de agrupación · sin coste
          </span>
          <h2 className="font-sans text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-[#050609]">
            ¿Diriges una agrupación? Activa tu ficha oficial
          </h2>
          <p className="text-xs sm:text-sm text-[#52565E] leading-relaxed">
            Solo trabajamos con agrupaciones verificadas con audio, vídeo y documentación al día.
            Mantienes tu nombre y tu repertorio; la centralita aporta la demanda y el cobro protegido.
          </p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px] text-[#050609]">
            <li className="flex items-start gap-2">
              <Check size={13} className="mt-0.5 shrink-0 text-[#E5412D]" aria-hidden="true" />
              <span>Sin cuota de alta ni permanencia.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check size={13} className="mt-0.5 shrink-0 text-[#E5412D]" aria-hidden="true" />
              <span>Conservas el 80 % neto de cada actuación.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check size={13} className="mt-0.5 shrink-0 text-[#E5412D]" aria-hidden="true" />
              <span>Ficha con tu provincia, formatos y repertorio real.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check size={13} className="mt-0.5 shrink-0 text-[#E5412D]" aria-hidden="true" />
              <span>Los clientes llegan con la fecha reservada.</span>
            </li>
          </ul>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col gap-3 w-full lg:w-auto shrink-0">
          <a
            href="#alta-red"
            className="inline-flex min-h-[46px] items-center justify-center gap-2 px-6 py-3 rounded-[2px] bg-[#E5412D] hover:bg-[#c83422] text-[#FFFFFF] font-mono text-xs uppercase font-semibold tracking-wider transition-colors"
          >
            <Award size={14} aria-hidden="true" />
            Solicitar mi alta
          </a>
          <a
            href="https://wa.me/34693693048?text=Hola,%20quiero%20informaci%C3%B3n%20para%20sumar%20mi%20agrupaci%C3%B3n%20a%20la%20Centralita%20de%20Mariachis"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[46px] items-center justify-center gap-2 px-6 py-3 rounded-[2px] bg-[#FFFFFF] hover:border-[#E5412D] border border-black/20 text-[#050609] font-mono text-xs uppercase tracking-wider transition-colors"
          >
            <MessageCircle size={14} className="text-[#E5412D]" aria-hidden="true" />
            Dudas por WhatsApp
          </a>
        </div>
      </section>

      {/* 6. ALTA EN LA RED */}
      <section
        id="alta-red"
        className="scroll-mt-24 rounded-none bg-[#FFFFFF] border border-black/15 p-6 sm:p-10"
      >
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="text-center space-y-2">
            <span className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-[#E5412D]">
              <Users size={13} aria-hidden="true" />
              Alta en la red nacional
            </span>
            <h2 className="font-sans text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-[#050609]">
              Conecta tu agrupación a la Centralita
            </h2>
            <p className="text-xs sm:text-sm text-[#52565E] leading-relaxed">
              Revisamos tu audio y documentación antes de activar el perfil. Sin coste de alta y
              sin permanencia.
            </p>
          </div>

          {status === 'done' ? (
            <div className="rounded-none bg-[#F9F9F9] border border-[#E5412D] p-6 sm:p-8 text-center space-y-4">
              <CheckCircle2 size={40} className="mx-auto text-[#E5412D]" aria-hidden="true" />
              <h3 className="font-sans text-xl font-semibold text-[#050609]">Alta registrada</h3>
              <p className="text-xs text-[#52565E] leading-relaxed">{feedback}</p>
              {receipt ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] font-mono text-left">
                  <div className="rounded-none bg-[#FFFFFF] border border-black/10 p-3">
                    <span className="block text-[#52565E] uppercase tracking-wider">Referencia</span>
                    <span className="text-[#050609] break-all">{receipt.applicationId}</span>
                  </div>
                  <div className="rounded-none bg-[#FFFFFF] border border-black/10 p-3 space-y-1">
                    <span className="block text-[#52565E] uppercase tracking-wider">Estado</span>
                    <span className="flex items-center gap-1.5 text-[#050609]">
                      <Check
                        size={12}
                        className={receipt.persisted ? 'text-emerald-700' : 'text-[#E5412D]'}
                      />
                      {receipt.persisted ? 'Solicitud guardada correctamente' : 'Reintento pendiente'}
                    </span>
                    <span className="flex items-center gap-1.5 text-[#050609]">
                      <Check
                        size={12}
                        className={receipt.automationDispatched ? 'text-emerald-700' : 'text-[#52565E]'}
                      />
                      {receipt.automationDispatched ? 'Equipo notificado' : 'Revisión programada'}
                    </span>
                  </div>
                </div>
              ) : null}
              <div className="pt-1 flex flex-wrap justify-center gap-3">
                <Link
                  href="/studio/artist"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-[2px] bg-[#050609] text-[#FFFFFF] font-semibold font-mono text-xs uppercase tracking-wider hover:bg-[#E5412D] transition-colors"
                >
                  <Lock size={14} aria-hidden="true" />
                  Ir al área privada
                </Link>
                <a
                  href="https://wa.me/34693693048?text=Hola,%20acabo%20de%20registrar%20mi%20agrupaci%C3%B3n%20en%20la%20Centralita%20de%20Mariachis"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-[2px] bg-[#FFFFFF] hover:border-[#E5412D] border border-black/20 text-[#050609] font-mono text-xs uppercase tracking-wider transition-colors"
                >
                  <MessageCircle size={14} className="text-[#E5412D]" aria-hidden="true" />
                  Abrir WhatsApp
                </a>
              </div>
            </div>
          ) : null}

          <form
            onSubmit={handleSubmit}
            className={`space-y-4 text-xs font-mono ${status === 'done' ? 'hidden' : ''}`}
          >
            {invitationCode ? (
              <p className="inline-flex items-center gap-2 rounded-[2px] border border-[#E5412D]/30 bg-[#F9F9F9] px-3 py-2 text-[10px] uppercase tracking-wider text-[#E5412D]">
                <BadgeCheck size={13} aria-hidden="true" />
                Plaza {defaultProvince || 'de red'} · invitación {invitationCode}
              </p>
            ) : null}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="red-group" className="block text-[#52565E] mb-1 uppercase tracking-wider text-[10px]">
                  Nombre de la agrupación *
                </label>
                <input
                  id="red-group"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  autoComplete="organization"
                  placeholder="Ej. Mariachi de Gala"
                  value={form.groupName}
                  onChange={(event) => updateField('groupName', event.target.value)}
                  className="w-full rounded-[2px] border border-black/20 bg-[#FFFFFF] px-4 py-3 text-[#050609] placeholder-[#52565E]/50 focus:border-[#E5412D] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="red-leader" className="block text-[#52565E] mb-1 uppercase tracking-wider text-[10px]">
                  Director o portavoz *
                </label>
                <input
                  id="red-leader"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  autoComplete="name"
                  placeholder="Nombre y apellidos"
                  value={form.leaderName}
                  onChange={(event) => updateField('leaderName', event.target.value)}
                  className="w-full rounded-[2px] border border-black/20 bg-[#FFFFFF] px-4 py-3 text-[#050609] placeholder-[#52565E]/50 focus:border-[#E5412D] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="red-phone" className="block text-[#52565E] mb-1 uppercase tracking-wider text-[10px]">
                  Teléfono / WhatsApp *
                </label>
                <input
                  id="red-phone"
                  type="tel"
                  required
                  minLength={9}
                  maxLength={24}
                  autoComplete="tel"
                  inputMode="tel"
                  placeholder="+34 600 000 000"
                  value={form.phone}
                  onChange={(event) => updateField('phone', event.target.value)}
                  className="w-full rounded-[2px] border border-black/20 bg-[#FFFFFF] px-4 py-3 text-[#050609] placeholder-[#52565E]/50 focus:border-[#E5412D] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="red-province" className="block text-[#52565E] mb-1 uppercase tracking-wider text-[10px]">
                  Provincia base *
                </label>
                <input
                  id="red-province"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  placeholder="Ej. Toledo"
                  value={form.province}
                  onChange={(event) => updateField('province', event.target.value)}
                  className="w-full rounded-[2px] border border-black/20 bg-[#FFFFFF] px-4 py-3 text-[#050609] placeholder-[#52565E]/50 focus:border-[#E5412D] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="red-city" className="block text-[#52565E] mb-1 uppercase tracking-wider text-[10px]">
                  Municipio
                </label>
                <input
                  id="red-city"
                  type="text"
                  maxLength={80}
                  placeholder="Ej. Méntrida"
                  value={form.city}
                  onChange={(event) => updateField('city', event.target.value)}
                  className="w-full rounded-[2px] border border-black/20 bg-[#FFFFFF] px-4 py-3 text-[#050609] placeholder-[#52565E]/50 focus:border-[#E5412D] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="red-formation" className="block text-[#52565E] mb-1 uppercase tracking-wider text-[10px]">
                  Formación habitual *
                </label>
                <select
                  id="red-formation"
                  required
                  value={form.formation}
                  onChange={(event) => updateField('formation', event.target.value as FormationId)}
                  className="w-full rounded-[2px] border border-black/20 bg-[#FFFFFF] px-4 py-3 text-[#050609] focus:border-[#E5412D] focus:outline-none"
                >
                  {FORMATION_OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="red-repertoire" className="block text-[#52565E] mb-1 uppercase tracking-wider text-[10px]">
                Repertorio, vídeos o notas
              </label>
              <textarea
                id="red-repertoire"
                rows={3}
                maxLength={500}
                placeholder="Enlaces a audio/vídeo, instrumentos disponibles, repertorio propio…"
                value={form.repertoireNote}
                onChange={(event) => updateField('repertoireNote', event.target.value)}
                className="w-full rounded-[2px] border border-black/20 bg-[#FFFFFF] px-4 py-3 text-[#050609] placeholder-[#52565E]/50 focus:border-[#E5412D] focus:outline-none resize-y"
              />
            </div>

            <button
              type="submit"
              disabled={status === 'sending'}
              className="w-full min-h-[50px] py-4 rounded-[2px] bg-[#E5412D] hover:bg-[#c83422] disabled:opacity-60 disabled:cursor-wait text-[#FFFFFF] font-semibold font-sans uppercase tracking-wider text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Send size={16} aria-hidden="true" />
              {status === 'sending' ? 'Registrando alta…' : 'Activar mi perfil en la red'}
            </button>

            <div aria-live="polite" className="min-h-[20px]">
              {feedback ? (
                <p
                  className={`flex items-start gap-2 text-[11px] leading-relaxed ${
                    status === 'error' ? 'text-[#E5412D]' : 'text-emerald-700'
                  }`}
                >
                  <AlertCircle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{feedback}</span>
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-black/10 text-[10px] text-[#52565E]">
              <span className="flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-[#E5412D]" aria-hidden="true" />
                {Math.round(SPLIT_SOBERANO.artista * 100)} % garantizado al grupo
              </span>
              <span className="flex items-center gap-1.5">
                <Lock size={13} className="text-[#050609]" aria-hidden="true" />
                Depósito {euro(DEPOSITO_STRIPE_EUR)} deducible
              </span>
              <a
                href="tel:+34693693048"
                className="flex items-center gap-1.5 hover:text-[#050609] transition-colors"
              >
                <PhoneCall size={13} className="text-[#E5412D]" aria-hidden="true" />
                +34 693 693 048
              </a>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
