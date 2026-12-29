/**
 * POST /api/b2g/generate-offer — Dossier de contratación menor (Art. 118 LCSP)
 *
 * F-04 · CERO RECORTE SILENCIOSO:
 *   - El importe se valida con Zod (`GenerateOfferBody`) y se contrasta contra
 *     el techo preventivo SSOT (`AJUSTE_PREVENTIVO_B2G_EUR`) mediante
 *     `guardB2gCeiling`. Si lo excede se responde HTTP 400 con
 *     `{ kind: 'B2G_CEILING_BREACH' }`; NUNCA se devuelve un importe recortado.
 *   - Toda la aritmética ocurre en céntimos enteros (`money.contract`).
 *   - Cero precios hardcodeados fuera del SSOT (INV-10).
 */

import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { z } from 'zod';
import {
    AJUSTE_PREVENTIVO_B2G_EUR,
    LIMITE_B2G_LCSP_EUR,
    LIMITE_SPL_DB,
    VAT_RATE,
} from '@/lib/constants/ear-os-ssot';
import {
    MoneyContractError,
    breakdownWithVat,
    centsToEur,
    guardB2gCeiling,
} from '@/lib/ssot-v15/02-contracts/money.contract';
import { requireAdmin } from '@/lib/security/adminGuard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const TENDERS_PATH = path.join(process.cwd(), 'src', 'data', 'b2g', 'placsp_harvested_tenders.json');

/** Contrato de entrada del endpoint (SEC-4 · validación estricta de boundary). */
const GenerateOfferBody = z.object({
    expediente_id: z.string().trim().min(1, 'expediente_id es obligatorio'),
    amount: z.number().finite().nonnegative().optional(),
});

/** Forma mínima tolerada de un expediente del harvest PLA/PLACSP. */
const TenderSchema = z
    .object({
        expediente_id: z.string(),
        entidad_publica: z.string().default('Entidad no determinada'),
        codigo_dir3: z.string().default('NO_CONSTA'),
        provincia: z.string().default('NO_CONSTA'),
        objeto_contrato: z.string().default('No consta'),
        desglose_economico: z
            .object({
                oferta_base_eur: z.number().finite().nonnegative().optional(),
            })
            .optional(),
        prescripcion_tecnica: z
            .object({
                rider_acustico: z.string().optional(),
            })
            .optional(),
        memorias_autogeneradas: z
            .object({
                memoria_justificativa: z.string().optional(),
                informe_insuficiencia_medios: z.string().optional(),
                declaracion_responsable: z.string().optional(),
            })
            .optional(),
    })
    .passthrough();

type Tender = z.infer<typeof TenderSchema>;

function readTenders(): Tender[] {
    const raw: unknown = JSON.parse(fs.readFileSync(TENDERS_PATH, 'utf-8'));
    const parsed = z.array(TenderSchema).safeParse(raw);
    return parsed.success ? parsed.data : [];
}

