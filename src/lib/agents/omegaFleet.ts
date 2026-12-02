/**
 * ════════════════════════════════════════════════════════════════════════════
 * OMEGA FLEET — REGISTRO UNIFICADO ZOD-STRICT DE LA FLOTA DE 6 DIVISIONES
 * ════════════════════════════════════════════════════════════════════════════
 * Doctrina Omega Diamante v13.0 · Constitución EAR OS (Art. V):
 *  - `createOmegaFleet()` registra un handler para los 48 `AgentId` de las 6
 *    divisiones con 0 huérfanos y 0 tipos `any`.
 *  - Contratos Zod `.strict()` para cada especificación de agente y sobre de
 *    despacho (`AgentDispatchEnvelopeSchema`), garantizando validación binaria
 *    en runtime antes de enrutar cualquier mensaje en `AgentBus`.
 * ════════════════════════════════════════════════════════════════════════════
 */
import { z } from 'zod';
import { AgentBus } from './agentBus';
import type { AgentId } from './agentBus';
import { createEarBus } from './sectorAgents';
import { registerCommercialDivision } from './commercialAgents';
import { registerTechnicalDivision } from './technicalAgents';
import { registerLegalFinancialDivision } from './legalFinancialAgents';
import { registerVimumeDivision } from './vimumeAgents';
import { registerArtistCareerDivision } from './artistCareerAgents';

export const OMEGA_DIVISIONS = [
  'Comercial',
  'Técnica',
  'Jurídica/B2G/Financiera',
  'VIMUME/B2B',
  'Sector',
  'Artist Career',
] as const;

export type OmegaDivision = (typeof OMEGA_DIVISIONS)[number];

export const OMEGA_AGENT_IDS = [
  // ── División 1 · Comercial (8) ──
  'voice-concierge',
  'lead-intake-dispatcher',
  'sales-closer',
  'logistics-pricer',
  'retention-reactivator',
  'finca-negotiator',
  'cross-sell-orchestrator',
  'vip-concierge-escalation',
  // ── División 2 · Técnica (8) ──
  'acoustic-rider-guard',
  'equipment-allocator',
  'convoy-telemetry-sentinel',
  'soundcheck-auditor',
  'procurement-inventory',
  'subcontract-dispatcher',
  'route-optimizer',
  'venue-profiler',
  // ── División 3 · Jurídica/B2G/Financiera (8) ──
  'smart-contract-engine',
  'b2g-tender-hunter',
  'b2g-pliego-compiler',
  'split-settlement-dispatcher',
  'modelo-182-tax-shield',
  'invoice-treasury-agent',
  'vendor-compliance-auditor',
  'dispute-escrow-arbitrator',
  // ── División 4 · VIMUME/B2B (8) ──
  'vimume-protocol-sentinel',
  'clinical-report-generator',
  'dental-clinic-coordinator',
  'veterinary-care-agent',
  'hospitality-table-agent',
  'real-estate-event-liaison',
  'corporate-experience-agent',
  'omni-supervisor-daemon',
  // ── División 5 · Sector (6) ──
  'lead-intake',
  'acoustic-rider',
  'b2g-compliance',
  'vimume-impact',
  'escalation',
  'supervisor',
  // ── División 6 · Artist Career Management (10) ──
  'artist-career-manager',
  'artist-scout',
  'artist-development',
  'release-strategist',
  'tour-architect',
  'brand-partnership-director',
  'catalog-publishing-director',
  'sync-licensing-agent',
  'fanbase-growth-agent',
  'business-affairs-agent',
] as const satisfies readonly AgentId[];

export const AgentIdSchema = z.enum(OMEGA_AGENT_IDS);
export const OmegaDivisionSchema = z.enum(OMEGA_DIVISIONS);

export const FleetSpecSchema = z
  .object({
    id: AgentIdSchema,
    division: OmegaDivisionSchema,
    sector: z.string().min(2).max(60),
    description: z.string().min(8).max(240),
  })
  .strict();

export type FleetSpec = z.infer<typeof FleetSpecSchema>;

export const FleetRosterSchema = z.array(FleetSpecSchema).length(OMEGA_AGENT_IDS.length);

export const AgentDispatchEnvelopeSchema = z
  .object({
    from: AgentIdSchema,
    to: AgentIdSchema,
    intent: z.string().min(2).max(120),
    payload: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
    idempotencyKey: z.string().uuid().optional(),
  })
  .strict();

export type AgentDispatchEnvelope = z.infer<typeof AgentDispatchEnvelopeSchema>;

export const OMEGA_DIVISION_COUNT: number = OMEGA_DIVISIONS.length;

