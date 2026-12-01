import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from './route';

vi.mock('@/core/api/customerProxy', () => ({
  rejectCrossOrigin: vi.fn(() => null),
}));

describe('POST /api/claims-book', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 400 on malformed JSON body', async () => {
    const req = new NextRequest('http://localhost:3000/api/claims-book', {
      method: 'POST',
      body: 'not-json',
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it('proxies valid claim payload to backend and returns 201', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          claimCode: 'JALDI-REC-2026-000001',
          status: 'PENDIENTE',
          submittedAt: '2026-11-02T15:00:00Z',
          maxResponseDate: '2026-11-23',
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', mockFetch);

    const req = new NextRequest('http://localhost:3000/api/claims-book', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
      body: JSON.stringify({ fullName: 'Ana Torres', acceptTerms: true }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.claimCode).toBe('JALDI-REC-2026-000001');
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/public/claims-book'),
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('returns 503 when upstream fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNREFUSED')));

    const req = new NextRequest('http://localhost:3000/api/claims-book', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.11' },
      body: JSON.stringify({ fullName: 'Ana Torres' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(503);
  });
});
