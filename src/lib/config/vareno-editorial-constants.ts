import { z } from 'zod';

export const VarenoEditorialConfigSchema = z.object({
  heroVariant: z.enum(['A', 'B']).default('A'),
  defaultTheme: z.enum(['dark', 'light']).default('dark'),
  monogramText: z.string().trim().min(1).max(12).default('EAR'),
});

export type VarenoEditorialConfig = z.infer<typeof VarenoEditorialConfigSchema>;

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