export const OMEGA_FLEET_ROSTER: readonly FleetSpec[] = Object.freeze(
  FleetRosterSchema.parse([
    // ── División 1 · Comercial ──
    { id: 'voice-concierge', division: 'Comercial', sector: 'Comercial', description: 'Atención vocal y triaje de consultas entrantes.' },
    { id: 'lead-intake-dispatcher', division: 'Comercial', sector: 'Comercial', description: 'Enrutamiento y calificación de leads hacia CRM/n8n.' },
    { id: 'sales-closer', division: 'Comercial', sector: 'Comercial', description: 'Cierre de reservas con depósito Stripe 100 €.' },
    { id: 'logistics-pricer', division: 'Comercial', sector: 'Comercial', description: 'Cálculo SSOT de tarifas, kilometraje y hotel.' },
    { id: 'retention-reactivator', division: 'Comercial', sector: 'Comercial', description: 'Reactivación de clientes con descuento fidelidad.' },
    { id: 'finca-negotiator', division: 'Comercial', sector: 'Comercial', description: 'Negociación de alianzas con recintos homologados.' },
    { id: 'cross-sell-orchestrator', division: 'Comercial', sector: 'Comercial', description: 'Detección de ventas cruzadas sobre servicios base.' },
    { id: 'vip-concierge-escalation', division: 'Comercial', sector: 'Comercial', description: 'Escalado VIP de máxima prioridad a guardia humana.' },
    // ── División 2 · Técnica ──
    { id: 'acoustic-rider-guard', division: 'Técnica', sector: 'Técnica', description: 'Validación acústica Ley 37/2003 y limitador telemático.' },
    { id: 'equipment-allocator', division: 'Técnica', sector: 'Técnica', description: 'Asignación de tier de sonido según potencia.' },
    { id: 'convoy-telemetry-sentinel', division: 'Técnica', sector: 'Técnica', description: 'Telemetría de desplazamiento del convoy.' },
    { id: 'soundcheck-auditor', division: 'Técnica', sector: 'Técnica', description: 'Planificación de pruebas de sonido.' },
    { id: 'procurement-inventory', division: 'Técnica', sector: 'Técnica', description: 'Dimensionado de inventario técnico.' },
    { id: 'subcontract-dispatcher', division: 'Técnica', sector: 'Técnica', description: 'Subcontratación de técnicos extra.' },
    { id: 'route-optimizer', division: 'Técnica', sector: 'Técnica', description: 'Optimización de coste de ruta y hotel.' },
    { id: 'venue-profiler', division: 'Técnica', sector: 'Técnica', description: 'Perfil acústico y de capacidad del recinto.' },
    // ── División 3 · Jurídica/B2G/Financiera ──
    { id: 'smart-contract-engine', division: 'Jurídica/B2G/Financiera', sector: 'Jurídica', description: 'Contratos inteligentes con sello SHA-256 y eIDAS.' },
    { id: 'b2g-tender-hunter', division: 'Jurídica/B2G/Financiera', sector: 'Jurídica', description: 'Vigilancia de licitaciones menores Art. 118 LCSP.' },
    { id: 'b2g-pliego-compiler', division: 'Jurídica/B2G/Financiera', sector: 'Jurídica', description: 'Compilación de pliegos con hash de inmutabilidad.' },
    { id: 'split-settlement-dispatcher', division: 'Jurídica/B2G/Financiera', sector: 'Financiera', description: 'Liquidación del Split Soberano 80/10/10.' },
    { id: 'modelo-182-tax-shield', division: 'Jurídica/B2G/Financiera', sector: 'Financiera', description: 'Escudo fiscal Ley 49/2002 (Modelo 182).' },
    { id: 'invoice-treasury-agent', division: 'Jurídica/B2G/Financiera', sector: 'Financiera', description: 'Tesorería y estado de cobro con IVA.' },
    { id: 'vendor-compliance-auditor', division: 'Jurídica/B2G/Financiera', sector: 'Jurídica', description: 'Auditoría de datos verificados del proveedor.' },
    { id: 'dispute-escrow-arbitrator', division: 'Jurídica/B2G/Financiera', sector: 'Jurídica', description: 'Arbitraje neutral de fondos en escrow.' },
    // ── División 4 · VIMUME/B2B ──
    { id: 'vimume-protocol-sentinel', division: 'VIMUME/B2B', sector: 'Sanitaria', description: 'Vigilancia del protocolo 40 Hz y límite clínico.' },
    { id: 'clinical-report-generator', division: 'VIMUME/B2B', sector: 'Sanitaria', description: 'Reportes clínicos con SROI y deducción fiscal.' },
    { id: 'dental-clinic-coordinator', division: 'VIMUME/B2B', sector: 'Sanitaria', description: 'Coordinación con clínicas dentales.' },
    { id: 'veterinary-care-agent', division: 'VIMUME/B2B', sector: 'Sanitaria', description: 'Protocolo calmante veterinario.' },
    { id: 'hospitality-table-agent', division: 'VIMUME/B2B', sector: 'B2B', description: 'Servicio hospitality de gala.' },
    { id: 'real-estate-event-liaison', division: 'VIMUME/B2B', sector: 'B2B', description: 'Liaison inmobiliario con show premium.' },
    { id: 'corporate-experience-agent', division: 'VIMUME/B2B', sector: 'B2B', description: 'Experiencias corporativas.' },
    { id: 'omni-supervisor-daemon', division: 'VIMUME/B2B', sector: 'Supervisión', description: 'Enrutador central de intenciones.' },
    // ── División 5 · Sector ──
    { id: 'lead-intake', division: 'Sector', sector: 'Comercial', description: 'Ingesta y sincronización de leads con n8n.' },
    { id: 'acoustic-rider', division: 'Sector', sector: 'Técnica', description: 'Rider acústico por contexto.' },
    { id: 'b2g-compliance', division: 'Sector', sector: 'Jurídica', description: 'Auditoría de contratos menores.' },
    { id: 'vimume-impact', division: 'Sector', sector: 'Sanitaria', description: 'Estimación clínica y deducción Ley 49/2002.' },
    { id: 'escalation', division: 'Sector', sector: 'Supervisión', description: 'Despacho a guardia humana.' },
    { id: 'supervisor', division: 'Sector', sector: 'Supervisión', description: 'Orquestador de flujo.' },
    // ── División 6 · Artist Career Management ──
    { id: 'artist-career-manager', division: 'Artist Career', sector: 'Management 360°', description: 'Gestión 360° de carreras (flagship multinacional).' },
    { id: 'artist-scout', division: 'Artist Career', sector: 'A&R', description: 'Clasificación de etapa y decisión de firma.' },
    { id: 'artist-development', division: 'Artist Career', sector: 'Desarrollo', description: 'Coaching vocal/imagen/marca.' },
    { id: 'release-strategist', division: 'Artist Career', sector: 'Distribución', description: 'Release con ISRC/UPC y validación DSP.' },
    { id: 'tour-architect', division: 'Artist Career', sector: 'Touring', description: 'Planificación de giras.' },
    { id: 'brand-partnership-director', division: 'Artist Career', sector: 'Brand', description: 'Campañas de marca y endorsements.' },
    { id: 'catalog-publishing-director', division: 'Artist Career', sector: 'Catálogo', description: 'Regalías de catálogo y publishing.' },
    { id: 'sync-licensing-agent', division: 'Artist Career', sector: 'Sync', description: 'Licencias de sincronización.' },
    { id: 'fanbase-growth-agent', division: 'Artist Career', sector: 'Marketing', description: 'Crecimiento digital de audiencia.' },
    { id: 'business-affairs-agent', division: 'Artist Career', sector: 'Legal', description: 'Comisión, anticipo y estructura legal.' },
  ]),
);

