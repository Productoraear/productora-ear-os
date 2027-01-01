// =========================================================================
// CATÁLOGOS CANÓNICOS RFC-OPS-12 (Paridad 100 % Clon Nivel 5)
// - 7 Triggers de Workflows
// - 68 Templates internos de Workflows
// - 63 Scopes granulares API REST v1
// - 177 Operaciones REST v1
// - 177 Herramientas MCP multi-tenant
// =========================================================================

export const WORKFLOW_TRIGGER_TYPES = [
  'manual',
  'schedule',
  'webhook',
  'event',
  'signal',
  'entity',
  'workflow',
] as const;

export type WorkflowTriggerType = (typeof WORKFLOW_TRIGGER_TYPES)[number];

export interface WorkflowTemplateDef {
  readonly id: string;
  readonly index: number;
  readonly category: string;
  readonly name: string;
  readonly triggerType: WorkflowTriggerType;
  readonly description: string;
  readonly defaultActions: ReadonlyArray<{ type: string; config: Record<string, unknown> }>;
}

const WF_SEEDS: ReadonlyArray<readonly [string, string, WorkflowTriggerType, string]> = [
  // Operaciones (12)
  ['Operaciones', 'Confirmar trabajo y reservar stock', 'entity', 'Reserva material al confirmar estado de trabajo.'],
  ['Operaciones', 'Aviso salidas del día 07:00', 'schedule', 'Resumen diario de entregas programadas.'],
  ['Operaciones', 'Aviso retornos del día 07:00', 'schedule', 'Resumen diario de recogidas pendientes.'],
  ['Operaciones', 'Detectar escasez de material', 'event', 'Notifica al almacén si hay stock negativo.'],
  ['Operaciones', 'Crear albarán al preparar', 'entity', 'Genera borrador de albarán al marcar preparado.'],
  ['Operaciones', 'Solicitar firma de albarán', 'event', 'Envía enlace de firma al cliente tras entrega.'],
  ['Operaciones', 'Marcar trabajo como en uso', 'signal', 'Actualiza estado al completar recogida firmada.'],
  ['Operaciones', 'Cerrar trabajo tras check-in', 'entity', 'Marca completado cuando todas las líneas vuelven.'],
  ['Operaciones', 'Recordatorio entrega sin preparar', 'schedule', 'Alerta a las 08:05 si falta preparación.'],
  ['Operaciones', 'Sincronizar cambio de fechas', 'event', 'Recalcula reservas al mover un proyecto.'],
  ['Operaciones', 'Archivar trabajos cerrados 30d', 'schedule', 'Archiva trabajos completados hace más de 30 días.'],
  ['Operaciones', 'Notificar cambio de almacén', 'entity', 'Avisa al responsable cuando cambia el hub.'],
  // Inventario & Stock (10)
  ['Inventario', 'Alerta stock bajo mínimo', 'schedule', 'Revisa artículos por debajo de minStock a las 09:05.'],
  ['Inventario', 'Etiqueta QR al dar de alta', 'entity', 'Genera código QR al crear artículo nuevo.'],
  ['Inventario', 'Actualizar depreciación mensual', 'schedule', 'Registra cuota lineal de amortización.'],
  ['Inventario', 'Aprobar recuento con desviación', 'entity', 'Pide revisión si la merma supera el 5 %.'],
  ['Inventario', 'Confirmar transferencia recibida', 'event', 'Suma stock en almacén destino tras traslado.'],
  ['Inventario', 'Desbloquear indisponibilidad vencida', 'schedule', 'Libera bloqueos cuya fecha fin ya pasó.'],
  ['Inventario', 'Verificar kit incompleto', 'event', 'Alerta si un componente de kit entra en reparación.'],
  ['Inventario', 'Crear solicitud compra por rotura', 'entity', 'Genera PurchaseRequest al dar de baja un equipo.'],
  ['Inventario', 'Aviso serializado sin revisar', 'schedule', 'Lista unidades serializadas sin inspección 90d.'],
  ['Inventario', 'Notificar alta de espacio', 'entity', 'Crea carpeta y checklists por defecto del espacio.'],
  // Incidencias & Reparaciones (8)
  ['Mantenimiento', 'Bloquear stock por incidencia grave', 'entity', 'Activa blocksAvailability en severidad HIGH/CRITICAL.'],
  ['Mantenimiento', 'Crear parte de reparación', 'manual', 'Agrupa incidencias abiertas en RepairTicket.'],
  ['Mantenimiento', 'Notificar cliente por daño', 'event', 'Envía resumen con fotos si clientVisible=true.'],
  ['Mantenimiento', 'Recordatorio reparación parada 7d', 'schedule', 'Escala incidencias en waiting > 7 días.'],
  ['Mantenimiento', 'Facturar parte de reparación', 'entity', 'Emite borrador de factura al aprobar cliente.'],
  ['Mantenimiento', 'Cerrar incidencia al reparar', 'workflow', 'Libera bloqueo de stock al cerrar RepairTicket.'],
  ['Mantenimiento', 'Orden de compra a taller externo', 'manual', 'Convierte parte de reparación en OC tipo REPAIR.'],
  ['Mantenimiento', 'Resumen semanal taller', 'schedule', 'Coste real frente a estimado de averías.'],
  // Flota (6)
  ['Flota', 'Alerta ITV <= 30 días', 'schedule', 'Ejecuta revisión de ITV los lunes a las 08:15.'],
  ['Flota', 'Bloquear vehículo por ITV vencida', 'schedule', 'Marca indisponible si nextItvDate < hoy.'],
  ['Flota', 'Registrar mantenimiento por km', 'entity', 'Crea aviso al superar intervalo de odómetro.'],
  ['Flota', 'Notificar salida de ruta', 'event', 'Envía checklist de carga al conductor.'],
  ['Flota', 'Resumen costes flota mensual', 'schedule', 'Suma VehicleServiceLog por matrícula.'],
  ['Flota', 'Aviso conflicto de furgoneta', 'event', 'Alerta si dos trabajos reservan el mismo vehículo.'],
  // Personal & Planner (8)
  ['Personal', 'Publicar cuadrante semanal', 'manual', 'Cambia visibilidad draft -> published en turnos.'],
  ['Personal', 'Recordatorio fichaje pendiente', 'schedule', 'Avisa al técnico sin salida registrada.'],
  ['Personal', 'Aprobar horas extra', 'entity', 'Notifica a dirección si totalMinutes > 540.'],
  ['Personal', 'Descontar saldo vacaciones', 'event', 'Actualiza LeaveBalance al aprobar ausencia.'],
  ['Personal', 'Aviso solape de técnico', 'event', 'Impide doble asignación en el mismo tramo.'],
  ['Personal', 'Oferta de plaza abierta', 'entity', 'Notifica a freelancers compatibles con la especialidad.'],
  ['Personal', 'Resumen capacidad mensual', 'schedule', 'Calcula % de utilización de la plantilla.'],
  ['Personal', 'Reasignar líder de proyecto', 'entity', 'Actualiza canal interno al cambiar responsable.'],
  // Compras & Subalquileres (6)
  ['Compras', 'Alerta subalquiler vencido', 'schedule', 'Revisa subalquileres pasados de fecha a las 08:30.'],
  ['Compras', 'Aprobar orden de compra > 1.000 €', 'entity', 'Pide visto bueno antes de enviar OC al proveedor.'],
  ['Compras', 'Recepción automática de stock', 'event', 'Incrementa stock al marcar OC como RECEIVED.'],
  ['Compras', 'Recordatorio devolución subalquiler', 'schedule', 'Avisa 24 h antes de retornar material tercero.'],
  ['Compras', 'Generar factura consignación', 'event', 'Emite SupplierInvoice al liquidar consigna.'],
  ['Compras', 'Validar factura de proveedor', 'entity', 'Comprueba neto + impuestos = bruto antes de pago.'],
  // Finanzas & Tesorería (10)
  ['Finanzas', 'Recordatorio factura vencida +3d', 'schedule', 'Seguimiento cordial de cobro pendiente.'],
  ['Finanzas', 'Aviso factura vencida +15d', 'schedule', 'Escalada de recobro al responsable comercial.'],
  ['Finanzas', 'Emitir factura desde proforma', 'entity', 'Convierte proforma confirmada en factura serie F.'],
  ['Finanzas', 'Registrar cobro y conciliar', 'webhook', 'Vincula pago entrante a la factura correspondiente.'],
  ['Finanzas', 'Generar abono rectificativo', 'manual', 'Crea serie R y actualiza estado original.'],
  ['Finanzas', 'Remesa SEPA semanal', 'schedule', 'Prepara lote pain.008 de vencimientos próximos.'],
  ['Finanzas', 'Aviso arqueo con descuadre', 'entity', 'Notifica si discrepancyCents != 0 al cerrar caja.'],
  ['Finanzas', 'Alerta liquidez 30d negativa', 'schedule', 'Evalúa previsión de tesorería a 30 días.'],
  ['Finanzas', 'Cierre trimestral de periodo', 'schedule', 'Recuerda bloquear periodo fiscal cerrado.'],
  ['Finanzas', 'Sincronizar factura a contabilidad', 'event', 'Envía documento validado a Xero/Holded/QuickBooks.'],
  // CRM & Tareas & Comms (8)
  ['CRM', 'Crear tarea seguimiento lead 24h', 'entity', 'Asigna llamada comercial al crear oportunidad.'],
  ['CRM', 'Convertir oportunidad ganada', 'event', 'Abre borrador de proyecto y presupuesto v1.'],
  ['CRM', 'Alerta oportunidad estancada 14d', 'schedule', 'Avisa si daysInStage >= 14 en etapa abierta.'],
  ['CRM', 'Bienvenida nuevo cliente portal', 'entity', 'Envía credenciales y enlace de portal aislado.'],
  ['CRM', 'Renovar contrato anual 60d antes', 'schedule', 'Crea oportunidad de renovación automática.'],
  ['Tareas', 'Reasignar tarea vencida', 'schedule', 'Avisa al equipo cuando dueDate < hoy.'],
  ['Comunicación', 'Avisar mención @usuario', 'event', 'Dispara alerta interna en notas y chat.'],
  ['Comunicación', 'Webhook externo personalizado', 'webhook', 'Invoca URL HTTPS firmada desde n8n o Zapier.'],
];

