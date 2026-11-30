import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matLocalShippingOutline,
  matSellOutline,
  matCancelOutline,
  matViewWeekOutline,
  matInfoOutline,
  matPercentOutline,
  matTrendingDownOutline,
} from '@ng-icons/material-symbols/outline';
import { AnalyticsService } from '../../../../core/services/analytics.service';

@Component({
  selector: 'app-commercial-breakdown',
  standalone: true,
  imports: [CommonModule, NgIcon],
  providers: [
    provideIcons({
      matLocalShippingOutline,
      matSellOutline,
      matCancelOutline,
      matViewWeekOutline,
      matInfoOutline,
      matPercentOutline,
      matTrendingDownOutline,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
      <!-- 1. Desglose Comercial & Operativo -->
      <div class="p-5 rounded-2xl bg-card border border-border shadow-2xs flex flex-col gap-4">
        <div>
          <h3 class="text-base font-bold text-foreground">Desglose Comercial & Operativo</h3>
          <p class="text-xs text-muted-foreground mt-0.5">
            Descuentos por cupones, comisiones, reembolsos y logística del período
          </p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="p-3.5 rounded-xl bg-muted/40 border border-border/60 flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
              <ng-icon name="matSellOutline" class="text-base" />
            </div>
            <div>
              <span class="text-[11px] font-semibold text-muted-foreground uppercase">Descuentos Cupones</span>
              <div class="text-sm font-bold text-foreground font-mono tabular-nums">
                S/ {{ (summary()?.commercial?.totalDiscounts || 0).toFixed(2) }}
              </div>
            </div>
          </div>

          <div class="p-3.5 rounded-xl bg-muted/40 border border-border/60 flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 flex items-center justify-center shrink-0">
              <ng-icon name="matPercentOutline" class="text-base" />
            </div>
            <div>
              <span class="text-[11px] font-semibold text-muted-foreground uppercase">Comisiones ({{ (summary()?.commissions?.effectiveCommissionRate || 0).toFixed(2) }}%)</span>
              <div class="text-sm font-bold text-foreground font-mono tabular-nums">
                S/ {{ (summary()?.commissions?.totalCommissions || 0).toFixed(2) }}
              </div>
            </div>
          </div>

          <div class="p-3.5 rounded-xl bg-muted/40 border border-border/60 flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center shrink-0">
              <ng-icon name="matTrendingDownOutline" class="text-base" />
            </div>
            <div>
              <span class="text-[11px] font-semibold text-muted-foreground uppercase">Reembolsos</span>
              <div class="text-sm font-bold text-foreground font-mono tabular-nums">
                S/ {{ (summary()?.financial?.settledRefundsAmount || 0).toFixed(2) }}
              </div>
              <div class="text-[10px] text-muted-foreground font-mono tabular-nums">
                {{ summary()?.financial?.settledRefundsCount || 0 }} devoluciones
              </div>
            </div>
          </div>

          <div class="p-3.5 rounded-xl bg-muted/40 border border-border/60 flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center shrink-0">
              <ng-icon name="matCancelOutline" class="text-base" />
            </div>
            <div>
              <span class="text-[11px] font-semibold text-muted-foreground uppercase">Cancelaciones</span>
              <div class="text-sm font-bold text-foreground font-mono tabular-nums">
                {{ summary()?.commercial?.cancelledOrdersCount || 0 }} pedidos
              </div>
              <div class="text-[10px] text-muted-foreground font-mono tabular-nums">
                S/ {{ (summary()?.commercial?.cancelledOrdersVolume || 0).toFixed(2) }}
              </div>
            </div>
          </div>

          <div class="p-3.5 rounded-xl bg-muted/40 border border-border/60 flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
              <ng-icon name="matLocalShippingOutline" class="text-base" />
            </div>
            <div>
              <span class="text-[11px] font-semibold text-muted-foreground uppercase">Envíos Cobrados</span>
              <div class="text-sm font-bold text-foreground font-mono tabular-nums">
                S/ {{ (summary()?.commercial?.totalDeliveryFees || 0).toFixed(2) }}
              </div>
            </div>
          </div>

          <div class="p-3.5 rounded-xl bg-muted/40 border border-border/60 flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
              <ng-icon name="matViewWeekOutline" class="text-base" />
            </div>
            <div>
              <span class="text-[11px] font-semibold text-muted-foreground uppercase">Cupos Asignados</span>
              <div class="text-sm font-bold text-foreground font-mono tabular-nums">
                {{ summary()?.capacityDemand?.committedReservationsCount || 0 }} reservas
              </div>
              <div class="text-[10px] text-muted-foreground font-mono tabular-nums">
                {{ summary()?.capacityDemand?.releasedReservationsCount || 0 }} liberadas
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 2. Conciliación & Transparencia Financiera -->
      <div class="p-5 rounded-2xl bg-card border border-border shadow-2xs flex flex-col gap-4">
        <div class="flex items-center gap-2.5">
          <div class="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
            <ng-icon name="matInfoOutline" class="text-lg" />
          </div>
          <div>
            <h3 class="text-base font-bold text-foreground">Conciliación & Transparencia</h3>
            <p class="text-xs text-muted-foreground mt-0.5">Balance bruto a neto y respaldo en pasarela</p>
          </div>
        </div>

        <!-- Mini Estado de Resultados (Bruto -> Comisiones -> Reembolsos -> Neto) -->
        <div class="rounded-xl border border-border/60 divide-y divide-border/50 text-xs bg-muted/20">
          <div class="flex items-center justify-between px-3.5 py-2.5">
            <span class="text-muted-foreground font-medium">Ventas brutas confirmadas</span>
            <span class="font-mono tabular-nums font-bold text-foreground">
              S/ {{ grossSales().toFixed(2) }}
            </span>
          </div>
          <div class="flex items-center justify-between px-3.5 py-2.5">
            <span class="text-muted-foreground font-medium">(-) Comisiones de plataforma</span>
            <span class="font-mono tabular-nums font-semibold text-rose-600">
              - S/ {{ totalCommissions().toFixed(2) }}
            </span>
          </div>
          <div class="flex items-center justify-between px-3.5 py-2.5">
            <span class="text-muted-foreground font-medium">(-) Reembolsos liquidados</span>
            <span class="font-mono tabular-nums font-semibold text-rose-600">
              - S/ {{ settledRefunds().toFixed(2) }}
            </span>
          </div>
          <div class="flex items-center justify-between px-3.5 py-2.5 bg-primary/5">
            <span class="font-bold text-foreground">(=) Ingreso neto estimado</span>
            <span class="font-mono tabular-nums font-black text-primary">
              S/ {{ netEstimated().toFixed(2) }}
            </span>
          </div>
        </div>

        <div class="p-3.5 rounded-xl bg-muted/40 border border-border/60 flex flex-col gap-2 mt-auto">
          <p class="text-xs text-foreground/85 leading-relaxed font-sans">
            {{
              summary()?.financial?.disclosure ||
                'Fondos capturados en pasarela de pagos. El saldo retirable se acredita cuando cada pedido pasa a Completado.'
            }}
          </p>
          <div class="text-[11px] text-muted-foreground flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50 font-mono tabular-nums">
            <span>
              <strong class="font-sans">Pagos vinculados:</strong>
              S/ {{ (summary()?.financial?.orderLinkedPaymentsAmount || 0).toFixed(2) }} ({{ summary()?.financial?.orderLinkedPaymentsCount || 0 }})
            </span>
            <span>{{ summary()?.period?.timeZone || 'America/Lima' }} (UTC-5)</span>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class CommercialBreakdown {
  private readonly analyticsService = inject(AnalyticsService);

  readonly summary = computed(() => this.analyticsService.summary());
  readonly grossSales = computed(() => this.summary()?.commercial?.historicalConfirmedGmv ?? 0);
  readonly totalCommissions = computed(() => this.summary()?.commissions?.totalCommissions ?? 0);
  readonly settledRefunds = computed(() => this.summary()?.financial?.settledRefundsAmount ?? 0);
  readonly netEstimated = computed(() => {
    const s = this.summary();
    if (!s) return 0;
    const netBeforeRefunds = s.commissions?.netMerchantRevenue ?? s.financial?.netFinancialInflow ?? 0;
    return s.commissions ? Math.max(0, netBeforeRefunds - this.settledRefunds()) : netBeforeRefunds;
  });
}
