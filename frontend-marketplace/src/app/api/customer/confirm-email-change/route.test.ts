import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/core/config/env', () => ({
  env: {
    apiUrl: 'http://localhost:8080/api/v1',
  },
}));

import { POST } from './route';

describe('BFF /api/customer/confirm-email-change', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects malformed token with 422 before calling backend', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const req = new NextRequest('http://localhost:3000/api/customer/confirm-email-change', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000',
      },
      body: JSON.stringify({ token: 'bad' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(422);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('forwards valid token to backend and returns 204', async () => {
    const validToken = 'A'.repeat(43);
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    const req = new NextRequest('http://localhost:3000/api/customer/confirm-email-change', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000',
      },
      body: JSON.stringify({ token: validToken }),
    });

    const res = await POST(req);
    expect(res.status).toBe(204);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8080/api/v1/auth/confirm-email-change',
      expect.objectContaining({
        method: 'POST',
      })
    );
  });
});
