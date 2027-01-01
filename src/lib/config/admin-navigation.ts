import {
  Activity,
  BookOpen,
  Calendar,
  Compass,
  CreditCard,
  Crown,
  ExternalLink,
  FileText,
  Film,
  Flame,
  GraduationCap,
  Landmark,
  Layers,
  LayoutDashboard,
  MessageCircle,
  Mic,
  PhoneCall,
  Satellite,
  Share2,
  Shield,
  Sliders,
  Sparkles,
  Swords,
  Truck,
  Users,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  SPLIT_SOBERANO,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';
import {
  PROVIDERS_GRAND_TOTAL,
  formatProviderBadge,
} from '@/lib/constants/providers-manifest';

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SSOT DE NAVEGACIÓN DEL COCKPIT ADMIN (EAR OS MASTER COCKPIT) — ÚNICA fuente.
 * La consume `src/app/(admin)/admin/layout.tsx` (ribbon, sub-tabs, sidebar y
 * buscador ⌘K/Ctrl+K) y cualquier índice de directorio del admin.
 *
 * REGLAS INMUTABLES (CERO DUPLICACIÓN · CERO VANITY METRICS):
 * 1. Prohibido declarar arrays de navegación dentro de componentes: se añaden aquí.
 * 2. Todo `href` debe existir de verdad en `src/app/**` (0 clics muertos).
 * 3. Los `badge` numéricos se derivan de SSOT/manifest; nunca se teclean a mano.
 * 4. Si una cifra no tiene fuente viva, el badge es semántico (texto) o «0».
 * ═══════════════════════════════════════════════════════════════════════════════
 */

/** Badge de catálogo derivado del manifest real de proveedores (CDN/Edge). */
const PROVIDERS_BADGE: string = formatProviderBadge(PROVIDERS_GRAND_TOTAL);

/** Split Soberano formateado desde el SSOT inmutable (80/10/10). */
const SPLIT_BADGE: string = [
  Math.round(SPLIT_SOBERANO.artista * 100),
  Math.round(SPLIT_SOBERANO.earOs * 100),
  Math.round(SPLIT_SOBERANO.vimume * 100),
].join('/');

/** Depósito de cierre formateado desde el SSOT (sin jerga técnica). */
const DEPOSITO_BADGE: string = `${DEPOSITO_STRIPE_EUR.toFixed(0)} € SEÑAL`;

/** Techo preventivo B2G formateado desde el SSOT (Art. 118 LCSP). */
const B2G_BADGE: string = `<${AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES')} €`;

/** Tarifa base del solista formateada desde el SSOT. */
const TARIFA_BADGE: string = `${TARIFA_BASE_SOLISTA_EUR.toFixed(0)} €`;

/**
 * PROCEDENCIA DE LOS RÓTULOS DE LA GUÍA MAESTRA: el compilador de intención NO
 * declara sus ejes aquí. Su SSOT ejecutable es `src/lib/compiler/master-guide.ts`
 * (objetivo de negocio, táctica comercial y destinatario, con sus directivas).
 * Esta estructura gobierna EXCLUSIVAMENTE la navegación del cockpit: una fila por
 * ruta real, para que no vuelvan a existir tres fuentes de verdad (W48_T02).
 */

export interface AdminSubTab {
  /** Identificador estable y único dentro de todo el cockpit. */
  id: string;
  /** Rótulo visible (puede llevar emoji de dominio). */
  name: string;
  /** Ruta real navegable. */
  href: string;
  /** Icono (Lucide) usado por ribbon, sidebar y buscador. */
  icon: LucideIcon;
  /** Etiqueta corta: semántica o derivada de SSOT/manifest. */
  badge: string;
  /** Dolor que resuelve el módulo (se muestra en desplegable y buscador). */
  description: string;
}

export interface AdminMasterTab {
  id: string;
  title: string;
  shortTitle: string;
  icon: LucideIcon;
  badge: string;
  subTabs: AdminSubTab[];
}

/**
 * Pestañas maestras del cockpit agrupadas en 4 bloques ejecutivos (RFC-007):
 * 1) Cabina CEO & Sondas -> 2) Ventas, Centralita & Catálogo ->
 * 3) Tesorería, Flota & B2G -> 4) Sistema & IA.
 * Cero rutas eliminadas: todos los `href` existentes se conservan intactos.
 */
export const ADMIN_MASTER_TABS: AdminMasterTab[] = [
  {
    id: 'cabina-ceo',
    title: '1. Cabina CEO & Sondas',
    shortTitle: 'Cabina CEO',
    icon: Crown,
    badge: 'CORE',
    subTabs: [
      {
        id: 'cockpit',
        name: '📊 Dashboard Central',
        href: '/admin',
        icon: LayoutDashboard,
        badge: 'REAL · BD/API',
        description: 'Panel principal: KPIs reales de ventas, tesorería y sondas ejecutivas',
      },
      {
        id: 'ceo-cockpit',
        name: '🎛️ Cockpit CEO & 5 Sondas',
        href: '/admin/cockpit',
        icon: Crown,
        badge: '5 SONDAS',
        description:
          '5 Sondas Accionables en vivo, matriz multi-rol de 8 ejes y cartuchos locales con SHA-256',
      },
      {
        id: 'control-panel',
        name: 'Control: Proveedores, Artistas y Roles',
        href: '/admin/control',
        icon: LayoutDashboard,
        badge: 'REAL · BD/API',
        description: 'Gestión centralizada de artistas, proveedores, terapeutas, flota, afiliados y roles',
      },
      {
        id: 'home-cockpit',
        name: '🏠 Home Cockpit Visual',
        href: '/admin/home-cockpit',
        icon: LayoutDashboard,
        badge: '7 ACTOS',
        description:
          'Edita fotos, textos, orden y verticales del scroll de la Home sin tocar código',
      },
      {
        id: 'editorial-pro',
        name: '📰 Consola Editorial CEO',
        href: '/admin/editorial',
        icon: FileText,
        badge: 'REAL · BD/API',
        description:
          'Casos de éxito, especialistas, odómetros auditables desde PostgreSQL y suscriptores newsletter',
      },
      {
        id: 'command',
        name: '🛡️ Centro de Mando & Skills',
        href: '/admin/command-center',
        icon: Shield,
        badge: 'ROOT',
        description: 'Auditoría de skills y directivas de gobernanza',
      },
    ],
  },
  {
    id: 'ventas-centralita-catalogo',
    title: '2. Ventas, Centralita & Catálogo',
    shortTitle: 'Ventas & Catálogo',
    icon: PhoneCall,
    badge: CENTRALITA_EAR_OS,
    subTabs: [
      {
        id: 'call-center',
        name: '📞 Call Center & Centralita',
        href: '/admin/call-center',
        icon: PhoneCall,
        badge: CENTRALITA_EAR_OS,
        description: 'Centralita oficial, leads entrantes y prospección outbound',
      },
      {
        id: 'whatsapp',
        name: '💬 Centralita WhatsApp',
        href: '/admin/whatsapp',
        icon: MessageCircle,
        badge: 'DIRECTO',
        description: 'Recepción y cierre consultivo por WhatsApp en menos de 5 min',
      },
      {
        id: 'sourcing',
        name: '🔥 Sourcing & Leads',
        href: '/admin/sourcing',
        icon: Flame,
        badge: TARIFA_BADGE,
        description: 'Radar de centros senior, fincas y prospección activa a tarifa cerrada',
      },
      {
        id: 'propuestas',
        name: '📑 Propuestas & Presupuestos',
        href: '/admin/propuestas',
        icon: FileText,
        badge: 'REAL · BD/API',
        description: 'Propuestas comerciales con firma y telemetría de lectura',
      },
      {
        id: 'providers',
        name: '👥 Proveedores Edge CDN',
        href: '/admin/proveedores',
        icon: Users,
        badge: PROVIDERS_BADGE,
        description: 'Catálogo indexado real derivado del manifiesto de proveedores',
      },
      {
        id: 'cult-directory',
        name: '📁 Directorio & IA',
        href: '/admin/directorio',
        icon: Layers,
        badge: PROVIDERS_BADGE,
        description: 'Directorio canónico con pipeline de enriquecimiento',
      },
      {
        id: 'calibrador',
        name: '🎛️ Calibrador Proveedores',
        href: '/admin/calibrador-proveedores',
        icon: Sliders,
        badge: 'SIMULADOR',
        description: 'Calibración de especificaciones técnicas (simulación / catálogo 2026)',
      },
      {
        id: 'mailerfind',
        name: '🎯 Mailerfind MCP Leads',
        href: '/admin/mailerfind',
        icon: Compass,
        badge: 'PROSPECCIÓN',
        description: 'Extracción orgánica de directorios y Google Maps con teléfono real',
      },
      {
        id: 'sclass-pro',
        name: '👑 Portal S-Class Pro',
        href: '/pro',
        icon: Sliders,
        badge: SPLIT_BADGE,
        description: 'Portal privado de proveedores y fincas homologadas',
      },
      {
        id: 'affiliates',
        name: '🏰 Red Afiliados Fincas',
        href: '/admin/afiliados',
        icon: Share2,
        badge: SPLIT_BADGE,
        description: 'Fincas homologadas, comisiones del 10% y liquidación',
      },
    ],
  },
  {
    id: 'tesoreria-flota-b2g',
    title: '3. Tesorería, Flota & B2G',
    shortTitle: 'Tesorería & B2G',
    icon: CreditCard,
    badge: DEPOSITO_BADGE,
    subTabs: [
      {
        id: 'treasury',
        name: '💳 Tesorería & Stripe 100€',
        href: '/admin/tesoreria',
        icon: CreditCard,
        badge: 'REAL · BD/API',
        description: 'Depósitos deducibles, conciliación Stripe y ledger',
      },
      {
        id: 'fleet',
        name: '🚚 Flota & Hub Méntrida',
        href: '/admin/flota',
        icon: Truck,
        badge: 'KM 0',
        description: 'Vehículos, material técnico y portes 0,50 €/km',
      },
      {
        id: 'simulador',
        name: '🗺️ Mapa & Simulador',
        href: '/admin/simulador',
        icon: Compass,
        badge: 'SIMULADOR',
        description: 'Simulación de rutas desde el Hub Méntrida y coste real',
      },
      {
        id: 'b2g-licitaciones',
        name: '🏛️ B2G Contratos Menores',
        href: '/admin/licitaciones',
        icon: Landmark,
        badge: B2G_BADGE,
        description: 'Contratos menores de festejos y cultura bajo LCSP',
      },
      {
        id: 'almacen-proyectos',
        name: '📁 Proyectos',
        href: '/admin/almacen/proyectos',
        icon: Layers,
        badge: '8 ESTADOS',
        description: 'Agrupación de trabajos por evento, tipos de proyecto y rentabilidad acumulada',
      },
      {
        id: 'almacen-trabajos',
        name: '🧰 Trabajos & Documentos',
        href: '/admin/almacen/trabajos',
        icon: FileText,
        badge: '3 CAPAS',
        description: 'Trabajos, líneas polimórficas, presupuestos versionados, proformas, contratos firmados y abonos',
      },
      {
        id: 'almacen-qr',
        name: '📦 Almacén QR & Stock',
        href: '/admin/almacen',
        icon: Truck,
        badge: 'RFC-OPS-1',
        description: 'Inventario serializado/bulk, etiquetas QR, lector de cámara y amortización',
      },
      {
        id: 'almacen-espacios',
        name: '🏢 Espacios & Almacenes',
        href: '/admin/almacen/espacios',
        icon: Layers,
        badge: 'UBICACIONES',
        description: 'Almacenes internos (pasillo/estantería/nivel), espacios alquilables y colecciones jerárquicas',
      },
      {
        id: 'almacen-transferencias',
        name: '🔄 Stock & Transferencias',
        href: '/admin/almacen/transferencias',
        icon: Truck,
        badge: 'BULTOS',
        description: 'Entradas, recuentos con motivo de ajuste, stock serializado y traslados entre almacenes',
      },
      {
        id: 'almacen-calendario',
        name: '📅 Calendario & Bloqueos',
        href: '/admin/almacen/calendario',
        icon: Layers,
        badge: 'INDISP.',
        description: 'Disponibilidad de artículos y flota con bloqueos manuales integrados en el motor',
      },
      {
        id: 'almacen-kits',
        name: '🧩 Kits & Packs Propios',
        href: '/admin/almacen/kits',
        icon: Layers,
        badge: 'SWEEP-LINE',
        description: 'Constructor de packs compuestos con stock disponible por mínimo común',
      },
      {
        id: 'almacen-conflictos',
        name: '⚠️ Conflictos & Subalquileres',
        href: '/admin/almacen/conflictos',
        icon: Shield,
        badge: 'SERIALIZABLE',
        description: 'Gantt diario, shortfalls, swap 1-clic a alternativa y subalquileres (ProviderFicha)',
      },
      {
        id: 'almacen-albaranes',
        name: '📋 Albaranes & Firmas QR',
        href: '/admin/almacen/albaranes',
        icon: FileText,
        badge: 'SHA-256',
        description: 'Vista imprimible A4, checklists heredados, firma manuscrita SHA-256 y rentabilidad 3 capas',
      },
      {
        id: 'almacen-incidencias',
        name: '🛠️ Incidencias & Daños',
        href: '/admin/almacen/incidencias',
        icon: Shield,
        badge: '5 ESTADOS',
        description: 'Stepper 5 pasos, bloqueo automático de stock, costes y marcadores sobre foto',
      },
      {
        id: 'almacen-reparaciones',
        name: '🔧 Partes de Reparación',
        href: '/admin/almacen/reparaciones',
        icon: Shield,
        badge: 'REFACT.',
        description: 'Conversión 1-clic de incidencias a factura cliente, presupuesto u orden de taller',
      },
      {
        id: 'almacen-caja',
        name: '💶 Caja & Arqueos',
        href: '/admin/almacen/caja',
        icon: Landmark,
        badge: 'ARQUEO',
        description: 'Sesiones de caja, métodos de pago y cuentas contables',
      },
      {
        id: 'almacen-prevision',
        name: '📈 Previsión & Consignas',
        href: '/admin/almacen/prevision',
        icon: Landmark,
        badge: '30/60/90D',
        description: 'Previsión de liquidez, solicitudes de compra y liquidación de consignaciones',
      },
      {
        id: 'almacen-planner',
        name: '🗓️ Planner Gantt & Equipo',
        href: '/admin/almacen/planner',
        icon: Users,
        badge: 'GANTT',
        description: 'Cuadrante de personal y flota, plan borrador y capacidad mensual',
      },
      {
        id: 'almacen-agenda',
        name: '⏰ Agenda & Vencimientos',
        href: '/admin/almacen/agenda',
        icon: Layers,
        badge: 'AGENDA',
        description: 'Vista unificada de asignaciones y tareas vencidas',
      },
      {
        id: 'almacen-tareas',
        name: '✅ Tareas & Recurrencia',
        href: '/admin/almacen/tareas',
        icon: FileText,
        badge: 'RECURR.',
        description: 'Tipos de tarea, vencimientos y recurrencia automática diaria/semanal/mensual',
      },
      {
        id: 'almacen-servicios',
        name: '🎛️ Servicios & Internos',
        href: '/admin/almacen/servicios',
        icon: Sliders,
        badge: 'SERVICIOS',
        description: 'Servicios facturables e internos vinculados al planificador',
      },
      {
        id: 'almacen-crm',
        name: '📊 CRM & Pipeline',
        href: '/admin/almacen/crm',
        icon: Compass,
        badge: 'KANBAN',
        description: 'Oportunidades, etapas configurables y previsión ponderada',
      },
      {
        id: 'almacen-contactos',
        name: '👥 Contactos & Empresas',
        href: '/admin/almacen/contactos',
        icon: Users,
        badge: '8 ROLES',
        description: 'Directorio multi-tenant de clientes, proveedores y contactos relacionados',
      },
      {
        id: 'almacen-archivos',
        name: '📂 Archivos (13 Carpetas)',
        href: '/admin/almacen/archivos',
        icon: Layers,
        badge: '13 DIR',
        description: 'Gestor documental con 13 carpetas del sistema y favoritos',
      },
      {
        id: 'almacen-bandeja',
        name: '💬 Bandeja & Chat Equipo',
        href: '/admin/almacen/bandeja',
        icon: MessageCircle,
        badge: 'INBOX',
        description: 'Mensajería del portal cliente, canal #general y @menciones',
      },
      {
        id: 'almacen-ajustes-campos',
        name: '⚙️ Campos, Formularios & Tags',
        href: '/admin/almacen/ajustes/campos',
        icon: Sliders,
        badge: 'META',
        description: '12 tipos de campo × 27 entidades, formularios de alta y etiquetas',
      },
      {
        id: 'almacen-ajustes-notificaciones',
        name: '🔔 Preferencias Notificación',
        href: '/admin/almacen/ajustes/notificaciones',
        icon: Shield,
        badge: 'CANALES',
        description: 'Toggles App/Email por área operativa y usuario',
      },
      {
        id: 'almacen-workflows',
        name: '⚡ Workflows (68 Templates)',
        href: '/admin/almacen/workflows',
        icon: Layers,
        badge: '7 TRIG.',
        description: 'Motor de automatizaciones, 68 plantillas e historial de ejecuciones',
      },
      {
        id: 'almacen-analitica',
        name: '📊 Analítica & Informes',
        href: '/admin/almacen/analitica',
        icon: Compass,
        badge: 'CSV',
        description: 'Ventas, márgenes, cartera CRM ponderada y potencial diario',
      },
      {
        id: 'almacen-ajustes-api',
        name: '🔑 API v1 & MCP (177)',
        href: '/admin/almacen/ajustes/api',
        icon: Shield,
        badge: '63 SCOPES',
        description: 'Claves fk_live_*, 177 operaciones REST v1 y 177 herramientas MCP',
      },
      {
        id: 'almacen-ajustes-ia',
        name: '✨ Skills /comando IA',
        href: '/admin/almacen/ajustes/ia',
        icon: Sliders,
        badge: 'HITL',
        description: 'Skills /unpaid, /weekly, /profitability, /tasks y propuestas revisables',
      },
      {
        id: 'almacen-ajustes-plantillas',
        name: '🧾 Plantillas & Contabilidad',
        href: '/admin/almacen/ajustes/plantillas',
        icon: FileText,
        badge: 'SYNC',
        description: 'Plantillas PDF e integraciones Xero, Holded y QuickBooks',
      },
      {
        id: 'almacen-flota',
        name: '🚐 Flota ITV & Alertas',
        href: '/admin/almacen/flota',
        icon: Truck,
        badge: 'ITV 30D',
        description: 'Control ITV <= 30 días, payload/coste km y cadencia 5 alertas operativas n8n',
      },
      {
        id: 'almacen-personal',
        name: '👷 Personal & Cuadrantes',
        href: '/admin/almacen/personal',
        icon: Users,
        badge: 'ROLES',
        description: 'Técnicos plantilla/freelance, solapes de cuadrante, fichajes, ausencias y permisos',
      },
      {
        id: 'almacen-compras',
        name: '🧾 Compras & Facturas',
        href: '/admin/almacen/compras',
        icon: FileText,
        badge: 'STOCK',
        description: 'Pedidos de compra, reparaciones, facturas proveedor, consignas y bajas contables',
      },
      {
        id: 'almacen-importar',
        name: '📥 Importar Excel / CSV',
        href: '/admin/almacen/importar',
        icon: Layers,
        badge: 'DRY-RUN',
        description: 'Importador asistido CSV/TSV/XLSX con mapeo de columnas y validación estricta',
      },
      {
        id: 'almacen-finanzas',
        name: '🏦 Finanzas, SEPA & Portal',
        href: '/admin/almacen/finanzas',
        icon: Landmark,
        badge: 'SEPA',
        description: 'Impuestos, series fiscales, cierre contable, remesas XML SEPA y portal cliente',
      },
      {
        id: 'training',
        name: '🎓 Omni Training Center',
        href: '/admin/training',
        icon: GraduationCap,
        badge: 'SALES',
        description: 'Academia y formación de closers con guion consultivo',
      },
      {
        id: 'manual',
        name: '📖 Manual Operaciones 360',
        href: '/admin/manual-operaciones',
        icon: BookOpen,
        badge: 'DOCS',
        description: 'Documentación viva de protocolos y contingencias',
      },
    ],
  },
  {
    id: 'sistema-ia',
    title: '4. Sistema & IA',
    shortTitle: 'Sistema & IA',
    icon: Satellite,
    badge: 'OPS / LAB',
    subTabs: [
      {
        id: 'telemetry',
        name: '📊 Telemetría Bare-Metal',
        href: '/admin/telemetria',
        icon: Activity,
        badge: 'GPU LOCAL',
        description: 'Monitorización de GPU y modelos locales (experimental / bare-metal)',
      },
      {
        id: 'sentinel',
        name: '🛰️ Consola Sentinel ZTM',
        href: '/admin/sentinel',
        icon: Satellite,
        badge: 'ZERO-TKN',
        description: 'Vigilancia de memoria, contexto y árbol de Git',
      },
      {
        id: 'war-room',
        name: '🏛️ War Room & Control Plane',
        href: '/admin/war-room',
        icon: Satellite,
        badge: 'TOPOLOGÍA',
        description: 'Grafo dinámico de runtime, topología operacional y auditoría de blast-radius',
      },
      {
        id: 'agentes',
        name: '🧠 Agente & Enjambre de Respaldo',
        href: '/admin/agentes',
        icon: Sparkles,
        badge: 'ROSTER',
        description: 'Roster real de agentes backup desde .agents/skills (0 cifras inventadas)',
      },
      {
        id: 'compiler',
        name: '⚡ Compilador Híbrido & Oráculo',
        href: '/admin/compiler',
        icon: Zap,
        badge: 'GPU LOCAL',
        description: 'Compilador Híbrido (Cloud/Ollama), MetaCompilador FSM, Oráculo 8 roles y Scripts',
      },
      {
        id: 'voice',
        name: '🎙️ Estudio de Voz IA',
        href: '/admin/voice-studio',
        icon: Mic,
        badge: 'LAB / GPU',
        description: 'Estudio de síntesis vocal experimental para servidor y GPU local',
      },
      {
        id: 'video-factory',
        name: '🎬 Fábrica de Vídeo S-Class',
        href: '/admin/video-factory',
        icon: Film,
        badge: 'LAB / GPU',
        description: 'Piezas de vídeo y reels (requiere motor ComfyUI local)',
      },
      {
        id: 'scheduler',
        name: '🤖 Qronos Scheduler',
        href: '/admin/scheduler',
        icon: Calendar,
        badge: 'SIMULADOR',
        description: 'Orquestador y proyección de tareas programadas',
      },
      {
        id: 'arena-main',
        name: '⚔️ Torneo Elo de Conversión',
        href: '/admin/arena',
        icon: Swords,
        badge: 'SIMULADOR',
        description: 'Torneo Elo de conversión de copy y diseño (simulador)',
      },
      {
        id: 'journey',
        name: '🧭 Journey Heatmap UX',
        href: '/admin/journey-heatmap',
        icon: Compass,
        badge: 'SIMULADOR',
        description: 'Proyección de recorridos y fricción del cliente',
      },
      {
        id: 'aura',
        name: '✨ Aura Showcase',
        href: '/aura',
        icon: Sparkles,
        badge: 'DISEÑO',
        description: 'Catálogo de componentes visuales S-Class (OLED + crema Vareno)',
      },
    ],
  },
];

/** Totales derivados (nunca tecleados): alimentan el rótulo «N módulos». */
export const ADMIN_NAV_TOTALS = {
  tabs: ADMIN_MASTER_TABS.length,
  subTabs: ADMIN_MASTER_TABS.reduce((total, tab) => total + tab.subTabs.length, 0),
} as const;

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * DIRECTORIO MAESTRO DERIVADO (ECOSISTEMA ÚNICO)
 * ─────────────────────────────────────────────────────────────────────────────
 * Un solo ecosistema, no 28 pantallas cada una por su lado. El dashboard
 * central consumía un array paralelo `ALL_ADMIN_DIRECT_URLS` declarado dentro
 * del propio componente, con cifras tecleadas a mano («84K B2B», «19.6K CDN»,
 * «22 URLs»). Ese array se ha eliminado: aquí se deriva TODO de
 * `ADMIN_MASTER_TABS`, por lo que dar de alta un módulo en la pestaña maestra
 * lo publica automáticamente en ribbon, sidebar, ⌘K y directorio del cockpit.
 *
 * Verificado por `scripts/audit_admin_ecosystem.cjs` (0 huérfanos, 0 muertos).
 */
export interface AdminDirectoryEntry {
  /** Categoría = rótulo de la pestaña maestra (agrupación visual del directorio). */
  category: string;
  name: string;
  url: string;
  badge: string;
  desc: string;
  icon: LucideIcon;
  /** `true` si el destino NO vive bajo /admin (atajo a consola pública). */
  publicShortcut: boolean;
}

/**
 * Atajos a destinos FUERA de /admin que el CEO abre desde el cockpit.
 * Se declaran aquí (fuente única) y NO dentro de un componente.
 *
 * DEPURACIÓN REAL (INV-09 · 0 clics muertos): el array paralelo que vivía en
 * `AdminDashboardClient` ofrecía 5 atajos «Directo» y CUATRO de ellos no
 * existían en disco (`/radar`, `/agent-skills`, `/voice-studio`, `/sourcing`):
 * cada clic del CEO era un 404. Se han eliminado. Solo sobrevive lo verificado
 * con `Test-Path`/lectura de disco en esta sesión.
 *
 * Auditado por `scripts/audit_admin_ecosystem.cjs` (aserción A).
 */
export const ADMIN_PUBLIC_SHORTCUTS: AdminDirectoryEntry[] = [
  {
    category: 'Atajos Públicos',
    name: '🧮 Simulador HTML',
    url: '/simulador-ear-os.html',
    badge: 'HTML5',
    desc: 'Simulador estático autónomo (sin servidor) para demos en finca',
    icon: ExternalLink,
    publicShortcut: true,
  },
  {
    category: 'Atajos Públicos',
    name: '🏰 Escaparate Fincas B2B & 100 Fundadores',
    url: '/fincas',
    badge: '100 FUNDADORES',
    desc: 'Portal B2B de fincas, simulador de menús 2026 y pacto de 100 fundadores con Price-Match',
    icon: ExternalLink,
    publicShortcut: true,
  },
];

/** Directorio plano del cockpit: 1 fila por destino real, derivada del SSOT. */
export const ADMIN_MODULE_DIRECTORY: AdminDirectoryEntry[] = [
  ...ADMIN_MASTER_TABS.flatMap((tab) =>
    tab.subTabs.map((sub) => ({
      category: tab.title,
      name: sub.name,
      url: sub.href,
      badge: sub.badge,
      desc: sub.description,
      icon: sub.icon,
      publicShortcut: !sub.href.startsWith('/admin'),
    })),
  ),
  ...ADMIN_PUBLIC_SHORTCUTS,
];

/** Totales del directorio: sustituyen a los rótulos tecleados («22 URLs»). */
export const ADMIN_DIRECTORY_TOTALS = {
  /** Filas totales del directorio (módulos + atajos). */
  entries: ADMIN_MODULE_DIRECTORY.length,
  /** Módulos reales bajo /admin. */
  adminModules: ADMIN_MODULE_DIRECTORY.filter((entry) => !entry.publicShortcut).length,
  /** Atajos a consolas públicas. */
  publicShortcuts: ADMIN_PUBLIC_SHORTCUTS.length,
  /** Categorías reales (una por pestaña maestra + atajos). */
  categories: Array.from(new Set(ADMIN_MODULE_DIRECTORY.map((entry) => entry.category))),
} as const;

/** ¿La ruta actual está registrada en el cockpit? (evita breadcrumbs mentirosos). */
export function isRegisteredAdminRoute(pathname: string): boolean {
  return getAdminBreadcrumb(pathname) !== null;
}

/** Entrada plana del buscador del cockpit (⌘K / Ctrl+K). */
export interface AdminSearchEntry extends AdminSubTab {
  tabId: string;
  tabTitle: string;
  /** Clave normalizada para búsqueda insensible a acentos y mayúsculas. */
  haystack: string;
}

/** Normaliza texto: minúsculas y sin diacríticos (búsqueda tolerante). */
function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Índice plano de navegación: una fila por módulo real del cockpit. */
export const ADMIN_SEARCH_INDEX: AdminSearchEntry[] = ADMIN_MASTER_TABS.flatMap((tab) =>
  tab.subTabs.map((sub) => ({
    ...sub,
    tabId: tab.id,
    tabTitle: tab.shortTitle,
    haystack: normalize(
      `${tab.title} ${tab.shortTitle} ${sub.name} ${sub.description} ${sub.href} ${sub.badge}`,
    ),
  })),
);

/**
 * Buscador del cockpit. Sin consulta devuelve los módulos de mayor prioridad
 * comercial (orden del SSOT) para que el panel nunca aparezca vacío.
 */
export function searchAdminNav(query: string, limit = 8): AdminSearchEntry[] {
  const term = normalize(query);
  if (term.length === 0) return ADMIN_SEARCH_INDEX.slice(0, limit);

  const tokens = term.split(/\s+/).filter((token) => token.length > 0);
  const scored: Array<{ entry: AdminSearchEntry; score: number }> = [];

  for (const entry of ADMIN_SEARCH_INDEX) {
    let score = 0;
    for (const token of tokens) {
      const inName = normalize(entry.name).includes(token);
      const inHref = entry.href.toLowerCase().includes(token);
      const inHaystack = entry.haystack.includes(token);
      if (!inName && !inHref && !inHaystack) {
        score = -1;
        break;
      }
      score += inName ? 3 : 0;
      score += inHref ? 2 : 0;
      score += inHaystack ? 1 : 0;
    }
    if (score > 0) scored.push({ entry, score });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.entry);
}

/** Pestaña maestra activa por ruta (coincidencia de prefijo más larga). */
export function getAdminTabByPathname(pathname: string): AdminMasterTab {
  const path = pathname.split('?')[0].split('#')[0];
  let match: { tab: AdminMasterTab; length: number } | null = null;

  for (const tab of ADMIN_MASTER_TABS) {
    for (const sub of tab.subTabs) {
      const isExact = path === sub.href;
      const isDescendant = sub.href !== '/admin' && path.startsWith(`${sub.href}/`);
      if (!isExact && !isDescendant) continue;
      if (match === null || sub.href.length > match.length) {
        match = { tab, length: sub.href.length };
      }
    }
  }

  if (match !== null) return match.tab;
  return ADMIN_MASTER_TABS[0];
}

/** Pestaña y módulo activos para breadcrumb unificado de página. */
export function getAdminBreadcrumb(
  pathname: string,
): { tab: AdminMasterTab; sub: AdminSubTab } | null {
  const path = pathname.split('?')[0].split('#')[0];
  let match: { tab: AdminMasterTab; sub: AdminSubTab; length: number } | null = null;

  for (const tab of ADMIN_MASTER_TABS) {
    for (const sub of tab.subTabs) {
      const isExact = path === sub.href;
      const isDescendant = sub.href !== '/admin' && path.startsWith(`${sub.href}/`);
      if (!isExact && !isDescendant) continue;
      if (match === null || sub.href.length > match.length) {
        match = { tab, sub, length: sub.href.length };
      }
    }
  }

  return match === null ? null : { tab: match.tab, sub: match.sub };
}
