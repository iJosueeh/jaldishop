import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const revalidateTagMock = vi.fn();
const revalidatePathMock = vi.fn();

vi.mock('next/cache', () => ({
  revalidateTag: (...args: unknown[]) => revalidateTagMock(...args),
  revalidatePath: (...args: unknown[]) => revalidatePathMock(...args),
}));

import { POST } from './route';

function makeRequest(body: unknown, secret?: string): NextRequest {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (secret !== undefined) {
    headers['x-revalidate-secret'] = secret;
  }
  return new NextRequest('http://localhost:3000/api/internal/revalidate', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('POST /api/internal/revalidate', () => {
  const originalSecret = process.env.REVALIDATE_SECRET;

  beforeEach(() => {
    process.env.REVALIDATE_SECRET = 'test-secret-123';
    revalidateTagMock.mockReset();
    revalidatePathMock.mockReset();
  });

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.REVALIDATE_SECRET;
    } else {
      process.env.REVALIDATE_SECRET = originalSecret;
    }
  });

  it('returns 401 when secret header is missing or invalid', async () => {
    const resMissing = await POST(makeRequest({ type: 'STORE_UPDATED', storeSlug: 'panaderia' }));
    expect(resMissing.status).toBe(401);

    const resWrong = await POST(makeRequest({ type: 'STORE_UPDATED', storeSlug: 'panaderia' }, 'wrong'));
    expect(resWrong.status).toBe(401);
    expect(revalidateTagMock).not.toHaveBeenCalled();
  });

  it('returns 400 when payload is invalid', async () => {
    const res = await POST(makeRequest({ type: 'UNKNOWN', storeSlug: 'panaderia' }, 'test-secret-123'));
    expect(res.status).toBe(400);
    expect(revalidateTagMock).not.toHaveBeenCalled();
  });

  it('revalidates store tags and paths on STORE_UPDATED', async () => {
    const res = await POST(
      makeRequest({ type: 'STORE_UPDATED', storeId: 'id-1', storeSlug: 'mi-tienda' }, 'test-secret-123')
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.revalidated).toBe(true);
    expect(revalidateTagMock).toHaveBeenCalledWith('stores-directory');
    expect(revalidateTagMock).toHaveBeenCalledWith('store-mi-tienda');
    expect(revalidatePathMock).toHaveBeenCalledWith('/');
    expect(revalidatePathMock).toHaveBeenCalledWith('/tiendas');
    expect(revalidatePathMock).toHaveBeenCalledWith('/tienda/mi-tienda');
  });

  it('revalidates product tags and paths on PRODUCT_UPDATED', async () => {
    const res = await POST(
      makeRequest(
        {
          type: 'PRODUCT_UPDATED',
          storeId: 'id-1',
          storeSlug: 'mi-tienda',
          productSlug: 'torta-chocolate',
        },
        'test-secret-123'
      )
    );
    expect(res.status).toBe(200);
    expect(revalidateTagMock).toHaveBeenCalledWith('marketplace-products');
    expect(revalidateTagMock).toHaveBeenCalledWith('store-products-id-1');
    expect(revalidateTagMock).toHaveBeenCalledWith('store-products-mi-tienda');
    expect(revalidateTagMock).toHaveBeenCalledWith('product-mi-tienda-torta-chocolate');
    expect(revalidatePathMock).toHaveBeenCalledWith('/productos');
    expect(revalidatePathMock).toHaveBeenCalledWith('/tienda/mi-tienda');
    expect(revalidatePathMock).toHaveBeenCalledWith('/tienda/mi-tienda/producto/torta-chocolate');
  });

  it('revalidates stores-directory tag and paths on STORES_DIRECTORY_UPDATED without storeId', async () => {
    const res = await POST(makeRequest({ type: 'STORES_DIRECTORY_UPDATED' }, 'test-secret-123'));
    expect(res.status).toBe(200);
    expect(revalidateTagMock).toHaveBeenCalledWith('stores-directory');
    expect(revalidatePathMock).toHaveBeenCalledWith('/');
    expect(revalidatePathMock).toHaveBeenCalledWith('/tiendas');
  });
});