export const WORKFLOW_TEMPLATES_68: ReadonlyArray<WorkflowTemplateDef> = WF_SEEDS.map(
  ([category, name, triggerType, description], idx) => ({
    id: `wf-tpl-${String(idx + 1).padStart(2, '0')}`,
    index: idx + 1,
    category,
    name,
    triggerType,
    description,
    defaultActions: [{ type: 'log_activity', config: { category, templateIndex: idx + 1 } }],
  }),
);

// 63 Scopes granulares API REST v1
const SCOPE_DOMAINS = [
  'orders',
  'projects',
  'items',
  'serialized_items',
  'kits',
  'spaces',
  'collections',
  'stock',
  'unavailabilities',
  'subrentals',
  'incidents',
  'repair_tickets',
  'vehicles',
  'staff',
  'time_registrations',
  'leave_requests',
  'services',
  'tasks',
  'contacts',
  'opportunities',
  'pipelines',
  'quotes',
  'proformas',
  'contracts',
  'invoices',
  'credit_notes',
  'purchase_requests',
  'purchase_orders',
  'supplier_invoices',
  'consignments',
  'treasury',
] as const;

export const API_SCOPES_63: ReadonlyArray<string> = [
  ...SCOPE_DOMAINS.flatMap((d) => [`${d}:read`, `${d}:write`]),
  'workflows:execute',
]; // 31 * 2 + 1 = 63 scopes exactos

