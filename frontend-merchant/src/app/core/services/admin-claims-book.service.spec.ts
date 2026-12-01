import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminClaimsBookService } from './admin-claims-book.service';
import { ToastService } from './toast.service';
import { environment } from '../../../environments/environment';

describe('AdminClaimsBookService', () => {
  let service: AdminClaimsBookService;
  let httpMock: HttpTestingController;
  let toastMock: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    toastMock = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        AdminClaimsBookService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toastMock },
      ],
    });
    service = TestBed.inject(AdminClaimsBookService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('loads paginated claims with filters and updates signals', () => {
    service.loadClaims({ status: 'PENDIENTE', page: 0, size: 20 }).subscribe();

    const req = httpMock.expectOne(
      (r) =>
        r.url === `${environment.apiUrl}/admin/claims-book` &&
        r.params.get('status') === 'PENDIENTE' &&
        r.params.get('page') === '0',
    );
    expect(req.request.method).toBe('GET');

    req.flush({
      items: [
        {
          id: 'claim-1',
          claimCode: 'JALDI-REC-2026-000001',
          fullName: 'Ana Torres',
          documentType: 'DNI',
          documentNumber: '12345678',
          email: 'ana@test.com',
          goodType: 'PRODUCTO',
          claimedAmount: 45,
          orderNumber: 'ORD-10',
          storeName: 'Panadería',
          claimType: 'RECLAMO',
          status: 'PENDIENTE',
          submittedAt: '2026-11-02T15:00:00Z',
          maxResponseDate: '2026-11-23',
          remainingBusinessDays: 12,
          respondedAt: null,
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });

    expect(service.claims().length).toBe(1);
    expect(service.totalClaims()).toBe(1);
  });

  it('submits official response and updates claim status in signal', () => {
    service.claims.set([
      {
        id: 'claim-1',
        claimCode: 'JALDI-REC-2026-000001',
        fullName: 'Ana Torres',
        documentType: 'DNI',
        documentNumber: '12345678',
        email: 'ana@test.com',
        goodType: 'PRODUCTO',
        claimedAmount: 45,
        orderNumber: null,
        storeName: null,
        claimType: 'RECLAMO',
        status: 'PENDIENTE',
        submittedAt: '2026-11-02T15:00:00Z',
        maxResponseDate: '2026-11-23',
        remainingBusinessDays: 12,
        respondedAt: null,
      },
    ]);

    service
      .respondClaim('claim-1', {
        officialResponse: 'Se procesó la devolución íntegra.',
        status: 'RESPONDIDO',
      })
      .subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/admin/claims-book/claim-1/respond`);
    expect(req.request.method).toBe('PATCH');
    req.flush({
      id: 'claim-1',
      claimCode: 'JALDI-REC-2026-000001',
      email: 'ana@test.com',
      status: 'RESPONDIDO',
      respondedAt: '2026-11-03T12:00:00Z',
    });

    expect(service.claims()[0].status).toBe('RESPONDIDO');
    expect(toastMock.success).toHaveBeenCalled();
  });

  it('requests audited PII reveal via POST /reveal-pii', () => {
    let result: unknown;
    service.revealPii('claim-1').subscribe((res) => {
      result = res;
    });

    const req = httpMock.expectOne(`${environment.apiUrl}/admin/claims-book/claim-1/reveal-pii`);
    expect(req.request.method).toBe('POST');
    req.flush({
      fullName: 'Ana Torres',
      documentNumber: '12345678',
      email: 'ana@test.com',
      phone: '987654321',
      address: 'Av. Lima 100',
      parentName: null,
    });

    expect(result).toEqual(
      expect.objectContaining({ documentNumber: '12345678', email: 'ana@test.com' }),
    );
  });
});
