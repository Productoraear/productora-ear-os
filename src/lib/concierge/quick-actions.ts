/**
 * ════════════════════════════════════════════════════════════════════════════
 * CONCIERGE QUICK ACTIONS — CHIPS CONTEXTUALES (CERO RUIDO)
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Motivo de existencia:
 *   Los chips del concierge eran genéricos y desvinculados de la página
 *   ("Producción & Gala Corporativa", "Rider Acústico & Sonido Bose"). Eran
 *   ruido decorativo: no llevaban a ninguna parte y desorientaban.
 *
 * Contrato:
 *   · MÁXIMO 3 chips por estado (regla anti-saturación).
 *   · Cada chip es una ACCIÓN REAL: o navega a una ruta que existe en disco o
 *     inyecta una consulta concreta en el hilo de conversación.
 *   · CERO precios hardcodeados: la tarifa del solista sale del SSOT.
 *   · La selección es contextual: depende de la ruta activa (si el usuario está
 *     en `/mariachis`, los mariachis mandan; si está en una finca, esa finca
 *     manda) y del turno de conversación.
 *
 * Capa pura: sin React, sin DOM, sin estado. Testeable en aislamiento.
 * ════════════════════════════════════════════════════════════════════════════
 */

import {
    DEPOSITO_STRIPE_EUR,
    TARIFA_BASE_SOLISTA_EUR,
    TARIFA_ESTANDAR_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import {
    OTZARRETA_ENTITY,
    OTZARRETA_SEATING_PRESET,
} from '@/lib/constants/otzarreta-entity';

export type ConciergeQuickActionIcon = 'music' | 'mic' | 'layout' | 'calendar';

/**
 * Acción rápida. `href` (navegación real) y `prompt` (inyección en el hilo) son
 * mutuamente excluyentes por diseño: un chip o lleva a una URL o pregunta algo.
 */
export interface ConciergeQuickAction {
    id: string;
    label: string;
    icon: ConciergeQuickActionIcon;
    /** Ruta verificable en disco. Presente => el chip navega. */
    href?: string;
    /** Consulta que se envía al concierge. Presente => el chip conversa. */
    prompt?: string;
}

/** Máximo de chips simultáneos (regla de reducción de ruido visual). */
export const MAX_QUICK_ACTIONS = 4;

/** Tarifa estándar del solista, leída del SSOT (nunca duplicada). */
const SOLISTA_TARIFF_LABEL = `${TARIFA_ESTANDAR_SOLISTA_EUR.toLocaleString('es-ES', {
    maximumFractionDigits: 0,
})} €`;

const SOLISTA_FLOOR_LABEL = `${TARIFA_BASE_SOLISTA_EUR.toLocaleString('es-ES', {
    maximumFractionDigits: 0,
})} €`;

/**
 * Las 3 acciones de conversión y triaje por defecto:
 * 1. Bodas & Fincas Singulares (/fincas)
 * 2. Música en Directo & Artistas (/artistas)
 * 3. Producción Técnica & Iluminación (/presupuesto)
 */
const ACTION_BODAS_FINCAS: ConciergeQuickAction = {
    id: 'qa-bodas-fincas',
    label: 'Organizar boda completa',
    icon: 'layout',
    prompt: 'Quiero organizar una boda completa con finca, catering y música. ¿Qué datos necesitas?',
};

const ACTION_MUSICA_ARTISTAS: ConciergeQuickAction = {
    id: 'qa-musica-artistas',
    label: 'Contratar a Edwin Agudelo',
    icon: 'music',
    href: '/artistas/edwin-agudelo',
};

const ACTION_PRODUCCION_TECNICA: ConciergeQuickAction = {
    id: 'qa-produccion-tecnica',
    label: 'Evento de empresa',
    icon: 'mic',
    prompt: 'Necesito organizar un evento de empresa con sonido, espacio y catering.',
};

const ACTION_SOLISTA: ConciergeQuickAction = {
    id: 'qa-solista',
    label: `Presupuesto Solista (${SOLISTA_TARIFF_LABEL} · suelo ${SOLISTA_FLOOR_LABEL})`,
    icon: 'mic',
    href: '/presupuesto#configurador-partidas',
};

const ACTION_MARIACHIS: ConciergeQuickAction = {
    id: 'qa-mariachis',
    label: 'Mariachis en mi zona',
    icon: 'music',
    href: '/mariachis',
};

const ACTION_MESAS: ConciergeQuickAction = {
    id: 'qa-mesas',
    label: 'Mesas de 8 a 12 pax',
    icon: 'layout',
    prompt: '¿Cómo configuro mesas redondas de 8 a 12 comensales?',
};

const ACTION_EXPORTAR_PLANO: ConciergeQuickAction = {
    id: 'qa-exportar-plano',
    label: 'Exportar plano SVG/PDF',
    icon: 'layout',
    prompt: '¿Cómo se exporta el plano de mesas en SVG y PDF?',
};

const ACTION_AFORO_MESAS: ConciergeQuickAction = {
    id: 'qa-aforo-mesas',
    label: 'Aforo máximo del salón',
    icon: 'calendar',
    prompt: '¿Cuál es el aforo máximo de invitados en el salón?',
};

/** Acción de cierre: bloqueo de fecha con el depósito deducible del SSOT. */
const ACTION_BLOQUEO: ConciergeQuickAction = {
    id: 'qa-bloqueo',
    label: `Bloquear fecha (${DEPOSITO_STRIPE_EUR.toLocaleString('es-ES')} € deducible)`,
    icon: 'calendar',
    prompt: 'Quiero bloquear la fecha de mi evento con el depósito deducible.',
};

const OTZARRETA_PATH_RE = /(?:^|\/)(?:otzarreta|restaurante-otzarreta|fincas\/restaurante-eduardo-martinez)(?:\/|$)/i;

const ACTION_OTZARRETA_MENUS: ConciergeQuickAction = {
    id: 'qa-otz-menus',
    label: `Menús desde ${OTZARRETA_ENTITY.weddingPriceFromEur} €`,
    icon: 'layout',
    prompt: '¿Qué menús de celebración tienen y a partir de qué precio?',
};

const ACTION_OTZARRETA_AFORO: ConciergeQuickAction = {
    id: 'qa-otz-aforo',
    label: `Salón ${OTZARRETA_SEATING_PRESET.interiorSalon.capacityPax} · Jardín ${OTZARRETA_SEATING_PRESET.exteriorGarden.capacityPax}`,
    icon: 'layout',
    prompt: '¿Cuál es el aforo del salón acristalado interior y del jardín exterior?',
};

const ACTION_OTZARRETA_LLEGAR: ConciergeQuickAction = {
    id: 'qa-otz-llegar',
    label: `Cómo llegar · ${OTZARRETA_SEATING_PRESET.parkingSpaces} párking`,
    icon: 'calendar',
    prompt: '¿Cómo llego al caserío en Derio (1902) y cuánto párking privado hay?',
};

const ACTION_B2G_CONTRATO: ConciergeQuickAction = {
    id: 'qa-b2g-contrato',
    label: 'Contrato menor Art. 118',
    icon: 'layout',
    prompt: '¿Cómo se tramita un contrato menor Art. 118 LCSP con Facturae y DIR3?',
};

const ACTION_B2G_MEMORIA: ConciergeQuickAction = {
    id: 'qa-b2g-memoria',
    label: 'Memoria técnica y sonometría',
    icon: 'mic',
    prompt: 'Necesito memoria técnica de sonorización Ley 37/2003 para festejos.',
};

const ACTION_B2G_PRESUPUESTO: ConciergeQuickAction = {
    id: 'qa-b2g-presupuesto',
    label: 'Presupuesto institucional',
    icon: 'calendar',
    href: '/presupuesto',
};

const ACTION_FINCA_AFORO: ConciergeQuickAction = {
    id: 'qa-finca-aforo',
    label: 'Aforo y limitador acústico',
    icon: 'layout',
    prompt: '¿Qué aforo, potencia eléctrica y limitador acústico tiene esta finca?',
};

const ACTION_PROVEEDOR_DISPO: ConciergeQuickAction = {
    id: 'qa-proveedor-dispo',
    label: 'Disponibilidad y presupuesto',
    icon: 'calendar',
    prompt: 'Quiero consultar disponibilidad y presupuesto para esta ficha.',
};

/**
 * Selecciona hasta 3 chips contextuales según la ruta y arquetipo activos.
 *
 * @param pathname Ruta activa del navegador (`window.location.pathname`).
 */
export function resolveQuickActions(pathname: string | null | undefined): ConciergeQuickAction[] {
    const path = typeof pathname === 'string' ? pathname.toLowerCase() : '';

    if (OTZARRETA_PATH_RE.test(path)) {
        return [ACTION_OTZARRETA_MENUS, ACTION_OTZARRETA_AFORO, ACTION_OTZARRETA_LLEGAR];
    }
    if (
        path.startsWith('/b2g') ||
        path.startsWith('/ayuntamientos') ||
        path.startsWith('/instituciones') ||
        path.startsWith('/vimume/b2g') ||
        path.startsWith('/gobiernos')
    ) {
        return [ACTION_B2G_CONTRATO, ACTION_B2G_MEMORIA, ACTION_B2G_PRESUPUESTO];
    }
    if (path.startsWith('/mariachis')) {
        return [ACTION_MARIACHIS, ACTION_SOLISTA, ACTION_BLOQUEO];
    }
    if (path.startsWith('/seating-planner')) {
        return [ACTION_MESAS, ACTION_EXPORTAR_PLANO, ACTION_AFORO_MESAS];
    }
    if (path.startsWith('/artistas/edwin-agudelo')) {
        return [
            {
                id: 'qa-edwin-formatos',
                label: 'Ver 4 formatos y precios',
                icon: 'music',
                prompt: 'Quiero ver los 4 formatos y precios de Edwin Agudelo.',
            },
            {
                id: 'qa-edwin-solista',
                label: '¿Qué incluye Solista Premium?',
                icon: 'mic',
                prompt: '¿Qué incluye exactamente Solista Premium de Edwin Agudelo?',
            },
            {
                id: 'qa-edwin-presupuesto',
                label: 'Calcular presupuesto',
                icon: 'layout',
                href: '/presupuesto?artista=edwin-agudelo',
            },
            {
                id: 'qa-edwin-contratacion',
                label: 'Hablar con Contratación',
                icon: 'calendar',
                prompt: 'Quiero hablar con Contratación para confirmar disponibilidad de Edwin Agudelo.',
            },
        ];
    }
    if (path.startsWith('/artistas') || path.startsWith('/reservar')) {
        return [ACTION_SOLISTA, ACTION_BLOQUEO, ACTION_MARIACHIS, ACTION_PRODUCCION_TECNICA];
    }
    if (path.startsWith('/fincas')) {
        return [ACTION_FINCA_AFORO, ACTION_BLOQUEO, ACTION_PRODUCCION_TECNICA, ACTION_MUSICA_ARTISTAS];
    }
    if (path.startsWith('/proveedores')) {
        return [
            {
                id: 'qa-prov-provincia',
                label: 'Filtrar por provincia',
                icon: 'layout',
                prompt: 'Quiero filtrar proveedores por mi provincia y fecha.',
            },
            {
                id: 'qa-prov-contacto',
                label: '¿Cómo funciona el contacto?',
                icon: 'mic',
                prompt: '¿Cómo funciona el desbloqueo de contacto directo con proveedores?',
            },
            {
                id: 'qa-prov-multi',
                label: 'Añadir varios servicios',
                icon: 'music',
                href: '/presupuesto',
            },
            {
                id: 'qa-prov-centralita',
                label: 'Centralita 24h',
                icon: 'calendar',
                prompt: 'Prefiero coordinar con la Centralita 24h.',
            },
        ];
    }

    return [
        ACTION_BODAS_FINCAS,
        ACTION_MUSICA_ARTISTAS,
        {
            id: 'qa-empresa-b2g',
            label: 'Evento de empresa / B2G',
            icon: 'mic',
            prompt: 'Necesito organizar un evento de empresa o contratación pública B2G.',
        },
        {
            id: 'qa-disponibilidad',
            label: 'Consultar disponibilidad',
            icon: 'calendar',
            href: '/presupuesto',
        },
    ];
}

/**
 * Chips de arranque del panel (thread vacío). Se calculan con la misma función
 * que el resto de turnos para que no exista un "modo bienvenida" divergente.
 */
export function resolveWelcomeActions(pathname: string | null | undefined): ConciergeQuickAction[] {
    return resolveQuickActions(pathname).slice(0, MAX_QUICK_ACTIONS);
}
