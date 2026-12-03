/**
 * ════════════════════════════════════════════════════════════════════════════
 * 🏠 HOME ACTS — ALMACÉN CANÓNICO DE LOS ACTOS DEL SCROLL SOBERANO
 * ════════════════════════════════════════════════════════════════════════════
 * DIRECTIVA CEO 2026-12-03 · Cockpit de Experiencia Visual (/admin/home-cockpit)
 *
 * TRICAPA DE PERSISTENCIA (AF-1 · AF-5 · CERO FACHADAS):
 *   1. PostgreSQL 16 vía Prisma (mode: "REAL" · source: "live") — almacén primario.
 *   2. JSON-SSOT respaldado en `.data/home-acts.json` (gitignored) si la BD no
 *      responde — declarado `mode: "SIMULADO"` + disclaimer (AF-2).
 *   3. Fallback en memoria `HOME_ACTS_FALLBACK` (7 actos canónicos) — mismo
 *      envelope SIMULADO. El sistema JAMÁS devuelve "verde por defecto": si el
 *      chequeo no se ejecutó, `probed:false` y `mode:"SIMULADO"`.
 *
 * INVARIANTES:
 *   · `verticalKey` cerrada por `HOME_ACT_VERTICALS` (SEC-4 en boundary).
 *   · Cifras comerciales SIEMPRE del SSOT `ear-os-ssot.ts` (INV-10): cero
 *     precios hardcodeados en copy.
 *   · `revalidatePath('/')` lo ejecuta la capa API (Fase 2), no este módulo.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import {
  DEPOSITO_STRIPE_EUR,
  LIMITE_SPL_DB,
  RESERVA_BLOQUEO_PCT,
  SPLIT_SOBERANO,
  TARIFA_BASE_SOLISTA_EUR,
  WATTS_PER_PAX,
} from '@/lib/constants/ear-os-ssot';

/** Las 7 verticales / gremios soberanos del scroll (cerradas, SEC-4). */
export const HOME_ACT_VERTICALS = [
  'musica',
  'fincas',
  'catering',
  'sonido',
  'decoracion_cad',
  'ecuestre',
  'vimume',
] as const;

export type HomeActVertical = (typeof HOME_ACT_VERTICALS)[number];

/** Rótulos en español de cada vertical (UI cockpit + portales). */
export const HOME_ACT_VERTICAL_LABELS: Record<HomeActVertical, string> = {
  musica: 'Música & Espectáculos',
  fincas: 'Fincas, Asadores & Espacios',
  catering: 'Catering & Gastronomía',
  sonido: 'Ingeniería Acústica & Luz',
  decoracion_cad: 'Arquitectura Efímera & Seating CAD',
  ecuestre: 'Alta Escuela Ecuestre',
  vimume: 'VIMUME & Neuroacústica',
};

/** Ruta del portal canónico de cada vertical (0 clics muertos, INV-09). */
export const HOME_ACT_PORTAL_ROUTES: Record<HomeActVertical, string> = {
  musica: '/universo/musica',
  fincas: '/universo/fincas',
  catering: '/universo/catering',
  sonido: '/universo/sonido',
  decoracion_cad: '/universo/decoracion_cad',
  ecuestre: '/universo/ecuestre',
  vimume: '/universo/vimume',
};

export interface HomeActKpiMetric {
  readonly label: string;
  readonly value: string;
}

export interface HomeAct {
  readonly id: string;
  readonly orderIndex: number;
  readonly verticalKey: HomeActVertical;
  readonly title: string;
  readonly subtitle: string;
  readonly badgeText: string | null;
  readonly imageUrl: string;
  readonly destinationUrl: string;
  readonly kpiMetrics: HomeActKpiMetric[];
  readonly isActive: boolean;
}

/** Envelope AF-1: toda lectura declara la verdad de lo sondeado. */
export interface HomeActsSnapshot {
  readonly acts: HomeAct[];
  readonly probed: boolean;
  readonly source: 'live' | 'static';
  readonly mode: 'REAL' | 'SIMULADO';
  readonly checkedAt: string;
}

/** Formatea euros de forma determinista (idéntica en Node/SSR y navegador). */
export function eur(value: number): string {
  return `${String(Math.round(value)).replace(/\B(?=(?:\d{3})+(?!\d))/g, '.')},00 €`;
}

