/**
 * ════════════════════════════════════════════════════════════════════════════
 * ENTIDAD CANÓNICA VERIFICADA — RESTAURANTE OTZARRETA / EZKERTZA BERRIA (DERIO · BIZKAIA)
 * ════════════════════════════════════════════════════════════════════════════
 * Doctrina del Dato Verificado (AGENTS.md §4bis y §8 — CERO FACHADAS).
 *
 * Reglas aplicadas a este archivo:
 *  - Todo hecho proviene de origen público auditable (`evidence`).
 *  - Lo que el origen NO publica se declara `null` (jamás se inventa).
 *  - `verified: true` SOLO porque existe teléfono real del proveedor
 *    (+34 944 544 476), distinto de la centralita EAR OS (+34 693 693 048).
 *  - Prohibido re-hardcodear `verified:true` en sincronizadores: esta ficha es
 *    curada y su hash se sella en `scripts/build_otzarreta_landings.ts`.
 *
 * Fuentes primarias:
 *  1. Dossier Oficial PDF Menús Bodas 2026 / Comuniones 2025-2027 / Grupos — Eduardo Martínez.
 *  2. `https://www.ezkertzaberria.com/` — sede canónica en Santo Domingo Hiribidea, 13,
 *     48160 Derio (Bizkaia · comarca Txorierri / Gran Bilbao), teléfonos, correo,
 *     aforo (350 pax) y aparcamiento privado (120 plazas garantizadas).
 * ════════════════════════════════════════════════════════════════════════════
 */

/** Evidencia de origen que respalda cada campo de la ficha. */
export interface OtzarretaEvidence {
    readonly source: string;
    readonly dataset: string;
    /** SHA-256 del documento de origen; `null` si el dataset no lo publica. */
    readonly provenanceSha256: string | null;
    readonly retrievedAt: string;
    readonly fields: readonly string[];
}

/** Espacio físico publicado por el propio restaurante. */
export type OtzarretaSpace =
    | 'comedor'
    | 'terraza'
    | 'jardin'
    | 'bodega'
    | 'patio-verano';

/** Servicio contractual que el restaurante anuncia en su web. */
export type OtzarretaService =
    | 'bodas'
    | 'ceremonias'
    | 'banquetes'
    | 'menus-especiales'
    | 'reservas'
    | 'bodega';

/**
 * Menú oficial de boda/celebración publicado en el dossier 2026 de la casa.
 *
 * FUENTE ÚNICA DE VERDAD (Directiva CEO 2026-11-21): el Bento de `/otzarreta`
 * y el system prompt del Concierge (`/api/concierge/chat`) leen de ESTE array.
 * Prohibido re-hardcodear nombres o importes en cualquiera de las dos
 * superficies: una sola edición aquí propaga el cambio a las dos.
 *
 * Reglas de honestidad aplicadas:
 *  - `priceEur` sólo se rellena con importe de dossier oficial. `null` = la casa
 *    no publica precio unitario de ese menú; se declara en la UI, jamás se estima.
 *  - El suelo público («desde X € + IVA») NO vive aquí: se lee de
 *    `weddingPriceFromEur` para que no existan dos cifras que puedan divergir.
 */
export interface OtzarretaWeddingMenu {
    /** Nombre comercial exacto del menú. */
    readonly name: string;
    /** Importe por comensal sin IVA según dossier; `null` si no publicado. */
    readonly priceEur: number | null;
    /** Precio en oferta si consta en dossier oficial. */
    readonly offerPriceEur?: number | null;
    /** Descripción de una línea: qué distingue a este menú. */
    readonly note: string;
    /** Partidas gastronómicas detalladas (entrantes, marisco, pescado, carne, postre, bodega). */
    readonly courses?: readonly {
        readonly category: string;
        readonly items: readonly string[];
    }[];
    /** Complementos incluidos declarados en el dossier (vacío si no consta). */
    readonly extras: readonly string[];
}

/**
 * Carta sancionada 2027 (4 menús canónicos: Tradición 145 €, Asador 155 €, Ezkertza 165 €, Soberano 185 €).
 */
