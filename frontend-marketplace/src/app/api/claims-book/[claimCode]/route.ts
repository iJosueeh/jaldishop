import { NextRequest, NextResponse } from 'next/server';
import { env } from '@/core/config/env';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ claimCode: string }> }
) {
  const { claimCode } = await context.params;
  const documentNumber = request.nextUrl.searchParams.get('documentNumber')?.trim() || '';

  if (!claimCode || claimCode.trim().length < 5 || documentNumber.length < 6) {
    return NextResponse.json(
      {
        code: 'VALIDATION_ERROR',
        message: 'Ingresa un código de reclamo y número de documento válidos.',
      },
      { status: 400 }
    );
  }

  try {
    const upstreamUrl = `${env.apiUrl}/public/claims-book/${encodeURIComponent(claimCode.trim())}?documentNumber=${encodeURIComponent(documentNumber)}`;
    const upstream = await fetch(upstreamUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });

    const data = await upstream.json().catch(() => ({
      code: 'CLAIMS_BOOK_LOOKUP_ERROR',
      message: 'No se pudo consultar el estado de la reclamación.',
    }));

    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json(
      {
        code: 'CLAIMS_BOOK_UNAVAILABLE',
        message: 'Servicio temporalmente no disponible. Intenta nuevamente.',
      },
      { status: 503 }
    );
  }
}
