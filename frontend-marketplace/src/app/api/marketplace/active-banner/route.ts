import { NextResponse } from 'next/server';
import { env } from '@/core/config/env';

export async function GET() {
  try {
    const upstream = await fetch(`${env.apiUrl}/public/marketplace/active-banner`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(4000),
    });

    if (!upstream.ok) {
      return NextResponse.json({ active: false }, { status: 200 });
    }

    const data = await upstream.json();
    return NextResponse.json(data, {
      status: 200,
      headers: {
        'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=60',
      },
    });
  } catch {
    return NextResponse.json({ active: false }, { status: 200 });
  }
}
