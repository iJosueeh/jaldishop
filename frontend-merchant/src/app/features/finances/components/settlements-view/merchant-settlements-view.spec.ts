import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { of } from 'rxjs';
import { MerchantSettlementsView } from './merchant-settlements-view';
import { BillingService } from '../../../../core/services/billing.service';

describe('MerchantSettlementsView', () => {
  let component: MerchantSettlementsView;
  let fixture: ComponentFixture<MerchantSettlementsView>;
  let billingService: BillingService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MerchantSettlementsView],
      providers: [BillingService, provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(MerchantSettlementsView);
    component = fixture.componentInstance;
    billingService = TestBed.inject(BillingService);
  });

  it('debe activar billingService.isViewActive en ngOnInit y desactivarlo en ngOnDestroy', () => {
    vi.spyOn(billingService, 'loadSummary').mockReturnValue(of({} as any));
    vi.spyOn(billingService, 'loadReceipts').mockReturnValue(of([]));

    component.ngOnInit();
    expect(billingService.isViewActive()).toBe(true);

    component.ngOnDestroy();
    expect(billingService.isViewActive()).toBe(false);
  });

  it('debe mostrar error de liquidaciones cuando falla sin summary previo', () => {
    vi.spyOn(billingService, 'loadSummary').mockReturnValue(of({} as any));
    vi.spyOn(billingService, 'loadBatches').mockReturnValue(of([]));
    vi.spyOn(billingService, 'loadReceipts').mockReturnValue(of([]));
    fixture.detectChanges();

    billingService.summary.set(null);
    billingService.error.set('Error al cargar balance');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Error al cargar liquidaciones');
    expect(compiled.textContent).toContain('Error al cargar balance');
  });
});
