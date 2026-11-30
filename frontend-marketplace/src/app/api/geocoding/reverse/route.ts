import { NextRequest, NextResponse } from 'next/server';
import { env } from '@/core/config/env';

export async function GET(request: NextRequest) {
  const lat = request.nextUrl.searchParams.get('lat');
  const lon = request.nextUrl.searchParams.get('lon');
  if (!lat || !lon) {
    return NextResponse.json(null, { status: 400 });
  }

  const params = new URLSearchParams({ lat, lon });
  try {
    const upstream = await fetch(`${env.apiUrl}/geocoding/reverse?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });

    if (upstream.status === 204) {
      return new NextResponse(null, { status: 204 });
    }
    if (!upstream.ok) {
      return NextResponse.json(null, { status: upstream.status });
    }
    const data = await upstream.json();
    return NextResponse.json(data);
  } catch {
    return new NextResponse(null, { status: 204 });
  }
}