export async function POST(req: NextRequest) {
    const auth = await requireAdmin(req);
    if (!auth.ok) return auth.response;
    let payload: unknown;
    try {
        payload = await req.json();
    } catch {
        return NextResponse.json(
            { success: false, kind: 'INVALID_JSON', error: 'Payload JSON inválido' },
            { status: 400 },
        );
    }

    const body = GenerateOfferBody.safeParse(payload);
    if (!body.success) {
        return NextResponse.json(
            {
                success: false,
                kind: 'INVALID_BODY',
                error: 'expediente_id es obligatorio y debe ser texto; amount debe ser numérico.',
                issues: body.error.issues.map((issue) => ({
                    path: issue.path.join('.'),
                    message: issue.message,
                })),
            },
            { status: 400 },
        );
    }

    const { expediente_id: expedienteId, amount } = body.data;

    if (!fs.existsSync(TENDERS_PATH)) {
        return NextResponse.json(
            {
                success: false,
                kind: 'TENDERS_VAULT_MISSING',
                error: 'Bóveda de licitaciones no encontrada',
            },
            { status: 404 },
        );
    }

    try {
        const tender = readTenders().find((item) => item.expediente_id === expedienteId);
        if (!tender) {
            return NextResponse.json(
                {
                    success: false,
                    kind: 'EXPEDIENTE_NOT_FOUND',
                    error: `Expediente ${expedienteId} no localizado`,
                },
                { status: 404 },
            );
        }

        // Importe solicitado: el del cliente o el del pliego. Sin fallback inventado.
        const requestedEur = amount ?? tender.desglose_economico?.oferta_base_eur;
        if (requestedEur === undefined) {
            return NextResponse.json(
                {
                    success: false,
                    kind: 'AMOUNT_REQUIRED',
                    error:
                        'El expediente no declara oferta_base_eur; envíe `amount` explícito para generar el dossier.',
                },
                { status: 400 },
            );
        }

        // MONEY-4 · techo preventivo SSOT: rechazo explícito, jamás recorte.
        const verdict = guardB2gCeiling(requestedEur, AJUSTE_PREVENTIVO_B2G_EUR);
        if (!verdict.ok) {
            return NextResponse.json(
                {
                    success: false,
                    kind: verdict.code,
                    error: verdict.message,
                    requested_eur: centsToEur(verdict.requestedCents),
                    ceiling_eur: centsToEur(verdict.ceilingCents),
                    excess_eur: centsToEur(verdict.excessCents),
                    legal_ceiling_eur: LIMITE_B2G_LCSP_EUR,
                    marco_legal: 'Artículo 118 Ley 9/2017 LCSP (Contratos Menores de Servicios)',
                },
                { status: 400 },
            );
        }

        const vat = breakdownWithVat(verdict.amountCents, VAT_RATE);

        const isEdwinSpecificTender = /edwin[\s-]+agudelo/i.test(
            `${tender.expediente_id} ${tender.objeto_contrato}`,
        );

        const dossierContent = {
            id: `DOSSIER-${tender.expediente_id}`,
            fecha_emision: new Date().toISOString(),
            entidad_contratante: tender.entidad_publica,
            codigo_dir3: tender.codigo_dir3,
            provincia: tender.provincia,
            objeto_contrato: tender.objeto_contrato,
            marco_legal: 'Artículo 118 Ley 9/2017 LCSP (Contratos Menores de Servicios)',
            adjudicatario_propuesto: isEdwinSpecificTender
                ? 'Productora EAR Audiovisual S.L. / Edwin Agudelo'
                : 'Productora EAR Audiovisual S.L. (Contrato menor Art. 118 LCSP)',
            desglose_economico_final: {
                base_imponible_cents: vat.baseCents,
                iva_21_cents: vat.vatCents,
                total_adjudicacion_cents: vat.totalCents,
                base_imponible_eur: centsToEur(vat.baseCents),
                iva_21_eur: centsToEur(vat.vatCents),
                total_adjudicacion_eur: centsToEur(vat.totalCents),
                ajuste_preventivo_lcsp: `CUMPLE <= ${AJUSTE_PREVENTIVO_B2G_EUR.toFixed(2)} EUR (Art. 118 LCSP)`,
            },
            prescripcion_tecnica: {
                rider:
                    tender.prescripcion_tecnica?.rider_acustico ||
                    'Sistema profesional calibrado de refuerzo sonoro y microfonía inalámbrica homologada',
                presion_acustica: `Control sonométrico calibrado (< ${LIMITE_SPL_DB} dB SPL en perímetro según Ley 37/2003 del Ruido)`,
                seguro_rc: 'Póliza Responsabilidad Civil 1.000.000 EUR (vigente)',
            },
            memorias: {
                memoria_justificativa:
                    tender.memorias_autogeneradas?.memoria_justificativa ||
                    `La presente contratación se ampara en el Art. 118 LCSP para cubrir las necesidades de producción musical y sonorización en ${tender.entidad_publica}, acreditando solvencia e idoneidad técnica.`,
                insuficiencia_medios:
                    tender.memorias_autogeneradas?.informe_insuficiencia_medios ||
                    'Se acredita la insuficiencia de medios técnicos propios del consistorio para la producción sonora de alta fidelidad bajo normativa de limitadores acústicos.',
                declaracion_responsable:
                    tender.memorias_autogeneradas?.declaracion_responsable ||
                    'Certificación de no estar incurso en prohibición de contratar y hallarse al corriente de obligaciones tributarias y de la Seguridad Social.',
            },
            hash_integridad_sha256: crypto
                .createHash('sha256')
                .update(`${tender.expediente_id}-${vat.totalCents}-${Date.now()}`)
                .digest('hex'),
        };

        return NextResponse.json({ success: true, dossier: dossierContent });
    } catch (error: unknown) {
        if (error instanceof MoneyContractError) {
            return NextResponse.json(
                { success: false, kind: error.code, error: error.message },
                { status: 400 },
            );
        }
        if (error instanceof z.ZodError) {
            return NextResponse.json(
                {
                    success: false,
                    kind: 'TENDER_VAULT_INVALID',
                    error: 'Bóveda de licitaciones corrupta',
                },
                { status: 500 },
            );
        }
        const message = error instanceof Error ? error.message : 'Error al generar expediente';
        return NextResponse.json(
            { success: false, kind: 'INTERNAL_ERROR', error: message },
            { status: 500 },
        );
    }
}
