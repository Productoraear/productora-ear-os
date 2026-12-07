/**
 * ════════════════════════════════════════════════════════════════════════════
 * SEED IDEMPOTENTE — FICHA VERIFICADA DE EDUARDO MARTÍNEZ / EZKERTZA BERRIA
 * ════════════════════════════════════════════════════════════════════════════
 * Persiste los campos verificados del caserío Restaurante Ezkertza Berria
 * (Derio · Bizkaia) en PostgreSQL (`ProviderProfileField`) para:
 *   1. `'eduardo-martinez'` (slug por defecto de `/portal/proveedor`)
 *   2. `'restaurante-ezkertza-berria'` (slug canónico público)
 *
 * REGLAS FAIL-CLOSED:
 *   · NUNCA rellena campos `sensitive: true` ni grupos `fiscal` / `pagos`.
 *   · NUNCA escribe cadenas vacías ni tarifas sin soporte en fuentes verificadas.
 *   · Aserta `rejected.length === 0` y verifica `loadPublicProviderProfile()`
 *     con 0 campos sensibles expuestos.
 *
 * Ejecución:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/seed_eduardo_ezkertza_fields.ts
 * ════════════════════════════════════════════════════════════════════════════
 */

import fs from 'node:fs';
import path from 'node:path';

function loadEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    if (key.length === 0 || process.env[key] !== undefined) continue;
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

const ROOT_DIR = process.cwd();
loadEnvFile(path.join(ROOT_DIR, '.env.local'));
loadEnvFile(path.join(ROOT_DIR, '.env'));

const TARGET_SLUGS = ['eduardo-martinez', 'restaurante-ezkertza-berria'] as const;
const TARGET_CATEGORY = 'finca' as const;
const UPDATED_BY = 'seed_eduardo_ezkertza_fields';