export const OTZARRETA_WEDDING_MENUS: readonly OtzarretaWeddingMenu[] = Object.freeze([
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
 * Catálogo Oficial de Menús de Bodas 2026 — Sancionado del Dossier Oficial de Eduardo Martínez.
 * Santo Domingo Etorbidea, 13 (Derio, Bizkaia).
 */
export const OTZARRETA_DOSSIER_2026_MENUS: readonly OtzarretaWeddingMenu[] = Object.freeze([
    {
        name: 'Menú Cantábrico',
        priceEur: 100,
        note: 'Marisco de entrada y clásicos del mar vasco con entrecotte a la brasa en su jugo.',
        courses: Object.freeze([
            {
                category: 'Cóctel y Entremeses',
                items: Object.freeze([
                    'Cóctel de Cava con selección de 3 canapés fríos y 3 calientes',
                    'Centro de mesa: Jamón y Lomo Ibérico de bellota',
                    'Ensalada de Ventresca de bonito del norte',
                    'Pastel de kabratxo con tosta de pan artesano',
                ]),
            },
            {
                category: 'Marisco a la Plancha',
                items: Object.freeze(['4 Langostinos del Caribe', '2 Langostinos Extras Venezolanos', '1 Zamburiña selecta']),
            },
            {
                category: 'Pescado (a elegir)',
                items: Object.freeze(['Lomos de Merluza del Cantábrico en salsa verde', 'Bacalao tradicional al Pil-Pil']),
            },
            {
                category: 'Carne (a elegir)',
                items: Object.freeze([
                    'Taco de Entrecotte en su jugo a la brasa con pastel de patata y beicon',
                    'Carrilleras de Ternera melosas',
                ]),
            },
            {
                category: 'Postre y Bodega',
                items: Object.freeze([
                    'Tarta San Marcos en fondo de crema inglesa y helado de vainilla',
                    'Rioja Crianza Bodegas Olarra, Rosado Navarro y Blanco Rueda',
                    'Agua mineral, Copa de Cava y Cafés',
                ]),
            },
        ]),
        extras: Object.freeze(['Cóctel de cava de bienvenida', 'Centro de ibéricos de bellota']),
    },
    {
        name: 'Menú Paloma',
        priceEur: 125,
        note: 'Parrillada de marisco, rodaballo salvaje y lechazo asado de Castilla con cortador de jamón.',
        courses: Object.freeze([
            {
                category: 'Recepción y Entremeses',
                items: Object.freeze([
                    'Cóctel de Cava con 6 canapés fríos y 6 calientes',
                    'Servicio de Cortador de Jamón en jardines',
                    'Individual: Surtido de Jamón y Lomo de bellota, cecina y cuña de queso',
                    'Mini ensalada de bacalao en emulsión de pisto bilbaíno',
                ]),
            },
            {
                category: 'Parrillada de Marisco',
                items: Object.freeze(['6 Langostinos Medianos del Caribe', '2 Langostinos Extra Venezolanos', '1 Zamburiña']),
            },
            {
                category: 'Pescado',
                items: Object.freeze(['Trancha de Rodaballo salvaje con patata panadera']),
            },
            {
                category: 'Carne (a elegir)',
                items: Object.freeze([
                    'Lechazo asado de Castilla con ensalada de la huerta',
                    'Taco de Entrecotte braseado al aroma de encina',
                ]),
            },
            {
                category: 'Sorbete, Postre y Bodega',
                items: Object.freeze([
                    'Sorbete de Mango natural',
                    'Pantxineta rellena de crema y nata con tulipa de chocolate y helado de mandarina (o Canutillo de Bilbao)',
                    'Rioja Crianza Bodegas Olarra, Rosado Chivite y Blanco Verdejo',
                    'Agua, Copa de Cava, Cafés y Copa de licor',
                ]),
            },
        ]),
        extras: Object.freeze(['Cortador de Jamón', 'Sorbete de Mango', 'Copa de licor']),
    },
    {
        name: 'Menú Especial Imperial',
        priceEur: 138.4,
        offerPriceEur: 123.4,
        note: 'Gran gala con hojaldre de setas Edulis y gambas de Huelva, foie micuit y solomillo trufado.',
        courses: Object.freeze([
            {
                category: 'Entremeses Individuales',
                items: Object.freeze([
                    'Tabla de ibéricos (Jamón Ibérico, Lomo de Bellota, Cecina y Cuña de queso)',
                    'Puding de Nécoras con Rape sobre pastel de puerros y hongos',
                    'Mini Paté de Foie (Micuit) con purés de Grosellas y Manzanas',
                    'Crujiente de Hojaldre relleno de Setas de temporada (Edulis) y Gambas de Huelva',
                ]),
            },
            {
                category: 'Directamente del Mar (a elegir)',
                items: Object.freeze([
                    'Milhojas de Bacalao con Txangurro al Pil-Pil sobre toque de Bizkaina',
                    'Merluza rellena de Marisco al estilo tradicional en salsa verde',
                    'Lomo de Sapito de Rape asado con patata gratinada al horno de leña',
                ]),
            },
            {
                category: 'Carne de Caserío (a elegir)',
                items: Object.freeze([
                    'Solomillo a la Plancha con aceite trufado y jardinera de verduras naturales',
                    'Cordero de Castilla asado al horno de leña con ensalada',
                    'Láminas de ganado mayor a la parrilla con guarnición y salsas',
                ]),
            },
            {
                category: 'Dulces y Bodega',
                items: Object.freeze([
                    'Especial tarta Florentina rellena de trufa con helado sobre tulipa de chocolate',
                    'Rioja Crianza Bodegas Olarra, Rosado Navarro y Blanco Rueda',
                    'Agua, Copa de Cava y Cafés',
                ]),
            },
        ]),
        extras: Object.freeze(['OFERTA INCLUIDA: 1 h de Barra Libre + 1 h de DJ Residente']),
    },
    {
        name: 'Menú Temporada',
        priceEur: 142.5,
        note: 'Cigala del Cantábrico, medio bogavante del país, almejas a la marinera y lubina salvaje.',
        courses: Object.freeze([
            {
                category: 'Aperitivos en Jardines',
                items: Object.freeze([
                    'Cóctel Tropical de piña y melón en jardines con 5 canapés fríos y 5 calientes',
                    'Cóctel de Cava y San Francisco',
                    'Almejas Gallegas en salsa a elegir (Marinera o Salsa Verde al centro de mesa)',
                ]),
            },
            {
                category: 'Marisco a la Plancha',
                items: Object.freeze(['1 Cigala del Cantábrico', '1/2 Bogavante del País', '1 Zamburiña a la plancha']),
            },
            {
                category: 'Pescado (a elegir)',
                items: Object.freeze(['Rape en salsa con patata panadera', 'Lubina salvaje braseada al punto']),
            },
            {
                category: 'Carne (a elegir)',
                items: Object.freeze([
                    'Cordero Lechal de Castilla asado a la leña',
                    'Solomillo a la Plancha con pimientos y patatas',
                    'Láminas de buey gallego a la brasa al aroma de encina',
                ]),
            },
            {
                category: 'Sorbete, Postre y Bodega',
                items: Object.freeze([
                    'Sorbete a elegir: Limón al cava, Mango, Manzana o Mandarina',
                    'Tarta Variedades de la Casa',
                    'Tinto Reserva Ondarre, Rosado Chivite y Blanco Verdejo o Txakoli bizkaino',
                    'Copa de Cava y Cafés',
                ]),
            },
        ]),
        extras: Object.freeze(['1/2 Bogavante del País', 'Txakoli bizkaino', 'Sorbete personalizado']),
    },
    {
        name: 'Menú Vasco',
        priceEur: 153,
        offerPriceEur: 138,
        note: 'La esencia de la cocina vasca: rape a la bilbaína o chuleta de 500g a la brasa, con 2h barra libre y DJ.',
        courses: Object.freeze([
            {
                category: 'Cóctel de Gala & Entremeses',
                items: Object.freeze([
                    'Cóctel de gala: 5 Cucharas + 1 Brocheta + 1 Hojaldre + 1 Fritura + Mesa de Quesos variados',
                    'Servicio de Cortador de Jamón',
                    'Ventresca de bonito de Santoña con anchoas y pimientos asados',
                    'Foie Micuit con pasas y nueces',
                ]),
            },
            {
                category: 'Directamente del Mar (a elegir)',
                items: Object.freeze([
                    'Milhojas de Bacalao con Txangurro al Pil-Pil sobre toque del Chef',
                    'Rape salvaje a la brasa con Bilbaína tradicional',
                ]),
            },
            {
                category: 'Carne a la Brasa de Encina (a elegir)',
                items: Object.freeze([
                    'Láminas de Solomillo y Hongos con pastel de patata, beicon y pimientos asados al aroma de Oporto',
                    'Chuleta (500 gr) a la brasa de encina con patatas y pimientos',
                ]),
            },
            {
                category: 'Dulces Vascos y Bodega Reserva',
                items: Object.freeze([
                    'Sorbete a gusto del cliente (Limón al cava, Mango, Manzana, Mandarina)',
                    'Pantxineta de Crema y Nata, Canutillo de Bilbao, Goxua o Tarta Nupcial',
                    'Rioja Reserva, Txakoli bizkaino, Agua, Copa de Cava, Cafés y Licor (Escocés o Valenciano)',
                ]),
            },
        ]),
        extras: Object.freeze([
            'OFERTA INCLUIDA: 2 h de Barra Libre + 2 h de DJ Residente',
            'Decoración Floral en mesas',
            'Degustación nupcial para 6 comensales',
            'Minutas personalizadas y protocolo de salón',
        ]),
    },
    {
        name: 'Menú Ezkertza',
        priceEur: 155,
        note: 'Mariscada noble con bogavante del Cantábrico y chuletón de 1 Kg para compartir.',
        courses: Object.freeze([
            {
                category: 'Cóctel Tropical & Rincón Gourmet',
                items: Object.freeze([
                    'Cóctel en jardines (45 min): 5 canapés fríos y 5 calientes con bebidas variadas',
                    'Rincón selecto de Anchoas y Mesa de Quesos afinados',
                    'Cortador de Jamón profesional',
                ]),
            },
            {
                category: 'Variedad de Marisco a la Brasa',
                items: Object.freeze([
                    '1/2 Bogavante del Cantábrico',
                    '1 Cigala del Cantábrico a la plancha con aceite de brasa natural',
                    '2 Langostinos Extra Venezolanos',
                    '4 Gambas Blanquilla de Huelva',
                    'Almeja fina gallega (al centro: plancha con refrito o salsa verde/marinera)',
                ]),
            },
            {
                category: 'Pescado Noble (a elegir)',
                items: Object.freeze([
                    'Merluza rellena de Marisco al estilo tradicional',
                    'Lomo de Sapito de Rape asado con patata gratinada al horno de leña',
                    'Milhojas de Bacalao con Txangurro al Pil-Pil',
                ]),
            },
            {
                category: 'Carnes Nobles (a elegir)',
                items: Object.freeze([
                    'Chuletón de 1 Kg con ensalada de la huerta, patatas y pimientos asados',
                    'Solomillo a la plancha con aceite trufado y jardinera natural',
                ]),
            },
            {
                category: 'Repostería y Bodega Gran Reserva',
                items: Object.freeze([
                    'Sorbete a gusto del comensal',
                    'Especial tarta de hojaldre rellena de trufa con helado sobre tulipa de chocolate',
                    'Rioja Reserva Ondarre, Rosado Navarro y Txakoli bizkaino',
                    'Copa de Cava, Cafés y Combinado de sobremesa',
                ]),
            },
        ]),
        extras: Object.freeze(['Chuletón de 1 Kg', '1/2 Bogavante del Cantábrico', 'Rincón de Anchoas y Quesos']),
    },
    {
        name: 'Menú Caserío Ezkertza Beko (Cumbre Gastronómica)',
        priceEur: 173,
        note: 'La experiencia de 7 estrellas: pulpo a la brasa, tartar de vieiras o atún rojo, lubina con tempura y Champagne Möet & Chandon.',
        courses: Object.freeze([
            {
                category: 'Recepción de Alta Cocina en Jardines',
                items: Object.freeze([
                    'Cortador de Jamón ibérico de bellota o Salmón noruego',
                    'Mesa de Quesos artesanos del País Vasco y Pirineos',
                    'Brochetas: Langostinos en tempura y Pulpo con delicias de Mango',
                    'Mini-tostas de Anchoa y pimiento asado, Queso de cabra con miel y Wagyu',
                    'Mini talo con Txistorra de Arbizu o Morcilla de Beasain',
                    'Huevo a baja temperatura sobre parmentier con Hongos, Setas o Mollejas',
                    'Gazpacho con tartar de Vieiras o Gambas',
                ]),
            },
            {
                category: 'Mesa Individual de Autor (a elegir)',
                items: Object.freeze([
                    'Pulpo a la brasa con migas de carbón de encina y pimentón de la Vera',
                    'Tartar de Vieiras del Cantábrico o de Atún Rojo de almadraba',
                    'Carpaccio de Carabineros con emulsión ali-oli suave o yogur artesano',
                    'Txangurro a la Donostiarra tradicional al horno',
                    'Ensalada templada de Bogavante del Cantábrico',
                    'Ensalada de Perdiz escabechada',
                ]),
            },
            {
                category: 'Pescado de Lonja',
                items: Object.freeze([
                    'Lubina salvaje con verduritas en tempura sobre cremoso aterciopelado de coliflor',
                ]),
            },
            {
                category: 'Carne Suprema a la Brasa (a elegir)',
                items: Object.freeze([
                    'Chuletón de 1 Kg a la brasa de encina al gusto exacto del comensal',
                    'Láminas de solomillo braseadas con sal marina en escamas',
                ]),
            },
            {
                category: 'Postre de Maestro Pastelero & Champagne Möet & Chandon',
                items: Object.freeze([
                    'Variedad de alta repostería artesana de la casa',
                    'Rioja Reserva, Txakoli de caserío, Agua mineral',
                    'Champagne Möet & Chandon Brut Imperial',
                    'Cafés y digestivos de autor',
                ]),
            },
        ]),
        extras: Object.freeze([
            'Champagne Möet & Chandon incluido',
            'Tartar de atún rojo / carpaccio de carabineros',
            'Chuletón 1 Kg de raza a la brasa',
            'Experiencia gastronómica Michelin sin límites',
        ]),
    },
] as const);

/**
 * Menú de Sustitución Vegana de Alta Cocina (Dossier Oficial Eduardo Martínez).
 */
export const OTZARRETA_VEGAN_MENU = Object.freeze({
    name: 'Menú Degustación Vegano de Autor',
    subtitle: 'Cocina vegetal contemporánea basada en producto de caserío y huerta vasca',
    priceEur: 95,
    courses: Object.freeze([
        'Ensalada refrescante de Frutas Tropicales seleccionadas',
        'Espárragos gruesos de Navarra con vinagreta de chalota y hierbas frescas',
        'Boletus Edulis salteados al punto con ajito tierno o Cuscús de Calabaza asada',
        'Parrillada de verduritas del tiempo al carbón vegetal',
        'Ravioli artesano de Espinacas de huerta con emulsión de piñones',
        'Calabacín relleno de Pisto tradicional vasco confitado a fuego lento',
        'Risotto cremoso de Verduras de temporada con caldo vegetal reducido',
        'Postre: Cesta de Chocolate amargo con Macedonia de Frutas naturales de caserío',
    ]),
});

/**
 * Menús de Comuniones y Festejos Familiares (2025/2026 y 2027).
 */
export const OTZARRETA_COMMUNION_MENUS = Object.freeze([
    {
        name: 'Menú Gorbea',
        price2026Eur: 58,
        price2027Eur: 65,
        summary: 'Jamón ibérico, puding de cabracho, mousse de pato, 4 langostinos plancha, media merluza rellena de marisco y medias láminas de buey. Tarta San Marcos.',
    },
    {
        name: 'Menú Unbe',
        price2026Eur: 67,
        price2027Eur: 70,
        summary: 'Ibéricos de bellota, fritos de la casa, 6 langostinos del Cantábrico, Merluza a la Koskera y Entrecot a la plancha con guarnición. Tarta San Marcos.',
    },
    {
        name: 'Menú Serantes',
        price2026Eur: 77,
        price2027Eur: 77,
        summary: 'Entremeses ibéricos cortados a cuchillo, marisco a la plancha (gambas, langostinos y almejas en salsa verde), bacalao o lubina, y cordero lechal asado o solomillo a la brasa.',
    },
    {
        name: 'Menú Akarlanda',
        price2026Eur: 90,
        price2027Eur: 90,
        summary: 'Ibéricos de bellota cortados a cuchillo, ensalada de ventresca con anchoas, 6 gambas blancas, 1 cigala y 4 langostinos, rape a la brasa con almejas y medallones de solomillo.',
    },
    {
        name: 'Menú Paloma Comunión',
        price2026Eur: 52,
        price2027Eur: 55,
        summary: 'Paleta de Jabugo, espárragos de Tudela dos salsas, puding de nécoras y rape, pimiento relleno de bacalao, merluza rellena de marisco o entrecot a la plancha.',
    },
    {
        name: 'Menú Niños & Infantil',
        price2026Eur: 37,
        price2027Eur: 37,
        platoCombinadoEur: 25,
        summary: 'Fritos variados, ibéricos, filete de ternera, merluza rebozada o solomillo con patatas fritas. Helado o tarta artesana.',
    },
]);

/**
 * Menús de Grupos & Empresa 2025-2026 (Para 8 a 50 comensales).
 */
export const OTZARRETA_GROUP_MENUS = Object.freeze([
    {
        name: 'Menú Grupos 1',
        priceEur: 40,
        summary: 'Mousse de foie, ensalada de cogollos, pudin de nécoras, marisco a la plancha, bacalao a la bizkaina o entrecot a la parrilla, tarta San Marcos y bodega crianza.',
    },
    {
        name: 'Menú Grupos 2',
        priceEur: 44,
        summary: 'Mousse de oca, ensalada de ventresca, ibéricos, volován de setas y gambas, media merluza en salsa verde y medio entrecot a la parrilla, pantxineta de crema.',
    },
    {
        name: 'Menú Grupos 3',
        priceEur: 49,
        summary: 'Ensalada de bonito del norte, jamón y lomo ibérico, 6 langostinos extra, fritos de autor, rape al horno o cordero lechal asado de Castilla.',
    },
    {
        name: 'Menú Grupos 4',
        priceEur: 61,
        summary: 'Jamón de bellota, ensalada de pulpo, vieira gratinada a la leña, lenguado relleno de txangurro o solomillo al Gorgonzola, bodega Ondarre Reserva.',
    },
    {
        name: 'Menú Grupos 5',
        priceEur: 64,
        summary: 'Aperitivos de bienvenida con cóctel tropical, ventresca arrantzale, media merluza en salsa mariscada y medias láminas de buey con pil-pil de hongos, tarta Florentina.',
    },
    {
        name: 'Menú Grupos 6 (Gran Banquete)',
        priceEur: 71,
        summary: 'Ensalada de bogavante con verduras, jamón y lomo ibérico, hojaldre relleno de txangurro, mollejitas con hongos, lomos de merluza con piquillos y solomillo a la brasa.',
    },
]);

/**
 * Servicios y Fórmulas de Exclusividad Sancionados por Eduardo Martínez.
 */
export const OTZARRETA_ADDITIONAL_SERVICES = Object.freeze({
    exclusivityPremium: {
        title: 'Exclusividad Premium de Caserío',
        priceEur: 3000,
        durationHours: 3,
        description: 'Todo incluido hasta las 12:00 de la noche con DJ Residente, barra libre y recena artesana. Discoteca hasta las 6:00 de la madrugada (el amanecer) sin recargo por hora.',
    },
    barrasLibres: Object.freeze([
        { label: 'Barra Libre Estándar', pricePerPersonHourEur: 15, promo: 'Oferta especial 3x2 en horas' },
        { label: 'Cóctel Aperitivo Ampliado', pricePerPersonEur: 8 },
        { label: 'Canapés o Cucharitas Adicionales (5 uds)', pricePerPersonEur: 8.5 },
    ]),
    ceremoniaYProduccion: Object.freeze([
        { service: 'Carpas para Ceremonia Civil con Oficiante y Audifonía homologada', fromPriceEur: 500 },
        { service: 'Aurresku de Honor Tradicional', fromPriceEur: 400 },
        { service: 'Servicio de DJ Residente en Sala (3 horas)', fromPriceEur: 350 },
        { service: 'Orquesta Tradicional / Trikitixa', fromPriceEur: 800 },
        { service: 'Cortador Profesional de Jamón (servicio de corte)', fromPriceEur: 250 },
        { service: 'Coches Clásicos de Colección con Chófer', fromPriceEur: 600 },
        { service: 'Servicio de Autobús para Invitados', fromPriceEur: 550 },
        { service: 'Candy Bar & Photocall', fromPriceEur: 250 },
        { service: 'Recenas de Madrugada (Opciones A, B, C)', prices: '10 € / 15 € / 20 € por persona' },
    ]),
});

/** Fotografías Oficiales Verificadas del Caserío Ezkertza Berria (Derio). */
export const OTZARRETA_PHOTOS = Object.freeze({
    hero: '/images/ezkertza-berria/ezkertza-hero-img0034.jpg',
    logo: '/images/ezkertza-berria/ezkertza-logo.jpg',
    firmaEduardo: '/images/ezkertza-berria/ezkertza-firma-eduardo.jpg',
    patioGala: '/images/ezkertza-berria/ezkertza-terraza-chillout.jpg',
    brasaPescado: '/images/ezkertza-berria/ezkertza-pescado-lonja.jpg',
    facade: '/images/ezkertza-berria/ezkertza-fachada.jpg',
    diningHall: '/images/ezkertza-berria/ezkertza-salon-eventos.jpg',
    comedorGala: '/images/ezkertza-berria/ezkertza-comedor-gala.jpg',
    mesaImperial: '/images/ezkertza-berria/ezkertza-mesa-imperial.jpg',
    terrazaChillout: '/images/ezkertza-berria/ezkertza-terraza-chillout.jpg',
    jardines: '/images/ezkertza-berria/ezkertza-jardines.jpg',
    bodaCivil: '/images/ezkertza-berria/ezkertza-boda-civil.jpg',
    ceremoniaJardin: '/images/ezkertza-berria/ezkertza-ceremonia-jardin.jpg',
    novios: '/images/ezkertza-berria/ezkertza-novios.jpg',
    columpiosInfantil: '/images/ezkertza-berria/ezkertza-columpios-infantil.jpg',
    accesibilidad: '/images/ezkertza-berria/ezkertza-accesibilidad.jpg',
    caserioAntiguo: '/images/ezkertza-berria/ezkertza-foto-historica.jpg',
    pescadoLonja: '/images/ezkertza-berria/ezkertza-pescado-lonja.jpg',
    carneBrasa: '/images/ezkertza-berria/ezkertza-carne-brasa.jpg',
    degustacionPlato: '/images/ezkertza-berria/ezkertza-degustacion-plato.jpg',
    bodegaVino: '/images/ezkertza-berria/ezkertza-bodega-vino.jpg',
    salones: '/images/ezkertza-berria/ezkertza-comedor-gala.jpg',
});

/**
 * Páginas de la Carta Virtual Oficial (Visor Flipbook de Nuestra Carta + Menús Especiales).
 */
export const EZKERTZA_VIRTUAL_CARTA_PAGES = Object.freeze([
    { page: 1, title: 'Entrantes Fríos, Calientes y Mariscos', image: '/images/ezkertza-berria/carta-virtual-1.jpg' },
    { page: 2, title: 'Arroces, Pescados a la Brasa y en Salsa', image: '/images/ezkertza-berria/carta-virtual-2.jpg' },
    { page: 3, title: 'Carnes a la Brasa y Carnes en Salsa', image: '/images/ezkertza-berria/carta-virtual-3.jpg' },
    { page: 4, title: 'Postres y Tartas Caseras', image: '/images/ezkertza-berria/carta-virtual-4.jpg' },
    { page: 5, title: 'Menú Chuletón (Lunes a Viernes · 30 €)', image: '/images/ezkertza-berria/carta-virtual-5.jpg' },
    { page: 6, title: 'Bodega · Vinos Tintos D.O. Rioja Crianza y Reserva', image: '/images/ezkertza-berria/carta-virtual-6.jpg' },
    { page: 7, title: 'Bodega · Magnum, Ribera del Duero, Bierzo, Toro y Oporto', image: '/images/ezkertza-berria/carta-virtual-7.jpg' },
    { page: 8, title: 'Bodega · Vinos Rosados, Blancos, Albariños y Txakolis', image: '/images/ezkertza-berria/carta-virtual-8.jpg' },
    { page: 9, title: 'Bodega · Cavas y Champagnes', image: '/images/ezkertza-berria/carta-virtual-9.jpg' },
    { page: 10, title: 'Menú Degustación Oficial (29,90 € IVA incl.)', image: '/images/ezkertza-berria/menu-degustacion-oficial.jpg' },
    { page: 11, title: 'Menú Ejecutivo Oficial (25,00 € IVA incl.)', image: '/images/ezkertza-berria/menu-ejecutivo-oficial.jpg' },
    { page: 12, title: 'Menú Fin de Semana Oficial (40,00 € IVA incl.)', image: '/images/ezkertza-berria/menu-findesemana-oficial.jpg' },
]);

/**
 * La Carta Completa de Restaurante Ezkertza Berria (Derio) — Extraída bit a bit (IVA incluido).
 */
export const EZKERTZA_A_LA_CARTA_SECTIONS = Object.freeze([
    {
        category: 'Entrantes Fríos',
        items: Object.freeze([
            { name: 'Jamón Ibérico de Bellota', priceLabel: '22,00 €' },
            { name: 'Lomo Ibérico de Bellota', priceLabel: '20,00 €' },
            { name: 'Pizarra de Ibéricos', priceLabel: '18,00 €' },
            { name: 'Foie de Hígado de Pato', priceLabel: '18,00 €' },
            { name: 'Espárragos especiales 2 salsas (D.O. Navarra)', priceLabel: '16,00 €' },
            { name: 'Ensalada Mixta', priceLabel: '10,00 €' },
            { name: 'Ensalada de Pimientos del Piquillo con Ventresca de Bonito y Anchoas', priceLabel: '20,00 €' },
            { name: 'Ensalada de Canónigos, Frutos secos y Fundido de Queso de cabra', priceLabel: '19,00 €' },
            { name: 'Ensalada de Lechuga y Cebolleta', priceLabel: '6,50 €' },
        ]),
    },
    {
        category: 'Entrantes Calientes',
        items: Object.freeze([
            { name: 'Pimientos verdes del País', priceLabel: '9,00 €' },
            { name: 'Croquetas variadas: Jamón, Langostinos, Boletus (12 unid.)', priceLabel: '14,00 €' },
            { name: 'Pulpo a la Gallega', priceLabel: '20,50 €' },
            { name: 'Mollejas de Cordero salteadas, con ajo y pan rallado (Provenzal)', priceLabel: '17,00 €' },
            { name: 'Revuelto de Boletus con Foie fresco a la plancha', priceLabel: '21,00 €' },
            { name: 'Consomé al gusto', priceLabel: '7,00 €' },
            { name: 'Sopa de pescado (Especialidad de la casa)', priceLabel: '16,00 €' },
            { name: 'Pochas blancas de Casa con Almejas en salsa verde', priceLabel: '16,00 €' },
            { name: 'Arroz caldoso con Bogavante (de encargo)', priceLabel: '30,00 €' },
        ]),
    },
    {
        category: 'Mariscos y Arroces',
        items: Object.freeze([
            { name: 'Gambas de Huelva a la plancha (12 unid.)', priceLabel: '24,00 €' },
            { name: 'Langostinos Extra (6 unid.)', priceLabel: '23,00 €' },
            { name: 'Quisquillón', priceLabel: '20,00 €' },
            { name: 'Almejas: Plancha / Marinera / Salsa verde', priceLabel: '25,00 €' },
            { name: 'Bogavante de país', priceLabel: '75,00 €' },
            { name: 'Txangurro', priceLabel: '22,00 €' },
            { name: 'Vieira (unidad)', priceLabel: '10,00 €' },
            { name: 'Zamburiña normal (5,00 €) / Especial', priceLabel: '8,50 €' },
            { name: 'Parrillada de mariscos (por encargo, 2 personas: Bogavante, 4 zamburiñas, 2 nécoras, 6 langostinos, almejas)', priceLabel: '100,00 €' },
            { name: 'Paella mixta (por encargo, 2 personas)', priceLabel: '50,00 €' },
            { name: 'Paella de mariscos (por encargo, 2 personas)', priceLabel: '80,00 €' },
            { name: 'Pan artesano (1,50 €) / Pan sin Gluten', priceLabel: '2,50 €' },
        ]),
    },
    {
        category: 'Pescados a la Brasa',
        items: Object.freeze([
            { name: 'Cogote de Merluza (1/2)', priceLabel: '19,00 €' },
            { name: 'Bonito del Norte (en Temporada)', priceLabel: '20,00 €' },
            { name: 'Rodaballo salvaje a la brasa con toque de oro líquido a la Bilbaína (kg.)', priceLabel: 's/mercado' },
            { name: 'Lubina salvaje (por ración)', priceLabel: '25,00 €' },
            { name: 'Rape pequeño / Sapito (por ración)', priceLabel: '25,00 €' },
            { name: 'Besugo o Rey (por encargo)', priceLabel: 's/mercado' },
        ]),
    },
    {
        category: 'Pescados a la Plancha o en Salsa',
        items: Object.freeze([
            { name: 'Merluza a la Romana', priceLabel: '17,00 €' },
            { name: 'Merluza en Salsa verde con Almejas y Gambas', priceLabel: '20,00 €' },
            { name: 'Bonito con Tomate o Encebollado (en Temporada)', priceLabel: '20,00 €' },
            { name: 'Lomo de Merluza con Kokotxas en Salsa verde', priceLabel: '31,00 €' },
            { name: 'Lomo de Merluza con Almejas en Salsa verde', priceLabel: '23,00 €' },
            { name: 'Rape a la plancha con refrito de ajos', priceLabel: '25,00 €' },
            { name: 'Bacalao a la Bizkaina', priceLabel: '22,00 €' },
            { name: 'Bacalao al Pil-pil', priceLabel: '22,00 €' },
            { name: 'Begi Haundi en salsa txipirona o a la plancha con algas marinas', priceLabel: '22,00 €' },
        ]),
    },
    {
        category: 'Carnes a la Brasa de Encina',
        items: Object.freeze([
            { name: 'Chuleta de Ganado Mayor de los pastos verdes de Galicia (Kg.)', priceLabel: '45,00 €' },
            { name: 'Chuletón maduración 45 días a la brasa (Kg.)', priceLabel: '65,00 €' },
            { name: 'Solomillo de Ternera a la brasa o plancha', priceLabel: '23,50 €' },
            { name: 'Entrecot de Añojo a la brasa', priceLabel: '20,50 €' },
            { name: 'Chuletillas de Cordero Lechal', priceLabel: '22,10 €' },
        ]),
    },
    {
        category: 'Carnes en Salsa y Horno de Leña',
        items: Object.freeze([
            { name: 'Solomillo a la Pimienta verde o Pimienta negra', priceLabel: '25,00 €' },
            { name: 'Solomillo al Roquefort', priceLabel: '26,00 €' },
            { name: 'Entrecot a la Pimienta verde o Pimienta negra', priceLabel: '21,50 €' },
            { name: 'Entrecot al Roquefort', priceLabel: '22,10 €' },
            { name: 'Rabo de Buey estofado a la antigua con reducción de Rioja Alta (de encargo)', priceLabel: '21,00 €' },
            { name: 'Cordero Lechal de Castilla al horno tradicional con carbón de encina (de encargo)', priceLabel: '26,00 €' },
            { name: 'Cochinillo al horno de leña (de encargo)', priceLabel: '25,00 €' },
            { name: 'Carrilleras de Ternera en su jugo (de encargo)', priceLabel: '22,00 €' },
            { name: 'Salsas adicionales (Roquefort, Pimienta verde o negra, ali oli, mostaza)', priceLabel: '1,70 €' },
        ]),
    },
    {
        category: 'Postres y Tartas Caseras',
        items: Object.freeze([
            { name: 'Tarta de Hojaldre casera', priceLabel: '8,00 €' },
            { name: 'Tarta de Manzana artesana', priceLabel: '8,00 €' },
            { name: 'Tarta de Queso casera con frutos rojos', priceLabel: '8,00 €' },
            { name: 'Tarta de Chocolate', priceLabel: '8,00 €' },
            { name: 'Tarta San Marcos', priceLabel: '8,00 €' },
            { name: 'Tarta de Pastel de Arroz vasco', priceLabel: '8,00 €' },
            { name: 'Arroz con leche casero a la canela', priceLabel: '8,00 €' },
            { name: 'Cuajada (Mamia) de leche de oveja', priceLabel: '8,00 €' },
            { name: 'Pantxineta casera con Helado', priceLabel: '8,00 €' },
            { name: 'Profiteroles caseros', priceLabel: '8,00 €' },
            { name: 'Torrija caramelizada estilo Ezkertza Berria', priceLabel: '8,00 €' },
            { name: 'Brownie de Chocolate / Trufas con nata', priceLabel: '8,00 €' },
            { name: 'Copa de Helado (3 sabores) / Sorbete de Limón', priceLabel: '8,00 €' },
            { name: 'Escocés / Irlandés / Valenciano', priceLabel: '8,00 €' },
        ]),
    },
]);

/**
 * Bodega Oficial de Restaurante Ezkertza Berria (Derio) — Extraída bit a bit.
 */
export const EZKERTZA_WINE_CELLAR = Object.freeze([
    {
        category: 'D.O. Rioja Crianza',
        wines: Object.freeze([
            { name: 'Viña Salceda / Viña Pomal / Cerro Añón (Recomendados)', priceLabel: '15,00 €' },
            { name: 'Luis Cañas Crianza', priceLabel: '18,00 €' },
            { name: 'Piérola Crianza', priceLabel: '19,00 €' },
            { name: 'Campillo Crianza', priceLabel: '20,00 €' },
            { name: 'Viña Alberdi Crianza', priceLabel: '23,00 €' },
            { name: 'Ostatu Selección / Altun La Cicatera Garnacha 2020 / Viña Pomal Garnacha 100%', priceLabel: '25,00 €' },
            { name: 'Muga Crianza', priceLabel: '27,00 €' },
        ]),
    },
    {
        category: 'D.O. Rioja Reserva & Magnum',
        wines: Object.freeze([
            { name: 'San Cristóbal Reserva / Marqués de Vargas 2014', priceLabel: '24,00 €' },
            { name: 'Ondarre Reserva', priceLabel: '25,00 €' },
            { name: 'Campillo Reserva', priceLabel: '27,00 €' },
            { name: 'Viña Arana Reserva', priceLabel: '29,00 €' },
            { name: 'Remelluri Reserva', priceLabel: '30,00 €' },
            { name: 'Viña Ardanza Reserva', priceLabel: '37,00 €' },
            { name: 'Roda I / Imperial Reserva / Sierra Cantabria Cuvée', priceLabel: '39,00 €' },
            { name: 'Magnum: Cerro Añón (35 €) · Marqués de Vitoria (35 €) · Alberdi (44 €) · Ramón Bilbao (47 €) · Edición Especial (52 €)', priceLabel: '35–52 €' },
            { name: 'Medias botellas: 1/2 Alberdi (12,50 €) · 1/2 Luis Cañas (12,50 €) · 1/2 Campillo (13,50 €)', priceLabel: '12,50–13,50 €' },
        ]),
    },
    {
        category: 'D.O. Ribera del Duero, Bierzo, Toro y Oporto',
        wines: Object.freeze([
            { name: 'Quinta Tarsus Crianza', priceLabel: '20,00 €' },
            { name: 'Vega Real El Empecinado', priceLabel: '23,00 €' },
            { name: 'Dominio del Pidio', priceLabel: '25,00 €' },
            { name: 'Pago de Carraovejas Crianza 2018 / Pago de Anguix', priceLabel: '45,00 €' },
            { name: 'Alión (Vega-Sicilia)', priceLabel: '65,00 €' },
            { name: 'Vega-Sicilia "Valbuena 5º"', priceLabel: '140,00 €' },
            { name: 'Vega-Sicilia "Único"', priceLabel: '315,00 €' },
            { name: 'D.O. Bierzo: Dominio de Tares Cepas Viejas (24 €) · D.O. Toro: Almirez (27 €)', priceLabel: '24–27 €' },
            { name: 'Oporto: Graham’s 30 años (110,00 €) · Graham’s 40 años (150,00 €)', priceLabel: '110–150 €' },
        ]),
    },
    {
        category: 'Rosados, Blancos, Albariños, Txakolis, Cavas y Champagnes',
        wines: Object.freeze([
            { name: 'Rosados: Peñascal (9 €) · Chivite Navarro (10 €) · Marqués de Cáceres / Cresta Rosa / Moscato (13 €)', priceLabel: '9–13 €' },
            { name: 'Albariños: Gundian (15 €) · Pazo San Mauro (20 €) · Mar de Frades (21 €)', priceLabel: '15–21 €' },
            { name: 'Txakolinas: Txomin Etxaniz (17 €) · Señorío de Otxaran Bizkaiko Txakolina (21 €) · Gorka Izaguirre (22 €) · K25 (35 €)', priceLabel: '17–35 €' },
            { name: 'Blancos & Sidra: Astigarraga Sidra (8 €) · Raimat Chardonnay (15 €) · Viña Esmeralda (15,50 €)', priceLabel: '8–15,50 €' },
            { name: 'Cavas: Anna de Codorníu Brut Reserva (22,00 €) · Juvé & Camps Brut (31,00 €)', priceLabel: '22–31 €' },
            { name: 'Champagnes: Taittinger Brut R. SU (58,00 €) · Moët & Chandon (58,00 €) · Veuve Clicquot (67,00 €)', priceLabel: '58–67 €' },
        ]),
    },
]);

/**
 * Menús Especiales de Diario y Fin de Semana publicados en ezkertzaberria.com (Derio).
 */
export const EZKERTZA_DAILY_AND_SPECIAL_MENUS = Object.freeze([
    {
        id: 'menu-degustacion',
        name: 'Menú Degustación Oficial',
        priceEur: 29.9,
        taxIncluded: true,
        schedule: 'Disponible todos los días para que lo pruebes todo',
        image: '/images/ezkertza-berria/menu-degustacion-oficial.jpg',
        courses: Object.freeze([
            'Aperitivo del Chef',
            'Entrante frío: Mousse de oca con sus tostas y lágrimas de purés',
            'Entrante caliente: Hojaldre relleno de crema de Setas y Gambas',
            'Marisco: Langostinos Extras a la plancha del Cantábrico',
            'La Mar: Chipirones de Potera a la plancha encebollados',
            'De la Tierra: Solomillo a la plancha con patatas y pimientos',
            'Dulce: Pantxineta casera con helado',
            'Bebidas: Copa de vino por persona (Tinto, Blanco Rueda, Rosado), servicio de pan y botella de agua cada 2 personas',
        ]),
    },
    {
        id: 'menu-ejecutivo',
        name: 'Menú Ejecutivo',
        priceEur: 25,
        taxIncluded: true,
        schedule: 'De Lunes a Viernes para los más exigentes',
        image: '/images/ezkertza-berria/menu-ejecutivo-oficial.jpg',
        courses: Object.freeze([
            'Aperitivo de temporada a la plancha: Langostinos del Cantábrico escoltados por zamburiña gallega',
            'Entrante a elegir: Ensalada de tacos de bonito del norte al estilo Ezkertza Berria · Crepes de boletus edulis de temporada · Mousse de pato caramelizado con pan de pasas y nueces · Garbanzos de León con Bogavante del país · Alcachofas de Tudela en salsa verde',
            'Plato Principal a elegir: Entrecot a la plancha (punto cliente) con piquillos · Carrilleras melosas con salsa de La Rioja Alta · Merluza del Cantábrico a la plancha estilo Bilbaína · Lomos de rape al horno o plancha con panadera',
            'Postre a elegir: Mamia (cuajada) de leche de cabra con frutos del bosque · Tarta florentina o de zanahoria · Pantxineta tradicional con crema y nata · Torrija caramelizada estilo Ezkertza Berria · Zumo de naranja natural',
            'Bebidas variadas: Tinto Crianza Rioja, Rueda o Rosado, refrescos o cerveza',
        ]),
    },
    {
        id: 'menu-fin-de-semana',
        name: 'Menú Fin de Semana · Sugerencias del Chef',
        priceEur: 40,
        taxIncluded: true,
        schedule: 'Sábados, Domingos y Festivos',
        image: '/images/ezkertza-berria/menu-findesemana-oficial.jpg',
        courses: Object.freeze([
            'Aperitivo de temporada: Dúo de Langostinos con Zamburiña Gallega a la plancha',
            'Primeros a elegir: Ensalada de Taco de Bonito · Surtido en Pizarra de Ibéricos (jamón, lomo, chorizo, queso) · Dúo de Crepes de Boletus Edulis · Sopa de Pescado al estilo Arrantzale Ezkertza Berria · Pochas de Navarra con Almejas gallegas · Setas de cultivo a la crema de jabugo · Pote de Fabada Asturiana a la sidra · Almejas de Galicia a la sartén a la marinera',
            'Principal a elegir: Láminas de Rape plancha/horno a la Bilbaína · Merluza del Cantábrico rellena de Marisco en salsa Mariscada · Cordero Asado de Castilla al agua con ensalada · Entrecote Añojo de Ternera gallego con pimientos · Txuleta Gallega 45 días maduración brasa/plancha (+20 € suplemento 1 kg)',
            'Postres a elegir: Pantxineta rellena de nata y crema · Cuenco de Arroz con leche casero a la canela · Torrija Caramelizada Ezkertza Berria · Mamia cuajada de oveja con nueces y miel · Copa de Helados · Dúo de Piña y Kiwi · Tarta de queso casera con frutos rojos · Zumo de naranja natural',
            'Bebidas incluidas: Servicio de pan, agua, cerveza, refresco, Vino Tinto Crianza, Blanco Rueda, Lambrusco o Rosado Navarro',
        ]),
    },
    {
        id: 'menu-chuleton',
        name: 'Menú Chuletón a la Brasa',
        priceEur: 30,
        taxIncluded: true,
        schedule: 'De Lunes a Viernes (mínimo 2 personas)',
        image: '/images/ezkertza-berria/carta-virtual-5.jpg',
        courses: Object.freeze([
            'Pimientos verdes del país',
            'Ensalada de Lechuga y Cebolleta tierna',
            'Patatas fritas caseras',
            'Chuleta Gallega a la Brasa de encina',
            'Botella Faustino Blanco Chardonnay (incluida para 2 personas)',
        ]),
    },
]);

/**
 * Extras y Normativa Oficial de Comuniones (Página 8 de los PDFs de Comuniones 2025-2027).
 */
export const EZKERTZA_COMMUNION_EXTRAS_AND_RULES = Object.freeze({
    maxDiningRoomTime: '19:00 horas (Hora máxima de uso del comedor)',
    maxPartyAndDiscoTime: '22:00 horas (Castillo hinchable o Mago y Discoteca hasta las 22:00 h)',
    childCommunionRule: 'El niño o niña que celebra la comunión computa como adulto; niños de 0 a 5 años disponen de Plato Combinado (26 € + IVA) y hasta 11 años de Menú Especial Niños (38 € + IVA).',
    sgaeNote: 'SGAE y AGEDI no incluidos en los precios.',
    extras: Object.freeze([
        { name: 'Recena de Comunión (Pincho de tortilla, pulga de jamón, pulga de lomo, sándwich mixto y vegetal)', priceLabel: '12 € + IVA / persona (u opción por cantidad de dinero)' },
        { name: 'Bebidas Varias (Vino Tinto, Blanco y Agua 1/6)', priceLabel: '8 € + IVA / persona (u opción por lo que pidan)' },
        { name: 'Candy Bar (Carro con gominolas y dulces variados)', priceLabel: '350 € + IVA' },
        { name: 'Fuente de Chocolate (Con frutas naturales y gominolas)', priceLabel: '400 € + IVA' },
        { name: 'Espectáculo de Mago (1 Hora)', priceLabel: '400 € + IVA' },
        { name: 'Animación de Payasos (1 Hora)', priceLabel: '450 € + IVA' },
        { name: 'Proyección de Vídeos y Sonido', priceLabel: '100 € + IVA' },
    ]),
});

/**
 * Horarios Oficiales de Apertura en Derio (Abiertos los 7 días de la semana).
 */
export const EZKERTZA_OPENING_HOURS = Object.freeze([
    { days: 'Lunes a Jueves', hours: '09:30 – 20:30 h' },
    { days: 'Viernes y Sábado', hours: '09:30 – 23:00 h' },
    { days: 'Domingo', hours: '10:30 – 20:30 h' },
]);

/**
 * Instalaciones Oficiales del Caserío Ezkertza Berria en Derio (ezkertzaberria.com/instalaciones/).
 */
export const EZKERTZA_INSTALLATIONS = Object.freeze([
    {
        code: '01',
        title: 'Amplios Comedores & Terraza Chill Out',
        description: 'Amplios comedores climatizados en un caserío del siglo XX y una magnífica terraza y zona Chill Out donde desayunar, tomar un aperitivo o degustar cócteles y combinados con total intimidad.',
        image: '/images/ezkertza-berria/ezkertza-terraza-chillout.jpg',
    },
    {
        code: '02',
        title: 'Amplio Parking Gratuito & Zona Infantil con Columpios',
        description: 'Situado a 8 minutos de Bilbao y a 5 minutos del Aeropuerto, con parking privado gratuito de más de 120 plazas (apto para autobuses) y campa verde segura con columpios y zona de juegos para niños.',
        image: '/images/ezkertza-berria/ezkertza-columpios-infantil.jpg',
    },
    {
        code: '03',
        title: 'Accesibilidad Total, Ascensor & Pet-Friendly',
        description: 'Recinto totalmente adaptado para personas con diversidad funcional con ascensor interior, múltiples cambiadores de bebés y tronas, zona Wi-Fi en interior y exterior y mascotas bienvenidas.',
        image: '/images/ezkertza-berria/ezkertza-accesibilidad.jpg',
    },
    {
        code: '04',
        title: 'Jardines para Bodas Civiles & Exclusividad',
        description: 'Entorno natural rodeado de verde donde celebrar ceremonias civiles al aire libre con carpa, oficiante y audifonía, personalización total del banquete y privacidad absoluta.',
        image: '/images/ezkertza-berria/ezkertza-boda-civil.jpg',
    },
]);

/**
 * Las 9 Preguntas Frecuentes (FAQ) Oficiales de ezkertzaberria.com/contacto/ (Derio).
 */
export const EZKERTZA_FAQS = Object.freeze([
    {
        question: '¿Se puede venir a comer con mascotas?',
        answer: 'En nuestro restaurante Ezkertza Berria (Derio) las mascotas son bienvenidas.',
    },
    {
        question: '¿Se puede venir a comer sin reserva?',
        answer: 'Sí, se puede venir a comer sin reserva siempre y cuando tengamos capacidad disponible en nuestros amplios comedores.',
    },
    {
        question: '¿Conviene reservar el restaurante para una celebración?',
        answer: 'Para celebraciones familiares tipo bautizo, comunión, boda o congresos es conveniente realizar la reserva con antelación, ya que se firma un contrato y se recoge una fianza para blindar vuestra fecha.',
    },
    {
        question: '¿Servís comida para veganos, vegetarianos, alérgicos y celíacos?',
        answer: 'Sí, tenemos siempre alternativas dedicadas (incluyendo Menú Vegano de 8 pases y pan/platos sin gluten para celíacos), recomendando avisar con antelación.',
    },
    {
        question: '¿Para llegar al restaurante hay servicio público de transporte?',
        answer: 'Sí, además de estar a 8 minutos de Bilbao y 5 del aeropuerto en coche, existe la posibilidad de acercarse en transporte público mediante autobús y tren hasta Derio.',
    },
    {
        question: '¿Existe un teléfono 24 horas para urgencias o reservas?',
        answer: 'Sí, para cualquier urgencia de cancelaciones, reservas o eventos está operativo las 24 horas el teléfono directo de Eduardo Martínez: +34 619 45 53 96 (además del fijo +34 944 54 44 76).',
    },
    {
        question: '¿Disponéis de cambiador de niños y tronas?',
        answer: 'Sí, disponemos de múltiples cambiadores para bebés, tronas y zona exterior de campa y columpios segura.',
    },
    {
        question: '¿Se puede ir a desayunar o tomar algo sin pasar por el comedor?',
        answer: 'Sí, abrimos desde las 09:30 h (domingos 10:30 h) y contamos con cafetería y zona Chill Out con amplia terraza para desayunar, tomar el aperitivo o disfrutar de cócteles.',
    },
    {
        question: '¿Disponéis de zona Wi-Fi en cafetería y comedores?',
        answer: 'Sí, disponemos de cobertura Wi-Fi gratuita en todo el recinto, tanto en los comedores interiores como en la terraza y jardines exteriores.',
    },
]);

/**
 * Reseñas Reales verificadas en ezkertzaberria.com (Local Guides y Familias en Derio).
 */
export interface EzkertzaReviewItem {
    readonly author: string;
    readonly role: string;
    readonly quote: string;
    readonly source: 'Bodas.net' | 'Google' | 'Trustpilot';
    readonly category: 'bodas' | 'familias' | 'general';
    readonly rating: number;
}

/**
 * Reseñas Reales verificadas en Bodas.net (23 opiniones · 4.8/5 · 96% recomendación),
 * Google Reviews (4.8/5) y Trustpilot.
 */
export const EZKERTZA_REVIEWS: readonly EzkertzaReviewItem[] = Object.freeze([
    {
        author: 'Marisa García',
        role: 'Boda de Gala · Celebrada en Salón Acristalado',
        quote: 'Comida excelente y el trato genial. Celebramos la boda de mi hija en Ezkertza Berria y fue un 10 rotundo. Los aperitivos en el jardín, el rodaballo y el entrecotte a la brasa insuperables. Muchísimas gracias a Eduardo y su equipo.',
        source: 'Bodas.net',
        category: 'bodas',
        rating: 5,
    },
    {
        author: 'Iker & Leire',
        role: 'Boda Civil y Banquete Nupcial',
        quote: 'El cóctel en el jardín y la carpa para la ceremonia civil fueron de ensueño. La barra libre y el servicio de sala sin esperas. Todos los invitados destacaron la calidad del marisco y la carne.',
        source: 'Bodas.net',
        category: 'bodas',
        rating: 5,
    },
    {
        author: 'Amaya Uribe & Olatz Badiola',
        role: 'Celebración Familiar y Comunión',
        quote: 'Todo un acierto, tanto la comida como el servicio estuvieron totalmente a la altura. El sitio espectacular, con campa y zona de columpios segura para los niños.',
        source: 'Google',
        category: 'familias',
        rating: 5,
    },
    {
        author: 'Asier Lekerika',
        role: 'Local Guide · Nivel 7',
        quote: 'Un restaurante escondido a 5 minutos de Bilbao y del aeropuerto. Todo un descubrimiento. Comida genial, instalaciones espectaculares, entorno maravilloso de caserío. Repetiremos sin duda.',
        source: 'Google',
        category: 'general',
        rating: 5,
    },
    {
        author: 'Juan Carlos Martínez Jaca',
        role: 'Comensal Alta Brasa · Asador',
        quote: 'Si quieres estar bien atendido, tienes que ir al Ezkertza Berria. Los camareros son muy atentos y se come muy bien a precio ajustado. Las carnes a la brasa son de las mejores de Bizkaia.',
        source: 'Google',
        category: 'general',
        rating: 5,
    },
    {
        author: 'Aritz Ranero Fernández',
        role: 'Menú Degustación & Maridaje',
        quote: 'Menú degustación para 2 personas, todo perfectamente cocinado con brasas de encina, excelente sabor y presentación impecable. Atención de 10.',
        source: 'Google',
        category: 'general',
        rating: 5,
    },
    {
        author: 'Bernardino Martín',
        role: 'Local Guide · Google',
        quote: 'Este restaurante está situado en un lugar privilegiado, rodeado de verde y en un entorno tipo caserío precioso. Tiene menús del día, ejecutivo, celebraciones y bodas de ensueño.',
        source: 'Trustpilot',
        category: 'general',
        rating: 5,
    },
]);

/**
 * Reclamo canónico de cabecera que las dos superficies (Bento de `/otzarreta` y
 * system prompt del Concierge) citan palabra por palabra.
 *
 * Se DERIVA del primer menú de la carta: si el CEO sube el suelo, el reclamo se
 * mueve con él y no puede quedarse publicando un importe caducado.
 */
export const OTZARRETA_WEDDING_MENUS_CLAIM = `Menús de Gala desde ${(OTZARRETA_WEDDING_MENUS[0]?.priceEur ?? 0).toLocaleString('es-ES')} € + IVA`;

/**
 * Etiqueta de precio legible para copy público (`123,40 €`) o `null`.
 * Formateo es-ES explícito: el separador decimal es coma, nunca punto.
 */
export function formatOtzarretaMenuPrice(priceEur: number | null): string | null {
    if (priceEur === null) return null;
    return `${priceEur.toFixed(2).replace('.', ',')} €`;
}

/** Ficha canónica e inmutable del proveedor. */
export const OTZARRETA_ENTITY = Object.freeze({
    /** Identificador estable usado por checkout y telemetría. */
    id: 'restaurante-otzarreta',
    slug: 'restaurante-otzarreta',
    commercialName: 'Restaurante Ezkertza Berria',
    legalName: 'Restaurante Ezkertza Berria',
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
    ] as const satisfies readonly OtzarretaSpace[]),
    services: Object.freeze([
        'bodas',
        'ceremonias',
        'banquetes',
        'menus-especiales',
        'reservas',
        'bodega',
    ] as const satisfies readonly OtzarretaService[]),
    /** Datos oficiales del dossier de Eduardo Martínez en Derio (Bizkaia). */
    /** Aforo máximo de la sede canónica en Derio (comedor acristalado 50–200 pax + carpa y jardines hasta 350 pax). */
    capacityPax: 350,
    /** Aforo del complejo Ezkertza Berria & Otzarreta en Derio (Bizkaia). */
    groupCapacityPax: 350,
    /** Suelo del catálogo: menú de grupos. */
    menuPriceFromEur: 40,
    /**
     * Precio de entrada de la carta de gala sancionada 2027 (145 € + IVA).
     *
     * Se DERIVA de `OTZARRETA_WEDDING_MENUS[0]` y no se escribe a mano: es el
     * «desde» que publican el Bento, la ficha y el Concierge. Una sola edición
     * de la carta mueve el suelo de las tres superficies (INV-10).
     */
    weddingPriceFromEur: OTZARRETA_WEDDING_MENUS[0]?.priceEur ?? 0,
    /** Plazas de aparcamiento privado garantizadas en Derio. */
    parkingSpaces: 120,
    /** Plazas de la sede canónica en Derio (Bizkaia). */
    groupParkingSpaces: 120,
    /** Catálogo oficial de menús de celebración (fuente única: Bento + Concierge). */
    weddingMenus: OTZARRETA_WEDDING_MENUS,
    /** Sede canónica única bajo la gerencia de Eduardo Martínez en Derio (Bizkaia). */
    affiliatedVenues: Object.freeze([
        {
            name: 'Restaurante Jatetxea Ezkertza Berria',
            slug: 'restaurante-ezkertza-berria',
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
                'Ascensor adaptado y 100% accesibilidad PMR',
                'Alta brasa de carbón de encina y sarmiento, pescados salvajes del Cantábrico y 120 plazas de párking privado',
            ]),
        },
    ]),
    /** Activos visuales y multimedia extraídos íntegramente del sitio web oficial. */
    scrapedAssets: Object.freeze({
        logo: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/04/LOGO-EZKERTZA-2.jpg',
        signatureEdu: 'https://www.ezkertzaberria.com/wp-content/uploads/elementor/thumbs/FIRMA-EDU-2-pd7ffeq4is8ls76r0oqflcg5itg2kf317ktmnwda8g.jpg',
        facade: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/05/Fachada-Principal-1.jpg',
        diningHall: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/05/DSC03860-scaled.jpg',
        interiorSalones: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/05/DSC03905.jpg',
        weddingCouple: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/06/novios-1022x1536.jpg',
        weddingTable: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/06/076-1365x2048.jpg',
        caserioAntiguo: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/09/FOTO-ANTIGUA-1024x675.jpg',
        meatWagyu: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/04/beef-wagyu-steak-meat-with-asparagus-isolated-on-w-FDBG7AR.png',
    }),
    /** Reseñas reales y contrastables de clientes extraídas del sitio web. */
    reviews: Object.freeze([
        {
            author: 'Asier Lekerika',
            role: 'Google Local Guide · 5 Estrellas',
            comment: 'Un restaurante escondido a 5 minutos de Bilbao. Todo un descubrimiento. Comida genial, instalaciones espectaculares, entorno maravilloso. Repetiremos.',
        },
        {
            author: 'Juan Carlos Martínez Jaca',
            role: 'Google Local Guide · 5 Estrellas',
            comment: 'Si quieres estar bien atendido, tienes que ir a Ezkertza Berria. Los camareros son muy atentos y se come muy bien a precio ajustado. Recomendable.',
        },
        {
            author: 'Aritz Ranero Fernández',
            role: 'Comensal Verificado · 5 Estrellas',
            comment: 'Menú degustación para 2, todo bien cocinado, buen sabor y buena presentación, y además buena atención. Para repetir, sin duda.',
        },
        {
            author: 'Romy Espínola González',
            role: 'Comensal Verificada · 5 Estrellas',
            comment: 'El trato del personal muy agradable y cordial a pesar de todo el trabajo que tenían. La comida calidad precio 5 estrellas, lo recomiendo hemos quedado encantados! VOLVEREMOS...',
        },
        {
            author: 'Estética Colón',
            role: 'Comensal Verificado · 5 Estrellas',
            comment: 'Atención muy buena por parte del equipo. Sitio precioso, y con parking para coches y zona infantil aparte. Y comida espectacular, muy rica y de calidad.',
        },
    ]),
    /** Estado de verificación: teléfono real + dominio propio verificado + tarifas oficiales auditadas. */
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
    ] as const satisfies readonly OtzarretaEvidence[]),
});