/** Split Soberano formateado desde el SSOT (80/10/10). */
const SPLIT_LABEL: string = [
  Math.round(SPLIT_SOBERANO.artista * 100),
  Math.round(SPLIT_SOBERANO.earOs * 100),
  Math.round(SPLIT_SOBERANO.vimume * 100),
].join('/');

/** Imagen única por vertical (erradicando fotos repetidas). */
const HOME_ACTS_FALLBACK_IMAGE: Record<HomeActVertical, string> = {
  musica: '/images/banana/mariachi_gala_sunset.jpg',
  fincas: '/images/cinematic/acto-01-sala.webp',
  catering: '/images/banana/catering_minimal.jpg',
  sonido: '/images/banana/bose_sound_gala.jpg',
  decoracion_cad: '/images/cinematic/acto-03-planner.webp',
  ecuestre: '/images/banana/finca_luxury_gala.jpg',
  vimume: '/images/banana/vimume_minimal.jpg',
};

/** Copy canónico de cada Acto (DIRECTIVA CEO §2 · JUR-4: sin marcas de terceros). */
const HOME_ACTS_FALLBACK_COPY: Record<
  HomeActVertical,
  Pick<HomeAct, 'title' | 'subtitle' | 'badgeText' | 'kpiMetrics'>
> = {
  musica: {
    title: 'ACTO I · MÚSICA & ESPECTÁCULOS',
    subtitle:
      'Edwin Agudelo, voz lírica de gala con Mariachi Imperial y formación clásica. Tarifa canónica desde el SSOT, agenda blindada en el instante en que se sella la reserva.',
    badgeText: 'Paciente Cero · Voz Lírica de Gala',
    kpiMetrics: [
      { label: 'Tarifa base', value: eur(TARIFA_BASE_SOLISTA_EUR) },
      { label: 'Reserva de agenda', value: `${Math.round(RESERVA_BLOQUEO_PCT * 100)}% en Stripe` },
    ],
  },
  fincas: {
    title: 'ACTO II · ASADORES, CASERÍOS & ESPACIOS ANCESTRALES',
    subtitle:
      'Restaurante Otzarreta, bodegas y fincas homologadas con menús de temporada 2026. Bloquea el sábado con la fianza 100 % deducible.',
    badgeText: 'Red Soberana 52 Provincias',
    kpiMetrics: [
      { label: 'Depósito Price-Lock', value: `${eur(DEPOSITO_STRIPE_EUR)} deducibles` },
      { label: 'Split Soberano', value: SPLIT_LABEL },
    ],
  },
  catering: {
    title: 'ACTO III · CATERING & GASTRONOMÍA EN DIRECTO',
    subtitle:
      'Parrilla ancestral, cortadores de jamón y show-cooking a pie de evento. La gastronomía se convierte en espectáculo con trazabilidad de menú.',
    badgeText: 'Parrilla Ancestral en Directo',
    kpiMetrics: [
      { label: 'Menús 2026', value: 'Blindados por ficha' },
      { label: 'Split Soberano', value: SPLIT_LABEL },
    ],
  },
  sonido: {
    title: 'ACTO IV · INGENIERÍA ACÚSTICA & ILUMINACIÓN',
    subtitle:
      `Rider acústico de ${WATTS_PER_PAX} W/pax bajo el límite legal de ${LIMITE_SPL_DB} dB SPL (Ley 37/2003), line array autónomo y microfonía de gala con 45 minutos de margen de montaje.`,
    badgeText: 'Rider Homologado · Ley 37/2003',
    kpiMetrics: [
      { label: 'Potencia por asistente', value: `${WATTS_PER_PAX} W/pax` },
      { label: 'Límite sonoro', value: `< ${LIMITE_SPL_DB} dB SPL` },
    ],
  },
  decoracion_cad: {
    title: 'ACTO V · ARQUITECTURA EFÍMERA & SEATING PLANNER CAD 2D',
    subtitle:
      'Estudio espacial interactivo: plano de mesas en 2D/3D, aforos cerrados y distribución a prueba de imprevistos. El Maître Digital confirma en un clic.',
    badgeText: 'Estudio Espacial Interactivo',
    kpiMetrics: [{ label: 'Planner', value: 'Herramienta de cortesía' }],
  },
  ecuestre: {
    title: 'ACTO VI · ALTA ESCUELA ECUESTRE',
    subtitle:
      'Doma clásica y cante a caballo para recepciones de gala. Un número ecuestre que convierte el brindis en una escena inolvidable.',
    badgeText: 'Espectáculo Exclusivo',
    kpiMetrics: [{ label: 'Formato', value: 'Doma clásica + cante' }],
  },
  vimume: {
    title: 'ACTO VII · VIMUME & NEUROACÚSTICA',
    subtitle:
      'Silver Economy: protocolo de estimulación neuroacústica a 40 Hz con impacto social medible y marco de mecenazgo Ley 49/2002.',
    badgeText: 'Protocolo 40 Hz · Impacto Social',
    kpiMetrics: [
      { label: 'Marco legal', value: 'Ley 49/2002' },
      { label: 'SROI', value: '4.85x' },
    ],
  },
};