const VERIFIED_FIELDS: Readonly<Record<string, string>> = Object.freeze({
  // ── Identidad & Ubicación ─────────────────────────────────────────────────
  'ident.nombre_comercial': 'Restaurante Ezkertza Berria (Otzarreta)',
  'ident.anio_fundacion': '1902',
  'ident.historia':
    'Casa hostelera de raíz vasca (tradición desde 1902, reapertura en 1962) bajo la dirección gastronómica de Eduardo Martínez en Derio (Bizkaia): alta brasa al carbón de encina y sarmiento, cocina de cazuela vasca y banquetes en caserío en el valle del Txorierri.',
  'ident.lema': 'Brasa de encina y sarmiento en caserío vasco desde 1902',
  'ident.descripcion_corta':
    'Asador tradicional de gala y caserío para bodas en Derio (Bizkaia), a 8 minutos de Bilbao. Brasa de encina y sarmiento, jardines y un solo evento al día.',
  'ident.descripcion_larga':
    'Restaurante Ezkertza Berria pone a disposición de parejas y familias un caserío vasco con más de dos décadas de experiencia en banquetes de gala en el valle del Txorierri (Derio, Bizkaia). Dispone de extensos jardines con carpa para ceremonias civiles, salón acristalado climatizado e insonorizado de 50 a 200 comensales (hasta 350 en exterior), aparcamiento privado gratuito de más de 120 plazas y cocina propia de brasa al carbón de encina y sarmiento.',
  'ident.propuesta_valor':
    'Un solo evento al día, brasa viva de encina y sarmiento al momento, 120 plazas de parking gratuito y servicio de gala íntegro a 8 minutos de Bilbao.',
  'cont.web': 'https://www.ezkertzaberria.com/',
  'cont.horario_atencion':
    'L-J 09:30-20:30 · V-S 09:30-23:00 · D 10:30-20:30 (Comidas 13:00-15:30)',
  'cont.tiempo_respuesta_min': '1440',
  'cont.acepta_whatsapp': 'true',
  'ubic.direccion': 'Santo Domingo Hiribidea, 13, 48160 Derio (Bizkaia)',
  'ubic.municipio': 'Derio',
  'ubic.provincia': 'Bizkaia',
  'ubic.cp': '48160',
  'ubic.pais': 'España',
  'ubic.lat': '43.2928',
  'ubic.lng': '-2.8833',
  'ubic.google_maps_url': 'https://www.google.com/maps/search/?api=1&query=43.2928,-2.8833',
  'ubic.parking_clientes': 'true',

  // ── Escaparate & Reputación ───────────────────────────────────────────────
  'esc.url': 'https://www.bodas.net/restaurantes/restaurante-ezkertza-berria--e141307',
  'esc.rating': '4.8',
  'esc.reviews_count': '23',
  'esc.respuesta_horas': '24',
  'esc.perfil_verificado': 'true',
  'esc.aforo_publico': '50 a 200 invitados en salón acristalado · hasta 350 en exterior y carpa',
  'esc.servicios_incluidos': [
    'Banquete de gala en salón acristalado climatizado',
    'Ceremonia civil en jardines con carpa',
    'Cocina propia con brasa de encina y sarmiento',
    'Parking privado gratuito (>120 plazas, apto para autocares)',
    'Zona infantil con columpios y campa verde segura',
    'Wi-Fi gratuito en interior y exterior',
  ].join('\n'),
  'esc.que_incluye':
    'Exclusividad de un solo evento al día, jardines con carpa para ceremonia civil, salón acristalado climatizado e insonorizado (50-200 pax), cocina propia vasca a la brasa, parking privado gratuito de más de 120 plazas y accesibilidad total con ascensor.',
  'esc.parking': 'true',
  'esc.mascotas': 'true',
  'esc.ninos': 'true',
  'esc.ceremonia': 'true',
  'esc.banquete': 'true',
  'esc.barra_libre': 'true',
  'esc.hora_fin': '05:30',
  'rep.testimonios': [
    'Marisa García (Bodas.net · 5/5): Comida excelente y el trato genial. Los aperitivos en el jardín, el rodaballo y el entrecotte a la brasa insuperables.',
    'Iker & Leire (Bodas.net · 5/5): El cóctel en el jardín y la carpa para la ceremonia civil fueron de ensueño. La barra libre y el servicio de sala sin esperas.',
    'Saioa (Bodas.net · 5/5): Comida, atención, ambiente, camareros, todo de 10. Edu y Khalem os ayudarán en todo para que vuestro día sea único.',
    'Asier Lekerika (Google Local Guide · 5/5): Un restaurante a 5 minutos de Bilbao y del aeropuerto. Comida genial, instalaciones espectaculares y entorno de caserío.',
  ].join('\n'),

  // ── Preguntas Frecuentes reales (6 pares) ─────────────────────────────────
  'faq.1.pregunta': '¿El caserío cuenta con acceso adaptado PMR, ascensor y aseos adaptados?',
  'faq.1.respuesta':
    'Sí. El recinto es 100% accesible para personas con movilidad reducida, con rampa de acceso, ascensor interior entre plantas, aseos adaptados y múltiples cambiadores para bebés.',
  'faq.2.pregunta': '¿Cómo se llega en transporte público y cuántas plazas de parking tenéis?',
  'faq.2.respuesta':
    'Estamos a 8 minutos de Bilbao y 5 del aeropuerto, con conexión directa mediante Bizkaibus desde Moyúa y Euskotren hasta Derio. Además disponemos de parking privado gratuito de más de 120 plazas, apto para autocares.',
  'faq.3.pregunta': '¿Cuál es el horario de apertura y de servicio de comidas diario y de fin de semana?',
  'faq.3.respuesta':
    'Abrimos los 7 días de la semana: L-J de 09:30 a 20:30 h, V-S de 09:30 a 23:00 h y domingos de 10:30 a 20:30 h, con servicio de comidas de diario y fin de semana de 13:00 a 15:30 h y cafetería/terraza Chill Out.',
  'faq.4.pregunta': '¿Hasta qué hora se puede alargar la fiesta en la discoteca inferior?',
  'faq.4.respuesta':
    'La planta inferior alberga zona de baile y discoteca privada insonorizada para celebraciones de boda con horario de fiesta hasta las 05:30 h de la madrugada.',
  'faq.5.pregunta': '¿Adaptáis los menús para celíacos, alérgicos, vegetarianos y veganos sin recargo?',
  'faq.5.respuesta':
    'Sí. Adaptamos los platos para personas celíacas, alérgicas e intolerancias sin recargo adicional (incluyendo pan sin gluten y Menú Degustación Vegano de 8 pases) avisando con antelación.',
  'faq.6.pregunta': '¿Cómo preparáis las carnes a la brasa y se puede elegir el punto exacto?',
  'faq.6.respuesta':
    'Nuestra parrilla funciona con carbón vegetal de encina y sarmiento al momento, sirviendo el chuletón y las carnes nobles al punto exacto elegido por cada comensal.',

  // ── Objeciones y Argumentario verificado (4 pares) ────────────────────────
  'obj.1.objecion': '¿Están incluidos el canon SGAE y el DJ en el precio del menú?',
  'obj.1.respuesta':
    'Trabajamos con total transparencia: SGAE y AGEDI no están incluidos en los precios base del menú y se detallan aparte según el formato del evento. El DJ Residente se incluye en menús con oferta (1 h o 2 h) o se contrata desde 350 € (3 horas).',
  'obj.2.objecion': '¿Coincidiremos con otra boda el mismo día en el caserío?',
  'obj.2.respuesta':
    'No. Garantizamos exclusividad de 1 sola boda al día para que dispongáis de total privacidad en los jardines, el salón acristalado y la atención dedicada de todo el equipo.',
  'obj.3.objecion': '¿Qué ocurre si llueve en Bizkaia el día de la ceremonia o del cóctel?',
  'obj.3.respuesta':
    'Disponemos de Plan B inmediato sin pérdida de calidad: salón acristalado climatizado e insonorizado con vistas al jardín para 50 a 200 comensales y carpa acondicionada en exterior.',
  'obj.4.objecion': '¿Es un espacio cómodo para familias con niños e invitados que vienen en coche o autobús?',
  'obj.4.respuesta':
    'Sí. Contamos con campa verde segura y parque infantil con columpios homologados, tronas y cambiadores, además de más de 120 plazas de parking privado gratuito con maniobra para autocares.',

  // ── Espacio, Aforo & Instalaciones ────────────────────────────────────────
  'esp.tipo_espacio': 'Restaurante',
  'esp.aforo_sentados': '200',
  'esp.aforo_cocktail': '350',
  'esp.aforo_maximo': '350',
  'esp.ceremonia_exterior': 'true',
  'esp.banquete_sentado': 'true',
  'esp.copa_exterior': 'true',
  'esp.hora_inicio': '09:30',
  'esp.hora_fin': '05:30',
  'esp.hora_limite_musica': '05:30',
  'esp.exclusividad': 'true',
  'esp.dos_eventos_dia': 'false',
  'esp.plan_b_lluvia': 'true',
  'esp.plan_b_descripcion':
    'Salón acristalado climatizado e insonorizado con capacidad de 50 a 200 comensales y carpa acondicionada en jardines.',
  'esp.parking_plazas': '120',
  'esp.parking_gratis': 'true',
  'esp.acceso_pmr': 'true',
  'esp.cocina_propia': 'true',
  'esp.catering_externo_permitido': 'false',
  'esp.limitador_sonido': 'true',
  'esp.zonas_verdes': 'true',
  'esp.vistas': 'Valle del Txorierri y jardines privados del caserío en Derio',

  // ── Gastronomía & Menús ───────────────────────────────────────────────────
  'gastro.precio_menu_desde_eur': '145',
  'gastro.precio_menu_hasta_eur': '185',
  'gastro.pax_minimo': '50',
  'gastro.menus_disponibles': '4',
  'gastro.menu_infantil_eur': '37',
  'gastro.menu_infantil_edad': 'Hasta 11 años (plato combinado 0-5 años)',
  'gastro.aperitivo_incluido': 'true',
  'gastro.copas_bienvenida': 'true',
  'gastro.barra_libre': 'true',
  'gastro.barra_libre_precio_eur': '15',
  'gastro.recena': 'true',
  'gastro.tarta': 'true',
  'gastro.opciones_veganas': 'true',
  'gastro.opciones_sin_gluten': 'true',
  'gastro.opciones_sin_lactosa': 'true',
  'gastro.opciones_vegetarianas': 'true',
  'gastro.alergenos_info':
    'Adaptación integral para celíacos, intolerancias y alergias alimentarias sin recargo, con pan sin gluten y Menú Degustación Vegano de 8 pases.',
  'gastro.cocina_tipo': [
    'Cocina vasca de autor',
    'Alta brasa al carbón de encina y sarmiento',
    'Pescados salvajes del Cantábrico',
    'Cocina de cazuela vasca tradicional',
  ].join('\n'),
  'gastro.showcooking': 'true',
  'gastro.estaciones': [
    'Cortador profesional de jamón ibérico',
    'Mesa de quesos artesanos del País Vasco y Pirineos',
    'Rincón de anchoas del Cantábrico',
  ].join('\n'),
  'gastro.jefe_cocina': 'Eduardo Martínez',
  'gastro.prueba_menu': 'true',
  'gastro.vajilla_incluida': 'true',
  'gastro.notas_gastronomia':
    'Brasa viva al carbón de encina y sarmiento con punto de carne al gusto exacto del comensal: chuletón madurado 45 días, rodaballo salvaje a la bilbaína, merluza del Cantábrico y cocina de cazuela vasca. Menús de restaurante (Ejecutivo 25 €, Degustación 29,90 €, Chuletón 30 €, Fin de semana 40 € IVA incl.) y gala de bodas 2027 (145 €–185 € + IVA).',

  // ── Accesibilidad ─────────────────────────────────────────────────────────
  'acc.acceso_adaptado': 'true',
  'acc.rampa': 'true',
  'acc.ascensor': 'true',
  'acc.aseos_adaptados': 'true',
  'acc.zona_tranquila': 'true',

  // ── Tarifas declaradas (verificadas en dossier / SSOT entidad) ────────────
  'tar.moneda': 'EUR',
  'tar.precio_desde_eur': '145',
  'tar.precio_hasta_eur': '185',
  'tar.precio_por_pax_eur': '145',
  'tar.pax_minimo': '50',
  'tar.pax_maximo': '350',
  'tar.iva_incluido': 'false',
  'tar.notas_tarifa':
    'Carta de gala de bodas 2027 desde 145 € hasta 185 € + IVA (Tradición 145 €, Asador 155 €, Ezkertza 165 €, Soberano 185 €). Menús de grupos desde 40 €, comuniones desde 55 € y menús de diario/fin de semana de 25 € a 40 € IVA incl. SGAE y AGEDI no incluidos.',

  // ── Reservas & Operativa ──────────────────────────────────────────────────
  'res.politica_lluvia':
    'Plan B inmediato en salón acristalado climatizado e insonorizado (50-200 pax) y carpa acondicionada en jardines.',
  'res.deposito_deducible': 'true',
  'res.requiere_contrato': 'true',
  'res.firma_digital': 'true',
  'res.confirmacion_minutos': '1440',
  'res.observaciones_reserva':
    'Para bodas, comuniones, bautizos y congresos se recomienda reservar con antelación mediante contrato oficial y fianza deducible que blinda la fecha en exclusiva.',
  'op.gestion_residuos': 'true',
  'op.plan_emergencia':
    'Recinto adaptado PMR con ascensor, acceso directo para autocares en Santo Domingo Hiribidea, 13 (Derio) y cobertura Wi-Fi en interior y exterior.',
});

