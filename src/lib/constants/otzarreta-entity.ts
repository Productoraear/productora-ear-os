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
 * Carta oficial de menús de celebración — OFERTA SANCIONADA 2027.
 *
 * SANCIÓN DEL CEO (Edwin Agudelo, Director Generalista) de 2026-11-21: la
 * oferta comercial vigente son los CUATRO menús de gala de 145 € a 185 € + IVA.
 * Sustituye al catálogo heredado del dossier de 2026 (100–173 €), que queda
 * derogado como tarifa comercial.
 *
 * Orden de carta: de entrada a gala. El «desde» NO se escribe aquí: se deriva
 * del primer importe (OTZARRETA_WEDDING_MENUS_CLAIM) para que no existan dos
 * cifras que puedan divergir (INV-10 / AF-4).
 */
export const OTZARRETA_WEDDING_MENUS: readonly OtzarretaWeddingMenu[] = Object.freeze([
    {
        name: 'Menú Tradición',
        priceEur: 145,
        note: 'La cocina de siempre del caserío, llevada al servicio de gala.',
        courses: Object.freeze([
            {
                category: 'Cóctel & Entremeses',
                items: Object.freeze([
                    'Cóctel de Cava con selección de canapés fríos y calientes',
                    'Centro de mesa: Jamón y Lomo Ibérico de bellota',
                    'Ensalada de Ventresca de bonito del norte con pimientos asados',
                    'Pastel de kabratxo con tosta de pan artesano',
                ]),
            },
            {
                category: 'Marisco a la Plancha',
                items: Object.freeze(['Langostinos del Cantábrico y Zamburiñas selectas']),
            },
            {
                category: 'Pescado del Mar Vasco (a elegir)',
                items: Object.freeze(['Lomos de Merluza en salsa verde tradicional', 'Bacalao al Pil-Pil']),
            },
            {
                category: 'Carne a la Brasa de Encina (a elegir)',
                items: Object.freeze([
                    'Taco de Entrecotte en su jugo con pastel de patata y beicon',
                    'Carrilleras de Ternera melosas estofadas',
                ]),
            },
            {
                category: 'Postre & Bodega',
                items: Object.freeze([
                    'Tarta San Marcos sobre crema inglesa y helado artesano',
                    'Rioja Crianza, Rosado Navarro y Blanco Rueda',
                    'Agua, Copa de Cava y Cafés',
                ]),
            },
        ]),
        extras: Object.freeze([]),
    },
    {
        name: 'Menú Asador',
        priceEur: 155,
        note: 'La brasa de encina y sarmiento de Eduardo Martínez como eje del banquete.',
        courses: Object.freeze([
            {
                category: 'Recepción & Cortador',
                items: Object.freeze([
                    'Cóctel de gala en jardines con canapés fríos y calientes',
                    'Servicio de Cortador de Jamón profesional',
                    'Tabla de ibéricos de bellota, cecina curada y cuña de queso idiazábal',
                    'Mini ensalada de bacalao en emulsión de pisto bilbaíno',
                ]),
            },
            {
                category: 'Parrillada Noble de Marisco',
                items: Object.freeze(['Parrillada individual con langostinos extra y zamburiñas']),
            },
            {
                category: 'Pescado Noble',
                items: Object.freeze(['Trancha de Rodaballo salvaje con patata panadera']),
            },
            {
                category: 'Brasa de Caserío (a elegir)',
                items: Object.freeze([
                    'Lechazo asado de Castilla con ensalada de la huerta',
                    'Taco de Entrecotte braseado al aroma de encina y sarmiento',
                ]),
            },
            {
                category: 'Sorbete, Postre & Bodega',
                items: Object.freeze([
                    'Sorbete natural de fruta fresca',
                    'Pantxineta rellena de crema y nata con tulipa de chocolate y helado',
                    'Rioja Crianza, Blanco Verdejo y Rosado Chivite',
                    'Agua, Copa de Cava, Cafés y Digestivo',
                ]),
            },
        ]),
        extras: Object.freeze([]),
    },
    {
        name: 'Menú Ezkertza',
        priceEur: 165,
        note: 'Menú insignia del caserío, con las piezas nobles de la casa.',
        courses: Object.freeze([
            {
                category: 'Cóctel de Gala & Rincón de Autor',
                items: Object.freeze([
                    'Aperitivos en jardines: 5 fríos y 5 calientes con bebidas variadas',
                    'Rincón selecto de Anchoas de Santoña y Mesa de Quesos afinados',
                    'Cortador de Jamón ibérico de bellota',
                ]),
            },
            {
                category: 'Degustación de Marisco a la Brasa',
                items: Object.freeze([
                    '1/2 Bogavante del Cantábrico a la brasa',
                    'Cigala del Cantábrico con aceite de brasa natural',
                    'Gambas blancas de Huelva y Almeja fina gallega',
                ]),
            },
            {
                category: 'Pescado de Lonja (a elegir)',
                items: Object.freeze([
                    'Milhojas de Bacalao con Txangurro al Pil-Pil sobre Bizkaina',
                    'Lomo de Sapito de Rape asado con patata gratinada al horno de leña',
                ]),
            },
            {
                category: 'Carnes Nobles (a elegir)',
                items: Object.freeze([
                    'Chuletón de 1 Kg a la brasa de encina con patatas y pimientos',
                    'Solomillo a la plancha con aceite trufado y jardinera natural',
                ]),
            },
            {
                category: 'Repostería & Bodega Reserva',
                items: Object.freeze([
                    'Sorbete al gusto del cliente',
                    'Especial tarta Florentina con helado sobre tulipa de chocolate',
                    'Rioja Reserva Ondarre, Rosado Navarro y Txakoli bizkaino',
                    'Copa de Cava, Cafés y Combinado de sobremesa',
                ]),
            },
        ]),
        extras: Object.freeze([]),
    },
    {
        name: 'Menú Soberano',
        priceEur: 185,
        note: 'El más alto de la carta: servicio de gala completo.',
        courses: Object.freeze([
            {
                category: 'Recepción de 7 Estrellas en Jardines',
                items: Object.freeze([
                    'Cortador de Jamón ibérico de bellota de Jabugo',
                    'Mesa de Quesos artesanos del País Vasco y Pirineos',
                    'Brochetas de langostinos en tempura y pulpo a la brasa con mango',
                    'Mini-tostas de Wagyu, huevo a baja temperatura con hongos sobre parmentier',
                    'Tartar de Vieiras del Cantábrico o Atún Rojo de almadraba',
                ]),
            },
            {
                category: 'Entrante de Alta Cocina Vasca',
                items: Object.freeze([
                    'Txangurro a la Donostiarra al horno o Ensalada templada de Bogavante',
                ]),
            },
            {
                category: 'Pescado Salvaje',
                items: Object.freeze([
                    'Lubina salvaje braseada con verduritas en tempura sobre cremoso de coliflor',
                ]),
            },
            {
                category: 'Carne Suprema a la Brasa (a elegir)',
                items: Object.freeze([
                    'Chuletón de 1 Kg de buey gallego a la brasa de encina',
                    'Láminas de solomillo braseadas con escamas de sal marina',
                ]),
            },
            {
                category: 'Maestro Pastelero & Champagne Möet & Chandon',
                items: Object.freeze([
                    'Sorbete a gusto del comensal',
                    'Variedad de alta repostería artesana de la casa',
                    'Rioja Gran Reserva, Txakoli de caserío y Champagne Möet & Chandon Brut Imperial',
                    'Cafés y digestivos de autor',
                ]),
            },
        ]),
        extras: Object.freeze([]),
    },
] as const);

