/**
 * ════════════════════════════════════════════════════════════════════════════
 * SEED IDEMPOTENTE — FICHA VERIFICADA DE EDWIN AGUDELO (PACIENTE CERO · e78903)
 * ════════════════════════════════════════════════════════════════════════════
 * Persiste los campos públicos verificados de Edwin Agudelo / Productora EAR
 * (Hub Méntrida / Madrid · cobertura 52 provincias) en PostgreSQL
 * (`ProviderProfileField`) para el slug canónico `'edwin-agudelo'` bajo la
 * categoría `'musica'`.
 *
 * FUENTES CANÓNICAS VERIFICADAS:
 *   · `src/data/artists/productora-ear-e78903-full.ts` (PRODUCTORA_EAR_E78903_PROFILE)
 *   · `src/lib/artists/artist-360-contract.ts` (EDWIN_AGUDELO_PROFILE_360)
 *   · `src/lib/artists/edwin-showcase-catalog.ts` (EDWIN_SHOWCASE_CATALOG)
 *   · `src/lib/constants/ear-os-ssot.ts` (EAR_OS_SSOT — solo lectura)
 *
 * REGLAS FAIL-CLOSED:
 *   · NUNCA rellena campos `sensitive: true` ni grupos `fiscal` / `pagos`.
 *   · NUNCA escribe cadenas vacías ni datos sin respaldo en fuentes canónicas.
 *   · Aserta `rejected.length === 0` y verifica `loadPublicProviderProfile()`
 *     con `sensitiveExposed === 0`.
 *
 * Ejecución:
 *   node ./node_modules/tsx/dist/cli.mjs scripts/seed_edwin_agudelo_fields.ts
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

const TARGET_SLUG = 'edwin-agudelo' as const;
const TARGET_CATEGORY = 'musica' as const;
const UPDATED_BY = 'seed_edwin_agudelo_fields';

const VERIFIED_FIELDS: Readonly<Record<string, string>> = Object.freeze({
  // ── Identidad & Marca ─────────────────────────────────────────────────────
  'ident.nombre_comercial': 'Productora EAR · Edwin Agudelo',
  'ident.anio_fundacion': '2016',
  'ident.historia':
    'Tenor lírico de conservatorio con 25 años de trayectoria escénica y fundador de Productora EAR (ID oficial e78903, en Bodas.net desde 2016). Especialista en serenatas de mariachi de gran gala, boleros de oro, baladas y repertorio lírico con más de 400 temas catalogados para bodas, galas y eventos institucionales en España y Europa.',
  'ident.lema':
    'Tenor lírico y mariachi de gran gala · Emoción real, sonido Bose F1 y exclusividad en tu fecha',
  'ident.descripcion_corta':
    'Edwin Agudelo · Tenor lírico y mariachi de gala desde 350 €. Sonido Bose 2.000W, microfonía Shure Axient y cobertura en las 52 provincias de España.',
  'ident.descripcion_larga':
    'Productora EAR · Edwin Agudelo ofrece 5 formatos oficiales de actuación en directo: Solista Premium con equipo Bose 2.000W (desde 350 €), Solista Express 30 min (350 €), Agrupación de 6 músicos (900 €), Agrupación de 9 músicos (1.500 €) y Agrupación Premium Escenográfica de 13 músicos (2.500 €). Incluye show inicial para novios, acompañamiento mesa por mesa para fotos sin coste, ramo de flores en la entrada de la novia, filtro estricto de cero contenido violento o machista y compromiso contractual con Price-Lock SHA-256.',
  'ident.propuesta_valor':
    'Voz de tenor en riguroso directo, equipo profesional Bose F1/S1 Pro hasta 300 pax al aire libre con técnico incluido por escrito, repertorio de más de 400 temas libre de contenido machista o violento, exclusividad de fecha y 10% destinado al programa social VIMUME.',
  'ident.diferencial_1':
    'Sonorización Bose F1 / S1 Pro (2.000 W · 12 W/pax) y microfonía Shure Axient / Beta 87A calibrada < 75 dB SPL',
  'ident.diferencial_2':
    '5 formatos oficiales desde Solista (350 €) hasta Agrupación Escenográfica de 13 músicos (2.500 €) con Price-Lock 72h',
  'ident.diferencial_3':
    'Repertorio de 400+ temas incluyendo la obra inédita "Algún día mamá", cero contenido machista o violento y Split 80/10/10 VIMUME',

  // ── Contacto & Canales públicos ───────────────────────────────────────────
  'cont.telefono_principal': '+34 693 693 048',
  'cont.telefono_whatsapp': '+34 693 693 048',
  'cont.email_principal': 'productoraear@gmail.com',
  'cont.web': 'https://productoraear.com/artistas/edwin-agudelo',
  'cont.instagram': 'https://www.instagram.com/edwinagudelotenor',
  'cont.youtube': 'https://www.youtube.com/@EdwinAgudeloTenor',
  'cont.horario_atencion': 'Disponibilidad 24/7 vía Centralita Productora EAR (respuesta media < 2 h)',
  'cont.tiempo_respuesta_min': '120',
  'cont.persona_publica': 'Edwin Agudelo · Adriana Lenis (Coordinación y Producción)',
  'cont.acepta_whatsapp': 'true',

  // ── Ubicación & Logística (Hub Méntrida / Madrid · 52 provincias) ─────────
  'ubic.direccion':
    'Calle de la Tórtola 5, Urbanización Encinasola, 45214 Méntrida (Toledo) · Sede operativa Madrid (Alcorcón)',
  'ubic.municipio': 'Méntrida',
  'ubic.provincia': 'Toledo',
  'ubic.cp': '45214',
  'ubic.pais': 'España',
  'ubic.lat': '40.2378',
  'ubic.lng': '-4.1953',
  'ubic.google_maps_url': 'https://www.google.com/maps/search/?api=1&query=40.2378,-4.1953',
  'ubic.km_gratuitos': '100',
  'ubic.precio_km_extra_eur': '0.5',
  'ubic.radio_cobertura_km': '1200',
  'ubic.provincias_cobertura': [
    'Cobertura nacional en las 52 provincias de España (Hub Méntrida / Madrid)',
    'Desplazamiento internacional en 9 países de Europa',
  ].join('\n'),
  'ubic.desplazamiento_internacional': 'true',
  'ubic.suplemento_hotel_eur': '80',
  'ubic.hora_limite_hotel': '01:00',

  // ── Tarifas declaradas (verificadas en e78903 / SSOT) ─────────────────────
  'tar.tarifa_base_eur': '350',
  'tar.moneda': 'EUR',
  'tar.precio_desde_eur': '350',
  'tar.precio_hasta_eur': '2500',
  'tar.pax_minimo': '1',
  'tar.pax_maximo': '300',
  'tar.duracion_estandar_min': '60',
  'tar.precio_hora_extra_eur': '150',
  'tar.iva_incluido': 'false',
  'tar.iva_pct': '21',
  'tar.anticipo_pct': '50',
  'tar.anticipo_minimo_eur': '100',
  'tar.deposito_garantia_eur': '100',
  'tar.validez_oferta_dias': '3',
  'tar.notas_tarifa':
    'Formatos oficiales: 1) Solista Premium Bose 2.000W (2×30 min) desde 350 € (tarifa estándar catálogo 550 € con 100 km incluidos desde Hub Méntrida); 2) Solista Express (1×30 min) desde 350 €; 3) Agrupación 6 músicos desde 900 €; 4) Agrupación 9 músicos desde 1.500 €; 5) Agrupación 13 músicos Premium Escenográfico desde 2.500 €. Horas extra entre 150 € y 1.500 € según formación. Desplazamiento 0,50 €/km adicional; suplemento pernocta 80 € si > 200 km o fin >= 01:00 h. Bloqueo con fianza deducible de 100 € (50% en reservas directas de Edwin Agudelo o urgencias < 7 días).',

  // ── Reservas & Operativa ──────────────────────────────────────────────────
  'res.antelacion_minima_dias': '1',
  'res.antelacion_maxima_dias': '365',
  'res.politica_cancelacion':
    'Reserva con compromiso por escrito y Price-Lock SHA-256 de 72 horas. El depósito de bloqueo es 100% deducible de la liquidación final.',
  'res.politica_lluvia':
    'Adaptación inmediata a salón interior o carpa acondicionada con sistemas Bose autónomos de dispersión controlada.',
  'res.sustituto_homologado': 'true',
  'res.deposito_deducible': 'true',
  'res.requiere_contrato': 'true',
  'res.firma_digital': 'true',
  'res.confirmacion_minutos': '120',
  'res.canal_confirmacion': 'WhatsApp',
  'res.observaciones_reserva':
    'Atención desde reservas con 1 año de antelación hasta urgencias el mismo día si la agenda lo permite. Bloqueo atómico en calendario con exclusividad de fecha.',
  'op.tiempo_montaje_min': '30',
  'op.tiempo_desmontaje_min': '30',
  'op.necesita_corriente': 'true',
  'op.necesita_camerino': 'true',
  'op.vehiculo_propio': 'true',
  'op.plan_emergencia':
    'Equipamiento técnico redundante y garantía de sustituto homologado en menos de 2 horas con compromiso por escrito.',

  // ── Rider Técnico & Acústica (Núcleo + Bloque Técnica) ────────────────────
  'tec.potencia_w': '2000',
  'tec.potencia_max_w': '2000',
  'tec.sistema_pa': 'Bose F1 Model 812 (2.000 W) + Bose S1 Pro autónomo a batería',
  'tec.mesas_mezclas': 'Behringer X Air XR18 digital (18 canales)',
  'tec.microfonos': 'Shure Axient Digital / Shure Beta 87A RF anti-viento',
  'tec.limitador_db': '75',
  'tec.cumple_ley_ruido': 'true',
  'tec.prueba_sonido_min': '30',
  'tec.equipo_backup': 'true',
  'tec.tecnico_propio': 'true',
  'tecn.sistema_pa_marca': 'Bose F1 Model 812 / Bose S1 Pro',
  'tecn.potencia_total_w': '2000',
  'tecn.potencia_max_w': '2000',
  'tecn.mesas_mezclas': 'Behringer X Air XR18',
  'tecn.canales_mesa': '18',
  'tecn.microfonos_tipo': ['Shure Axient Digital', 'Shure Beta 87A inalámbrico'].join('\n'),
  'tecn.operador_tecnico': 'true',
  'tecn.prueba_sonido_min': '30',
  'tecn.instalacion_incluida': 'true',
  'tecn.limitador_homologado': 'true',
  'tecn.notas_tecnica':
    'Rider técnico S-Class calibrado a 12 W/pax: sistema PA Bose F1 Model 812 (2.000 W hasta 300 pax al aire libre) + Bose S1 Pro autónomo a batería, mesa digital Behringer XR18 (18 canales) y microfonía inalámbrica Shure Axient Digital / Beta 87A. Cumplimiento estricto Ley 37/2003 del Ruido: 70–80 dBA en cóctel y < 75 dB SPL en protocolo neuroacústico VIMUME.',

  // ── Música & Directo (Bloque Música) ──────────────────────────────────────
  'mus.formato': 'Solista',
  'mus.musicos': '1',
  'mus.voces': '1',
  'mus.duracion_show_min': '60',
  'mus.numero_sets': '2',
  'mus.repertorio': [
    'Cásate conmigo',
    'Prometo',
    'Hasta mi final',
    'Algún día mamá (canción inédita para las madres)',
    'Te amaré toda la vida',
    'Para siempre',
    'Cuando manda el corazón',
    'Si nos dejan',
    'La mitad que me faltaba',
    'La bikina',
    'El rey',
    'Las mañanitas',
    'Sabes una cosa',
    'Hermoso cariño',
    'Contigo aprendí',
    'Bésame mucho',
  ].join('\n'),
  'mus.generos': [
    'Mariachi',
    'Latina',
    'Boleros',
    'Rancheras',
    'Balada',
    'Clásica',
    'Coral',
    'Vallenato',
    'Bachata',
    'Merengue',
    'Salsa',
    'Rumba',
    'Étnica',
    'Pop',
    'Actual',
  ].join('\n'),
  'mus.idiomas_canciones': ['Español', 'Italiano', 'Inglés'].join('\n'),
  'mus.instrumentos': [
    'Voz tenor lírico',
    'Trompetas (en agrupaciones 6/9/13 músicos)',
    'Violines (en agrupaciones 6/9/13 músicos)',
    'Vihuela y guitarrón (en agrupaciones 6/9/13 músicos)',
  ].join('\n'),
  'mus.equipo_propio': 'true',
  'mus.sonido_incluido': 'true',
  'mus.sonido_hasta_pax': '300',
  'mus.iluminacion_incluida': 'true',
  'mus.backline': 'true',
  'mus.mc': 'true',
  'mus.cancion_personalizada': 'true',
  'mus.cancion_personalizada_eur': '99',
  'mus.premiere_cancion': 'true',
  'mus.momento_ceremonia': 'true',
  'mus.momento_aperitivo': 'true',
  'mus.momento_banquete': 'true',
  'mus.momento_baile': 'true',
  'mus.momento_recena': 'true',
  'mus.dress_code': 'Traje de charro de gran gala con botonadura de plata / etiqueta',
  'mus.vestuario_incluido': 'true',
  'mus.ensayo_previo': 'true',
  'mus.desplazamiento_incluido': 'true',
  'mus.requiere_camerino': 'true',
  'mus.limitador_dba': '75',
  'mus.sustituto_garantizado': 'true',
  'mus.notas_musica':
    'Más de 400 temas catalogados entre mariachi de gala, boleros de oro, baladas románticas, arias líricas y repertorio pop/latino. Formatos escalables: Solista Premium (2×30 min, 350 €), Solista Express (30 min, 350 €), Agrupación 6 músicos (900 €), 9 músicos (1.500 €) y 13 músicos Premium Escenográfico (2.500 €). Incluye la obra inédita "Algún día mamá" y filtro estricto de cero letras machistas o violentas.',

  // ── Protocolo & Coordinación (Bloque Protocolo) ───────────────────────────
  'proto.tipo_servicio': [
    'Música para ceremonia civil o religiosa',
    'Cóctel y banquete en directo',
    'Animación interactiva mesa por mesa',
    'Sonorización profesional Bose F1 / S1 Pro',
    'Canción personalizada a medida',
  ].join('\n'),
  'proto.eventos_gestionados': '180',
  'proto.coordinacion_dia': 'true',
  'proto.ceremonia_civil': 'true',
  'proto.ceremonia_religiosa': 'true',
  'proto.reunion_previa': 'true',
  'proto.responsable_unico': 'true',
  'proto.notas_protocolo':
    'Coordinación previa con la finca y el wedding planner, entrega de informe acústico < 75 dB SPL (Ley 37/2003) y acompañamiento en fotos con sombreros mexicanos sin coste adicional.',

  // ── Escaparate & Reputación (5.0 · 4 opiniones · 100% completitud) ────────
  'esc.url': 'https://productoraear.com/artistas/edwin-agudelo',
  'esc.rating': '5.0',
  'esc.reviews_count': '4',
  'esc.destacado': 'true',
  'esc.respuesta_horas': '2',
  'esc.perfil_verificado': 'true',
  'esc.aforo_publico': 'Hasta 300 invitados al aire libre con sistema Bose F1 2.000 W',
  'esc.estilos': [
    'Mariachi de gala',
    'Boleros de oro',
    'Baladas románticas',
    'Arias líricas',
    'Latina y Pop actual',
  ].join('\n'),
  'esc.tipos_musica': ['Mariachi', 'Clásica', 'Coral', 'Latina', 'Pop', 'Actual'].join('\n'),
  'esc.servicios_incluidos': [
    'Show inicial para novios y animación con invitados (2×30 min)',
    'Equipo profesional de sonido Bose 2.000 W con técnico por escrito',
    'Ramo de flores para el show de entrada de la novia',
    'Photocall con sombreros mexicanos auténticos',
    'Acompañamiento mesa por mesa para fotos sin coste adicional',
    'Regalo sorpresa en su banda sonora',
  ].join('\n'),
  'esc.servicios_extra': [
    'Sonorización completa de ceremonia (200 €)',
    'Canción personalizada de estudio (desde 99 €)',
    'Agrupación 6 músicos (900 €) · 9 músicos (1.500 €) · 13 músicos Premium Escenográfico (2.500 €)',
  ].join('\n'),
  'esc.que_incluye':
    'Ficha oficial 100% completada (e78903). Show en directo con equipo Bose 2.000 W (hasta 300 pax al aire libre) y técnico por escrito, ramo de flores en la entrada de la novia, photocall con sombreros mexicanos, fotos mesa por mesa sin coste adicional, compromiso contractual de cumplimiento y filtro de cero contenido violento o machista.',
  'esc.equipo_publico': [
    'Edwin Agudelo — CEO, Director Artístico & Voz Principal (Tenor / Mariachi)',
    'Adriana Lenis — Coordinación de Eventos, Atención a Parejas & Producción',
  ].join('\n'),
  'esc.idiomas_publicos': ['Español', 'Inglés', 'Italiano'].join('\n'),
  'esc.ceremonia': 'true',
  'esc.banquete': 'true',
  'esc.barra_libre': 'true',
  'rep.rating_manual': '5.0',
  'rep.reviews_count_manual': '4',
  'rep.testimonios': [
    'Adriana (27/04/2024 · 5.0/5): Contratamos a Edwin para nuestra boda y fue todo un acierto. Su voz en directo emocionó a todos los invitados, el sonido Bose se escuchaba nítido sin molestar y cumplió cada detalle prometido.',
    'Eduardo Lion Wong (03/11/2023 · 5.0/5): Desde el primer contacto la atención fue rapidísima. El día del evento llegó con mucha antelación, montó su equipo Bose y animó a todas las mesas con una elegancia y cercanía increíbles.',
    'Yanet Cecila (03/04/2023 · 5.0/5): Queríamos una sorpresa muy especial y Edwin logró que todo el salón cantara y se emocionara. Repertorio precioso, trato humano inmejorable y 100% recomendable.',
    'Alexandra (12/10/2019 · 5.0/5): Puntual, atento, flexible con las canciones que le pedimos y con una voz espectacular. Todos nuestros invitados quedaron encantados con la actuación.',
  ].join('\n'),
  'rep.casos_exito': [
    '180 bodas y eventos premium auditados en 42 ciudades de España y 9 países de Europa',
    '100% de completitud de ficha oficial (e78903 · valoración 5.0/5.0 Fantástico)',
    'Red de colaboradores homologados en Madrid (Jose Toro Photography, Jaime Leonel Ortiz)',
  ].join('\n'),

  // ── Media, Idiomas, RSC VIMUME & Digital ──────────────────────────────────
  'media.video_count': '38',
  'media.video_presentacion_url': 'https://www.youtube.com/@EdwinAgudeloTenor',
  'media.licencia_media': 'Propias',
  'media.uso_marketing': 'true',
  'idio.idiomas': ['Español', 'Inglés', 'Italiano'].join('\n'),
  'idio.atencion_idiomas': ['Español', 'Inglés'].join('\n'),
  'idio.documentacion_idiomas': ['Español'].join('\n'),
  'rsc.participa_vimume': 'true',
  'rsc.donacion_pct': '10',
  'rsc.impacto_texto':
    'Split Soberano 80/10/10: el 10% de cada contratación financia sesiones neuroacústicas VIMUME (< 75 dB SPL · 40 Hz) en residencias de mayores con certificado fiscal de impacto social (Ley 49/2002) sin encarecer la tarifa.',
  'dig.canonical_url': 'https://productoraear.com/artistas/edwin-agudelo',
  'dig.robots': 'index,follow',
  'dig.whatsapp_link': 'https://wa.me/34693693048',
  'dig.landing_url': 'https://productoraear.com/artistas/edwin-agudelo',

  // ── Preguntas Frecuentes verificadas (6 pares) ────────────────────────────
  'faq.1.pregunta': '¿Cuál es el precio mínimo y máximo y qué formatos oficiales ofrecéis?',
  'faq.1.respuesta':
    'Desde 350 € (Solista Premium Bose 2.000W o Solista Express 30 min) hasta 2.500 € (Agrupación de 13 músicos Premium Escenográfico), pasando por Agrupación de 6 músicos (900 €) y Agrupación de 9 músicos (1.500 €).',
  'faq.2.pregunta': '¿Qué incluye exactamente el pack de boda de Edwin Agudelo?',
  'faq.2.respuesta':
    'Show en directo en 2 pases de 30 minutos, equipo profesional Bose 2.000 W (hasta 300 pax al aire libre) con técnico por escrito, ramo de flores en la entrada de la novia, photocall con sombreros mexicanos, acompañamiento mesa por mesa para fotos sin coste adicional y regalo sorpresa en su banda sonora.',
  'faq.3.pregunta': '¿Disponéis de equipo de sonido propio y cumplís los límites de ruido de las fincas?',
  'faq.3.respuesta':
    'Sí. Trabajamos con sistemas Bose F1 Model 812 (2.000 W), Bose S1 Pro autónomos a batería, mesa digital Behringer XR18 y microfonía Shure Axient Digital / Beta 87A, calibrados a 12 W/pax (70–80 dBA en cóctel y < 75 dB SPL en protocolo VIMUME, Ley 37/2003).',
  'faq.4.pregunta': '¿Cómo funciona el desplazamiento desde Méntrida / Madrid y cubrís toda España?',
  'faq.4.respuesta':
    'Cubrimos las 52 provincias de España y desplazamientos internacionales (9 países de Europa). Desde Hub Méntrida, la tarifa estándar incluye 100 km exentos; a partir del límite exento se aplica 0,50 €/km y 80 € de pernocta si supera 200 km o finaliza a partir de las 01:00 h.',
  'faq.5.pregunta': '¿Se pueden pedir canciones fuera del repertorio o una canción personalizada?',
  'faq.5.respuesta':
    'Sí. El repertorio supera los 400 temas (incluyendo la obra inédita "Algún día mamá") y preparamos temas específicos a petición de los novios o composiciones personalizadas de estudio desde 99 €, siempre libres de contenido machista o violento.',
  'faq.6.pregunta': '¿Cómo se formaliza la reserva y qué garantía contractual incluye?',
  'faq.6.respuesta':
    'Se bloquea la fecha en exclusiva mediante contrato oficial y depósito 100% deducible (Price-Lock SHA-256 de 72 h, desde 100 €; 50% en reservas directas o urgencias < 7 días), con garantía de sustitución homologada en menos de 2 horas.',

  // ── Objeciones y Argumentario verificado (4 pares) ────────────────────────
  'obj.1.objecion': '¿La finca pone problemas con el volumen o el limitador de decibelios?',
  'obj.1.respuesta':
    'No. Entregamos a la dirección de la finca nuestro rider técnico Bose F1 / S1 Pro con cálculo de 12 W/pax y calibración sonométrica (70–80 dBA en cóctel y < 75 dB SPL Ley 37/2003) para evitar cortes durante el evento.',
  'obj.2.objecion': '¿El formato solista necesita infraestructura compleja de la finca?',
  'obj.2.respuesta':
    'No. Nuestro sistema Bose F1 de 2.000 W, mesa XR18 y microfonía Shure Axient / Beta 87A solo requiere una toma estándar de 220V, y en formato móvil/acústico operamos con Bose S1 Pro autónomo a batería.',
  'obj.3.objecion': '¿Qué ocurre si surge un imprevisto de última hora o cambios de horario?',
  'obj.3.respuesta':
    'Todas las contrataciones incluyen compromiso por escrito, equipamiento de respaldo, garantía de sustituto homologado en menos de 2 horas y coordinación directa con la finca y el wedding planner.',
  'obj.4.objecion': '¿Las letras de mariachi pueden resultar inadecuadas para una boda familiar?',
  'obj.4.respuesta':
    'Nunca. Aplicamos un filtro editorial estricto de cero contenido violento o machista, seleccionando boleros, rancheras de gala, baladas y arias líricas pensadas para emocionar a todas las generaciones.',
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

    const saved = await saveProviderProfileValues({
      providerSlug: TARGET_SLUG,
      category: TARGET_CATEGORY,
      values: VERIFIED_FIELDS,
      updatedBy: UPDATED_BY,
    });

    if (saved.rejected.length > 0) {
      throw new Error(
        `FAIL-CLOSED: saveProviderProfileValues rechazó claves para ${TARGET_SLUG}: ${saved.rejected.join(', ')}`,
      );
    }

    const publicSections = await loadPublicProviderProfile(TARGET_SLUG, TARGET_CATEGORY);
    if (publicSections.length === 0) {
      throw new Error(
        `FAIL-CLOSED: loadPublicProviderProfile devolvió 0 secciones para ${TARGET_SLUG}`,
      );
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
        `FAIL-CLOSED: loadPublicProviderProfile expuso ${sensitiveExposed} campos sensibles para ${TARGET_SLUG}`,
      );
    }

    const summary = {
      slug: TARGET_SLUG,
      category: TARGET_CATEGORY,
      written: saved.written,
      filled: saved.filled,
      total: saved.total,
      rejected: saved.rejected,
      publicSections: publicSections.length,
      sensitiveExposed,
    };

    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('[seed_edwin_agudelo_fields] ERROR:', error);
  process.exit(1);
});
