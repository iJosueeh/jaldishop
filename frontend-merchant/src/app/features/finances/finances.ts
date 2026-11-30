import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { BillingService } from '../../core/services/billing.service';
import { FinancesHeader, FinancesSectionMode } from './components/finances-header/finances-header';
import { MerchantAnalyticsView } from './components/analytics-view/merchant-analytics-view';
import { MerchantSettlementsView } from './components/settlements-view/merchant-settlements-view';
import { PayoutRequestModal } from './components/payout-request-modal/payout-request-modal';
import { PayoutDestinationModal } from './components/payout-destination-modal/payout-destination-modal';

@Component({
  selector: 'app-finances',
  standalone: true,
  imports: [
    CommonModule,
    FinancesHeader,
    MerchantAnalyticsView,
    MerchantSettlementsView,
    PayoutRequestModal,
    PayoutDestinationModal,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './finances.html',
  styleUrl: './finances.css',
})
export class Finances implements OnInit {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly billingService = inject(BillingService);

  readonly mode = signal<FinancesSectionMode>('analytics');
  readonly isPayoutModalOpen = signal<boolean>(false);
  readonly isDestinationModalOpen = signal<boolean>(false);

  ngOnInit(): void {
    this.route.data.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((data) => {
      const nextMode: FinancesSectionMode = data['mode'] === 'settlements' ? 'settlements' : 'analytics';
      this.mode.set(nextMode);
    });
  }

  goToSettlements(): void {
    this.router.navigate(['/settlements']);
  }

  onDestinationModalClosed(): void {
    this.isDestinationModalOpen.set(false);
    this.billingService.loadSummarySilently();
  }
}
