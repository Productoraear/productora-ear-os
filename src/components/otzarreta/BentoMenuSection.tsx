/**
 * ════════════════════════════════════════════════════════════════════════════
 * BENTO MENU SECTION — EXPERIENCIA GASTRONÓMICA GUÍA MICHELIN 7 ESTRELLAS
 * ════════════════════════════════════════════════════════════════════════════
 * Restaurante Ezkertza Berria (Derio · Bizkaia) · Dirección: Eduardo Martínez.
 *
 * Integra la carta oficial completa sin duplicidades:
 *  - 7 Menús de Bodas de Gala 2026 (con ofertas de barra libre + DJ incluido).
 *  - Menú Degustación Vegano de Autor (8 pases).
 *  - Menús de Comuniones 2025-2027 (Gorbea, Unbe, Serantes, Akarlanda, Niños).
 *  - Menús de Grupos de Empresa (1 al 6).
 *  - Servicios de Exclusividad de Caserío hasta el amanecer (Opción 3.000 €).
 * ════════════════════════════════════════════════════════════════════════════
 */

import React from 'react';
import { MichelinSevenStarMenuExperience } from './MichelinSevenStarMenuExperience';

export interface BentoMenuSectionProps {
  /** CTA canónico de bloqueo de fecha (calendario soberano del proveedor). */
  readonly blockHref: string;
  /** Expediente contractual del depósito deducible (condiciones 80/10/10). */
  readonly contractHref: string;
}

export default function BentoMenuSection({
  blockHref,
  contractHref,
}: BentoMenuSectionProps): React.JSX.Element {
  return (
    <MichelinSevenStarMenuExperience
      blockHref={blockHref}
      contractHref={contractHref}
    />
  );
}
