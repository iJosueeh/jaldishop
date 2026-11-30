import { NextRequest, NextResponse } from 'next/server';
import { env } from '@/core/config/env';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  if (!slug || !slug.trim()) {
    return NextResponse.json([], { status: 200 });
  }

  try {
    const upstream = await fetch(
      `${env.apiUrl}/public/stores/${encodeURIComponent(slug.trim())}/promo-codes`,
      {
        method: 'GET',
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!upstream.ok) {
      return NextResponse.json([], { status: 200 });
    }

    const data = await upstream.json().catch(() => []);
    return NextResponse.json(Array.isArray(data) ? data : [], { status: 200 });
  } catch {
    return NextResponse.json([], { status: 200 });
  }
}
