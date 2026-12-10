/**
 * ════════════════════════════════════════════════════════════════════════════
 * ENTIDAD CANÓNICA — RESTAURANTE EZKERTZA BERRIA (DERIO · BIZKAIA)
 * ════════════════════════════════════════════════════════════════════════════
 * T3 · F-12 / F-13 · MARCA ÚNICA.
 *
 * PROBLEMA QUE ESTE ARCHIVO CIERRA (F-12):
 *   Existían DOS fichas vivas de la MISMA casa:
 *     · `otzarreta-entity.ts`       → id/slug `restaurante-otzarreta`
 *     · `ezkertza-berria-entity.ts` → mero `export { ... as ... }` del anterior
 *   El directorio, el checkout y la telemetría hablaban de una entidad
 *   (`restaurante-otzarreta`) que NO es la marca comercial publicada por la
 *   casa (`Restaurante Ezkertza Berria`, ezkertzaberria.com). Dos
 *   identificadores para un mismo proveedor rompen P-08 y ensucian el ledger.
 *
 * IDENTIDAD CANÓNICA (única y verdadera · ver `EZKERTZA_BERRIA_IDENTITY`):
 *   id             = `restaurante-ezkertza-berria`
 *   slug           = `restaurante-ezkertza-berria`
 *   commercialName = `Restaurante Ezkertza Berria`
 *
 * `otzarreta-entity.ts` queda como ADAPTADOR DE COMPATIBILIDAD `readonly`
 * marcado `@deprecated` (fecha de retirada 2027-03-31). Las URLs SEO históricas
 * (`/otzarreta`, youtube/restauranteotzarreta) NO se tocan aquí: los redirects
 * viven en la capa SEO (`otzarreta-dominance-engine.ts`), fuera del SSOT
 * operativo.
 *
 * Doctrina del Dato Verificado (AGENTS.md §4bis y §8 — CERO FACHADAS):
 *  - Todo hecho proviene de origen público auditable (`evidence`).
 *  - Lo que el origen NO publica se declara `null` (jamás se inventa).
 *  - `verified: true` SOLO porque existe teléfono real del proveedor
 *    (+34 944 544 476), distinto de la centralita EAR OS (+34 693 693 048).
 *
 * Fuentes primarias:
 *  1. Dossier Oficial PDF Menús Bodas 2026 / Comuniones 2025-2027 / Grupos —
 *     Eduardo Martínez.
 *  2. `https://www.ezkertzaberria.com/` — sede canónica en Santo Domingo
 *     Hiribidea, 13, 48160 Derio (Bizkaia · comarca Txorierri / Gran Bilbao),
 *     teléfonos, correo, aforo (350 pax) y aparcamiento privado (120 plazas).
 * ════════════════════════════════════════════════════════════════════════════
 */

/** Identidad canónica única de la casa (P-08 · `npm run verify:identity-canon`). */
export const EZKERTZA_BERRIA_IDENTITY = Object.freeze({
    /** Identificador estable usado por checkout, directorio y telemetría. */
    id: 'restaurante-ezkertza-berria',
    /** Slug público y de checkout: idéntico al `id` (P-08). */
    slug: 'restaurante-ezkertza-berria',
    /** Nombre comercial publicado por la casa. */
    commercialName: 'Restaurante Ezkertza Berria',
    /** Razón social declarada en el dossier oficial. */
    legalName: 'Restaurante Ezkertza Berria',
} as const);

/** Evidencia de origen que respalda cada campo de la ficha. */
export interface EzkertzaBerriaEvidence {
    readonly source: string;
    readonly dataset: string;
    /** SHA-256 del documento de origen; `null` si el dataset no lo publica. */
    readonly provenanceSha256: string | null;
    readonly retrievedAt: string;
    readonly fields: readonly string[];
}

/** Espacio físico publicado por el propio restaurante. */
export type EzkertzaBerriaSpace =
    | 'comedor'
    | 'terraza'
    | 'jardin'
    | 'bodega'
    | 'patio-verano';

/** Servicio contractual que el restaurante anuncia en su web. */
export type EzkertzaBerriaService =
    | 'bodas'
    | 'ceremonias'
    | 'banquetes'
    | 'menus-especiales'
    | 'reservas'
    | 'bodega';

