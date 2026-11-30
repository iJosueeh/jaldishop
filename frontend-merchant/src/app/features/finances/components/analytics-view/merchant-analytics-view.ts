import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnDestroy,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matAccountBalanceWalletOutline,
  matArrowForwardOutline,
  matErrorOutline,
  matRefreshOutline,
} from '@ng-icons/material-symbols/outline';
import { AnalyticsService } from '../../../../core/services/analytics.service';
import { BillingService } from '../../../../core/services/billing.service';
import { StoreService } from '../../../../core/services/store.service';
import {
  AreaTrendChartComponent,
  AreaTrendDataPoint,
} from '../../../../shared/components/charts/area-trend-chart/area-trend-chart';
import {
  DonutDistributionChartComponent,
  DonutSegment,
} from '../../../../shared/components/charts/donut-distribution-chart/donut-distribution-chart';
import { SkeletonBlockComponent, SkeletonCardGridComponent } from '../../../../shared/components/skeleton-loader';
import { FinancesKpis } from '../finances-kpis/finances-kpis';
import { TopProductsCard } from '../top-products-card/top-products-card';
import { CommercialBreakdown } from '../commercial-breakdown/commercial-breakdown';

export type DistributionDimension = 'DELIVERY' | 'PAYMENT' | 'STATUS';

@Component({
  selector: 'app-merchant-analytics-view',
  standalone: true,
  imports: [
    CommonModule,
    NgIcon,
    AreaTrendChartComponent,
    DonutDistributionChartComponent,
    SkeletonBlockComponent,
    SkeletonCardGridComponent,
    FinancesKpis,
    TopProductsCard,
    CommercialBreakdown,
  ],
  providers: [
    provideIcons({
      matAccountBalanceWalletOutline,
      matArrowForwardOutline,
      matErrorOutline,
      matRefreshOutline,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './merchant-analytics-view.html',
})
export class MerchantAnalyticsView implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private readonly storeService = inject(StoreService);
  readonly analyticsService = inject(AnalyticsService);
  readonly billingService = inject(BillingService);

  readonly goToSettlements = output<void>();

  readonly selectedDimension = signal<DistributionDimension>('DELIVERY');

  readonly isLoading = computed(
    () => this.analyticsService.initialLoading?.() ?? this.analyticsService.isLoading(),
  );
  readonly error = computed(() => this.analyticsService.error());
  readonly summary = computed(() => this.analyticsService.summary());
  readonly availableBalance = computed(() => this.billingService.availableBalance());

  readonly trendChartData = computed<AreaTrendDataPoint[]>(() => {
    const series = this.summary()?.dailySeries;
    if (!series || series.length === 0) return [];
    return series.map((point) => ({
      date: point.date.slice(5), // MM-DD
      gmv: Number(point.grossSales ?? 0),
      inflow: Number(point.netRevenue ?? 0),
    }));
  });

  readonly distributionTitle = computed(() => {
    switch (this.selectedDimension()) {
      case 'DELIVERY':
        return 'Por entrega';
      case 'PAYMENT':
        return 'Por pago';
      case 'STATUS':
        return 'Pedidos';
    }
  });

  readonly distributionSegments = computed<DonutSegment[]>(() => {
    const s = this.summary();
    if (!s) return [];

    const dist = s.distributions;
    const dim = this.selectedDimension();

    if (dim === 'DELIVERY') {
      const buckets = dist?.byDeliveryMode ?? [];
      const colors: Record<string, string> = { DELIVERY: '#005141', PICKUP: '#ea580c' };
      return buckets.map((b) => ({
        label: `${b.label} (${b.count})`,
        value: Number(b.amount ?? 0),
        color: colors[b.key] ?? '#4f46e5',
      }));
    }

    if (dim === 'PAYMENT') {
      const buckets = dist?.byPaymentMethod ?? [];
      const palette = ['#4f46e5', '#10b981', '#f59e0b', '#0ea5e9'];
      return buckets.map((b, i) => ({
        label: `${b.label} (${b.count})`,
        value: Number(b.amount ?? 0),
        color: palette[i % palette.length],
      }));
    }

    const statusBuckets = dist?.byOrderStatus;
    if (statusBuckets && statusBuckets.length > 0) {
      const colors: Record<string, string> = {
        COMPLETED: '#10b981',
        ACTIVE: '#f59e0b',
        CANCELLED: '#ef4444',
      };
      return statusBuckets.map((b) => ({
        label: `${b.label} (${b.count})`,
        value: Number(b.amount ?? 0),
        color: colors[b.key] ?? '#64748b',
      }));
    }

    return [
      {
        label: `Completados (${s.commercial.completedOrdersCount})`,
        value: Number(s.commercial.productsGrossSales ?? 0),
        color: '#10b981',
      },
      {
        label: `En curso (${s.commercial.activeOrdersCount})`,
        value: Number(s.commercial.activeCommercialVolume ?? 0),
        color: '#f59e0b',
      },
      {
        label: `Cancelados (${s.commercial.cancelledOrdersCount})`,
        value: Number(s.commercial.cancelledOrdersVolume ?? 0),
        color: '#ef4444',
      },
    ].filter((seg) => seg.value > 0);
  });

  private lastObservedStoreId: string | null = null;

  constructor() {
    effect(() => {
      const currentStoreId = this.storeService.currentStore()?.id ?? null;
      if (
        this.lastObservedStoreId !== null &&
        currentStoreId !== null &&
        currentStoreId !== this.lastObservedStoreId &&
        this.analyticsService.isViewActive()
      ) {
        this.analyticsService.loadSummary().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
        this.billingService.loadSummary(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
      }
      this.lastObservedStoreId = currentStoreId;
    });
  }

  ngOnInit(): void {
    this.analyticsService.isViewActive?.set(true);

    if (!this.summary()) {
      this.analyticsService
        .loadSummary()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ error: () => {} });
    } else if (this.analyticsService.isOutdated()) {
      this.analyticsService
        .loadSummary(undefined, undefined, true)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ error: () => {} });
    }

    if (!this.billingService.summary()) {
      this.billingService
        .loadSummary(true)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ error: () => {} });
    }
  }

  ngOnDestroy(): void {
    this.analyticsService.isViewActive?.set(false);
  }

  retry(): void {
    this.analyticsService.loadSummary().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
    this.billingService.loadSummary(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
  }
}
