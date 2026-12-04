#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * ════════════════════════════════════════════════════════════════════════════
 * TAXONOMÍA CANÓNICA DEL CLASIFICADOR LOCAL DE LEADS (MOTOR 0 TOKENS)
 * ════════════════════════════════════════════════════════════════════════════
 * Fuente única de verdad del motor local `scripts/local_ai/`. El microservicio
 * (`lead_classifier_local.cjs`) y el arnés (`scripts/verify_local_classifier.cjs`)
 * importan ESTE módulo, de modo que el contrato no puede derivar entre ambos:
 *
 *   { "category": <6 categorías>, "urgency": <3 niveles>, "confidence": 0.0-1.0 }
 *
 * Reglas de diseño:
 *  · Módulo PURO y CommonJS: sin red, sin `node:crypto`, sin disco. Importable
 *    desde el microservicio, desde el arnés y desde cualquier `node -e`.
 *  · CERO PII: la heurística sólo produce categorías, urgencias y un motivo
 *    técnico (`reason`). Ningún fragmento del texto del cliente se devuelve.
 *  · Las 6 categorías y los 3 niveles de urgencia son los de la Directiva §4.2.
 *    Un valor fuera de este conjunto es un rechazo, no una advertencia.
 * ════════════════════════════════════════════════════════════════════════════
 */
'use strict';

/** Las 6 categorías soberanas del motor local (Directiva §4.2). */
const LEAD_CATEGORIES = Object.freeze([
  'B2C_MARIACHI_BODA',
  'B2C_SERENATA',
  'B2G_AYUNTAMIENTO_LCSP',
  'VIMUME_SENIOR',
  'PROVEEDOR_ALIANZA',
  'CURIOSO_SPAM',
]);

/** Los 3 niveles de urgencia admitidos. */
const LEAD_URGENCIES = Object.freeze(['ALTA', 'MEDIA', 'BAJA']);

/** Modos de inferencia (AF-2: todo motor declara si es REAL o SIMULADO). */
const CLASSIFIER_MODES = Object.freeze(['LOCAL_LLM', 'HEURISTIC_FALLBACK']);

/** Modelo base documental del `Modelfile.classifier`. */
const LOCAL_MODEL_BASE = 'qwen2.5:3b-instruct';

/** Prefijo de línea de log (una línea JSON por inferencia, cero PII). */
const LOG_PREFIX = 'LOCAL_AI';

/**
 * Diccionario heurístico en español (ES) con tolerancia a plurales y sin
 * dependencia de librerías externas. El orden de evaluación importa: primero
 * proveedor/VIMUME/B2G (los casos que mueven dinero o responsabilidad legal),
 * después B2C y, por último, el descarte de curiosos.
 */
const HEURISTIC_RULES = Object.freeze([
  {
    category: 'PROVEEDOR_ALIANZA',
    urgency: 'ALTA',
    keywords: [
      'proveedor',
      'proveedores',
      'catering',
      'finca',
      'fincas',
      'bodega',
      'hotel',
      'restaurante',
      'alianza',
      'colaboracion',
      'colaboraciones',
      'comision',
      'comisiones',
      'partnership',
      'homologacion',
      'homologar',
      'peaje',
    ],
  },
  {
    category: 'B2G_AYUNTAMIENTO_LCSP',
    urgency: 'ALTA',
    keywords: [
      'ayuntamiento',
      'ayuntamientos',
      'licitacion',
      'licitaciones',
      'lcsp',
      'contratacion menor',
      'contrato menor',
      'presupuesto municipal',
      'facturae',
      'pliego',
      'pliegos',
      'festejos populares',
      'fiestas patronales',
      'concejal',
      'concejalia',
      'alcalde',
      'alcaldesa',
      'dir3',
      'cpv',
      'b2g',
      'administracion local',
      'junta de gobierno',
    ],
  },
  {
    category: 'VIMUME_SENIOR',
    urgency: 'MEDIA',
    keywords: [
      'residencia',
      'residencias',
      'geriatrico',
      'geriatricos',
      'tercera edad',
      'mayores',
      'alzheimer',
      'alzheimers',
      'demencia',
      'estimulacion cognitiva',
      'musicoterapia',
      'terapia sonora',
      'vimume',
      '40 hz',
      '40hz',
      'neuroacustica',
      'dependencia',
      'centro de dia',
    ],
  },
  {
    category: 'B2C_SERENATA',
    urgency: 'MEDIA',
    keywords: [
      'serenata',
      'serenatas',
      'cumpleanos',
      'cumpleanero',
      'aniversario',
      'aniversarios',
      'sorpresa',
      'pedir matrimonio',
      'peticion de mano',
      'homenaje',
      'homenajes',
      'celebracion familiar',
    ],
  },
  {
    category: 'B2C_MARIACHI_BODA',
    urgency: 'ALTA',
    keywords: [
      'boda',
      'bodas',
      'casamiento',
      'casamientos',
      'ceremonia',
      'novios',
      'novia',
      'novio',
      'enlace matrimonial',
      'matrimonio',
      'matrimonios',
      'banquete',
      'convite',
      'mariachi',
      'mariachis',
      'solista',
      'solistas',
      'presupuesto',
      'disponibilidad',
      'reservar',
      'reserva',
    ],
  },
]);

