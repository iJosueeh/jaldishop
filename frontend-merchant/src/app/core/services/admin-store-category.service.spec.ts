import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminStoreCategory, AdminStoreCategoryService } from './admin-store-category.service';
import { ToastService } from './toast.service';
import { InvalidationBusService } from './invalidation-bus.service';
import { environment } from '../../../environments/environment';

describe('AdminStoreCategoryService', () => {
  let service: AdminStoreCategoryService;
  let httpMock: HttpTestingController;
  let toastMock: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const sampleCategory: AdminStoreCategory = {
    id: 'cat-1',
    name: 'Panaderías',
    slug: 'panaderias',
    description: 'Pan artesanal',
    displayOrder: 1,
    status: 'ACTIVE',
    assignedStoresCount: 3,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  beforeEach(() => {
    toastMock = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        AdminStoreCategoryService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toastMock },
        InvalidationBusService,
      ],
    });
    service = TestBed.inject(AdminStoreCategoryService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('loadCategories consulta /admin/store-categories con filtros y actualiza señal', () => {
    let result: AdminStoreCategory[] = [];
    service.loadCategories(true, 'pan', 'ACTIVE').subscribe((items) => (result = items));

    const req = httpMock.expectOne(
      (r) =>
        r.url === `${environment.apiUrl}/admin/store-categories` &&
        r.params.get('query') === 'pan' &&
        r.params.get('status') === 'ACTIVE',
    );
    expect(req.request.method).toBe('GET');
    req.flush([sampleCategory]);

    expect(result).toHaveLength(1);
    expect(service.categories()).toEqual([sampleCategory]);
    expect(service.isLoaded()).toBe(true);
  });

  it('updateStatus agrega id a mutatingIds durante petición y lo limpia al finalizar', () => {
    service.categories.set([sampleCategory]);
    service.updateStatus('cat-1', 'INACTIVE').subscribe();

    expect(service.mutatingIds().has('cat-1')).toBe(true);
    const req = httpMock.expectOne(`${environment.apiUrl}/admin/store-categories/cat-1/status`);
    expect(req.request.method).toBe('PATCH');
    req.flush({ ...sampleCategory, status: 'INACTIVE' });

    expect(service.mutatingIds().has('cat-1')).toBe(false);
    expect(service.categories()[0].status).toBe('INACTIVE');
  });

  it('delete elimina del listado cuando responde 204', () => {
    service.categories.set([sampleCategory]);
    service.delete('cat-1').subscribe();

    expect(service.deletingIds().has('cat-1')).toBe(true);
    const req = httpMock.expectOne(`${environment.apiUrl}/admin/store-categories/cat-1`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);

    expect(service.deletingIds().has('cat-1')).toBe(false);
    expect(service.categories()).toHaveLength(0);
  });
});
