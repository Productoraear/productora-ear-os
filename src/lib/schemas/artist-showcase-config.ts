import { z } from 'zod';

export const FocalPointSchema = z.enum(['center', 'top', 'bottom']);

export const ShowcaseSlotSchema = z.object({
  assetId: z.string().min(1).max(120),
  url: z.string().min(1).max(500),
  alt: z.string().min(1).max(240),
  focalPoint: FocalPointSchema.default('center'),
  afLockLabel: z.string().min(1).max(48).default('AF Lock'),
  showBrackets: z.boolean().default(true),
  order: z.number().int().min(0).max(200),
  visible: z.boolean().default(true),
});

export const ShowcaseChapterSchema = z.object({
  id: z.string().min(1).max(40),
  title: z.string().min(1).max(120),
  subtitle: z.string().max(240).default(''),
  storyText: z.string().max(1200).default(''),
  craftingText: z.string().max(1200).default(''),
  visible: z.boolean().default(true),
});

export const ShowcaseFloatingElementSchema = z.object({
  id: z.string().min(1).max(60),
  chapterId: z.string().min(1).max(40),
  label: z.string().min(1).max(80),
  copy: z.string().max(400),
  visible: z.boolean().default(true),
});

export const ShowcaseVideoSchema = z.object({
  youtubeId: z.string().regex(/^[A-Za-z0-9_-]{11}$/, 'ID de YouTube inválido (11 caracteres)'),
  title: z.string().min(1).max(160),
  enabled: z.boolean().default(true),
  order: z.number().int().min(0).max(50),
});

export const ArtistShowcaseConfigSchema = z.object({
  slug: z.string().min(1).max(120).default('edwin-agudelo'),
  slots: z.record(z.string().min(1).max(60), ShowcaseSlotSchema),
  chapters: z.array(ShowcaseChapterSchema).length(5, 'Se requieren exactamente 5 capítulos'),
  floatingElements: z.array(ShowcaseFloatingElementSchema).max(30).default([]),
  videos: z.array(ShowcaseVideoSchema).max(20),
  epkDriveUrl: z
    .string()
    .url()
    .refine(
      (val) => val.startsWith('https://drive.google.com/'),
      'El EPK debe apuntar a https://drive.google.com/'
    ),
});

export type ArtistShowcaseConfig = z.infer<typeof ArtistShowcaseConfigSchema>;
export type ShowcaseSlot = z.infer<typeof ShowcaseSlotSchema>;
export type ShowcaseChapter = z.infer<typeof ShowcaseChapterSchema>;
export type ShowcaseFloatingElement = z.infer<typeof ShowcaseFloatingElementSchema>;
export type ShowcaseVideo = z.infer<typeof ShowcaseVideoSchema>;

export const DEFAULT_EDWIN_SHOWCASE_CONFIG: ArtistShowcaseConfig = {
  slug: 'edwin-agudelo',
  slots: {
    hero_cover: {
      assetId: 'edwin-01',
      url: '/images/edwin-agudelo/edwin-agudelo-evento-corporativo-madrid-01.webp',
      alt: 'Edwin Agudelo en gala corporativa en Madrid',
      focalPoint: 'center',
      afLockLabel: 'AF Lock · 01',
      showBrackets: true,
      order: 0,
      visible: true,
    },
    story_image: {
      assetId: 'edwin-17',
      url: '/images/edwin-agudelo/edwin-agudelo-cantante-compositor-17.webp',
      alt: 'Edwin Agudelo trayectoria artística y repertorio',
      focalPoint: 'center',
      afLockLabel: 'AF Lock · STORY',
      showBrackets: true,
      order: 1,
      visible: true,
    },
    crafting_image: {
      assetId: 'edwin-18',
      url: '/images/edwin-agudelo/edwin-agudelo-cantante-compositor-18.webp',
      alt: 'Edwin Agudelo puesta en escena y sonido profesional',
      focalPoint: 'center',
      afLockLabel: 'AF Lock · CRAFT',
      showBrackets: true,
      order: 2,
      visible: true,
    },
  },
  chapters: [
    {
      id: '01',
      title: 'El Intérprete',
      subtitle: 'Más de 25 años de trayectoria escénica y 400+ temas en repertorio',
      storyText:
        'Tenor y compositor internacional con trayectoria consolidada en galas privadas, bodas de autor y grandes escenarios.',
      craftingText:
        'Sonido profesional calibrado propio (Bose F1 y microfonía inalámbrica Shure) adaptado a ceremonia, cóctel, cena y fiesta.',
      visible: true,
    },
    {
      id: '02',
      title: 'Escenario en Directo',
      subtitle: 'Actuaciones oficiales y videoclips verificados',
      storyText: 'Directos reales en formato solista, mariachi y gala.',
      craftingText: 'Reproducción limpia sin pistas pregrabadas invasivas.',
      visible: true,
    },
    {
      id: '03',
      title: 'Formatos y Tarifas',
      subtitle: 'Desde 350 € (cupón <100 km) · 550 € tarifa estándar solista',
      storyText: 'Tres formatos modulares para cada momento del evento.',
      craftingText: 'Desplazamiento incluido hasta 100 km desde base.',
      visible: true,
    },
    {
      id: '04',
      title: 'Archivo Visual',
      subtitle: '24 fotografías oficiales en directo',
      storyText: 'Selección fotográfica de bodas, eventos corporativos y teatros.',
      craftingText: 'Encuadre editorial de alta resolución.',
      visible: true,
    },
    {
      id: '05',
      title: 'Contratación & Kit de Prensa',
      subtitle: 'Reserva directa y material oficial para medios',
      storyText: 'Confirmación rápida y atención directa por Centralita.',
      craftingText: 'Dossier y fotografías aprobadas disponibles en Google Drive.',
      visible: true,
    },
  ],
  floatingElements: [
    {
      id: 'fl-story',
      chapterId: '01',
      label: '[STORY]',
      copy: '25+ años de escenario · Artista FITUR · 400+ obras en directo.',
      visible: true,
    },
    {
      id: 'fl-crafting',
      chapterId: '01',
      label: '[CRAFTING]',
      copy: 'Equipamiento acústico propio y cobertura en toda España.',
      visible: true,
    },
  ],
  videos: [
    {
      youtubeId: 'tx3Jc5A-0Lk',
      title: 'Andriu Mathyun, Edwin Agudelo - Amantes y amigos (Bachata Official Video)',
      enabled: true,
      order: 0,
    },
    {
      youtubeId: '7yybH70StV0',
      title: 'Canción para Emigrantes por el mundo, Mi propia realidad',
      enabled: true,
      order: 1,
    },
    {
      youtubeId: '0DSEsWA9JsA',
      title: 'Algún día Mamá',
      enabled: true,
      order: 2,
    },
    {
      youtubeId: 'jTU8aBsX2ik',
      title: 'Acompáñame (Edwin Agudelo)',
      enabled: true,
      order: 3,
    },
  ],
  epkDriveUrl: 'https://drive.google.com/drive/u/1/folders/1rPxwYyY-evLP-ayAhTBDaZ7Ws03rgFPJ',
};
