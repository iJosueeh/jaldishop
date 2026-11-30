import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, ActivatedRoute, Router } from '@angular/router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BehaviorSubject, of } from 'rxjs';
import { Finances } from './finances';
import { AnalyticsService } from '../../core/services/analytics.service';
import { BillingService } from '../../core/services/billing.service';
import { ProfileService } from '../../core/services/profile.service';
import { MerchantAnalyticsSummaryResponse } from '../../core/models/analytics.models';

describe('Finances Component', () => {
  let component: Finances;
  let fixture: ComponentFixture<Finances>;
  let analyticsService: AnalyticsService;
  let billingService: BillingService;
  let router: Router;
  let routeData$: BehaviorSubject<Record<string, unknown>>;

  const mockReport: MerchantAnalyticsSummaryResponse = {
    storeId: 'store-1',
    period: { from: '2026-10-21', to: '2026-11-20', timeZone: 'America/Lima' },
    commercial: {
      historicalConfirmedOrdersCount: 50,
      historicalConfirmedGmv: 2500,
      activeOrdersCount: 2,
      activeCommercialVolume: 100,
      completedOrdersCount: 45,
      productsGrossSales: 2200,
      totalDiscounts: 20,
      totalDeliveryFees: 150,
      cancelledOrdersCount: 3,
      cancelledOrdersVolume: 150,
      averageTicket: 48.88,
    },
    financial: {
      grossInflowAmount: 2500,
      approvedPaymentsCount: 50,
      settledRefundsAmount: 150,
      settledRefundsCount: 3,
      netFinancialInflow: 2350,
      orderLinkedPaymentsAmount: 2500,
      orderLinkedPaymentsCount: 50,
      orphanPaymentsAmount: 0,
      orphanPaymentsCount: 0,
      disclosure: 'Descargo legal de Mercado Pago',
    },
    topProducts: [],
    capacityDemand: { committedReservationsCount: 48, releasedReservationsCount: 3, notes: null },
  };

  beforeEach(async () => {
    routeData$ = new BehaviorSubject<Record<string, unknown>>({ mode: 'analytics' });

    await TestBed.configureTestingModule({
      imports: [Finances],
      providers: [
        AnalyticsService,
        BillingService,
        ProfileService,
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            data: routeData$.asObservable(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Finances);
    component = fixture.componentInstance;
    analyticsService = TestBed.inject(AnalyticsService);
    billingService = TestBed.inject(BillingService);
    router = TestBed.inject(Router);
  });

  it('debe crearse en modo analytics cuando route.data.mode es analytics', () => {
    vi.spyOn(analyticsService, 'loadSummary').mockReturnValue(of(mockReport));
    vi.spyOn(billingService, 'loadSummary').mockReturnValue(of({} as any));

    fixture.detectChanges();

    expect(component).toBeTruthy();
    expect(component.mode()).toBe('analytics');
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('[role="tablist"]')).toBeNull();
    expect(compiled.textContent).toContain('Análisis & Reportes');
    expect(compiled.textContent).toContain('Exportar PDF');
    expect(compiled.textContent).not.toContain('CSV');
  });

  it('debe renderizar modo settlements cuando route.data.mode es settlements', () => {
    vi.spyOn(billingService, 'loadSummary').mockReturnValue(of({} as any));
    vi.spyOn(billingService, 'loadBatches').mockReturnValue(of([]));
    vi.spyOn(billingService, 'loadReceipts').mockReturnValue(of([]));

    routeData$.next({ mode: 'settlements' });
    fixture.detectChanges();

    expect(component.mode()).toBe('settlements');
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Liquidaciones & Pagos');
    expect(compiled.querySelector('app-merchant-settlements-view')).not.toBeNull();
  });

  it('debe navegar a /settlements al invocar goToSettlements', () => {
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.goToSettlements();

    expect(navSpy).toHaveBeenCalledWith(['/settlements']);
  });

  it('debe cerrar el modal de destino y recargar el balance de billing al cerrarse', () => {
    const billingSpy = vi.spyOn(component.billingService, 'loadSummarySilently');
    component.isDestinationModalOpen.set(true);

    component.onDestinationModalClosed();

    expect(component.isDestinationModalOpen()).toBe(false);
    expect(billingSpy).toHaveBeenCalled();
  });
});
