/**
 * ════════════════════════════════════════════════════════════════════════════
 * CAREER OS · SSOT DE DEPARTAMENTOS DEL SHELL (W53_T14 · ampliado W53_T24/T25/T27)
 * ════════════════════════════════════════════════════════════════════════════
 * Única fuente de verdad de las secciones del panel del artista. El nav
 * (CareerNav) NO puede inventar rutas, iconos ni etiquetas: lee este módulo.
 *
 * Contrato:
 *   1. `href` SIEMPRE arranca por `/studio/artist`: ninguna ruta sale del
 *      workspace del artista.
 *   2. `buildStatus` es honesto (AF-5): `"live"` solo cuando la ruta resuelve
 *      hoy en disco; `"pending"` se renderiza como elemento no navegable
 *      (cero clics muertos, INV-09). Las ondas posteriores pasan cada
 *      departamento a `live` cuando su página aterriza.
 *   3. `icon` es un componente lucide-react (SVG): sin emojis en UI (INV-21).
 *   4. Cero `any`. Módulo seguro para Server y Client Components.
 *
 * Estados de build verificados en esta sesión:
 *   · /studio/artist            → src/app/studio/artist/page.tsx (W53_T15)
 *   · /studio/artist/catalogo   → src/app/studio/artist/catalogo (W53_T17)
 *   · /studio/artist/conexiones → src/app/studio/artist/conexiones (W53_T16)
 *   · /studio/artist/fans       → src/app/studio/artist/fans (W53_T18)
 *   · /studio/artist/finanzas   → src/app/studio/artist/finanzas (W53_T21)
 *   · /studio/artist/legal      → src/app/studio/artist/legal (W53_T22)
 *   · /studio/artist/merch      → src/app/studio/artist/merch (W53_T23)
 *   · /studio/artist/live       → src/app/studio/artist/live (W53_T24)
 *   · /studio/artist/social     → src/app/studio/artist/social (W53_T25)
 *   · /studio/artist/datos      → src/app/studio/artist/datos (W53_T27)
 * ════════════════════════════════════════════════════════════════════════════
 */
import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  CalendarDays,
  Download,
  LayoutDashboard,
  Library,
  Megaphone,
  Plug,
  Radio,
  Scale,
  Share2,
  ShoppingBag,
  UploadCloud,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react';

export type DepartmentBuildStatus = 'live' | 'pending';

export interface CareerDepartment {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly icon: LucideIcon;
  /** Una línea de contexto para el nav (sin jerga, sin emojis). */
  readonly description: string;
  readonly buildStatus: DepartmentBuildStatus;
}

/** Los departamentos canónicos del Career OS, en orden de prioridad. */
export const DEPARTMENTS: readonly CareerDepartment[] = [
  {
    id: 'resumen',
    label: 'Resumen',
    href: '/studio/artist',
    icon: LayoutDashboard,
    description: 'KPIs globales y estado del artista.',
    buildStatus: 'live',
  },
  {
    id: 'catalogo',
    label: 'Catálogo',
    href: '/studio/artist/catalogo',
    icon: Library,
    description: 'Releases, tracks, ISRC y UPC.',
    buildStatus: 'live',
  },
  {
    id: 'distribucion',
    label: 'Distribución',
    href: '/studio/artist/distribucion',
    icon: UploadCloud,
    description: 'Envío a plataformas y estados de entrega.',
    buildStatus: 'pending',
  },
  {
    id: 'analitica',
    label: 'Analítica',
    href: '/studio/artist/analitica',
    icon: BarChart3,
    description: 'Series, ventanas y comparativas.',
    buildStatus: 'pending',
  },
  {
    id: 'social',
    label: 'Social Hub',
    href: '/studio/artist/social',
    icon: Share2,
    description: 'Calendario, copys y canales de publicación.',
    buildStatus: 'live',
  },
  {
    id: 'live',
    label: 'Live y Shows',
    href: '/studio/artist/live',
    icon: Radio,
    description: 'Setlists, rider por plaza y prueba de sonido.',
    buildStatus: 'live',
  },
  {
    id: 'giras',
    label: 'Giras y Bookings',
    href: '/studio/artist/giras',
    icon: CalendarDays,
    description: 'Bolos, fechas y logística.',
    buildStatus: 'pending',
  },
  {
    id: 'finanzas',
    label: 'Finanzas y Royalties',
    href: '/studio/artist/finanzas',
    icon: Wallet,
    description: 'Liquidaciones y reparto 80/10/10.',
    buildStatus: 'live',
  },
  {
    id: 'legal',
    label: 'Legal y Contratos',
    href: '/studio/artist/legal',
    icon: Scale,
    description: 'Contratos, licencias y documentación.',
    buildStatus: 'live',
  },
  {
    id: 'marketing',
    label: 'Marketing y Prensa',
    href: '/studio/artist/marketing',
    icon: Megaphone,
    description: 'Campañas, prensa y dossiers.',
    buildStatus: 'pending',
  },
  {
    id: 'fans',
    label: 'Fans CRM',
    href: '/studio/artist/fans',
    icon: Users,
    description: 'Base de seguidores y segmentación.',
    buildStatus: 'live',
  },
  {
    id: 'merch',
    label: 'Merch',
    href: '/studio/artist/merch',
    icon: ShoppingBag,
    description: 'Producto y tienda del artista.',
    buildStatus: 'live',
  },
  {
    id: 'equipo',
    label: 'Equipo',
    href: '/studio/artist/equipo',
    icon: UserCog,
    description: 'Management, booking y roles.',
    buildStatus: 'pending',
  },
  {
    id: 'datos',
    label: 'Datos y RGPD',
    href: '/studio/artist/datos',
    icon: Download,
    description: 'Exporta catálogo, métricas, fans y contratos (CSV/JSON).',
    buildStatus: 'live',
  },
];

/**
 * Hub de Conexiones (W53_T16): centro de integraciones. Vive FUERA de la lista
 * de departamentos porque es el plano de mandos de las plataformas, no un
 * área de negocio. El nav lo renderiza siempre (su ruta ya resuelve en disco).
 */
export const CONNECTIONS_HUB: CareerDepartment = {
  id: 'conexiones',
  label: 'Hub de Conexiones',
  href: '/studio/artist/conexiones',
  icon: Plug,
  description: 'Integraciones, OAuth, CSV e importación manual.',
  buildStatus: 'live',
};

/** Todos los enlaces navegables del shell en orden: hub + departamentos. */
export const CAREER_NAV_ITEMS: readonly CareerDepartment[] = [
  CONNECTIONS_HUB,
  ...DEPARTMENTS,
];
