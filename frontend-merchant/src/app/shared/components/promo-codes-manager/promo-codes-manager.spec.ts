import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { PromoCodesManager } from './promo-codes-manager';
import { PromoCodeService } from '../../../core/services/promo-code.service';
import { PromoCode } from '../../../core/models/promo-code.models';

describe('PromoCodesManager', () => {
  let component: PromoCodesManager;
  let fixture: ComponentFixture<PromoCodesManager>;
  let promoServiceMock: any;

  const samplePromo: PromoCode = {
    id: 'p-1',
    code: 'PROMO10',
    scope: 'STORE',
    fundingSource: 'MERCHANT',
    storeId: 'store-1',
    discountType: 'PERCENTAGE',
    discountValue: 10,
    minOrderAmount: null,
    maxDiscountAmount: null,
    usageLimit: 50,
    usedCount: 2,
    startsAt: null,
    endsAt: null,
    active: true,
    showInBanner: false,
    showInStorefront: false,
    bannerText: null,
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-01T10:00:00Z',
  };

  beforeEach(async () => {
    promoServiceMock = {
      globalPromos: signal<PromoCode[]>([]),
      storePromos: signal<PromoCode[]>([samplePromo]),
      initialLoadingGlobal: signal(false),
      initialLoadingStore: signal(false),
      isRefreshing: signal(false),
      mutatingIds: signal<Set<string>>(new Set()),
      deletingIds: signal<Set<string>>(new Set()),
      listGlobal: vi.fn().mockReturnValue(of([])),
      listByStore: vi.fn().mockReturnValue(of([samplePromo])),
      createStore: vi.fn().mockReturnValue(of(samplePromo)),
      createForStore: vi.fn().mockReturnValue(of(samplePromo)),
      updateStore: vi.fn().mockReturnValue(of(samplePromo)),
      updateForStore: vi.fn().mockReturnValue(of(samplePromo)),
      toggleStore: vi.fn().mockReturnValue(of({ ...samplePromo, active: false })),
      toggleForStore: vi.fn().mockReturnValue(of({ ...samplePromo, active: false })),
      deleteForStore: vi.fn().mockReturnValue(of(void 0)),
      createGlobal: vi.fn().mockReturnValue(of(samplePromo)),
      updateGlobal: vi.fn().mockReturnValue(of(samplePromo)),
      toggleGlobal: vi.fn().mockReturnValue(of(samplePromo)),
      deleteGlobal: vi.fn().mockReturnValue(of(void 0)),
    };

    await TestBed.configureTestingModule({
      imports: [PromoCodesManager],
      providers: [{ provide: PromoCodeService, useValue: promoServiceMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(PromoCodesManager);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('mode', 'MERCHANT');
    fixture.componentRef.setInput('storeId', 'store-1');
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('debe cargar cupones de tienda y calcular KPIs en vivo', () => {
    expect(promoServiceMock.listByStore).toHaveBeenCalledWith('store-1', false);
    expect(component.kpis()).toEqual({ total: 1, active: 1, inactive: 0 });
  });

  it('debe prevenir doble clic en toggleActive cuando mutatingIds contiene el id', () => {
    promoServiceMock.mutatingIds.set(new Set(['p-1']));
    promoServiceMock.toggleForStore.mockImplementation(() => of({ ...samplePromo, active: false }));
    component.toggleActive(samplePromo);
    expect(promoServiceMock.toggleForStore).not.toHaveBeenCalled();

    promoServiceMock.mutatingIds.set(new Set());
    component.toggleActive(samplePromo);
    expect(promoServiceMock.toggleForStore).toHaveBeenCalledWith('store-1', 'p-1', false);
  });

  it('debe confirmar eliminación, cerrar modal y retroceder de página si queda vacía', () => {
    const extraPromos: PromoCode[] = Array.from({ length: 11 }, (_, idx) => ({
      ...samplePromo,
      id: `p-${idx + 1}`,
      code: `CODE${idx + 1}`,
    }));
    promoServiceMock.storePromos.set(extraPromos);
    component.currentPage.set(2);
    expect(component.pagedPromos().length).toBe(1);

    promoServiceMock.deleteForStore.mockImplementation(() => {
      promoServiceMock.storePromos.set(extraPromos.slice(0, 10));
      return of(void 0);
    });

    component.deletePromo(extraPromos[10]);
    expect(component.isDeleteModalOpen()).toBe(true);

    component.confirmDeletePromo();
    fixture.detectChanges();
    expect(promoServiceMock.deleteForStore).toHaveBeenCalledWith('store-1', 'p-11');
    expect(component.promoToDelete()).toBeNull();
    expect(component.currentPage()).toBe(1);
  });

  it('debe cerrar modal y mostrar errorMessage si deleteForStore falla', () => {
    promoServiceMock.deleteForStore.mockReturnValue(throwError(() => new Error('HTTP 500')));
    component.deletePromo(samplePromo);
    component.confirmDeletePromo();
    expect(component.promoToDelete()).toBeNull();
    expect(component.errorMessage()).toBeTruthy();
  });

  it('debe enviar showInStorefront en modo MERCHANT al crear cupón', () => {
    component.openCreateModal();
    component.formCode.set('TIENDA20');
    component.formDiscountValue.set('20');
    component.formShowInStorefront.set(true);

    component.submitForm();

    expect(promoServiceMock.createForStore).toHaveBeenCalledWith(
      'store-1',
      expect.objectContaining({
        code: 'TIENDA20',
        showInBanner: false,
        showInStorefront: true,
      }),
    );
  });
});
