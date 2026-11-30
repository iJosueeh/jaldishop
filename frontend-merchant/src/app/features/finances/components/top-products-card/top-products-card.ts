import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { matInventory2Outline, matStarOutline } from '@ng-icons/material-symbols/outline';
import { AnalyticsService } from '../../../../core/services/analytics.service';
import { ProductSalesRank } from '../../../../core/models/analytics.models';
import {
  BarCategoryItem,
  HorizontalBarChartComponent,
} from '../../../../shared/components/charts/horizontal-bar-chart/horizontal-bar-chart';

@Component({
  selector: 'app-top-products-card',
  standalone: true,
  imports: [CommonModule, NgIcon, HorizontalBarChartComponent],
  providers: [
    provideIcons({
      matInventory2Outline,
      matStarOutline,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="p-5 sm:p-6 rounded-2xl bg-card border border-border shadow-2xs flex flex-col gap-4">
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <ng-icon name="matStarOutline" class="text-lg" />
          </div>
          <div>
            <h3 class="text-base font-bold text-foreground">Top Productos por Ingresos</h3>
            <p class="text-xs text-muted-foreground">Ranking por volumen de ingresos y unidades en el período seleccionado</p>
          </div>
        </div>
        <span class="text-xs font-mono tabular-nums font-medium text-muted-foreground">
          {{ topProducts().length }} {{ topProducts().length === 1 ? 'producto' : 'productos' }}
        </span>
      </div>

      @if (topProducts().length === 0) {
        <div class="flex flex-col items-center justify-center py-10 px-4 text-center">
          <div class="w-12 h-12 rounded-2xl bg-muted/60 text-muted-foreground flex items-center justify-center mb-2">
            <ng-icon name="matInventory2Outline" class="text-2xl" />
          </div>
          <p class="text-sm font-semibold text-foreground">Sin ventas registradas en este período</p>
          <p class="text-xs text-muted-foreground max-w-xs mt-0.5">
            Las ventas confirmadas aparecerán clasificadas aquí automáticamente.
          </p>
        </div>
      } @else {
        <div class="min-h-[260px] w-full">
          <app-horizontal-bar-chart
            [items]="chartItems()"
            metricName="Ingresos"
          />
        </div>
      }
    </div>
  `,
})
export class TopProductsCard {
  private readonly analyticsService = inject(AnalyticsService);

  readonly topProducts = computed<ProductSalesRank[]>(() => {
    return this.analyticsService.summary()?.topProducts || [];
  });

  readonly chartItems = computed<BarCategoryItem[]>(() =>
    this.topProducts()
      .slice(0, 10)
      .map((item) => {
        const baseName = item.variantName ? `${item.productName} (${item.variantName})` : item.productName;
        return {
          id: item.variantId,
          label: `${baseName} · ${item.unitsSold} unid.`,
          value: Number(item.totalRevenue ?? 0),
        };
      }),
  );
}
