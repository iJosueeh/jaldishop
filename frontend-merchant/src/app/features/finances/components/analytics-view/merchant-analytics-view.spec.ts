import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { of } from 'rxjs';
import { MerchantAnalyticsView } from './merchant-analytics-view';
import { AnalyticsService } from '../../../../core/services/analytics.service';
import { BillingService } from '../../../../core/services/billing.service';
import { MerchantAnalyticsSummaryResponse } from '../../../../core/models/analytics.models';

describe('MerchantAnalyticsView', () => {
  let component: MerchantAnalyticsView;
  let fixture: ComponentFixture<MerchantAnalyticsView>;
  let analyticsService: AnalyticsService;
  let billingService: BillingService;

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
      disclosure: 'Descargo legal',
    },
    topProducts: [
      {
        variantId: 'v-1',
        productId: 'p-1',
        productName: 'Alfajores Artesanales',
        variantName: 'Caja x 12',
        unitsSold: 20,
        totalRevenue: 600,
      },
    ],
    capacityDemand: { committedReservationsCount: 48, releasedReservationsCount: 3, notes: null },
    dailySeries: [
      { date: '2026-11-20', grossSales: 2500, commissions: 87.5, netRevenue: 2412.5, ordersCount: 50 },
    ],
    commissions: { totalCommissions: 87.5, netMerchantRevenue: 2412.5, effectiveCommissionRate: 3.5 },
    distributions: {
      byDeliveryMode: [{ key: 'DELIVERY', label: 'Delivery', count: 35, amount: 1800 }],
      byPaymentMethod: [{ key: 'CARD', label: 'Tarjeta', count: 50, amount: 2500 }],
      byOrderStatus: [{ key: 'COMPLETED', label: 'Completados', count: 45, amount: 2200 }],
    },
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MerchantAnalyticsView],
      providers: [AnalyticsService, BillingService, provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(MerchantAnalyticsView);
    component = fixture.componentInstance;
    analyticsService = TestBed.inject(AnalyticsService);
    billingService = TestBed.inject(BillingService);
  });

  it('debe invocar loadSummary en ngOnInit y activar isViewActive', () => {
    const loadSpy = vi.spyOn(analyticsService, 'loadSummary').mockReturnValue(of(mockReport));
    vi.spyOn(billingService, 'loadSummary').mockReturnValue(of({} as any));

    component.ngOnInit();

    expect(analyticsService.isViewActive()).toBe(true);
    expect(loadSpy).toHaveBeenCalled();
  });

  it('debe recargar silenciosamente en ngOnInit si isOutdated es true', () => {
    analyticsService.summary.set(mockReport);
    analyticsService.isOutdated.set(true);
    const loadSpy = vi.spyOn(analyticsService, 'loadSummary').mockReturnValue(of(mockReport));
    vi.spyOn(billingService, 'loadSummary').mockReturnValue(of({} as any));

    component.ngOnInit();

    expect(loadSpy).toHaveBeenCalledWith(undefined, undefined, true);
  });

  it('debe renderizar KPIs, gráficos y top products cuando summary() tiene datos', () => {
    analyticsService.summary.set(mockReport);
    vi.spyOn(billingService, 'loadSummary').mockReturnValue(of({} as any));
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Ventas Brutas');
    expect(compiled.textContent).toContain('Ingresos Netos');
    expect(compiled.textContent).toContain('3.50%');
    expect(compiled.textContent).toContain('Top Productos por Ingresos');
    expect(compiled.textContent).toContain('1 producto');
    expect(compiled.textContent).toContain('Conciliación & Transparencia');
    expect(component.trendChartData().length).toBe(1);
    expect(component.distributionSegments().length).toBe(1);
  });

  it('debe mostrar estado de error recuperable y permitir reintentar', () => {
    const loadSpy = vi.spyOn(analyticsService, 'loadSummary').mockReturnValue(of(mockReport));
    vi.spyOn(billingService, 'loadSummary').mockReturnValue(of({} as any));
    fixture.detectChanges();

    analyticsService.summary.set(null);
    analyticsService.error.set('Error de red');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Error al cargar datos financieros');
    component.retry();
    expect(loadSpy).toHaveBeenCalledTimes(2);
  });
});
