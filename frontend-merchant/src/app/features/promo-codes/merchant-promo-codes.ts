import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PromoCodesManager } from '../../shared/components/promo-codes-manager/promo-codes-manager';
import { StoreService } from '../../core/services/store.service';

@Component({
  selector: 'app-merchant-promo-codes',
  imports: [PromoCodesManager],
  template: `
    @if (storeId()) {
      <app-promo-codes-manager mode="MERCHANT" [storeId]="storeId()" />
    } @else if (storeService.isLoading()) {
      <div class="p-8 text-center text-sm text-on-surface-variant">
        Cargando tienda...
      </div>
    } @else {
      <div class="p-8 text-center text-sm text-on-surface-variant">
        No se encontró una tienda activa para gestionar cupones.
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MerchantPromoCodes implements OnInit {
  readonly storeService = inject(StoreService);
  private readonly destroyRef = inject(DestroyRef);
  readonly storeId = computed(() => this.storeService.currentStore()?.id ?? null);

  ngOnInit(): void {
    if (!this.storeService.currentStore()) {
      this.storeService
        .getMyStore()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ error: () => {} });
    }
  }
}