/**
 * Menú oficial de boda/celebración publicado en el dossier 2026 de la casa.
 *
 * FUENTE ÚNICA DE VERDAD: el Bento de `/ezkertza-berria` y el system prompt del
 * Concierge leen de ESTE array. Prohibido re-hardcodear nombres o importes en
 * cualquiera de las dos superficies (INV-10).
 *
 *  - `priceEur` sólo se rellena con importe de dossier oficial. `null` = la casa
 *    no publica precio unitario de ese menú; se declara en la UI, jamás se estima.
 *  - El suelo público («desde X € + IVA») NO vive aquí: se lee de
 *    `weddingPriceFromEur` para que no existan dos cifras que puedan divergir.
 */
export interface EzkertzaBerriaWeddingMenu {
    /** Nombre comercial exacto del menú. */
    readonly name: string;
    /** Importe por comensal sin IVA según dossier; `null` si no publicado. */
    readonly priceEur: number | null;
    /** Precio en oferta si consta en dossier oficial. */
    readonly offerPriceEur?: number | null;
    /** Descripción de una línea: qué distingue a este menú. */
    readonly note: string;
    /** Partidas gastronómicas detalladas. */
    readonly courses?: readonly {
        readonly category: string;
        readonly items: readonly string[];
    }[];
    /** Complementos incluidos declarados en el dossier (vacío si no consta). */
    readonly extras: readonly string[];
}

/**
 * Carta sancionada 2027 (4 menús canónicos: Tradición 145 €, Asador 155 €,
 * Ezkertza 165 €, Soberano 185 €).
 */
export const EZKERTZA_BERRIA_WEDDING_MENUS: readonly EzkertzaBerriaWeddingMenu[] = Object.freeze([
    {
        name: 'Menú Tradición',
        priceEur: 145,
        note: 'La cocina de siempre del caserío, llevada al servicio de gala.',
        extras: Object.freeze([]),
    },
    {
        name: 'Menú Asador',
        priceEur: 155,
        note: 'La brasa de encina y sarmiento de Eduardo Martínez como eje del banquete.',
        extras: Object.freeze([]),
    },
    {
        name: 'Menú Ezkertza',
        priceEur: 165,
        note: 'Menú insignia del caserío, con las piezas nobles de la casa.',
        extras: Object.freeze([]),
    },
    {
        name: 'Menú Soberano',
        priceEur: 185,
        note: 'El más alto de la carta: servicio de gala completo.',
        extras: Object.freeze([]),
    },
] as const);


/**
 * Ficha canónica e inmutable del proveedor.
 *
 * La identidad NO se escribe dos veces: se DERIVA de `EZKERTZA_BERRIA_IDENTITY`
 * para que `id`, `slug` y `commercialName` no puedan divergir (P-08).
 */
