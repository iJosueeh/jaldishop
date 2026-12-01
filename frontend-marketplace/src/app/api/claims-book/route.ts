import { NextRequest, NextResponse } from 'next/server';
import { rejectCrossOrigin } from '@/core/api/customerProxy';
import { env } from '@/core/config/env';

interface RateWindow {
  count: number;
  expiresAt: number;
}

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 8;
const ipWindows = new Map<string, RateWindow>();

function getClientIp(request: NextRequest): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  const xff = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (xff) return xff;
  return 'unknown';
}

function isRateLimited(ip: string, now: number): boolean {
  if (ipWindows.size > 5000) {
    for (const [key, entry] of ipWindows.entries()) {
      if (entry.expiresAt <= now) {
        ipWindows.delete(key);
      }
    }
  }
  const current = ipWindows.get(ip);
  if (!current || current.expiresAt <= now) {
    ipWindows.set(ip, { count: 1, expiresAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  if (current.count >= RATE_LIMIT_MAX_REQUESTS) {
    return true;
  }
  current.count += 1;
  return false;
}

export async function POST(request: NextRequest) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;

  const clientIp = getClientIp(request);
  if (isRateLimited(clientIp, Date.now())) {
    return NextResponse.json(
      {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Has enviado demasiadas solicitudes en poco tiempo. Por favor intenta en unos minutos.',
      },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json(
      {
        code: 'INVALID_REQUEST',
        message: 'El formato de la solicitud no es válido.',
      },
      { status: 400 }
    );
  }

  try {
    const upstream = await fetch(`${env.apiUrl}/public/claims-book`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });

    const data = await upstream.json().catch(() => ({
      code: 'CLAIMS_BOOK_ERROR',
      message: 'No se pudo procesar tu hoja de reclamación.',
    }));

    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json(
      {
        code: 'CLAIMS_BOOK_UNAVAILABLE',
        message: 'No se pudo conectar con el servidor para registrar tu reclamación. Intenta nuevamente.',
      },
      { status: 503 }
    );
  }
}