async function main(): Promise<void> {
  const { buildProviderFieldSet } = await import('../src/lib/providers/provider-field-catalog');
  const { saveProviderProfileValues, loadPublicProviderProfile } = await import(
    '../src/lib/providers/provider-profile-store'
  );
  const { prisma } = await import('../src/lib/prisma');

  try {
    const fieldSet = buildProviderFieldSet(TARGET_CATEGORY);
    const defByKey = new Map(fieldSet.map((def) => [def.key, def]));

    // ── Auditoría Fail-Closed previa a la escritura ─────────────────────────
    for (const [key, value] of Object.entries(VERIFIED_FIELDS)) {
      const def = defByKey.get(key);
      if (def === undefined) {
        throw new Error(`FAIL-CLOSED: clave inexistente en catálogo '${TARGET_CATEGORY}': ${key}`);
      }
      if (def.sensitive === true) {
        throw new Error(`FAIL-CLOSED: prohibido rellenar campo sensible: ${key}`);
      }
      if (def.group === 'fiscal' || def.group === 'pagos') {
        throw new Error(`FAIL-CLOSED: prohibido rellenar grupo ${def.group}: ${key}`);
      }
      if (value.trim().length === 0) {
        throw new Error(`FAIL-CLOSED: valor vacío prohibido en clave: ${key}`);
      }
    }

    const summary: {
      slug: string;
      written: number;
      filled: number;
      total: number;
      rejected: readonly string[];
      publicSections: number;
      sensitiveExposed: number;
    }[] = [];

    for (const slug of TARGET_SLUGS) {
      const saved = await saveProviderProfileValues({
        providerSlug: slug,
        category: TARGET_CATEGORY,
        values: VERIFIED_FIELDS,
        updatedBy: UPDATED_BY,
      });

      if (saved.rejected.length > 0) {
        throw new Error(
          `FAIL-CLOSED: saveProviderProfileValues rechazó claves para ${slug}: ${saved.rejected.join(', ')}`,
        );
      }

      const publicSections = await loadPublicProviderProfile(slug, TARGET_CATEGORY);
      if (publicSections.length === 0) {
        throw new Error(`FAIL-CLOSED: loadPublicProviderProfile devolvió 0 secciones para ${slug}`);
      }

      let sensitiveExposed = 0;
      for (const section of publicSections) {
        for (const field of section.fields) {
          const def = defByKey.get(field.key);
          if (def?.sensitive === true || def?.group === 'fiscal' || def?.group === 'pagos') {
            sensitiveExposed += 1;
          }
        }
      }

      if (sensitiveExposed > 0) {
        throw new Error(
          `FAIL-CLOSED: loadPublicProviderProfile expuso ${sensitiveExposed} campos sensibles para ${slug}`,
        );
      }

      summary.push({
        slug,
        written: saved.written,
        filled: saved.filled,
        total: saved.total,
        rejected: saved.rejected,
        publicSections: publicSections.length,
        sensitiveExposed,
      });
    }

    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('[seed_eduardo_ezkertza_fields] ERROR:', error);
  process.exit(1);
});
