import crypto from 'node:crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

type RevalidationType = 'STORE_UPDATED' | 'PRODUCT_UPDATED' | 'STORES_DIRECTORY_UPDATED';

interface RevalidatePayload {
  type: RevalidationType;
  storeId?: string;
  storeSlug?: string;
  productSlug?: string;
}

const VALID_TYPES = new Set<RevalidationType>([
  'STORE_UPDATED',
  'PRODUCT_UPDATED',
  'STORES_DIRECTORY_UPDATED',
]);

function timingSafeSecretMatch(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function parsePayload(raw: unknown): RevalidatePayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!VALID_TYPES.has(obj.type as RevalidationType)) return null;

  const storeId = isNonEmptyString(obj.storeId) ? obj.storeId.trim() : undefined;
  const storeSlug = isNonEmptyString(obj.storeSlug) ? obj.storeSlug.trim() : undefined;
  const productSlug = isNonEmptyString(obj.productSlug) ? obj.productSlug.trim() : undefined;

  const type = obj.type as RevalidationType;
  if (type !== 'STORES_DIRECTORY_UPDATED' && !storeId && !storeSlug) return null;

  return {
    type,
    storeId,
    storeSlug,
    productSlug,
  };
}

/**
 * Internal webhook for on-demand ISR / Data Cache invalidation triggered by backend commits.
 * Protected by x-revalidate-secret header.
 */
export async function POST(request: NextRequest) {
  const expectedSecret = process.env.REVALIDATE_SECRET;
  const providedSecret = request.headers.get('x-revalidate-secret');

  if (!timingSafeSecretMatch(providedSecret, expectedSecret)) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Invalid or missing revalidation secret.' } },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Malformed JSON body.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const payload = parsePayload(body);
  if (!payload) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_PAYLOAD',
          message: 'Expected type (STORE_UPDATED | PRODUCT_UPDATED) and at least storeId or storeSlug.',
        },
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const tags = new Set<string>();
  const paths = new Set<string>(['/']);

  if (payload.type === 'STORES_DIRECTORY_UPDATED') {
    tags.add('stores-directory');
    paths.add('/tiendas');
  } else if (payload.type === 'STORE_UPDATED') {
    tags.add('stores-directory');
    paths.add('/tiendas');
    if (payload.storeSlug) {
      tags.add(`store-${payload.storeSlug}`);
      paths.add(`/tienda/${payload.storeSlug}`);
    }
  } else if (payload.type === 'PRODUCT_UPDATED') {
    tags.add('marketplace-products');
    paths.add('/productos');
    if (payload.storeId) {
      tags.add(`store-products-${payload.storeId}`);
    }
    if (payload.storeSlug) {
      tags.add(`store-products-${payload.storeSlug}`);
      paths.add(`/tienda/${payload.storeSlug}`);
      if (payload.productSlug) {
        tags.add(`product-${payload.storeSlug}-${payload.productSlug}`);
        paths.add(`/tienda/${payload.storeSlug}/producto/${payload.productSlug}`);
      }
    }
  }

  for (const tag of tags) {
    revalidateTag(tag);
  }
  for (const path of paths) {
    revalidatePath(path);
  }

  return NextResponse.json(
    {
      revalidated: true,
      tags: Array.from(tags),
      paths: Array.from(paths),
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
