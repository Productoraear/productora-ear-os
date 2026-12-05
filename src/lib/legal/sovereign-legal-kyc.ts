import {
  AJUSTE_PREVENTIVO_B2G_EUR,
  CENTRALITA_EAR_OS,
  DEPOSITO_STRIPE_EUR,
  LIMITE_SPL_DB,
  SPLIT_SOBERANO,
  TARIFA_BASE_SOLISTA_EUR,
} from '@/lib/constants/ear-os-ssot';

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CONTRATO BLINDADO, COMISIÓN ANUAL DE AFILIADOS (5%) Y KYC MULTI-OPCIÓN
 * ═══════════════════════════════════════════════════════════════════════════════
 * Módulo determinista de gobernanza legal y comercial (zero floats en dinero).
 * No muta `ear-os-ssot.ts`: consume sus constantes canónicas.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

/** Comisión B2B fija para afiliados/prescriptores con suscripción anual de pago activa. */
export const AFFILIATE_ANNUAL_SUBSCRIPTION_COMMISSION_PCT = 0.05;
export const AFFILIATE_ANNUAL_SUBSCRIPTION_COMMISSION_RATE = 5;

export interface AffiliateCommissionResult {
  readonly grossCents: number;
  readonly ratePct: number;
  readonly rateDisplayPct: number;
  readonly commissionCents: number;
  readonly planType: 'ANNUAL_SUBSCRIPTION_5PCT' | 'STANDARD_TIER';
}

/**
 * Calcula la comisión de afiliado en céntimos enteros (Math.round, 0 floats IEEE-754).
 * Quien mantiene suscripción anual de pago activa pasa a 5 % fijo en liquidación B2B.
 */
export function computeAffiliateCommissionCents(
  grossCents: number,
  hasActiveAnnualSubscription: boolean,
  standardRatePct = 0.1,
): AffiliateCommissionResult {
  const safeGross = Number.isFinite(grossCents) ? Math.max(0, Math.round(grossCents)) : 0;
  const safeStandard =
    Number.isFinite(standardRatePct) && standardRatePct >= 0 && standardRatePct <= 1
      ? standardRatePct
      : 0.1;

  const ratePct = hasActiveAnnualSubscription
    ? AFFILIATE_ANNUAL_SUBSCRIPTION_COMMISSION_PCT
    : safeStandard;

  return {
    grossCents: safeGross,
    ratePct,
    rateDisplayPct: Math.round(ratePct * 100),
    commissionCents: Math.round(safeGross * ratePct),
    planType: hasActiveAnnualSubscription ? 'ANNUAL_SUBSCRIPTION_5PCT' : 'STANDARD_TIER',
  };
}

export type KycVerificationMethodId =
  | 'STRIPE_IDENTITY'
  | 'FNMT_CLAVE'
  | 'EIDAS_AUTOFIRMA'
  | 'SEPA_BANK_VERIFY'
  | 'ASSISTED_VIDEO_KYC';

export interface KycVerificationMethod {
  readonly id: KycVerificationMethodId;
  readonly label: string;
  readonly securityLevel: 'ALTO_BIOMETRICO' | 'ALTO_CUALIFICADO' | 'ALTO_BANCARIO' | 'ALTO_ASISTIDO';
  readonly slaHours: number;
  readonly summary: string;
  readonly acceptedRoles: readonly ('PROVEEDOR' | 'FINCA' | 'ARTISTA' | 'AFILIADO')[];
}

export const KYC_VERIFICATION_METHODS: readonly KycVerificationMethod[] = Object.freeze([
  {
    id: 'STRIPE_IDENTITY',
    label: 'Stripe Identity (DNI/NIE + Selfie Biométrico)',
    securityLevel: 'ALTO_BIOMETRICO',
    slaHours: 2,
    summary: 'Validación documental instantánea y prueba de vida antes de habilitar liquidaciones.',
    acceptedRoles: ['PROVEEDOR', 'FINCA', 'ARTISTA', 'AFILIADO'],
  },
  {
    id: 'FNMT_CLAVE',
    label: 'Certificado Digital FNMT / Cl@ve Permanente',
    securityLevel: 'ALTO_CUALIFICADO',
    slaHours: 4,
    summary: 'Acreditación oficial administrativa equivalente sin necesidad de verificación facial móvil.',
    acceptedRoles: ['PROVEEDOR', 'FINCA', 'ARTISTA', 'AFILIADO'],
  },
  {
    id: 'EIDAS_AUTOFIRMA',
    label: 'Firma Electrónica Cualificada eIDAS / AutoFirma',
    securityLevel: 'ALTO_CUALIFICADO',
    slaHours: 4,
    summary: 'Firma criptográfica de mandato mercantil vinculada al CIF/NIF de la empresa o profesional.',
    acceptedRoles: ['PROVEEDOR', 'FINCA', 'AFILIADO'],
  },
  {
    id: 'SEPA_BANK_VERIFY',
    label: 'Verificación Bancaria SEPA + Titularidad CIF/NIF',
    securityLevel: 'ALTO_BANCARIO',
    slaHours: 24,
    summary: 'Validación IBAN ISO 13616 y titularidad bancaria oficial emitida por entidad europea.',
    acceptedRoles: ['PROVEEDOR', 'FINCA', 'ARTISTA', 'AFILIADO'],
  },
  {
    id: 'ASSISTED_VIDEO_KYC',
    label: `Video-KYC Asistido · Centralita (${CENTRALITA_EAR_OS})`,
    securityLevel: 'ALTO_ASISTIDO',
    slaHours: 12,
    summary: 'Validación en directo con Dirección y cotejo de Póliza RC para recintos y artistas.',
    acceptedRoles: ['PROVEEDOR', 'FINCA', 'ARTISTA', 'AFILIADO'],
  },
]);