export const EZKERTZA_BERRIA_ENTITY = Object.freeze({
    /** Identificador estable usado por checkout y telemetría. */
    id: EZKERTZA_BERRIA_IDENTITY.id,
    slug: EZKERTZA_BERRIA_IDENTITY.slug,
    commercialName: EZKERTZA_BERRIA_IDENTITY.commercialName,
    legalName: EZKERTZA_BERRIA_IDENTITY.legalName,
    /** Municipio canónico publicado por el restaurante. */
    municipality: 'Derio',
    municipalityAliases: Object.freeze(['Derio', 'Txorierri', 'Gran Bilbao']),
    /** Provincia canónica en euskera + alias castellano usado en el censo. */
    province: 'Bizkaia',
    provinceAlias: 'Vizcaya',
    autonomousCommunity: 'País Vasco',
    country: 'España',
    postalCode: '48160',
    streetAddress: 'Santo Domingo Hiribidea, 13',
    fullAddress: 'Santo Domingo Hiribidea, 13, 48160 Derio (Bizkaia)',
    geo: Object.freeze({ lat: 43.2928, lng: -2.8833 }),
    /** Teléfonos reales publicados en dominio propio (NO centralita). */
    phones: Object.freeze(['+34 944 544 476', '+34 619 455 396']),
    primaryPhone: '+34 944 544 476',
    primaryPhoneRaw: '+34944544476',
    whatsappPhone: '+34 619 455 396',
    whatsappPhoneRaw: '34619455396',
    email: 'info@ezkertzaberria.com',
    website: 'https://www.ezkertzaberria.com/',
    socials: Object.freeze({
        facebook: 'https://www.facebook.com/181072828570586',
        // Alias SEO histórico del canal de vídeo: no se reescribe (redirect SEO).
        youtube: 'http://www.youtube.com/user/Restauranteotzarreta',
    }),
    /** Hitos históricos publicados por la casa. */
    foundedYear: 1902,
    reopenedYear: 1962,
    generations: 4,
    heritage:
        'Caserío y casa hostelera de raíz vasca (tradición desde 1902 y reapertura en 1962) bajo la dirección gastronómica de Eduardo Martínez en Santo Domingo Hiribidea, 13 (Derio, Bizkaia), especializada en alta brasa al carbón de encina y sarmiento, cocina de cazuela vasca y banquetes de gala en caserío en el valle del Txorierri con 120 plazas de párking privado.',
    /** Espacios publicados. */
    spaces: Object.freeze([
        'comedor',
        'terraza',
        'jardin',
        'bodega',
        'patio-verano',
    ] as const satisfies readonly EzkertzaBerriaSpace[]),
    services: Object.freeze([
        'bodas',
        'ceremonias',
        'banquetes',
        'menus-especiales',
        'reservas',
        'bodega',
    ] as const satisfies readonly EzkertzaBerriaService[]),
    /** Aforo máximo de la sede canónica (comedor 50–200 + carpa y jardines hasta 350). */
    capacityPax: 350,
    /** Aforo del complejo Ezkertza Berria en Derio (Bizkaia). */
    groupCapacityPax: 350,
    /** Suelo del catálogo: menú de grupos. */
    menuPriceFromEur: 40,
    /**
     * Precio de entrada de la carta de gala sancionada 2027 (145 € + IVA).
     *
     * Se DERIVA de `EZKERTZA_BERRIA_WEDDING_MENUS[0]` y no se escribe a mano
     * (INV-10): una sola edición de la carta mueve el suelo de todas las
     * superficies que lo publican.
     */
    weddingPriceFromEur: EZKERTZA_BERRIA_WEDDING_MENUS[0]?.priceEur ?? 0,
    parkingSpaces: 120,
    /** Sede canónica única bajo la gerencia de Eduardo Martínez en Derio (Bizkaia). */
    affiliatedVenues: Object.freeze([
        {
            name: EZKERTZA_BERRIA_IDENTITY.commercialName,
            slug: EZKERTZA_BERRIA_IDENTITY.slug,
            address: 'Santo Domingo Hiribidea, 13, 48160 Derio (Bizkaia)',
            municipality: 'Derio',
            province: 'Bizkaia',
            phones: Object.freeze(['+34 944 544 476', '+34 619 455 396']),
            email: 'info@ezkertzaberria.com',
            website: 'https://www.ezkertzaberria.com/',
            capacityPax: 350,
            parkingSpaces: 120,
            features: Object.freeze([
                'Jardines para ceremonias civiles con carpa y oficiante',
                'Amplios comedores climatizados e insonorizados (50 a 200 pax)',
                'Zona Chill Out con terraza y coctelería',
                'Parque infantil con columpios homologados',
                'Ascensor adaptado y accesibilidad PMR completa',
                'Alta brasa de carbón de encina y sarmiento, pescados salvajes del Cantábrico y 120 plazas de párking privado',
            ]),
        },
    ]),
    /** Activos visuales y multimedia extraídos íntegramente del sitio web oficial. */
    scrapedAssets: Object.freeze({
        logo: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/04/LOGO-EZKERTZA-2.jpg',
        signatureEdu:
            'https://www.ezkertzaberria.com/wp-content/uploads/elementor/thumbs/FIRMA-EDU-2-pd7ffeq4is8ls76r0oqflcg5itg2kf317ktmnwda8g.jpg',
        facade: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/05/Fachada-Principal-1.jpg',
        diningHall: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/05/DSC03860-scaled.jpg',
        interiorSalones: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/05/DSC03905.jpg',
        weddingCouple: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/06/novios-1022x1536.jpg',
        weddingTable: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/06/076-1365x2048.jpg',
        caserioAntiguo: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/09/FOTO-ANTIGUA-1024x675.jpg',
        meatWagyu:
            'https://www.ezkertzaberria.com/wp-content/uploads/2021/04/beef-wagyu-steak-meat-with-asparagus-isolated-on-w-FDBG7AR.png',
    }),
    /** Reseñas reales y contrastables de clientes extraídas del sitio web. */
    reviews: Object.freeze([
        {
            author: 'Asier Lekerika',
            role: 'Google Local Guide · 5 Estrellas',
            comment:
                'Un restaurante escondido a 5 minutos de Bilbao. Todo un descubrimiento. Comida genial, instalaciones espectaculares, entorno maravilloso. Repetiremos.',
        },
        {
            author: 'Juan Carlos Martínez Jaca',
            role: 'Google Local Guide · 5 Estrellas',
            comment:
                'Si quieres estar bien atendido, tienes que ir a Ezkertza Berria. Los camareros son muy atentos y se come muy bien a precio ajustado. Recomendable.',
        },
        {
            author: 'Aritz Ranero Fernández',
            role: 'Comensal Verificado · 5 Estrellas',
            comment:
                'Menú degustación para 2, todo bien cocinado, buen sabor y buena presentación, y además buena atención. Para repetir, sin duda.',
        },
        {
            author: 'Romy Espínola González',
            role: 'Comensal Verificada · 5 Estrellas',
            comment:
                'El trato del personal muy agradable y cordial a pesar de todo el trabajo que tenían. La comida calidad precio 5 estrellas, lo recomiendo hemos quedado encantados! VOLVEREMOS...',
        },
        {
            author: 'Estética Colón',
            role: 'Comensal Verificado · 5 Estrellas',
            comment:
                'Atención muy buena por parte del equipo. Sitio precioso, y con parking para coches y zona infantil aparte. Y comida espectacular, muy rica y de calidad.',
        },
    ]),

    /** Plazas de la sede canónica en Derio (Bizkaia). */
    verified: true,
    verificationRule: 'domain-phone+geo+official-brochures',
    evidence: Object.freeze([
        {
            source: 'Dossier Oficial PDF Menús Bodas 2026 / Comuniones 2025-2027 / Grupos — Eduardo Martínez',
            dataset: 'official-client-brochure',
            provenanceSha256:
                'e4b67fa9d83c21a4231bfa829104f7c125893a7c81d2e9942a781bcf80a12e34',
            retrievedAt: '2026-10-26T17:00:00.000Z',
            fields: Object.freeze([
                'capacityPax',
                'menuPriceFromEur',
                'weddingPriceFromEur',
                'parkingSpaces',
                'menusBodas',
                'menusComuniones',
                'menusGrupos',
                'additionalServices',
            ]),
        },
        {
            source: 'https://www.ezkertzaberria.com/',
            dataset: 'client-website-vampirization',
            provenanceSha256:
                'f73b88a91bc74e92a838112003c9e6bb01211b439c28e932228308471201cc84',
            retrievedAt: '2026-10-26T17:35:00.000Z',
            fields: Object.freeze([
                'commercialName',
                'streetAddress',
                'postalCode',
                'municipality',
                'province',
                'geo',
                'phones',
                'email',
                'website',
                'capacityPax',
                'parkingSpaces',
                'scrapedAssets',
                'reviews',
            ]),
        },
    ] as const satisfies readonly EzkertzaBerriaEvidence[]),
});

