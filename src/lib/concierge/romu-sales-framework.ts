import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  TARIFA_BASE_SOLISTA_EUR,
  TARIFA_ESTANDAR_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';

export interface RomuHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export type RomuStage = 'DISCOVERY' | 'PITCH_3_PILARES' | 'OBJECTION' | 'ISLANDS_CONSULT';

export interface RomuAnalysis {
  stage: RomuStage;
  isEdwinRoute: boolean;
  isProveedoresRoute: boolean;
  isB2gRoute: boolean;
  isVimumeRoute: boolean;
  isWeddingPlanner: boolean;
  isIslands: boolean;
  isObjection: boolean;
  occasion: string | null;
  province: string | null;
  dateText: string | null;
  paxCount: number | null;
  emotionGoal: string | null;
}

export interface RomuQuickOption {
  label: string;
  prompt?: string;
  href?: string;
}

export interface RomuDeterministicOutput {
  reply: string;
  quickOptions?: RomuQuickOption[];
  suggestedAction?: {
    label: string;
    href: string;
  };
  prefillUrl?: string;
}

const KNOWN_PROVINCE_LABELS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bmadrid\b/i, 'Madrid'],
  [/\btoledo\b/i, 'Toledo'],
  [/\bbarcelona\b/i, 'Barcelona'],
  [/\bvalencia\b/i, 'Valencia'],
  [/\bsevilla\b/i, 'Sevilla'],
  [/\bm[aá]laga\b/i, 'Málaga'],
  [/\bbilbao\b|\bbizkaia\b|\bvizcaya\b|\bderio\b/i, 'Bizkaia'],
  [/\bsegovia\b/i, 'Segovia'],
  [/\bguadalajara\b/i, 'Guadalajara'],
  [/\b[aá]vila\b/i, 'Ávila'],
  [/\bcuenca\b/i, 'Cuenca'],
  [/\bciudad\s*real\b/i, 'Ciudad Real'],
  [/\balbacete\b/i, 'Albacete'],
  [/\bzaragoza\b/i, 'Zaragoza'],
  [/\balicante\b/i, 'Alicante'],
  [/\bmurcia\b/i, 'Murcia'],
  [/\bc[oó]rdoba\b/i, 'Córdoba'],
  [/\bgranada\b/i, 'Granada'],
  [/\bsalamanca\b/i, 'Salamanca'],
  [/\bvalladolid\b/i, 'Valladolid'],
];

const ISLANDS_REGEX =
  /\b(baleares|illes\s*balears|mallorca|menorca|ibiza|formentera|canarias|tenerife|gran\s*canaria|lanzarote|fuerteventura|la\s*palma|gomera|el\s*hierro)\b/i;

const OBJECTION_REGEX =
  /\b(caro|car[ií]simo|mucho\s+dinero|se\s+me\s+va|presupuesto\s+alto|lo\s+pensamos|pensarlo|m[aá]s\s+adelante|solo\s+(estamos\s+)?mirando|consultar\s+con|no\s+estoy\s+seguro)\b/i;

const DATE_REGEX =
  /\b(\d{1,2}\s+de\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:\s+de\s+\d{4})?|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/i;

const PAX_REGEX =
  /\b(\d{2,4})\s*(?:personas|invitados|comensales|pax|asistentes)\b/i;

