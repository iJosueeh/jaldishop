import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { CUSTOMER_COOKIE, rejectCrossOrigin } from '@/core/api/customerProxy';
import { env } from '@/core/config/env';

async function forwardEmailChange(request: NextRequest, method: 'POST' | 'DELETE') {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;

  const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  if (!token) {
    return NextResponse.json(
      { code: 'UNAUTHENTICATED', message: 'Inicia sesión para gestionar tu correo.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const origin = request.headers.get('origin') || request.nextUrl.origin;
    const body = method === 'POST' ? await request.text() : undefined;

    const upstream = await fetch(`${env.apiUrl}/users/me/email-change`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Origin: origin,
      },
      body,
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });

    if (upstream.status === 204) {
      return new NextResponse(null, {
        status: 204,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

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

export async function POST(request: NextRequest) {
  return forwardEmailChange(request, 'POST');
}

export async function DELETE(request: NextRequest) {
  return forwardEmailChange(request, 'DELETE');
}