/**
 * Señales de descarte inmediato (CURIOSO_SPAM). Si el texto sólo contiene
 * estas señales y ninguna regla de negocio, el lead no consume tiempo comercial.
 */
const SPAM_SIGNALS = Object.freeze([
  'seo',
  'backlink',
  'backlinks',
  'posicionamiento web',
  'crypto',
  'criptomoneda',
  'bitcoin',
  'inversion garantizada',
  'prestamo',
  'trabajo desde casa',
  'teletrabajo',
  'prueba de sistema',
  'lorem ipsum',
  'webinar gratuito',
  'curso online',
  'marketing digital',
  'publicidad masiva',
]);

/**
 * Marcadores temporales que elevan la urgencia a ALTA aun sin coincidencia
 * de categoría: un evento con fecha inminente no admite triaje diferido.
 */
const URGENCY_MARKERS = Object.freeze([
  'esta semana',
  'manana',
  'pasado manana',
  'urgente',
  'urgencia',
  'hoy',
  'en 48 horas',
  'inmediato',
  'cuanto antes',
  'este sabado',
  'este fin de semana',
  'proximo sabado',
]);

/** Normaliza el texto: minúsculas, sin diacríticos, espacios colapsados. */
function normalizeText(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** TRUE si el valor es una categoría soberana. */
function isLeadCategory(value) {
  return typeof value === 'string' && LEAD_CATEGORIES.includes(value);
}

/** TRUE si el valor es una urgencia admitida. */
function isLeadUrgency(value) {
  return typeof value === 'string' && LEAD_URGENCIES.includes(value);
}

/** Ajusta la confianza al rango contractual [0, 1] con 2 decimales. */
function clampConfidence(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  const bounded = Math.min(1, Math.max(0, numeric));
  return Math.round(bounded * 100) / 100;
}

/**
 * Casos sintéticos canónicos del arnés (§4.5). El texto es sintético y no
 * contiene datos personales reales: cero PII, cero teléfonos, cero importes.
 */
const HARNESS_CASES = Object.freeze([
  {
    id: 'C1_BODA',
    text: 'Hola, me caso el proximo sabado en Mentrida y quiero un mariachi para la ceremonia de boda.',
    expect: 'B2C_MARIACHI_BODA',
  },
  {
    id: 'C2_LCSP',
    text: 'El Ayuntamiento de Huesca necesita presupuesto para festejos populares por contratacion menor Art. 118 LCSP con CIF y facturae.',
    expect: 'B2G_AYUNTAMIENTO_LCSP',
  },
  {
    id: 'C3_VIMUME',
    text: 'Somos una residencia de mayores y queremos sesiones de estimulacion cognitiva con musicoterapia 40 Hz para los residentes.',
    expect: 'VIMUME_SENIOR',
  },
  {
    id: 'C4_CURIOSO',
    text: 'hola, ofrezco posicionamiento web y backlinks para tu negocio, hola',
    expect: 'CURIOSO_SPAM',
  },
]);

module.exports = Object.freeze({
  LEAD_CATEGORIES,
  LEAD_URGENCIES,
  CLASSIFIER_MODES,
  LOCAL_MODEL_BASE,
  LOG_PREFIX,
  HEURISTIC_RULES,
  SPAM_SIGNALS,
  URGENCY_MARKERS,
  HARNESS_CASES,
  normalizeText,
  isLeadCategory,
  isLeadUrgency,
  clampConfidence,
});