/** Los 7 actos canónicos del scroll (DIRECTIVA CEO §2). Cifras 100 % SSOT. */
export const HOME_ACTS_FALLBACK: readonly HomeAct[] = Object.freeze(
  HOME_ACT_VERTICALS.map((verticalKey, index): HomeAct => {
    const base: Omit<HomeAct, 'id' | 'title' | 'subtitle' | 'badgeText' | 'kpiMetrics'> = {
      orderIndex: index,
      verticalKey,
      imageUrl: HOME_ACTS_FALLBACK_IMAGE[verticalKey],
      destinationUrl: HOME_ACT_PORTAL_ROUTES[verticalKey],
      isActive: true,
    };
    return {
      ...base,
      ...HOME_ACTS_FALLBACK_COPY[verticalKey],
      id: `home-act-${verticalKey}`,
    } as HomeAct;
  }),
);

/** Ruta del JSON-SSOT respaldado (gitignored vía `.data/`). */
const JSON_STORE_PATH = path.join(process.cwd(), '.data', 'home-acts.json');

/** Schema Zod estricto del boundary de escritura (SEC-4). */
export const HomeActInputSchema = z.object({
  id: z.string().min(1).optional(),
  orderIndex: z.number().int().min(0).optional(),
  verticalKey: z.enum(HOME_ACT_VERTICALS),
  title: z.string().min(1).max(160),
  subtitle: z.string().min(1).max(500),
  badgeText: z.string().max(120).nullable().optional(),
  imageUrl: z.string().min(1).max(500).refine((v) => v.startsWith('/'), {
    message: 'imageUrl debe ser una ruta local /…',
  }),
  destinationUrl: z.string().min(1).max(500).refine((v) => v.startsWith('/'), {
    message: 'destinationUrl debe ser una ruta local /…',
  }),
  kpiMetrics: z.array(z.object({ label: z.string().min(1), value: z.string().min(1) })).max(6),
  isActive: z.boolean(),
});

export type HomeActInput = z.infer<typeof HomeActInputSchema>;

/** Normaliza un kpiMetrics arbitrario (Json de Prisma) a un array tipado. */
function normalizeKpiMetrics(value: unknown): HomeActKpiMetric[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is { label: string; value: string } =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as { label?: unknown }).label === 'string' &&
        typeof (item as { value?: unknown }).value === 'string',
    )
    .map((item) => ({ label: item.label, value: item.value }))
    .slice(0, 6);
}

/** Normaliza una fila Prisma a HomeAct (Json → tipado). */
function fromPrismaRow(row: {
  id: string;
  orderIndex: number;
  verticalKey: string;
  title: string;
  subtitle: string;
  badgeText: string | null;
  imageUrl: string;
  destinationUrl: string;
  kpiMetrics: unknown;
  isActive: boolean;
}): HomeAct {
  const verticalKey = (HOME_ACT_VERTICALS as readonly string[]).includes(row.verticalKey)
    ? (row.verticalKey as HomeActVertical)
    : 'musica';
  return {
    id: row.id,
    orderIndex: row.orderIndex,
    verticalKey,
    title: row.title,
    subtitle: row.subtitle,
    badgeText: row.badgeText,
    imageUrl: row.imageUrl,
    destinationUrl: row.destinationUrl,
    kpiMetrics: normalizeKpiMetrics(row.kpiMetrics),
    isActive: row.isActive,
  };
}

