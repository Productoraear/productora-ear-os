import React from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Phone, ShieldCheck, XCircle } from 'lucide-react';
import MariachiCtaLink from '@/components/mariachis/MariachiCtaLink';
import {
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';

export type BeliefVertical =
  | 'boda'
  | 'mariachi'
  | 'proveedor_ficha'
  | 'corporativo'
  | 'salon_local';

interface BeliefVerticalCopy {
  readonly eyebrow: string;
  readonly heading: string;
  readonly subtitle: string;
  readonly traditionalTitle: string;
  readonly traditionalPoints: readonly string[];
  readonly directTitle: string;
  readonly directPoints: readonly string[];
  readonly objections: readonly {
    readonly question: string;
    readonly answer: string;
  }[];
  readonly ctaLabel: string;
  readonly ctaHref: string;
}

const CENTRALITA_DIGITS = CENTRALITA_EAR_OS.replace(/\D/g, '');
const CENTRALITA_DISPLAY = CENTRALITA_EAR_OS.replace(/^\+34(\d{3})(\d{3})(\d{3})$/, '+34 $1 $2 $3');
const TEL_HREF = `tel:+${CENTRALITA_DIGITS}`;

const VERTICAL_COPY: Readonly<Record<BeliefVertical, BeliefVerticalCopy>> = {
  boda: {
    eyebrow: 'Por qué elegir reserva directa',
    heading: 'Una boda no se juega con diez presupuestos a ciegas',
    subtitle:
      'Compara cómo funciona la contratación habitual frente a una coordinación única con precio claro, contrato y respaldo real.',
    traditionalTitle: 'Directorio tradicional',
    traditionalPoints: [
      'Formularios que venden tu contacto a varios proveedores a la vez.',
      'Precios ocultos que obligan a esperar días por cada respuesta.',
      'Sin contrato único ni interlocutor si cambia el horario o falla un equipo.',
    ],
    directTitle: 'Reserva directa Productora EAR',
    directPoints: [
      `Tarifas visibles desde ${TARIFA_BASE_SOLISTA_EUR} € con desplazamiento y extras detallados.`,
      `Bloqueo de fecha protegido con ${DEPOSITO_STRIPE_EUR} € deducibles (50 % en actuaciones directas de Edwin Agudelo).`,
      `Centralita única (${CENTRALITA_DISPLAY}) y protocolo de respaldo técnico el día del enlace.`,
    ],
    objections: [
      {
        question: '¿Sale más caro que contactar por mi cuenta?',
        answer:
          'No. El coste real de improvisar en una boda es un equipo que falla o una hora extra sin pactar. Aquí el presupuesto queda cerrado durante 72 h antes de pagar.',
      },
      {
        question: '¿Por qué confirmar disponibilidad ahora?',
        answer:
          'Los sábados de primavera y verano solo admiten una fecha por artista y equipo principal. Consultar hoy no compromete el pago y evita quedarte sin hueco.',
      },
      {
        question: '¿Qué garantía tengo si surge un imprevisto?',
        answer:
          'Todo servicio reservado incluye contrato por escrito, comprobante de fianza en Stripe y sustitución coordinada desde nuestra centralita.',
      },
    ],
    ctaLabel: 'Calcular presupuesto de boda',
    ctaHref: '/presupuesto?rol=boda',
  },
  mariachi: {
    eyebrow: 'Antes de contratar tu serenata o gala',
    heading: 'Por qué no arriesgar un momento irrepetible por ahorrar 50 €',
    subtitle:
      'La diferencia entre un recuerdo inolvidable y una cancelación de última hora está en el contrato, el sonido y el respaldo.',
    traditionalTitle: 'Anuncio suelto o intermediario',
    traditionalPoints: [
      'Cierres de palabra por chat sin contrato ni factura oficial.',
      'Desplazamientos sorpresa y volumen inadecuado para fincas o restaurantes.',
      'Si alguien se pone enfermo, te quedas sin música en el brindis.',
    ],
    directTitle: 'Red oficial Productora EAR',
    directPoints: [
      `Solista desde ${TARIFA_BASE_SOLISTA_EUR} € (100 km incluidos, 0,50 €/km adicional) o formaciones de 5, 9 y 13 músicos.`,
      `Reserva asegurada con ${DEPOSITO_STRIPE_EUR} € deducibles en Stripe (50 % en Edwin Agudelo).`,
      `Repertorio pactado, equipo de sonido calibrado y atención directa en ${CENTRALITA_DISPLAY}.`,
    ],
    objections: [
      {
        question: 'He visto anuncios más baratos, ¿qué cambia?',
        answer:
          'Suelen no incluir equipo de sonido, desplazamientos ni sustitución en caso de baja. Un fallo de 20 minutos arruina la sorpresa que llevas semanas preparando.',
      },
      {
        question: '¿Puedo bloquear la fecha hoy sin pagar el total?',
        answer:
          'Sí. Aseguras la franja horaria con la fianza deducible y el importe queda congelado 72 h para que puedas coordinarlo con la familia o la finca.',
      },
      {
        question: '¿Qué pasa si la finca tiene límite de decibelios?',
        answer:
          'Adaptamos la potencia y microfonía al espacio (interior o exterior) para emocionar sin cortes ni quejas.',
      },
    ],
    ctaLabel: 'Configurar mi actuación',
    ctaHref: '/presupuesto?artista=edwin-agudelo',
  },
  proveedor_ficha: {
    eyebrow: 'Reserva gestionada con garantías',
    heading: 'Contrata este servicio sin llamadas cruzadas ni letra pequeña',
    subtitle:
      'Centralizamos disponibilidad, condiciones y fianza para que compares con claridad antes de comprometer tu fecha.',
    traditionalTitle: 'Petición de presupuesto convencional',
    traditionalPoints: [
      'Tu teléfono circula entre competidores con respuestas desiguales.',
      'Dificultad para comparar qué incluye exactamente cada tarifa.',
      'Sin depósito custodiado ni soporte centralizado ante incidencias.',
    ],
    directTitle: 'Gestión directa Productora EAR',
    directPoints: [
      'Un único punto de contacto oficial para confirmar fecha y alcance.',
      `Fianza de bloqueo protegida de ${DEPOSITO_STRIPE_EUR} € deducible del importe final.`,
      `Atención humana y verificación de condiciones en ${CENTRALITA_DISPLAY}.`,
    ],
    objections: [
      {
        question: '¿Por qué gestionarlo a través de la centralita?',
        answer:
          'Verificamos disponibilidad real, condiciones de cancelación y alternativas equivalentes si la fecha ya estuviera ocupada.',
      },
      {
        question: '¿Tiene coste adicional pedir disponibilidad?',
        answer:
          'No. Consultar fecha y recibir el desglose orientativo es gratuito y sin compromiso.',
      },
      {
        question: '¿Qué ocurre si el proveedor no confirma en mi fecha?',
        answer:
          'No pierdes el tiempo: te proponemos opciones disponibles en tu provincia con condiciones claras desde el primer minuto.',
      },
    ],
    ctaLabel: 'Pedir presupuesto cerrado',
    ctaHref: '/presupuesto',
  },
  corporativo: {
    eyebrow: 'Producción B2B sin fricción',
    heading: 'Un solo interlocutor, factura clara y cero riesgo reputacional',
    subtitle:
      'Diseñado para departamentos de marketing, eventos y dirección que necesitan certeza en costes y ejecución.',
    traditionalTitle: 'Coordinación fragmentada',
    traditionalPoints: [
      'Múltiples proveedores independientes con plazos y facturas distintas.',
      'Desviaciones de presupuesto por horas extra, portes o rider incompleto.',
      'Falta de plan de contingencia ante fallos técnicos en directo.',
    ],
    directTitle: 'Dirección técnica Productora EAR',
    directPoints: [
      'Presupuesto desglosado con validez de 72 h listo para aprobación interna.',
      'Facturación empresarial única, seguro de RC y coordinación de horarios.',
      `Soporte ejecutivo continuo en ${CENTRALITA_DISPLAY}.`,
    ],
    objections: [
      {
        question: '¿Cómo se justifica el presupuesto ante dirección?',
        answer:
          'Entregamos desglose por partida con alcance cerrado y enlace compartible durante 72 h para agilizar la validación.',
      },
      {
        question: '¿Qué margen de reacción hay para eventos próximos?',
        answer:
          'Cuanto antes se confirme la fecha, mayor disponibilidad de equipos y artistas principales sin recargos de urgencia.',
      },
      {
        question: '¿Qué respaldo técnico se incluye?',
        answer:
          'Supervisión de montaje, prueba de sonido previa y redundancia en equipos críticos.',
      },
    ],
    ctaLabel: 'Preparar propuesta B2B',
    ctaHref: '/presupuesto?rol=empresa',
  },
  salon_local: {
    eyebrow: 'Cita clara sin esperas',
    heading: 'Precios transparentes y reserva confirmada en menos de un minuto',
    subtitle:
      'Elige el servicio exacto que necesitas y conoce la franja disponible antes de desplazarte.',
    traditionalTitle: 'Llamada sin respuesta',
    traditionalPoints: [
      'Horarios ocupados y espera para conocer precios aproximados.',
      'Dudas sobre duración real de cada servicio antes de acudir.',
      'Confirmaciones sueltas sin recordatorio claro.',
    ],
    directTitle: 'Reserva directa guiada',
    directPoints: [
      'Carta de servicios con precios visibles desde el primer vistazo.',
      'Selección directa de día y franja horaria disponible.',
      `Atención cercana y respaldo de agenda en ${CENTRALITA_DISPLAY}.`,
    ],
    objections: [
      {
        question: '¿El precio puede variar al llegar?',
        answer:
          'Los importes indicados corresponden a la tarifa base oficial; cualquier extra por largo o técnica adicional se confirma antes de empezar.',
      },
      {
        question: '¿Por qué reservar franja horaria con antelación?',
        answer:
          'Los viernes y sábados se completan primero. Asegurar tu hueco evita esperas innecesarias.',
      },
      {
        question: '¿Puedo cambiar la hora si me surge un imprevisto?',
        answer:
          'Sí, avisando con antelación por teléfono o WhatsApp reubicamos tu cita al siguiente hueco disponible.',
      },
    ],
    ctaLabel: 'Consultar disponibilidad',
    ctaHref: TEL_HREF,
  },
};

export interface BeliefLadderBandProps {
  readonly vertical: BeliefVertical;
  readonly locationLabel?: string;
}

export function BeliefLadderBand({
  vertical,
  locationLabel,
}: BeliefLadderBandProps): React.JSX.Element {
  const copy = VERTICAL_COPY[vertical];
  const headingSuffix = locationLabel ? ` en ${locationLabel}` : '';
  const isExternalCta = copy.ctaHref.startsWith('tel:') || copy.ctaHref.startsWith('https:');

  return (
    <section
      data-ear-module="belief-ladder"
      data-ear-vertical={vertical}
      aria-label="Comparativa de reserva directa y garantías"
      className="w-full rounded-[2px] border border-[#2B2A26] bg-[#11110F] p-6 sm:p-8 text-[#FFFBF2] space-y-6"
    >
      <div className="flex flex-col gap-3 border-b border-[#2B2A26] pb-5 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#FFEEC8] flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{copy.eyebrow}</span>
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl leading-[1.08] tracking-[-0.02em] text-[#FFFBF2]">
            {copy.heading}
            {headingSuffix}
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-[#BDBAB3]">
            {copy.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isExternalCta ? (
            <a
              href={copy.ctaHref}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[2px] bg-[#FFEEC8] px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#080807] transition-colors hover:bg-[#FFFBF2]"
            >
              <span>{copy.ctaLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : (
            <Link
              href={copy.ctaHref}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[2px] bg-[#FFEEC8] px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#080807] transition-colors hover:bg-[#FFFBF2]"
            >
              <span>{copy.ctaLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
          <MariachiCtaLink
            href={TEL_HREF}
            channel="call"
            intent={`belief_ladder_call_${vertical}`}
            surface="inline"
            origin={`/${vertical}`}
            vertical={vertical}
            province={locationLabel}
            step="belief_ladder"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[2px] border border-white/15 bg-black/40 px-4 py-2.5 font-mono text-xs text-[#F4F1EA] transition-colors hover:border-[#FFEEC8] hover:text-[#FFEEC8]"
          >
            <Phone className="h-3.5 w-3.5 text-[#FFEEC8]" aria-hidden="true" />
            <span>{CENTRALITA_DISPLAY}</span>
          </MariachiCtaLink>
        </div>
      </div>

      {/* Peldaño 3: Comparativa objetiva */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-[2px] border border-white/10 bg-[#080807] p-5 space-y-3">
          <h3 className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-[#BDBAB3] flex items-center gap-2">
            <XCircle className="h-4 w-4 text-[#E5412D] shrink-0" aria-hidden="true" />
            <span>{copy.traditionalTitle}</span>
          </h3>
          <ul className="space-y-2.5 text-sm leading-relaxed text-[#BDBAB3]">
            {copy.traditionalPoints.map((point) => (
              <li key={point} className="flex items-start gap-2.5">
                <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#E5412D]/80" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-[2px] border border-[#FFEEC8]/35 bg-[#0A0A08] p-5 space-y-3">
          <h3 className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-[#FFEEC8] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#FFEEC8] shrink-0" aria-hidden="true" />
            <span>{copy.directTitle}</span>
          </h3>
          <ul className="space-y-2.5 text-sm leading-relaxed text-[#F4F1EA]">
            {copy.directPoints.map((point) => (
              <li key={point} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-1 h-3.5 w-3.5 shrink-0 text-[#FFEEC8]" aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* 3 Objeciones base */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 pt-1">
        {copy.objections.map((obj) => (
          <div
            key={obj.question}
            className="rounded-[2px] border border-white/10 bg-[#080807] p-4 space-y-1.5"
          >
            <h3 className="text-sm font-semibold leading-snug text-[#FFFBF2]">
              {obj.question}
            </h3>
            <p className="text-xs leading-relaxed text-[#BDBAB3]">
              {obj.answer}
            </p>
          </div>
        ))}
      </div>
      {/* Efecto Cascada™: bucle discreto hacia /afiliados */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-xs font-mono text-[#BDBAB3]">
        <span>¿Recomiendas eventos o conoces una finca o artista?</span>
        <Link
          href={`/afiliados?sub1=${encodeURIComponent(vertical)}`}
          className="text-[#FFEEC8] hover:underline underline-offset-4 transition-colors"
        >
          Programa de colaboradores →
        </Link>
      </div>
    </section>
  );
}

export default BeliefLadderBand;
