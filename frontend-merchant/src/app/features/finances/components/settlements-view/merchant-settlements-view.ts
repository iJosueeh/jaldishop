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
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { matErrorOutline, matRefreshOutline } from '@ng-icons/material-symbols/outline';
import { BillingService } from '../../../../core/services/billing.service';
import { StoreService } from '../../../../core/services/store.service';
import { SettlementCard } from '../settlement-card/settlement-card';
import { PayoutBatchesTable } from '../payout-batches-table/payout-batches-table';
import { FiscalReceiptsTable } from '../fiscal-receipts-table/fiscal-receipts-table';
import { SkeletonBlockComponent } from '../../../../shared/components/skeleton-loader';

@Component({
  selector: 'app-merchant-settlements-view',
  standalone: true,
  imports: [
    CommonModule,
    NgIcon,
    SettlementCard,
    PayoutBatchesTable,
    FiscalReceiptsTable,
    SkeletonBlockComponent,
  ],
  providers: [
    provideIcons({
      matErrorOutline,
      matRefreshOutline,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './merchant-settlements-view.html',
})
export class MerchantSettlementsView implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private readonly storeService = inject(StoreService);
  readonly billingService = inject(BillingService);

  readonly openRequestModal = output<void>();
  readonly openConfigDestination = output<void>();

  readonly initialLoading = computed(() => this.billingService.initialLoading());
  readonly error = computed(() => this.billingService.error());
  readonly summary = computed(() => this.billingService.summary());

  private lastObservedStoreId: string | null = null;

  constructor() {
    effect(() => {
      const currentStoreId = this.storeService.currentStore()?.id ?? null;
      if (
        this.lastObservedStoreId !== null &&
        currentStoreId !== null &&
        currentStoreId !== this.lastObservedStoreId &&
        this.billingService.isViewActive()
      ) {
        this.loadAll(false);
      }
      this.lastObservedStoreId = currentStoreId;
    });
  }

  ngOnInit(): void {
    this.billingService.setViewActive(true);

    if (!this.summary()) {
      this.billingService.loadSummary().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
    } else if (this.billingService.isOutdated()) {
      this.billingService.loadSummary(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
    }

    if (!this.billingService.hasReceiptsLoaded() || this.billingService.isOutdated()) {
      this.billingService
        .loadReceipts(this.billingService.hasReceiptsLoaded())
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ error: () => {} });
    }
  }

  ngOnDestroy(): void {
    this.billingService.setViewActive(false);
  }

  retry(): void {
    this.loadAll(false);
  }

  private loadAll(silent: boolean): void {
    this.billingService.loadSummary(silent).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
    this.billingService.loadBatches(silent).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
    this.billingService.loadReceipts(silent).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
  }
}