export interface RestV1OperationDef {
  readonly id: string;
  readonly method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  readonly path: string;
  readonly resource: string;
  readonly scope: string;
  readonly summary: string;
}

const CRUD_RESOURCES = [
  'projects',
  'project-types',
  'orders',
  'order-lines',
  'items',
  'serialized-items',
  'kits',
  'collections',
  'spaces',
  'warehouse-locations',
  'bulk-stock',
  'stock-additions',
  'stock-counts',
  'stock-transfers',
  'unavailabilities',
  'subrentals',
  'waybills',
  'incidents',
  'repair-tickets',
  'vehicles',
  'vehicle-services',
  'staff',
  'staff-teams',
  'staff-assignments',
  'time-registrations',
  'leave-requests',
  'leave-balances',
  'hour-types',
  'services',
  'internal-services',
  'tasks',
  'task-types',
  'contacts',
  'related-contacts',
  'pipelines',
  'stages',
  'opportunities',
  'quotes',
  'proformas',
  'contracts',
  'invoices',
  'credit-notes',
  'purchase-requests',
  'purchase-orders',
] as const; // 44 * 4 = 176 + 1 = 177 exact ops

const CRUD_METHODS: ReadonlyArray<'GET' | 'POST' | 'PATCH' | 'DELETE'> = ['GET', 'POST', 'PATCH', 'DELETE'];

export const REST_V1_OPERATIONS_177: ReadonlyArray<RestV1OperationDef> = [
  ...CRUD_RESOURCES.flatMap((resource) =>
    CRUD_METHODS.map((method) => ({
      id: `${method.toLowerCase()}_${resource.replace(/-/g, '_')}`,
      method,
      path: `/api/v1/rental-erp/${resource}`,
      resource,
      scope: method === 'GET' ? `${resource.replace(/-/g, '_')}:read` : `${resource.replace(/-/g, '_')}:write`,
      summary: `${method} ${resource} (multi-tenant)`,
    })),
  ),
  {
    id: 'get_availability_sweep',
    method: 'GET',
    path: '/api/v1/rental-erp/availability',
    resource: 'availability',
    scope: 'items:read',
    summary: 'Consulta sweep-line de disponibilidad (30 rpm)',
  },
];

export interface McpToolDef {
  readonly name: string;
  readonly description: string;
  readonly resource: string;
  readonly method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  readonly scope: string;
}

export const MCP_TOOLS_177: ReadonlyArray<McpToolDef> = REST_V1_OPERATIONS_177.map((op) => ({
  name: `rental_erp_${op.id}`,
  description: op.summary,
  resource: op.resource,
  method: op.method,
  scope: op.scope,
}));