/**
 * Catálogo Oficial Histórico del Dossier de Eduardo Martínez (100 € a 173 € + IVA).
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
                    'Pantxineta rellena de crema y nata con tulipa de chocolate y helado de mandarina',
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
                    'Rioja Reserva, Txakoli bizkaino, Agua, Copa de Cava, Cafés y Licor',
                ]),
            },
        ]),
        extras: Object.freeze([
            'OFERTA INCLUIDA: 2 h de Barra Libre + 2 h de DJ Residente',
            'Decoración Floral en mesas',
            'Degustación nupcial para 6 comensales',
        ]),
    },
    {
        name: 'Menú Ezkertza (Dossier)',
        priceEur: 155,
        note: 'Mariscada noble con bogavante del Cantábrico y chuletón de 1 Kg para compartir.',
        courses: Object.freeze([
            {
                category: 'Cóctel Tropical & Rincón Gourmet',
                items: Object.freeze([
                    'Cóctel en jardines con bebidas variadas',
                    'Rincón selecto de Anchoas y Mesa de Quesos afinados',
                    'Cortador de Jamón profesional',
                ]),
            },
            {
                category: 'Variedad de Marisco a la Brasa',
                items: Object.freeze([
                    '1/2 Bogavante del Cantábrico',
                    '1 Cigala del Cantábrico a la plancha con aceite de brasa natural',
                    '2 Langostinos Extra Venezolanos y 4 Gambas de Huelva',
                    'Almeja fina gallega (al centro)',
                ]),
            },
            {
                category: 'Pescado Noble (a elegir)',
                items: Object.freeze([
                    'Merluza rellena de Marisco al estilo tradicional',
                    'Lomo de Sapito de Rape asado con patata gratinada al horno de leña',
                ]),
            },
            {
                category: 'Carnes Nobles (a elegir)',
                items: Object.freeze([
                    'Chuletón de 1 Kg con ensalada de la huerta, patatas y pimientos asados',
                    'Solomillo a la plancha con aceite trufado',
                ]),
            },
            {
                category: 'Repostería y Bodega Gran Reserva',
                items: Object.freeze([
                    'Sorbete a gusto del comensal',
                    'Especial tarta de hojaldre rellena de trufa con helado',
                    'Rioja Reserva Ondarre, Rosado Navarro y Txakoli bizkaino',
                ]),
            },
        ]),
        extras: Object.freeze(['Chuletón de 1 Kg', '1/2 Bogavante del Cantábrico', 'Rincón de Anchoas y Quesos']),
    },
    {
        name: 'Menú Caserío Ezkertza Beko (Dossier)',
        priceEur: 173,
        note: 'La experiencia de 7 estrellas: pulpo a la brasa, tartar de vieiras o atún rojo, lubina con tempura y Champagne Möet & Chandon.',
        courses: Object.freeze([
            {
                category: 'Recepción de Alta Cocina en Jardines',
                items: Object.freeze([
                    'Cortador de Jamón ibérico de bellota o Salmón noruego',
                    'Mesa de Quesos artesanos del País Vasco y Pirineos',
                    'Brochetas: Langostinos en tempura y Pulpo con mango',
                    'Mini-tostas de Anchoa, Queso de cabra con miel y Wagyu',
                    'Huevo a baja temperatura sobre parmentier con Hongos',
                ]),
            },
            {
                category: 'Mesa Individual de Autor (a elegir)',
                items: Object.freeze([
                    'Pulpo a la brasa con migas de carbón y pimentón',
                    'Tartar de Vieiras del Cantábrico o Atún Rojo de almadraba',
                    'Carpaccio de Carabineros',
                    'Txangurro a la Donostiarra tradicional al horno',
                    'Ensalada templada de Bogavante del Cantábrico',
                ]),
            },
            {
                category: 'Pescado de Lonja',
                items: Object.freeze([
                    'Lubina salvaje con verduritas en tempura sobre cremoso de coliflor',
                ]),
            },
            {
                category: 'Carne Suprema a la Brasa (a elegir)',
                items: Object.freeze([
                    'Chuletón de 1 Kg a la brasa de encina',
                    'Láminas de solomillo braseadas con sal marina en escamas',
                ]),
            },
            {
                category: 'Postre de Maestro Pastelero & Champagne Möet & Chandon',
                items: Object.freeze([
                    'Variedad de alta repostería artesana de la casa',
                    'Rioja Reserva, Txakoli de caserío, Champagne Möet & Chandon Brut Imperial',
                ]),
            },
        ]),
        extras: Object.freeze([
            'Champagne Möet & Chandon incluido',
            'Tartar de atún rojo / carpaccio de carabineros',
            'Chuletón 1 Kg a la brasa',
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

/** Fotografías Oficiales Verificadas del Caserío Otzarreta. */
export const OTZARRETA_PHOTOS = Object.freeze({
    patioGala: '/images/otzarreta/otzarreta-patio-gala.jpg',
    brasaPescado: '/images/otzarreta/otzarreta-brasa-pescado.jpg',
    facade: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/05/Fachada-Principal-1.jpg',
    diningHall: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/05/DSC03860-scaled.jpg',
    salones: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/05/DSC03905.jpg',
    caserioAntiguo: 'https://www.ezkertzaberria.com/wp-content/uploads/2021/09/FOTO-ANTIGUA-1024x675.jpg',
});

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

