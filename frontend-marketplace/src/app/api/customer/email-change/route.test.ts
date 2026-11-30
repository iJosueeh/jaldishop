import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockCookies = new Map<string, string>();

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => {
      const value = mockCookies.get(name);
      return value ? { value } : undefined;
    },
  })),
}));

vi.mock('@/core/config/env', () => ({
  env: {
    apiUrl: 'http://localhost:8080/api/v1',
  },
}));

import { POST, DELETE } from './route';

describe('BFF /api/customer/email-change', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCookies.clear();
  });

  it('returns 401 when customer cookie is missing', async () => {
    const req = new NextRequest('http://localhost:3000/api/customer/email-change', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000',
      },
      body: JSON.stringify({ currentPassword: 'secret', newEmail: 'nuevo@jaldishop.pe' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('forwards POST email-change with bearer token and returns 202', async () => {
    mockCookies.set('jaldishop_customer_token', 'jwt-token-123');
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ pendingEmail: 'nuevo@jaldishop.pe' }), {
        status: 202,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const req = new NextRequest('http://localhost:3000/api/customer/email-change', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000',
      },
      body: JSON.stringify({ currentPassword: 'secret', newEmail: 'nuevo@jaldishop.pe' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(202);
    const data = await res.json();
    expect(data.pendingEmail).toBe('nuevo@jaldishop.pe');
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8080/api/v1/users/me/email-change',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-token-123',
        }),
      })
    );
  });

  it('forwards DELETE email-change and returns 204', async () => {
    mockCookies.set('jaldishop_customer_token', 'jwt-token-123');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));

    const req = new NextRequest('http://localhost:3000/api/customer/email-change', {
      method: 'DELETE',
      headers: {
        Origin: 'http://localhost:3000',
      },
    });

    const res = await DELETE(req);
    expect(res.status).toBe(204);
  });
});
