import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { CUSTOMER_COOKIE, rejectCrossOrigin } from '@/core/api/customerProxy';
import { env } from '@/core/config/env';

export async function POST(request: NextRequest) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;

  const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  if (!token) {
    return NextResponse.json(
      { code: 'UNAUTHENTICATED', message: 'Inicia sesión para reenviar la confirmación.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const origin = request.headers.get('origin') || request.nextUrl.origin;
    const upstream = await fetch(`${env.apiUrl}/users/me/email-change/resend`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Origin: origin,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });

    const data = await upstream.json().catch(() => ({}));
    const response = NextResponse.json(data, {
      status: upstream.status,
      headers: { 'Cache-Control': 'no-store' },
    });

    const retryAfter = upstream.headers.get('Retry-After');
    if (retryAfter) {
      response.headers.set('Retry-After', retryAfter);
    }
    if (upstream.status === 401) {
      response.cookies.delete(CUSTOMER_COOKIE);
    }
    return response;
  } catch {
    return NextResponse.json(
      {
        code: 'SERVICE_UNAVAILABLE',
        message: 'No pudimos conectar con el servicio de cuenta. Vuelve a intentarlo.',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
