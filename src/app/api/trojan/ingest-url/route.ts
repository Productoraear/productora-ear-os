import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { CENTRALITA_EAR_OS } from '@/lib/constants/ear-os-ssot';
import {
  BodasExtractorError,
  fetchAndExtractBodasStorefront,
} from '@/lib/providers/bodas-url-extractor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const IngestUrlRequestSchema = z
  .object({
    url: z.string().trim().url('Debe proporcionar una URL válida.').max(2048),
  })
  .strict();

export async function POST(request: NextRequest): Promise<NextResponse> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        success: false,
        code: 'INVALID_JSON',
        error: 'El cuerpo de la petición debe ser JSON válido.',
      },
      { status: 400 },
    );
  }

  const parsed = IngestUrlRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Parámetros de entrada inválidos.';
    return NextResponse.json(
      {
        success: false,
        code: 'VALIDATION_ERROR',
        error: firstIssue,
      },
      { status: 400 },
    );
  }

  try {
    const extracted = await fetchAndExtractBodasStorefront(parsed.data.url);

    return NextResponse.json(
      {
        success: true,
        data: {
          providerSlug: extracted.providerSlug,
          businessName: extracted.businessName,
          category: extracted.category,
          description: extracted.description,
          capacityMax: extracted.capacityMax,
          galleryUrls: extracted.galleryUrls,
          metadata: {
            sourceUrl: extracted.metadata.sourceUrl,
            address: extracted.metadata.address,
            city: extracted.metadata.city,
            priceRange: extracted.metadata.priceRange,
            ratingValue: extracted.metadata.ratingValue,
            reviewCount: extracted.metadata.reviewCount,
            latitude: extracted.metadata.latitude,
            longitude: extracted.metadata.longitude,
            maskedPhone: CENTRALITA_EAR_OS,
          },
          fieldValues: extracted.fieldValues,
          onboardingPayload: extracted.onboardingPayload,
        },
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
        },
      },
    );
  } catch (error: unknown) {
    if (error instanceof BodasExtractorError) {
      return NextResponse.json(
        {
          success: false,
          code: error.code,
          error: error.message,
          ...(error.upstreamStatus !== undefined
            ? { upstreamStatus: error.upstreamStatus }
            : {}),
        },
        {
          status: error.httpStatus,
          headers: {
            'Cache-Control': 'no-store',
          },
        },
      );
    }

    return NextResponse.json(
      {
        success: false,
        code: 'INTERNAL_ERROR',
        error: 'Error inesperado al procesar la URL del escaparate.',
      },
      {
        status: 500,
        headers: {
          'Cache-Control': 'no-store',
        },
      },
    );
  }
}