export function resolveKycMethod(id: string): KycVerificationMethod | null {
  return KYC_VERIFICATION_METHODS.find((method) => method.id === id) ?? null;
}

const SPLIT_ARTIST_PCT = Math.round(SPLIT_SOBERANO.artista * 100);
const SPLIT_EAR_PCT = Math.round(SPLIT_SOBERANO.earOs * 100);
const SPLIT_VIMUME_PCT = Math.round(SPLIT_SOBERANO.vimume * 100);

export const CONTRATO_BLINDADO_MARKDOWN = `# EL CONTRATO BLINDADO — PRODUCTORA EAR OS (S-CLASS)
> Documento marco de protección bilateral (100 % anonimizado · RGPD Art. 17)
> Centralita Humana 24/7: **${CENTRALITA_EAR_OS}**

---

## 1. Desastre vs. Blindaje Real en Bodas y Eventos

### A) Cancelación unilateral o plantón de última hora
- **Desastre sin contrato:** Acuerdos por mensaje sin penalización ni recambio garantizado.
- **Cláusula EAR Blindada:** Ninguna parte puede cancelar de forma unilateral salvo causa de fuerza mayor acreditada. El incumplimiento injustificado activa la indemnización contractual íntegra (100 % del contrato o recargo pactado en anexo), más retén directo para producciones propias y reasignación prioritaria en catálogo.
- **Paz Mental:** Tu fecha queda sellada con reserva deducible de **${DEPOSITO_STRIPE_EUR.toFixed(2)} €** (o 50 % en exclusividad de Edwin Agudelo desde **${TARIFA_BASE_SOLISTA_EUR.toFixed(2)} €**).

### B) Fallos técnicos, lluvia y riesgo eléctrico (RD 614/2001)
- **Desastre sin contrato:** Montajes improvisados sin toma de tierra o cortes de sonido durante la ceremonia.
- **Cláusula EAR Blindada:** El recinto garantiza acometida protegida (< 10 ohmios de toma de tierra) y espacio cubierto/plan B de lluvia. La prueba de sonido técnica es obligatoria 90–120 minutos antes de la apertura al público, bajo control sonométrico preventivo (**< ${LIMITE_SPL_DB} dB SPL**, Ley 37/2003).
- **Paz Mental:** Cero acoples, cero suspensiones por improvisación eléctrica y cumplimiento municipal garantizado.

### C) Afiliados, Fincas y Transparencia Económica
- **Modelo estándar sin cuotas:** Reparto transparente **${SPLIT_ARTIST_PCT}/${SPLIT_EAR_PCT}/${SPLIT_VIMUME_PCT}** (${SPLIT_ARTIST_PCT} % artista/proveedor, ${SPLIT_EAR_PCT} % infraestructura, ${SPLIT_VIMUME_PCT} % proyecto social VIMUME).
- **Afiliados con Suscripción Anual de Pago:** Comisión B2B reducida y cerrada al **${AFFILIATE_ANNUAL_SUBSCRIPTION_COMMISSION_RATE} % fijo**, con liquidación en máximo **7 días hábiles**.
- **Póliza de Responsabilidad Civil:** Cobertura vigente hasta **1.000.000 €** en grandes eventos y contrataciones institucionales.

---

## 2. Verificación KYC Multi-Opción (A Elección del Proveedor / Rol)

Antes de percibir el primer cobro, cada proveedor, finca, artista o afiliado elige libremente la vía de validación de seguridad equivalente que prefiera:
1. **Stripe Identity** (DNI/NIE + selfie biométrico).
2. **Certificado Digital FNMT / Cl@ve Permanente**.
3. **Firma Cualificada eIDAS / AutoFirma**.
4. **Verificación Bancaria SEPA** con titularidad CIF/NIF (ISO 13616).
5. **Video-KYC Asistido** con Dirección (**${CENTRALITA_EAR_OS}**).

---

## 3. Contratación Pública Institucional (Art. 118 LCSP)

- **Techo preventivo infranqueable:** **${AJUSTE_PREVENTIVO_B2G_EUR.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €** (IVA excluido · cero fraccionamiento).
- **Trazabilidad administrativa:** Exige códigos **DIR3** válidos para emisión electrónica en **FACe** (Facturae 3.2.2).

---

*Productora EAR · Centro Gravitacional: ${CENTRALITA_EAR_OS} · Documento generado deterministamente por el sistema.*
`;