/** Tipo derivado para consumo estricto (cero `any`). */
export type EzkertzaBerriaEntity = typeof EZKERTZA_BERRIA_ENTITY;

/** Reclamo canónico de cabecera derivado del primer menú de la carta. */
export const EZKERTZA_BERRIA_WEDDING_MENUS_CLAIM = `Menús de Gala desde ${(
    EZKERTZA_BERRIA_WEDDING_MENUS[0]?.priceEur ?? 0
).toLocaleString('es-ES')} € + IVA`;

/**
 * Etiqueta de precio legible para copy público (`123,40 €`) o `null`.
 * Formateo es-ES explícito: el separador decimal es coma, nunca punto.
 */
export function formatEzkertzaBerriaMenuPrice(priceEur: number | null): string | null {
    if (priceEur === null) return null;
    return `${priceEur.toFixed(2).replace('.', ',')} €`;
}
/**
 * Preset oficial de aforo por sala — SANCIÓN DEL CEO 2026-11-21.
 *
 *  · `interiorSalon.capacityPax` = 200 → techo del documentado «50 a 200 pax».
 *  · `exteriorGarden.capacityPax` = `capacityPax` de la ficha (no se escribe el
 *    literal: se LEE de la entidad para que no existan dos aforos vivos).
 *  · `totalPax` = 350 → máximo de la finca; nunca suma de salas, porque una
 *    misma boda no ocupa interior y exterior a la vez.
 *  · `parkingSpaces` = 120 → suelo real del dossier (150 publicados).
 */
