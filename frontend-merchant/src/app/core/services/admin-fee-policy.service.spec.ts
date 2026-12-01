import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminFeePolicy, AdminFeePolicyService } from './admin-fee-policy.service';
import { ToastService } from './toast.service';
import { InvalidationBusService } from './invalidation-bus.service';
import { environment } from '../../../environments/environment';

describe('AdminFeePolicyService', () => {
  let service: AdminFeePolicyService;
  let httpMock: HttpTestingController;
  let toastMock: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const samplePolicy: AdminFeePolicy = {
    id: 'DEFAULT_PERU_COMMERCE',
    name: 'Política Estándar',
    storeId: null,
    storeName: null,
    merchantTakeRatePct: 0.035,
    merchantCashTakeRatePct: 0.02,
    customerServiceFeeFixed: 0.9,
    customerServiceFeeThresholdWaive: 60,
    igvRate: 0.18,
    isActive: true,
    validFrom: null,
    validTo: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  beforeEach(() => {
    toastMock = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        AdminFeePolicyService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toastMock },
        InvalidationBusService,
      ],
    });
    service = TestBed.inject(AdminFeePolicyService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('loadPolicies consulta /admin/fee-policies con scope y estado', () => {
    let result: AdminFeePolicy[] = [];
    service.loadPolicies(true, 'DEFAULT', true, 'GLOBAL').subscribe((items) => (result = items));

    const req = httpMock.expectOne(
      (r) =>
        r.url === `${environment.apiUrl}/admin/fee-policies` &&
        r.params.get('scope') === 'GLOBAL' &&
        r.params.get('isActive') === 'true' &&
        r.params.get('query') === 'DEFAULT',
    );
    expect(req.request.method).toBe('GET');
    req.flush([samplePolicy]);

    expect(result).toHaveLength(1);
    expect(service.policies()[0].id).toBe('DEFAULT_PERU_COMMERCE');
  });

  it('updateStatus cambia isActive y limpia mutatingIds', () => {
    service.policies.set([samplePolicy]);
    service.updateStatus('DEFAULT_PERU_COMMERCE', false).subscribe();

    expect(service.mutatingIds().has('DEFAULT_PERU_COMMERCE')).toBe(true);
    const req = httpMock.expectOne(`${environment.apiUrl}/admin/fee-policies/DEFAULT_PERU_COMMERCE/status`);
    expect(req.request.method).toBe('PATCH');
    req.flush({ ...samplePolicy, isActive: false });

    expect(service.mutatingIds().has('DEFAULT_PERU_COMMERCE')).toBe(false);
    expect(service.policies()[0].isActive).toBe(false);
  });
});