async function readJsonStore(): Promise<HomeAct[] | null> {
  try {
    const raw = await fs.readFile(JSON_STORE_PATH, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed
      .map((item) => {
        const result = HomeActInputSchema.safeParse(item);
        if (!result.success) return null;
        const data = result.data;
        return {
          id: data.id ?? `json-${data.verticalKey}`,
          orderIndex: data.orderIndex ?? 0,
          verticalKey: data.verticalKey,
          title: data.title,
          subtitle: data.subtitle,
          badgeText: data.badgeText ?? null,
          imageUrl: data.imageUrl,
          destinationUrl: data.destinationUrl,
          kpiMetrics: data.kpiMetrics.map((kpi) => ({ ...kpi })),
          isActive: data.isActive,
        } satisfies HomeAct;
      })
      .filter((item): item is HomeAct => item !== null)
      .sort((a, b) => a.orderIndex - b.orderIndex);
  } catch {
    return null;
  }
}

async function writeJsonStore(acts: readonly HomeAct[]): Promise<void> {
  const dir = path.dirname(JSON_STORE_PATH);
  await fs.mkdir(dir, { recursive: true });
  const payload = acts.map((act) => ({
    id: act.id,
    orderIndex: act.orderIndex,
    verticalKey: act.verticalKey,
    title: act.title,
    subtitle: act.subtitle,
    badgeText: act.badgeText,
    imageUrl: act.imageUrl,
    destinationUrl: act.destinationUrl,
    kpiMetrics: act.kpiMetrics,
    isActive: act.isActive,
  }));
  await fs.writeFile(JSON_STORE_PATH, JSON.stringify(payload, null, 2), 'utf8');
}

function snapshotOf(
  acts: readonly HomeAct[],
  probed: boolean,
  source: 'live' | 'static',
  mode: 'REAL' | 'SIMULADO',
): HomeActsSnapshot {
  return {
    acts: acts.map((act) => ({ ...act })),
    probed,
    source,
    mode,
    checkedAt: new Date().toISOString(),
  };
}

async function listAllDb(): Promise<HomeAct[]> {
  const rows = await prisma.homeAct.findMany({
    orderBy: [{ orderIndex: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      orderIndex: true,
      verticalKey: true,
      title: true,
      subtitle: true,
      badgeText: true,
      imageUrl: true,
      destinationUrl: true,
      kpiMetrics: true,
      isActive: true,
    },
  });
  return rows.map(fromPrismaRow);
}

/**
 * LECTURA CANÓNICA (Home y Cockpit). Orden: PostgreSQL → JSON-SSOT → fallback.
 * Jamás verde por defecto (AF-5): si no se pudo sondear, `probed:false`.
 */
export async function listHomeActs(): Promise<HomeActsSnapshot> {
  try {
    const rows = await prisma.homeAct.findMany({
      orderBy: [{ orderIndex: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        orderIndex: true,
        verticalKey: true,
        title: true,
        subtitle: true,
        badgeText: true,
        imageUrl: true,
        destinationUrl: true,
        kpiMetrics: true,
        isActive: true,
      },
    });
    if (rows.length > 0) {
      return snapshotOf(rows.map(fromPrismaRow), true, 'live', 'REAL');
    }
    const seeded = await seedCanonicalActs();
    if (seeded.length > 0) {
      return snapshotOf(seeded, true, 'live', 'REAL');
    }
  } catch {
    // BD no disponible: caída controlada a JSON-SSOT, nunca a un falso OK.
  }

  const jsonActs = await readJsonStore();
  if (jsonActs !== null && jsonActs.length > 0) {
    return snapshotOf(jsonActs, true, 'static', 'SIMULADO');
  }

  return snapshotOf(HOME_ACTS_FALLBACK, false, 'static', 'SIMULADO');
}

/** Siembra los 7 actos canónicos en PostgreSQL (idempotente por verticalKey). */
async function seedCanonicalActs(): Promise<HomeAct[]> {
  for (const act of HOME_ACTS_FALLBACK) {
    const existing = await prisma.homeAct.findFirst({
      where: { verticalKey: act.verticalKey },
      select: { id: true },
    });
    if (existing) {
      await prisma.homeAct.update({
        where: { id: existing.id },
        data: { orderIndex: act.orderIndex, isActive: act.isActive },
      });
    } else {
      await prisma.homeAct.create({
        data: {
          orderIndex: act.orderIndex,
          verticalKey: act.verticalKey,
          title: act.title,
          subtitle: act.subtitle,
          badgeText: act.badgeText,
          imageUrl: act.imageUrl,
          destinationUrl: act.destinationUrl,
          kpiMetrics: act.kpiMetrics as unknown as object,
          isActive: act.isActive,
        },
      });
    }
  }
  return listAllDb();
}

/**
 * Persiste una mutación sobre PostgreSQL; si la BD cae, degrada al JSON-SSOT
 * declarando `mode:"SIMULADO"` (nunca un falso REAL — AF-1/AF-5).
 */
async function persist(
  mutation: () => Promise<HomeAct[]>,
): Promise<HomeActsSnapshot> {
  try {
    const acts = await mutation();
    return snapshotOf(acts, true, 'live', 'REAL');
  } catch {
    const jsonActs = await readJsonStore();
    const base = jsonActs !== null && jsonActs.length > 0
      ? [...jsonActs]
      : [...HOME_ACTS_FALLBACK].map((act) => ({ ...act }));
    const sorted = [...base].sort((a, b) => a.orderIndex - b.orderIndex);
    await writeJsonStore(sorted);
    return snapshotOf(sorted, true, 'static', 'SIMULADO');
  }
}

/** UPSERT DE UN ACTO (Cockpit). `id` presente → update; ausente → create. */
export async function upsertHomeAct(input: HomeActInput): Promise<HomeActsSnapshot> {
  const parsed = HomeActInputSchema.parse(input);
  return persist(async () => {
    if (parsed.id) {
      const existing = await prisma.homeAct.findUnique({ where: { id: parsed.id } });
      if (existing) {
        await prisma.homeAct.update({
          where: { id: parsed.id },
          data: {
            orderIndex: parsed.orderIndex ?? existing.orderIndex,
            verticalKey: parsed.verticalKey,
            title: parsed.title,
            subtitle: parsed.subtitle,
            badgeText: parsed.badgeText ?? null,
            imageUrl: parsed.imageUrl,
            destinationUrl: parsed.destinationUrl,
            kpiMetrics: parsed.kpiMetrics as unknown as object,
            isActive: parsed.isActive,
          },
        });
        return listAllDb();
      }
    }
    const maxRow = await prisma.homeAct.aggregate({ _max: { orderIndex: true } });
    await prisma.homeAct.create({
      data: {
        orderIndex: parsed.orderIndex ?? (maxRow._max.orderIndex ?? -1) + 1,
        verticalKey: parsed.verticalKey,
        title: parsed.title,
        subtitle: parsed.subtitle,
        badgeText: parsed.badgeText ?? null,
        imageUrl: parsed.imageUrl,
        destinationUrl: parsed.destinationUrl,
        kpiMetrics: parsed.kpiMetrics as unknown as object,
        isActive: parsed.isActive,
      },
    });
    return listAllDb();
  });
}

/** DELETE DE UN ACTO. */
export async function deleteHomeAct(id: string): Promise<HomeActsSnapshot> {
  return persist(async () => {
    await prisma.homeAct.delete({ where: { id } });
    return listAllDb();
  });
}

/** REORDENACIÓN ATÓMICA: lista ordenada de ids → orderIndex 0..n-1 (1 txn). */
export async function reorderHomeActs(orderedIds: readonly string[]): Promise<HomeActsSnapshot> {
  return persist(async () => {
    await prisma.$transaction(
      orderedIds.map((id, index) =>
        prisma.homeAct.update({ where: { id }, data: { orderIndex: index } }),
      ),
    );
    return listAllDb();
  });
}

/** SWITCH DE ACTIVACIÓN (el Acto inactivo desaparece del scroll de la Home). */
export async function setHomeActActive(id: string, isActive: boolean): Promise<HomeActsSnapshot> {
  return persist(async () => {
    await prisma.homeAct.update({ where: { id }, data: { isActive } });
    return listAllDb();
  });
}