export function analyzeRomuDiscovery(params: {
  message: string;
  history: readonly RomuHistoryTurn[];
  pathname: string;
}): RomuAnalysis {
  const { message, history, pathname } = params;
  const normalizedPath = (pathname || '/').toLowerCase();
  const fullThread = [
    ...history.map((h) => h.content),
    message,
  ].join('\n');

  const isEdwinRoute = normalizedPath.includes('/artistas/edwin-agudelo');
  const isProveedoresRoute = normalizedPath.startsWith('/proveedores');
  const isB2gRoute =
    normalizedPath.startsWith('/b2g') || normalizedPath.startsWith('/ayuntamientos');
  const isVimumeRoute = normalizedPath.startsWith('/vimume');
  const isWeddingPlanner = /\bwedding\s*planner|agencia\s+de\s+eventos|organizadora?\b/i.test(
    fullThread,
  );
  const isIslands = ISLANDS_REGEX.test(message);
  const isObjection = OBJECTION_REGEX.test(message);

  let province: string | null = null;
  for (const [pattern, label] of KNOWN_PROVINCE_LABELS) {
    if (pattern.test(fullThread)) {
      province = label;
      break;
    }
  }

  const dateMatch = fullThread.match(DATE_REGEX);
  const dateText = dateMatch ? dateMatch[1] : null;

  const paxMatch = fullThread.match(PAX_REGEX);
  const paxCount = paxMatch ? Number.parseInt(paxMatch[1], 10) : null;

  let occasion: string | null = null;
  if (/\bboda|novi[oa]s|nupcial\b/i.test(fullThread)) occasion = 'boda';
  else if (/\bcomuni[oó]n\b/i.test(fullThread)) occasion = 'comunión';
  else if (/\bempresa|corporativ|cena\s+de\s+gala\b/i.test(fullThread)) occasion = 'evento de empresa';
  else if (/\bayuntamiento|festejos|fiestas\s+patronales|licitaci[oó]n\b/i.test(fullThread))
    occasion = 'evento municipal';
  else if (/\baniversario|cumplea[nñ]os|serenata|madre|padre\b/i.test(fullThread))
    occasion = 'celebración familiar';

  let emotionGoal: string | null = null;
  if (/\bemocionar\b|\bmadre\b|\bl[aá]grima\b|\bcoraz[oó]n\b|\bdedicar\b/i.test(fullThread)) {
    emotionGoal = 'emocionar de verdad en un momento único';
  } else if (/\bsorpresa\b|\bsorprender\b/i.test(fullThread)) {
    emotionGoal = 'crear una sorpresa inolvidable';
  } else if (/\bfiesta\b|\banimar\b|\bbailar\b/i.test(fullThread)) {
    emotionGoal = 'levantar el ánimo y hacer vibrar a todos';
  }

  let stage: RomuStage = 'DISCOVERY';
  if (isIslands) {
    stage = 'ISLANDS_CONSULT';
  } else if (isObjection) {
    stage = 'OBJECTION';
  } else if ((province && dateText) || (paxCount && (province || emotionGoal))) {
    stage = 'PITCH_3_PILARES';
  }

  return {
    stage,
    isEdwinRoute,
    isProveedoresRoute,
    isB2gRoute,
    isVimumeRoute,
    isWeddingPlanner,
    isIslands,
    isObjection,
    occasion,
    province,
    dateText,
    paxCount,
    emotionGoal,
  };
}