/** Tipo derivado para consumo estricto (cero `any`). */
export type OtzarretaEntity = typeof OTZARRETA_ENTITY;

/* ─────────────────────────────────────────────────────────────────────────────
 * PRESET OFICIAL DE AFORO POR SALA — SANCIÓN DEL CEO 2026-11-21
 * ─────────────────────────────────────────────────────────────────────────────
 * Resuelve la deuda declarada en `CLINE_EXECUTION_LOG.md` (2026-11-21): el
 * preset «220 pax salón» NO se implementó porque 220 no existía en ninguna
 * fuente; ahora el CEO sanciona las cifras oficiales y las deja trazables.
 *
 * Doctrina aplicada (AF-1 / doctrina del dato verificado):
 *  · `interiorPax` = 200 → techo del documentado «50 a 200 pax» que ya publican
 *    la ficha, el explorador y el motor de dominancia.
 *  · `exteriorPax` = 350 → `capacityPax` del SSOT. No se escribe el literal:
 *    se LEE de la entidad para que no existan dos aforos vivos.
 *  · `totalPax` = 350 → máximo de la finca; nunca suma de salas, porque una
 *    misma boda no ocupa interior y exterior a la vez.
 *  · `parkingSpaces` = 120 → suelo real del dossier (150 publicados). Se declara
 *    el mínimo garantizado para no prometer plazas de más.
 */
