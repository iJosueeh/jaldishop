import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PromoCodeService } from './promo-code.service';
import { InvalidationBusService } from './invalidation-bus.service';
import { environment } from '../../../environments/environment';
import { PromoCode, UpsertPromoCodePayload } from '../models/promo-code.models';

describe('PromoCodeService', () => {
  let service: PromoCodeService;
  let httpMock: HttpTestingController;
  let invalidationBus: InvalidationBusService;

  const basePromo: PromoCode = {
    id: 'promo-1',
    code: 'DULCE10',
    scope: 'GLOBAL',
    fundingSource: 'PLATFORM',
    storeId: null,
    discountType: 'PERCENTAGE',
    discountValue: 10,
    minOrderAmount: 20,
    maxDiscountAmount: 15,
    usageLimit: 100,
    usedCount: 5,
    startsAt: null,
    endsAt: null,
    active: true,
    showInBanner: false,
    showInStorefront: false,
    bannerText: null,
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-01T10:00:00Z',
  };

  const basePayload: UpsertPromoCodePayload = {
    code: 'DULCE10',
    discountType: 'PERCENTAGE',
    discountValue: 10,
    active: true,
    showInBanner: false,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PromoCodeService);
    httpMock = TestBed.inject(HttpTestingController);
    invalidationBus = TestBed.inject(InvalidationBusService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('debe diferenciar initialLoadingGlobal de isRefreshing en listGlobal (SWR)', () => {
    expect(service.initialLoadingGlobal()).toBe(false);

    service.listGlobal().subscribe();
    expect(service.initialLoadingGlobal()).toBe(true);
    expect(service.isRefreshing()).toBe(false);

    const req1 = httpMock.expectOne(`${environment.apiUrl}/admin/promo-codes`);
    req1.flush([basePromo]);

    expect(service.initialLoadingGlobal()).toBe(false);
    expect(service.globalPromos().length).toBe(1);

    // Force refresh con datos en pantalla -> isRefreshing=true, initialLoadingGlobal=false
    service.listGlobal(true).subscribe();
    expect(service.initialLoadingGlobal()).toBe(false);
    expect(service.isRefreshing()).toBe(true);

    const req2 = httpMock.expectOne(`${environment.apiUrl}/admin/promo-codes`);
    req2.flush([basePromo]);
    expect(service.isRefreshing()).toBe(false);
  });

  it('debe insertar en caliente y aplicar exclusividad de banner al crear cupón global', () => {
    const existingBannerPromo: PromoCode = { ...basePromo, id: 'promo-old', showInBanner: true };
    service.globalPromos.set([existingBannerPromo]);

    const emitted: string[] = [];
    const sub = invalidationBus.promoCodesMutated$.subscribe((e) => emitted.push(`${e.scope}:${e.action}`));

    const newPromo: PromoCode = {
      ...basePromo,
      id: 'promo-new',
      code: 'BANNER20',
      showInBanner: true,
      bannerText: '20% OFF',
    };

    service.createGlobal({ ...basePayload, code: 'BANNER20', showInBanner: true }).subscribe();
    const req = httpMock.expectOne(`${environment.apiUrl}/admin/promo-codes`);
    req.flush(newPromo);

    expect(service.globalPromos().length).toBe(2);
    expect(service.globalPromos()[0].id).toBe('promo-new');
    expect(service.globalPromos()[1].showInBanner).toBe(false);
    expect(emitted).toEqual(['GLOBAL:CREATED']);
    sub.unsubscribe();
  });

  it('debe revertir toggleGlobal y limpiar mutatingIds si el servidor falla', () => {
    service.globalPromos.set([basePromo]);

    service.toggleGlobal('promo-1', false).subscribe({ error: () => {} });
    // Optimistic update + guard activo
    expect(service.globalPromos()[0].active).toBe(false);
    expect(service.mutatingIds().has('promo-1')).toBe(true);

    const req = httpMock.expectOne(`${environment.apiUrl}/admin/promo-codes/promo-1/toggle`);
    req.flush({ message: 'Error' }, { status: 500, statusText: 'Server Error' });

    expect(service.globalPromos()[0].active).toBe(true);
    expect(service.mutatingIds().has('promo-1')).toBe(false);
  });

  it('debe eliminar en caliente deleteForStore y revertir dejando deletingIds limpio en error HTTP', () => {
    const storePromo: PromoCode = {
      ...basePromo,
      id: 'promo-s1',
      scope: 'STORE',
      fundingSource: 'MERCHANT',
      storeId: 'store-1',
    };
    service.storePromos.set([storePromo]);

    service.deleteForStore('store-1', 'promo-s1').subscribe({ error: () => {} });
    expect(service.deletingIds().has('promo-s1')).toBe(true);

    const failReq = httpMock.expectOne(
      `${environment.apiUrl}/merchants/stores/store-1/promo-codes/promo-s1`,
    );
    failReq.flush({ message: 'Error' }, { status: 500, statusText: 'Server Error' });

    expect(service.storePromos().length).toBe(1);
    expect(service.deletingIds().has('promo-s1')).toBe(false);

    // Eliminación exitosa
    service.deleteForStore('store-1', 'promo-s1').subscribe();
    const okReq = httpMock.expectOne(
      `${environment.apiUrl}/merchants/stores/store-1/promo-codes/promo-s1`,
    );
    okReq.flush(null);

    expect(service.storePromos().length).toBe(0);
    expect(service.deletingIds().has('promo-s1')).toBe(false);
  });

  it('debe limpiar caché cuando se dispara sessionCleared$', () => {
    service.globalPromos.set([basePromo]);
    service.isGlobalLoaded.set(true);

    invalidationBus.dispatchSessionCleared();

    expect(service.globalPromos()).toEqual([]);
    expect(service.isGlobalLoaded()).toBe(false);
    expect(service.mutatingIds().size).toBe(0);
    expect(service.deletingIds().size).toBe(0);
  });
});