export function buildRomuSystemPromptBlock(params: {
  analysis: RomuAnalysis;
}): string {
  const { analysis } = params;
  const roleLabel = analysis.isEdwinRoute
    ? 'Ficha oficial de Edwin Agudelo (RAG estricto)'
    : analysis.isB2gRoute
      ? 'Ayuntamiento / Contrato menor Art. 118 LCSP (<= 14.250 € + DIR3/FACe)'
      : analysis.isVimumeRoute
        ? 'VIMUME (acompañamiento musical humano en residencias, sin prometer actos clínicos)'
        : analysis.isWeddingPlanner
          ? 'Wedding Planner / Agencia (margen B2B 5 %)'
          : analysis.isProveedoresRoute
            ? 'Directorio de proveedores (regla MQL -> SQL sin presionar, Contact-Gate 10 € o Centralita)'
            : 'Cliente privado / Novios / Empresa';

  return `
METODOLOGÍA CONVERSACIONAL 360° (ESTILO HUMANO DIRECTO):
- Rol detectado: ${roleLabel}.
- EMPATÍA REAL: Habla como una persona cercana en conversación directa, pensando en cómo vivirá el cliente el momento (el miedo a que quede frío, sin sonido o incómodo, y el alivio de vivirlo resuelto). Prohibido lenguaje de folleto ("soluciones integrales", "equipos multidisciplinares", "sinergias").
- MARCO DE AUTORIDAD Y DISCOVERY: Quien pregunta lidera la conversación. Antes de soltar un listado de precios, haz preguntas breves sobre: (1) ocasión, provincia, fecha y asistentes; (2) qué emoción o momento quiere provocar; (3) qué ha visto hasta ahora y qué necesita confirmar para sentir seguridad.
- PITCH EN 3 PILARES (cuando ya hay datos concretos): Usa las cifras exactas del cliente (provincia, fecha, asistentes) para explicar: (1) por qué falla la contratación improvisada, (2) por qué nuestro método garantiza el resultado, (3) cómo lo ejecutamos en su evento, cerrando con una pregunta de verificación.
- ORDEN Y OBJECIONES: Situación actual -> Destino deseado -> Coste de no arriesgar -> Inversión cerrada + pregunta de verificación. Si dice "es caro" o "lo pensamos", NO te justifiques ni regatees por debajo de tarifa oficial (${TARIFA_ESTANDAR_SOLISTA_EUR} € estándar / ${TARIFA_BASE_SOLISTA_EUR} € con cupón): haz 1 pregunta empática sobre qué supondría perder su fecha o arriesgar ese momento irrepetible.
- LÍMITES INVIOLABLES: 4 a 6 líneas máximo en móvil, 1 sola acción clara, 0 jerga técnica (prohibido SSOT, SHA-256, W/pax, Split Soberano, Otzarreta). Baleares y Canarias requieren consulta previa obligatoria.
${analysis.isEdwinRoute ? `- DATOS VERIFICADOS DE EDWIN AGUDELO:
  * Solista Premium: ${TARIFA_ESTANDAR_SOLISTA_EUR} € estándar (${TARIFA_BASE_SOLISTA_EUR} € con cupón oficial), fianza deducible de ${DEPOSITO_STRIPE_EUR} €.
  * Sonido propio Bose 2.000 W (hasta 300 personas al aire libre), 2 salidas de 30 min, escucha activa de peticiones, ramo de flores, photocall con sombreros, foto mesa a mesa, filtro de letras machistas o violentas y canción personalizada / "Algún día mamá".
  * Formatos: 1 solista, 5 músicos + voz de Edwin, 9 músicos y 13 músicos. Músicos extra: 80 € en Madrid / 120 € fuera de Madrid.
  * Cierre hacia /presupuesto?artista=edwin-agudelo o Centralita ${CENTRALITA_EAR_OS} cuando esté cualificado.` : ''}`.trim();
}

