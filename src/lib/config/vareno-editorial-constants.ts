import { z } from 'zod';

export const MethodStepSchema = z.object({
  step: z.string().trim().min(1).max(10),
  title: z.string().trim().min(1).max(80),
  detail: z.string().trim().min(1).max(240),
});

export const VarenoEditorialConfigSchema = z.object({
  heroVariant: z.enum(['A', 'B']).default('A'),
  defaultTheme: z.enum(['dark', 'light']).default('dark'),
  monogramText: z.string().trim().min(1).max(12).default('EAR'),
  showQuickSearch: z.boolean().default(true),
  showParallaxJourney: z.boolean().default(true),
  showFeaturedFilm: z.boolean().default(true),
  featuredFilmPosition: z.enum(['start', 'end']).default('start'),
  showMapViewInDirectory: z.boolean().default(false),
  antiBypassInitialsMode: z.boolean().default(false),
  first100PaidLimit: z.number().int().min(1).max(1000).default(100),
  showCompatibleProvinceServices: z.boolean().default(true),
  showFloatingVenueElements: z.boolean().default(true),
  conciergeWelcomeMessage: z
    .string()
    .trim()
    .min(10)
    .max(400)
    .default(
      'Bienvenido a Productora EAR. Dime qué celebras, en qué provincia y para cuándo, y te ayudo a encajar espacios, música y presupuesto sin rodeos.'
    ),
  showTinderMatcher: z.boolean().default(false),
  methodSteps: z
    .array(MethodStepSchema)
    .length(3)
    .default([
      {
        step: '01',
        title: 'Define tu evento en 5 datos',
        detail:
          'Indica ocasión, fecha, provincia, asistentes y presupuesto orientativo. Sin formularios interminables.',
      },
      {
        step: '02',
        title: 'Compara profesionales verificados',
        detail:
          'Filtramos disponibilidad real y encaje técnico en tu provincia o limítrofes con total transparencia.',
      },
      {
        step: '03',
        title: 'Bloquea con fianza protegida',
        detail:
          'Retención temporal deducible con confirmación en ventana operativa de 2 horas o liberación sin coste.',
      },
    ]),
});

export type VarenoEditorialConfig = z.infer<typeof VarenoEditorialConfigSchema>;

export const DEFAULT_VARENO_EDITORIAL_CONFIG: VarenoEditorialConfig =
  VarenoEditorialConfigSchema.parse({});

export const HERO_VARIANTS = {
  A: {
    es: {
      h1: 'Menos incertidumbre. Más historia que contar.',
      subtitle:
        'Comparamos, filtramos y coordinamos por ti entre miles de profesionales verificados, adaptándonos a tu presupuesto real.',
    },
    en: {
      h1: 'Less uncertainty. More story to tell.',
      subtitle:
        'We compare, filter and coordinate for you across thousands of verified professionals, tailored to your real budget.',
    },
  },
  B: {
    es: {
      h1: 'Diseñamos el momento que recordarás siempre.',
      subtitle:
        'Te acompañamos desde la primera idea hasta el último aplauso, con presupuesto claro y profesionales verificados en toda España.',
    },
    en: {
      h1: 'We design the moment you will remember forever.',
      subtitle:
        'We guide you from the first idea to the final applause, with clear budgets and verified professionals across Spain.',
    },
  },
} as const;

export const HOME_SERVICES_01_06 = [
  {
    code: '01',
    title: 'Fincas y Espacios',
    subtitle: 'Fincas, masías, hoteles, cortijos y salones en las 52 provincias.',
    href: '/proveedores?categoria=fincas',
  },
  {
    code: '02',
    title: 'Catering y Gastronomía',
    subtitle: 'Banquetes, cocina de autor, brasas y menús adaptados por asistente.',
    href: '/proveedores?categoria=catering',
  },
  {
    code: '03',
    title: 'Música y Mariachis',
    subtitle: 'Solistas, mariachis de gala, bandas en directo y DJs para bodas.',
    href: '/proveedores?categoria=musica',
  },
  {
    code: '04',
    title: 'Sonido e Iluminación',
    subtitle: 'Equipos profesionales calibrados, escenarios y producción técnica.',
    href: '/proveedores?categoria=sonido',
  },
  {
    code: '05',
    title: 'Fotografía y Vídeo',
    subtitle: 'Cobertura editorial, documental cinematográfico y álbumes.',
    href: '/proveedores?categoria=foto',
  },
  {
    code: '06',
    title: 'Decoración y Protocolo',
    subtitle: 'Floristería, mobiliario, carpas, transporte y detalles de evento.',
    href: '/proveedores?categoria=decoracion',
  },
] as const;

export const HARVESTED_TEXT_TESTIMONIALS = [
  {
    id: 'testimonio-1',
    quote:
      'La coordinación entre el espacio, el catering y la música fue exacta desde el primer presupuesto. Sin sorpresas de última hora.',
    author: 'Marta G. · Boda en Madrid',
    category: 'Bodas',
  },
  {
    id: 'testimonio-2',
    quote:
      'Necesitábamos sonorización homologada y contratación artística cumpliendo contrato menor. Toda la documentación estuvo lista a tiempo.',
    author: 'Área de Cultura · Ayuntamiento',
    category: 'Instituciones',
  },
  {
    id: 'testimonio-3',
    quote:
      'Poder ajustar cada partida con candados y ver proveedores disponibles en nuestra provincia nos ahorró semanas de llamadas.',
    author: 'Carlos R. · Evento Corporativo en Bizkaia',
    category: 'Empresas',
  },
] as const;
