import { Award, Building2, Music, Radio, Sliders, Sparkles, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SSOT DE NAVEGACIÓN PÚBLICA (S-Class) — ÚNICA fuente de menús.
 * La consumen `SovereignNavbar` (escritorio) y `SovereignMobileHUD` (móvil).
 * Prohibido duplicar esta estructura en componentes: si necesitas un enlace,
 * añádelo aquí y aparecerá en ambos formatos.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

export interface SubmenuItem {
  title: string;
  desc: string;
  href: string;
  badge?: string;
  icon: LucideIcon;
}

export interface MenuFolder {
  id: string;
  label: string;
  shortLabel: string;
  href: string;
  subitems: SubmenuItem[];
}

export const MENU_FOLDERS: MenuFolder[] = [
  {
    id: 'fincas',
    label: 'Fincas & Espacios',
    shortLabel: 'Fincas',
    href: '/fincas',
    subitems: [
      {
        title: 'Directorio Unificado de Fincas y Espacios (9.559 Espacios)',
        desc: 'Catálogo nacional verificado en tiempo real con reserva protegida de 100 €',
        href: '/fincas',
        badge: '9.559 Espacios',
        icon: Building2,
      },
      {
        title: 'Escaparate B2B & Pacto 100 Fundadores (Price-Match)',
        desc: 'Igualación de cuota anterior, 0% fuga publicitaria a competidores y comisiones hasta 15%',
        href: '/fincas#portal-b2b',
        badge: 'Top 100',
        icon: Award,
      },
      {
        title: 'Simulador Menús 2026 & Logística 1-Clic',
        desc: 'Cálculo reactivo en céntimos: menús oficiales, complementos, portes y afiliación SEPA ≤ 7d',
        href: '/fincas#simulador-2026',
        badge: 'Menús 2026',
        icon: Sparkles,
      },
      {
        title: 'Restaurante Eduardo Martínez',
        desc: 'Salones y gastronomía concertada con presupuesto directo',
        href: '/fincas/restaurante-eduardo-martinez',
        badge: 'Finca',
        icon: Building2,
      },
      {
        title: 'Portal Demostrativo de Fincas',
        desc: 'Vista operativa para propietarios y acuerdos de colaboración',
        href: '/fincas/portal-demostrativo',
        badge: 'Demo',
        icon: Award,
      },
    ],
  },
  {
    id: 'artistas',
    label: 'Artistas & Shows',
    shortLabel: 'Artistas',
    href: '/artistas',
    subitems: [
      {
        title: 'Directorio Nacional de Artistas & Shows (5.359 Auditados)',
        desc: 'Catálogo de música en directo: Solistas, Mariachis, DJs, Bandas y Lírico con Rider Bose F1',
        href: '/artistas',
        badge: '5.359 Artistas',
        icon: Music,
      },
      {
        title: 'Edwin Agudelo · Solista Premium (350 €)',
        desc: 'Show 1h (2 pases), Bose 2.000W, sombreros charros, flores y fotos',
        href: '/reservar/solista',
        badge: '350 €',
        icon: Sparkles,
      },
      {
        title: 'Mariachis & Cuartetos de Gala',
        desc: 'Packs Trío (450€), Quinteto Imperial (750€) o Monumental (1.300€)',
        href: '/simulacion-mariachis',
        badge: 'Packs',
        icon: Users,
      },
      {
        title: 'Experiencia 360° (Multirrol)',
        desc: 'Portal interactivo: Atmosphere Matcher, Split 80/10/10 y Licitaciones LCSP',
        href: '/experiencia',
        badge: 'Nuevo 360°',
        icon: Sparkles,
      },
    ],
  },
  {
    id: 'sonido',
    label: 'Audiovisuales & Equipamiento',
    shortLabel: 'Audiovisuales',
    href: '/alquiler-equipos-sonido-audiovisuales',
    subitems: [
      {
        title: 'Alquiler Sonido Bose F1 812 & S1 Pro',
        desc: 'Equipos de alta presión sonora con calibración acústica',
        href: '/alquiler-equipos-sonido-audiovisuales',
        badge: 'Bose F1',
        icon: Radio,
      },
      {
        title: 'Transporte VIP y Logística de Invitados',
        desc: 'Flota concertada, vehículos de gala y traslados a finca',
        href: '/servicios/transporte-vip',
        badge: 'VIP',
        icon: Users,
      },
    ],
  },
  {
    id: 'proveedores',
    label: 'Catering & Servicios',
    shortLabel: 'Catering',
    href: '/proveedores',
    subitems: [
      {
        title: 'Directorio Canónico de Proveedores Verificados',
        desc: 'Catering de Autor, Fotografía, Vídeo, Decoración y Planners',
        href: '/proveedores',
        badge: 'Catálogo Verificado',
        icon: Sliders,
      },
      {
        title: 'Newsletter y Crónicas EAR',
        desc: 'Guías técnicas, casos reales y agenda del sector',
        href: '/blog/newsletter',
        badge: 'Journal',
        icon: Sparkles,
      },
    ],
  },
];

export type SpotlightAccent = 'gold' | 'ruby' | 'cyan';

export interface SpotlightLink {
  id: string;
  label: string;
  hint: string;
  href: string;
  accent: SpotlightAccent;
}

/**
 * Enlaces de máxima conversión que deben estar a un toque en CUALQUIER vertical.
 * El HUD móvil los pinta con el acento declarado (un solo color por vista).
 */
export const SPOTLIGHT_LINKS: SpotlightLink[] = [
  { id: 'vimume', label: 'VIMUME OS', hint: 'Neuroacústica 40 Hz', href: '/vimume', accent: 'cyan' },
  { id: 'proveedores', label: 'Proveedores', hint: 'Directorio verificado', href: '/proveedores', accent: 'ruby' },
  { id: 'presupuesto', label: 'Presupuesto', hint: 'Configurador completo', href: '/presupuesto', accent: 'gold' },
];

/**
 * Adapta dinámicamente los enlaces de navegación según la vertical o rol activo
 * (/bodas, /artistas, /ayuntamientos, /empresarios, /vimume) sin límite fijo de 4 ítems.
 */
export function resolveRoleNavigationFolders(
  pathname: string,
  role?: string | null
): MenuFolder[] {
  const path = pathname.toLowerCase();
  if (path.startsWith('/ayuntamientos') || path.startsWith('/b2g') || role === 'ROLE_B2G') {
    return [
      {
        id: 'b2g-licitacion',
        label: 'Contratos Menores LCSP',
        shortLabel: 'LCSP 118',
        href: '/ayuntamientos',
        subitems: [
          {
            title: 'Portal B2G Ayuntamientos (Art. 118 LCSP)',
            desc: 'Contratos menores <= 14.250 € + IVA y facturación DIR3 / FACe',
            href: '/ayuntamientos',
            badge: 'DIR3',
            icon: Award,
          },
          {
            title: 'Configurador B2G',
            desc: 'Presupuesto municipal con verificación de umbral',
            href: '/presupuesto?rol=b2g',
            badge: 'B2G',
            icon: Sliders,
          },
        ],
      },
      ...MENU_FOLDERS,
    ];
  }
  if (path.startsWith('/bodas')) {
    return [
      {
        id: 'bodas-vertical',
        label: 'Bodas & Celebraciones',
        shortLabel: 'Bodas',
        href: '/bodas',
        subitems: [
          {
            title: 'Fincas y Banquetes de Boda',
            desc: 'Caseríos, fincas y restaurantes verificados en 52 provincias',
            href: '/fincas',
            badge: '52 Provincias',
            icon: Building2,
          },
          {
            title: 'Diseño de Mesas (Seating)',
            desc: 'Distribución interactiva de salón y comensales',
            href: '/seating-planner',
            badge: 'Gratis',
            icon: Users,
          },
        ],
      },
      ...MENU_FOLDERS,
    ];
  }
  if (path.startsWith('/empresarios')) {
    return [
      {
        id: 'corporativo',
        label: 'Eventos Corporativos',
        shortLabel: 'Empresas',
        href: '/empresarios',
        subitems: [
          {
            title: 'Galas, Congresos y Producción B2B',
            desc: 'Sonido Line Array, pantallas LED y dirección técnica integral',
            href: '/empresarios',
            badge: 'B2B',
            icon: Building2,
          },
          {
            title: 'Configurador Corporativo B2B',
            desc: 'Presupuesto cerrado para galas, congresos y equipos',
            href: '/presupuesto?rol=empresa',
            badge: 'B2B',
            icon: Sliders,
          },
        ],
      },
      ...MENU_FOLDERS,
    ];
  }
  return MENU_FOLDERS;
}

/** Evento global para abrir el menú móvil unificado desde cualquier disparador. */
export const MOBILE_MENU_EVENT = 'ear:toggle-mobile-menu';