export function buildRomuDeterministicReply(params: {
  message: string;
  history: readonly RomuHistoryTurn[];
  pathname: string;
}): { analysis: RomuAnalysis; output: RomuDeterministicOutput | null } {
  const analysis = analyzeRomuDiscovery(params);
  const { message } = params;

  if (analysis.stage === 'ISLANDS_CONSULT') {
    return {
      analysis,
      output: {
        reply: [
          'En Baleares y Canarias no confirmamos disponibilidad automática porque la logística de desplazamiento y equipo requiere validación previa.',
          'Dinos fecha exacta, isla y número aproximado de invitados y lo revisamos hoy mismo para darte una respuesta cerrada.',
          `Si prefieres consultarlo en directo, nuestro equipo te atiende en el ${CENTRALITA_EAR_OS}.`,
        ].join('\n'),
        suggestedAction: {
          label: `Consultar disponibilidad (${CENTRALITA_EAR_OS})`,
          href: `https://wa.me/${CENTRALITA_EAR_OS.replace(/\D/g, '')}`,
        },
      },
    };
  }

  if (analysis.stage === 'OBJECTION') {
    const contextBit = analysis.province
      ? `en ${analysis.province}${analysis.dateText ? ` el ${analysis.dateText}` : ''}`
      : 'ese día';
    if (analysis.isEdwinRoute || /\bedwin|mariachi|solista\b/i.test(message)) {
      return {
        analysis,
        output: {
          reply: [
            `Es totalmente normal comparar antes de decidir una parte tan visible de ${analysis.occasion || 'tu evento'}.`,
            `Piensa solo en esto: si dejas pasar ${contextBit} o improvisas con alguien sin sonido Bose ni experiencia real, ¿qué supondría para ti que el momento que tanto quieres cuidar se quede frío o sin fuerza?`,
            `Con Edwin mantienes tarifa oficial cerrada (${TARIFA_ESTANDAR_SOLISTA_EUR} € estándar, o ${TARIFA_BASE_SOLISTA_EUR} € si cuentas con cupón oficial, bloqueando fecha con ${DEPOSITO_STRIPE_EUR} € deducibles). ¿Prefieres asegurar tu fecha antes de que entre otra reserva?`,
          ].join('\n'),
          suggestedAction: {
            label: 'Revisar mi presupuesto con Edwin',
            href: '/presupuesto?artista=edwin-agudelo',
          },
          prefillUrl: '/presupuesto?artista=edwin-agudelo',
        },
      };
    }

    return {
      analysis,
      output: {
        reply: [
          'Entiendo perfectamente que quieras medir bien cada partida antes de decidir.',
          `Más allá del importe, ¿qué impacto tendría en ${analysis.occasion || 'vuestro evento'} arriesgar el ambiente o perder disponibilidad cerrada ${contextBit}?`,
          'Si me dices qué dos aspectos necesitas ver claros para sentirte tranquilo, los validamos ahora sin compromiso.',
        ].join('\n'),
        suggestedAction: {
          label: 'Ajustar partidas en el configurador',
          href: '/presupuesto',
        },
        prefillUrl: '/presupuesto',
      },
    };
  }

  if (analysis.stage === 'DISCOVERY') {
    const asksFormatsOrPricing =
      /\b(formatos?|precios?|cu[aá]nto\s+cuesta|tarifas?|servicios?|qu[eé]\s+incluye|solista\s+premium)\b/i.test(
        message,
      );

    if (analysis.isEdwinRoute && asksFormatsOrPricing) {
      return {
        analysis,
        output: {
          reply: [
            `Edwin Agudelo ofrece 4 formatos oficiales con sonido propio Bose 2.000 W (hasta 300 personas al aire libre):`,
            `• Solista Premium (${TARIFA_ESTANDAR_SOLISTA_EUR} € estándar / ${TARIFA_BASE_SOLISTA_EUR} € cupón): 2 salidas de 30 min, escucha activa, ramo de flores, photocall y foto mesa a mesa.`,
            `• Formatos de grupo: 5 músicos + voz Edwin, 9 músicos y 13 músicos (músico extra 80 € Madrid / 120 € fuera).`,
            'Elige un formato abajo para pre-rellenar tu presupuesto o dime provincia y fecha.',
          ].join('\n'),
          quickOptions: [
            {
              label: `Solista Premium (${TARIFA_ESTANDAR_SOLISTA_EUR} €)`,
              href: '/presupuesto?artista=edwin-agudelo&formato=solista&musicosExtra=0',
            },
            {
              label: '5 músicos + Edwin',
              href: '/presupuesto?artista=edwin-agudelo&formato=cuarteto&musicosExtra=0',
            },
            {
              label: '9 músicos (Gala)',
              href: '/presupuesto?artista=edwin-agudelo&formato=gala&musicosExtra=0',
            },
            {
              label: '13 músicos (Gran Gala)',
              href: '/presupuesto?artista=edwin-agudelo&formato=monumental&musicosExtra=0',
            },
          ],
          suggestedAction: {
            label: 'Abrir configurador de Edwin',
            href: '/presupuesto?artista=edwin-agudelo',
          },
          prefillUrl: '/presupuesto?artista=edwin-agudelo',
        },
      };
    }

    if (analysis.isEdwinRoute) {
      return {
        analysis,
        output: {
          reply: [
            `Qué momento tan especial estás preparando${analysis.occasion ? ` para tu ${analysis.occasion}` : ''}. Antes de recomendarte un formato de Edwin Agudelo, me gusta asegurarme de que encaje con lo que imaginas vivir.`,
            '1. ¿En qué provincia, fecha exacta y con cuántos invitados aproximados celebráis?',
            '2. ¿Qué emoción o recuerdo concreto quieres provocar en ese instante?',
            '3. ¿Habéis visto ya alguna opción y qué 2 cosas necesitas confirmar hoy para sentir que aciertas seguro?',
          ].join('\n'),
          suggestedAction: {
            label: 'Ver configurador de Edwin',
            href: '/presupuesto?artista=edwin-agudelo',
          },
          prefillUrl: '/presupuesto?artista=edwin-agudelo',
        },
      };
    }

    if (analysis.isProveedoresRoute) {
      return {
        analysis,
        output: {
          reply: [
            'Estoy aquí para ayudarte a filtrar sin perder tiempo entre decenas de fichas.',
            'Cuéntame qué tipo de evento preparas, provincia, fecha y asistentes aproximados para orientarte con criterios reales.',
            `Cuando veas un proveedor que encaje, puedes desbloquear su contacto directo por 10 € o pedirnos coordinación en ${CENTRALITA_EAR_OS}.`,
          ].join('\n'),
          suggestedAction: {
            label: 'Abrir presupuesto guiado',
            href: '/presupuesto',
          },
          prefillUrl: '/presupuesto',
        },
      };
    }

    if (analysis.isB2gRoute) {
      return {
        analysis,
        output: {
          reply: [
            `Para contrataciones municipales (hasta ${AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} € bajo Art. 118 LCSP con códigos DIR3 vía FACe), primero necesitamos cuadrar el enfoque del acto.`,
            '¿Para qué municipio, fecha y aforo aproximado estáis preparando el pliego o memoria?',
            '¿Qué ambiente o formato artístico queréis lograr para los vecinos?',
          ].join('\n'),
          suggestedAction: {
            label: 'Preparar presupuesto institucional',
            href: '/presupuesto',
          },
          prefillUrl: '/presupuesto',
        },
      };
    }

    return {
      analysis,
      output: {
        reply: [
          `Será un placer ayudarte a que ${analysis.occasion || 'tu evento'} se viva con emoción real y cero imprevistos.`,
          '1. ¿En qué provincia, fecha y para cuántas personas sería?',
          '2. ¿Qué momento quieres que tus invitados recuerden con más fuerza?',
          '3. ¿Qué opciones has visto hasta ahora y qué necesitas tener claro hoy para dar el paso con confianza?',
        ].join('\n'),
        suggestedAction: {
          label: 'Calcular presupuesto',
          href: '/presupuesto',
        },
        prefillUrl: '/presupuesto',
      },
    };
  }

  // PITCH_3_PILARES
  if (analysis.isEdwinRoute) {
    const provLabel = analysis.province || 'tu provincia';
    const dateLabel = analysis.dateText || 'esa fecha';
    const paxLabel = analysis.paxCount ? `${analysis.paxCount} personas` : 'tus invitados';
    const isMadrid = /madrid/i.test(provLabel);
    const extraMusicianCost = isMadrid ? 80 : 120;
    const isMamaEmotion = /\bmadre|mam[aá]\b/i.test(message) || Boolean(analysis.emotionGoal);
    const songLine = isMamaEmotion
      ? 'Podemos preparar el momento cumbre con "Algún día mamá" (o canción personalizada), entrega de ramo de flores, photocall con sombreros y foto mesa a mesa, cuidando un repertorio elegante sin letras machistas ni violentas.'
      : 'Incluye escucha activa de peticiones, 2 salidas de 30 min, photocall con sombreros y foto mesa a mesa, cuidando un repertorio elegante sin letras machistas ni violentas.';

    const prefill = '/presupuesto?artista=edwin-agudelo';
    return {
      analysis,
      output: {
        reply: [
          `Para ${paxLabel} en ${provLabel} el ${dateLabel}, improvisar con músicos sin equipo propio suele dejar el momento frío o con mal sonido cuando hay bullicio.`,
          `Con Edwin Agudelo llevas sonido propio Bose de 2.000 W (cubre hasta 300 personas al aire libre). ${songLine}`,
          `Puedes elegir Solista Premium (${TARIFA_ESTANDAR_SOLISTA_EUR} € estándar / ${TARIFA_BASE_SOLISTA_EUR} € con cupón oficial), o ampliar a 5, 9 o 13 músicos (músico extra ${extraMusicianCost} € en ${provLabel}), bloqueando con ${DEPOSITO_STRIPE_EUR} € deducibles. ¿Te encaja este formato para cerrar tu fecha?`,
        ].join('\n'),
        suggestedAction: {
          label: 'Ir al presupuesto de Edwin Agudelo',
          href: prefill,
        },
        prefillUrl: prefill,
      },
    };
  }

  return {
    analysis,
    output: null,
  };
}
