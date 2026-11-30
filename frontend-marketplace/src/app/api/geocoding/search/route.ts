import { NextRequest, NextResponse } from 'next/server';
import { env } from '@/core/config/env';

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get('q')?.trim() ?? '';
  if (q.length < 3) {
    return NextResponse.json([]);
  }

  const params = new URLSearchParams({ q });
  const lat = request.nextUrl.searchParams.get('lat');
  const lon = request.nextUrl.searchParams.get('lon');
  if (lat && lon) {
    params.set('lat', lat);
    params.set('lon', lon);
  }

  try {
    const upstream = await fetch(`${env.apiUrl}/geocoding/search?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });

    if (!upstream.ok) {
      return NextResponse.json([], { status: upstream.status });
    }
    const data = await upstream.json();
    return NextResponse.json(Array.isArray(data) ? data : []);
  } catch {
    return NextResponse.json([], { status: 200 });
  }
}