export interface OtzarretaSeatingPreset {
    /** Nombre de la sala o recinto. */
    readonly label: string;
    /** Aforo máximo de esa sala, en comensales. */
    readonly capacityPax: number;
    /** Rango estándar publicado (texto es-ES, sin inventar decimales). */
    readonly standardRange: string;
    /** Espacio del enum `OtzarretaSpace` al que corresponde, si aplica. */
    readonly space: OtzarretaSpace | null;
}

export const OTZARRETA_SEATING_PRESET = Object.freeze({
    /** Salón acristalado climatizado e insonorizado (interior). */
    interiorSalon: Object.freeze({
        label: 'Salón acristalado',
        capacityPax: 200,
        standardRange: '50 a 200 comensales',
        space: 'comedor',
    } as const satisfies OtzarretaSeatingPreset),
    /** Jardín botánico con carpa para ceremonia civil (exterior). */
    exteriorGarden: Object.freeze({
        label: 'Jardín y carpa',
        capacityPax: OTZARRETA_ENTITY.capacityPax,
        standardRange: 'hasta 350 comensales',
        space: 'jardin',
    } as const satisfies OtzarretaSeatingPreset),
    /** Capacidad total máxima de la finca (un solo evento al día). */
    totalPax: OTZARRETA_ENTITY.capacityPax,
    /** Suelo garantizado de plazas de aparcamiento privado en recinto cerrado. */
    parkingSpaces: 120,
});

/** Tipo derivado del preset (consumo estricto, cero `any`). */
export type OtzarretaSeatingPresetSpec = typeof OTZARRETA_SEATING_PRESET;

/**
 * Predicado de verificación reutilizable por auditores: `verified` sólo puede
 * ser `true` si el teléfono primario es real y distinto de la centralita.
 */
export function isOtzarretaPhoneVerifiable(
    phone: string,
    centralita: string,
): boolean {
    const digits = phone.replace(/\D/g, '');
    const centralitaDigits = centralita.replace(/\D/g, '');
    return digits.length >= 9 && digits !== centralitaDigits;
}