/** Valida que el censo de la flota cubre las 6 divisiones y los 48 agentes sin duplicados ni huérfanos. */
export function validateFleetRoster(): {
  readonly valid: true;
  readonly divisions: number;
  readonly totalAgents: number;
} {
  const validated = FleetRosterSchema.parse(OMEGA_FLEET_ROSTER);
  const uniqueIds = new Set(validated.map((entry) => entry.id));
  if (uniqueIds.size !== OMEGA_AGENT_IDS.length) {
    throw new Error(
      `OMEGA_FLEET_DUPLICATE_OR_ORPHAN: ${uniqueIds.size} únicos vs ${OMEGA_AGENT_IDS.length} canónicos.`,
    );
  }
  const coveredDivisions = new Set(validated.map((entry) => entry.division));
  if (coveredDivisions.size !== OMEGA_DIVISION_COUNT) {
    throw new Error(
      `OMEGA_FLEET_DIVISION_MISMATCH: ${coveredDivisions.size} divisiones vs ${OMEGA_DIVISION_COUNT}.`,
    );
  }
  return {
    valid: true,
    divisions: coveredDivisions.size,
    totalAgents: uniqueIds.size,
  };
}

export function createOmegaFleet(): AgentBus {
  validateFleetRoster();
  const bus = createEarBus();
  registerCommercialDivision(bus);
  registerTechnicalDivision(bus);
  registerLegalFinancialDivision(bus);
  registerVimumeDivision(bus);
  registerArtistCareerDivision(bus);
  return bus;
}
