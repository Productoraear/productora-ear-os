/**
 * ════════════════════════════════════════════════════════════════════════════
 * MOTOR DE CHIPS DINÁMICOS FIFO SIN REPETICIÓN (EMBUDO DE 3 ETAPAS)
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva Suprema §2.3 · Nivel 5 (Zero `any`, Client + Server Safe):
 *  - Memoria de descarte FIFO: todo tema pulsado o consultado por texto libre
 *    se marca como consumido y se destruye del array disponible.
 *  - Avanza automáticamente por las 3 etapas comerciales:
 *      1. Descubrimiento -> Menús de Gala · Aforo y Plan B Lluvia · Cómo llegar (Derio)
 *      2. Profundización -> Protocolo Celíacos a 0 € · Organizar Mesas (Seating) · Degustación y Párking 120 plazas
 *      3. Cierre         -> Hablar con Centralita (+34 693 693 048) · Bloquear Fecha en Calendario (100 €)
 * ════════════════════════════════════════════════════════════════════════════
 */

export type FunnelStage = 'DESCUBRIMIENTO' | 'PROFUNDIZACION' | 'CIERRE';

export type ConciergeTopicId =
  | 'menus'
  | 'lluvia'
  | 'llegar'
  | 'celiacos'
  | 'seating'
  | 'calidad_parking'
  | 'centralita'
  | 'fianza';

export interface ConciergeFifoChip {
  readonly id: string;
  readonly topic: ConciergeTopicId;
  readonly stage: FunnelStage;
  readonly label: string;
  readonly prompt?: string;
  readonly href?: string;
  readonly isLockCta?: boolean;
}

export const OTZARRETA_FIFO_CHIP_CATALOG: readonly ConciergeFifoChip[] = Object.freeze([
  // Etapa 1 · Descubrimiento
  {
    id: 'disc-menus',
    topic: 'menus',
    stage: 'DESCUBRIMIENTO',
    label: 'Menús de Gala (145 € - 185 €)',
    prompt: '¿Qué diferencia hay entre el Menú Asador (155 € + IVA) y el Menú Soberano (185 € + IVA)?',
  },
  {
    id: 'disc-lluvia',
    topic: 'lluvia',
    stage: 'DESCUBRIMIENTO',
    label: 'Aforo y Plan B Lluvia',
    prompt: 'Si llueve y somos 250 invitados, ¿dónde se celebra el banquete?',
  },
  {
    id: 'disc-llegar',
    topic: 'llegar',
    stage: 'DESCUBRIMIENTO',
    label: 'Cómo llegar (Derio)',
    prompt: '¿Cómo llego al caserío en Derio y cuánto párking privado hay?',
  },
  // Etapa 2 · Profundización
  {
    id: 'prof-celiacos',
    topic: 'celiacos',
    stage: 'PROFUNDIZACION',
    label: 'Protocolo Celíacos a 0 €',
    prompt: 'Tenemos invitados celíacos y veganos, ¿cuánto es el suplemento por adaptarles el menú?',
  },
  {
    id: 'prof-seating',
    topic: 'seating',
    stage: 'PROFUNDIZACION',
    label: 'Organizar Mesas (Seating)',
    href: '/seating-planner',
  },
  {
    id: 'prof-parking',
    topic: 'calidad_parking',
    stage: 'PROFUNDIZACION',
    label: 'Degustación y Párking 120 plazas',
    prompt: '¿El pescado y el chuletón a la brasa son frescos del Cantábrico y qué párking tenéis?',
  },
  // Etapa 3 · Cierre
  {
    id: 'close-centralita',
    topic: 'centralita',
    stage: 'CIERRE',
    label: 'Hablar con Centralita (+34 693 693 048)',
    prompt: 'Quiero coordinar una visita técnica a través de la Centralita Oficial.',
  },
  {
    id: 'close-bloquear',
    topic: 'fianza',
    stage: 'CIERRE',
    label: 'Bloquear Fecha en Calendario (100 €)',
    prompt: '¿Cómo funciona la fianza Price-Lock de 100 € para bloquear fecha?',
    isLockCta: true,
  },
]);

const TOPIC_DETECTORS: ReadonlyArray<{ readonly topic: ConciergeTopicId; readonly re: RegExp }> = [
  {
    topic: 'menus',
    re: /\b(?:men[uú]s?|asador|soberano|145|155|165|185|precio|tarifa|sin\s+iva|en\s+b)\b/i,
  },
  {
    topic: 'lluvia',
    re: /\b(?:lluvi\w*|lluev\w*|diluv\w*|dilub\w*|chaparr\w*|tormenta\w*|plan\s*b|aforo|200|250|350|sal[oó]n|carpa\w*)\b/i,
  },
  {
    topic: 'llegar',
    re: /\b(?:c[oó]mo\s+lleg\w*|llegar|llego|ubicaci[oó]n|direcci[oó]n|mapa|gps|aeropuerto)\b/i,
  },
  {
    topic: 'celiacos',
    re: /\b(?:cel[ií]ac\w*|gluten|vegan\w*|al[eé]rgen\w*|intoleranc\w*)\b/i,
  },
  {
    topic: 'seating',
    re: /\b(?:seating|plano|mesas|distribuci[oó]n)\b/i,
  },
  {
    topic: 'calidad_parking',
    re: /\b(?:degustaci[oó]n|p[aá]rking|parking|aparcamiento|rodaballo|rodavallo|pescado|congel\w*|piscifactor\w*|chulet[oó]n\w*|brasa|parrilla)\b/i,
  },
  {
    topic: 'centralita',
    re: /\b(?:centralita|tel[eé]fono|m[oó]vil|visita\s+t[eé]cnica|contacto\s+directo|humano|persona)\b/i,
  },
  {
    topic: 'fianza',
    re: /\b(?:fianza|dep[oó]sito|bloquear|price[\s-]?lock|se[ñn]al|stripe|100\s*€)\b/i,
  },
];

function normalizeForDetection(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** Detecta los tópicos ya cubiertos en una lista de textos conversacionales. */
export function detectCoveredTopics(
  texts: readonly string[],
  explicitDismissed: readonly string[] = [],
): Set<ConciergeTopicId> {
  const covered = new Set<ConciergeTopicId>();
  for (const id of explicitDismissed) {
    if (
      id === 'menus' ||
      id === 'lluvia' ||
      id === 'llegar' ||
      id === 'celiacos' ||
      id === 'seating' ||
      id === 'calidad_parking' ||
      id === 'centralita' ||
      id === 'fianza'
    ) {
      covered.add(id);
    }
  }

  for (const raw of texts) {
    const plain = normalizeForDetection(raw);
    for (const det of TOPIC_DETECTORS) {
      if (det.re.test(raw) || det.re.test(plain)) {
        covered.add(det.topic);
      }
    }
  }

  return covered;
}

/**
 * Devuelve la siguiente terna FIFO (máximo 3 chips) de temas NO respondidos todavía,
 * avanzando de Descubrimiento -> Profundización -> Cierre.
 */
export function computeNextFifoChips(
  conversationTexts: readonly string[],
  explicitDismissed: readonly string[] = [],
  limit: number = 3,
): readonly ConciergeFifoChip[] {
  const covered = detectCoveredTopics(conversationTexts, explicitDismissed);
  const remaining = OTZARRETA_FIFO_CHIP_CATALOG.filter((chip) => !covered.has(chip.topic));
  return remaining.slice(0, Math.max(1, limit));
}
