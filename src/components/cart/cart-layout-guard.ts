/**
 * ════════════════════════════════════════════════════════════════════════════
 * CART LAYOUT GUARD — CONTRATO DE APILAMIENTO Y SOLAPE DEL DOCK MÓVIL
 * ════════════════════════════════════════════════════════════════════════════
 * Directiva del CEO (2026-11-29): el carrito móvil a 375 px no puede pisar al
 * `FloatingWhatsAppCta` (z-60). El defecto REAL ya ocurrió una vez en este repo:
 * `SovereignStickyCheckoutBar` (z-50) tapaba el CTA en móvil y se corrigió
 * subiendo el CTA a `z-[60]` (commit f950aa35). Este módulo convierte esa lección
 * en una INVARIANTE verificable por máquina en lugar de un comentario.
 *
 * Aritmética pura y geometría de rectángulos. Sin DOM, sin React: el arnés mide
 * el navegador y contrasta aquí.
 * ════════════════════════════════════════════════════════════════════════════
 */

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Apilamiento de las superficies comerciales del borde inferior. Los valores son
 * los declarados en el código vivo y el arnés los comprueba contra el `z-index`
 * EFECTIVO que Chrome calcula, no contra esta tabla (si divergen, manda Chrome).
 */
export const STACK_Z_INDEX = Object.freeze({
  stickyCheckoutBar: 50,
  floatingWhatsAppCta: 60,
  mobileHud: 80,
  conciergeWidget: 85,
  cartDrawer: 90,
});

/** Invariante Ω-CTA: el CTA de WhatsApp SIEMPRE por encima de la barra de cobro. */
export function stackInvariantHolds(): boolean {
  return STACK_Z_INDEX.floatingWhatsAppCta > STACK_Z_INDEX.stickyCheckoutBar;
}

/** Área de un rectángulo (0 si tiene lados no finitos o negativos). */
export function rectArea(rect: Rect): number {
  if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height)) return 0;
  return Math.max(0, rect.width) * Math.max(0, rect.height);
}

/** Área de intersección de dos rectángulos. */
export function intersectionArea(left: Rect, right: Rect): number {
  const overlapWidth = Math.min(left.x + left.width, right.x + right.width) - Math.max(left.x, right.x);
  const overlapHeight = Math.min(left.y + left.height, right.y + right.height) - Math.max(left.y, right.y);
  if (overlapWidth <= 0 || overlapHeight <= 0) return 0;
  return overlapWidth * overlapHeight;
}

/**
 * ¿Se pisan dos superficies? `tolerancePx` absorbe el redondeo subpíxel del
 * navegador (0,5 px) para no generar una alerta por una fracción de píxel.
 */
export function rectsOverlap(left: Rect, right: Rect, tolerancePx = 0.5): boolean {
  return intersectionArea(
    { ...left, x: left.x - tolerancePx, y: left.y - tolerancePx, width: left.width + tolerancePx * 2, height: left.height + tolerancePx * 2 },
    right,
  ) > 0;
}

export interface DockOverlapReport {
  /** `true` si el dock del carrito y el CTA se solapan de verdad. */
  readonly overlapping: boolean;
  readonly overlapAreaPx2: number;
  /** `true` si alguna de las dos superficies sale del ancho del viewport. */
  readonly horizontallyClipped: boolean;
  /** `true` si el CTA queda por debajo del dock en el eje vertical. */
  readonly ctaBelowDock: boolean;
  readonly verdict: 'OK' | 'SOLAPE' | 'DESBORDE_HORIZONTAL' | 'ORDEN_INVERTIDO';
}

/**
 * Diagnóstico de convivencia entre el dock del carrito y el CTA de WhatsApp.
 * El orden se comprueba con la coordenada Y medida: a 375 px el CTA debe quedar
 * POR ENCIMA del dock (menos Y), no debajo.
 */
export function dockOverlapReport(input: {
  readonly cartDock: Rect;
  readonly whatsappCta: Rect;
  readonly viewportWidth: number;
}): DockOverlapReport {
  const overlapAreaPx2 = intersectionArea(input.cartDock, input.whatsappCta);
  const overflowing = (rect: Rect): boolean => rect.x < -1 || rect.x + rect.width > input.viewportWidth + 1;
  const horizontallyClipped = overflowing(input.cartDock) || overflowing(input.whatsappCta);
  const ctaBelowDock = input.whatsappCta.y > input.cartDock.y;

  if (overlapAreaPx2 > 0) {
    return { overlapping: true, overlapAreaPx2, horizontallyClipped, ctaBelowDock, verdict: 'SOLAPE' };
  }
  if (horizontallyClipped) {
    return { overlapping: false, overlapAreaPx2, horizontallyClipped, ctaBelowDock, verdict: 'DESBORDE_HORIZONTAL' };
  }
  if (ctaBelowDock) {
    return { overlapping: false, overlapAreaPx2, horizontallyClipped, ctaBelowDock, verdict: 'ORDEN_INVERTIDO' };
  }
  return { overlapping: false, overlapAreaPx2, horizontallyClipped, ctaBelowDock, verdict: 'OK' };
}

/** Viewports móviles de la directiva (375×812 con escala 2 forma parte del arnés). */
export const MOBILE_STRESS_VIEWPORT = Object.freeze({ width: 375, height: 812, deviceScaleFactor: 2 });