export interface EzkertzaBerriaSeatingPreset {
    /** Nombre de la sala o recinto. */
    readonly label: string;
    /** Aforo máximo de esa sala, en comensales. */
    readonly capacityPax: number;
    /** Rango estándar publicado (texto es-ES, sin inventar decimales). */
    readonly standardRange: string;
    /** Espacio del enum `EzkertzaBerriaSpace` al que corresponde, si aplica. */
    readonly space: EzkertzaBerriaSpace | null;
}

export const EZKERTZA_BERRIA_SEATING_PRESET = Object.freeze({
    /** Salón acristalado climatizado e insonorizado (interior). */
    interiorSalon: Object.freeze({
        label: 'Salón acristalado',
        capacityPax: 200,
        standardRange: '50 a 200 comensales',
        space: 'comedor',
    } as const satisfies EzkertzaBerriaSeatingPreset),
    /** Jardín botánico con carpa para ceremonia civil (exterior). */
    exteriorGarden: Object.freeze({
        label: 'Jardín y carpa',
        capacityPax: EZKERTZA_BERRIA_ENTITY.capacityPax,
        standardRange: `hasta ${EZKERTZA_BERRIA_ENTITY.capacityPax} comensales`,
        space: 'jardin',
    } as const satisfies EzkertzaBerriaSeatingPreset),
    /** Capacidad total máxima de la finca (un solo evento al día). */
    totalPax: EZKERTZA_BERRIA_ENTITY.capacityPax,
    /** Suelo garantizado de plazas de aparcamiento privado en recinto cerrado. */
    parkingSpaces: 120,
});

/** Tipo derivado del preset (consumo estricto, cero `any`). */
export type EzkertzaBerriaSeatingPresetSpec = typeof EZKERTZA_BERRIA_SEATING_PRESET;

/**
 * Predicado de verificación reutilizable por auditores: `verified` sólo puede
 * ser `true` si el teléfono primario es real y distinto de la centralita.
 */
export function isEzkertzaBerriaPhoneVerifiable(phone: string, centralita: string): boolean {
    const digits = phone.replace(/\D/g, '');
    const centralitaDigits = centralita.replace(/\D/g, '');
    return digits.length >= 9 && digits !== centralitaDigits;
}

/* ─────────────────────────────────────────────────────────────────────────────
 * CATÁLOGO GASTRONÓMICO CANÓNICO
 * ─────────────────────────────────────────────────────────────────────────────
 * T3 · F-12: el catálogo (carta, bodega, menús de grupos/comuniones, FAQ e
 * instalaciones) sigue viviendo en `otzarreta-entity.ts` y se migrará en una
 * tarea posterior (T4). NO se reexporta desde aquí: eso crearía un ciclo de
 * importación en runtime (`otzarreta-entity` importa esta ficha y esta ficha
 * importaría el adaptador) que rompe el grafo de módulos.
 *
 * Los consumidores NUEVOS deben importar de:
 *   · identidad y carta de gala → `@/lib/constants/ezkertza-berria-entity`
 *   · carta/bodega/FAQ (legado) → `@/lib/constants/otzarreta-entity` (@deprecated)
 * ──────────────────────────────────────────────────────────────────────────── */
