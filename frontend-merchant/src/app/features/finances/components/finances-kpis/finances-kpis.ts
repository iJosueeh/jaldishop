import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matAccountBalanceWalletOutline,
  matPaymentsOutline,
  matAnalyticsOutline,
  matReceiptLongOutline,
  matPercentOutline,
  matTrendingUpOutline,
} from '@ng-icons/material-symbols/outline';
import { AnalyticsService } from '../../../../core/services/analytics.service';

interface DeltaBadge {
  text: string;
  positive: boolean;
  neutral: boolean;
}

@Component({
  selector: 'app-finances-kpis',
  standalone: true,
  imports: [CommonModule, NgIcon],
  providers: [
    provideIcons({
      matAccountBalanceWalletOutline,
      matPaymentsOutline,
      matAnalyticsOutline,
      matReceiptLongOutline,
      matPercentOutline,
      matTrendingUpOutline,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <!-- 1. Ventas Brutas -->
      <div class="p-4 rounded-2xl bg-card border border-border shadow-2xs flex flex-col justify-between gap-3">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Ventas Brutas</span>
          <div class="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-700 flex items-center justify-center shrink-0">
            <ng-icon name="matPaymentsOutline" class="text-lg" />
          </div>
        </div>
        <div>
          <div class="text-2xl font-black tracking-tight text-foreground font-mono tabular-nums">
            {{ formatCurrency(grossSales()) }}
          </div>
          <div class="flex items-center justify-between gap-2 mt-1.5 text-xs text-muted-foreground">
            <span class="tabular-nums">Productos + envíos</span>
            @if (grossDelta(); as delta) {
              <span [class]="deltaClass(delta)" class="font-mono tabular-nums font-semibold text-[11px]">
                {{ delta.text }}
              </span>
            }
          </div>
        </div>
      </div>

      <!-- 2. Ingresos Netos -->
      <div
        class="p-4 rounded-2xl bg-card border border-border shadow-2xs flex flex-col justify-between gap-3"
        title="Monto neto tras comisiones de JaldiShop y reembolsos. No descuenta el costo de tus productos ni gastos operativos."
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Ingresos Netos</span>
          <div class="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-700 flex items-center justify-center shrink-0">
            <ng-icon name="matAccountBalanceWalletOutline" class="text-lg" />
          </div>
        </div>
        <div>
          <div class="text-2xl font-black tracking-tight text-foreground font-mono tabular-nums">
            {{ formatCurrency(netRevenue()) }}
          </div>
          <div class="flex items-center justify-between gap-2 mt-1.5 text-xs text-muted-foreground">
            <span>Post-comisión (antes de insumos)</span>
            @if (netDelta(); as delta) {
              <span [class]="deltaClass(delta)" class="font-mono tabular-nums font-semibold text-[11px]">
                {{ delta.text }}
              </span>
            }
          </div>
        </div>
      </div>

      <!-- 3. Ticket Promedio -->
      <div class="p-4 rounded-2xl bg-card border border-border shadow-2xs flex flex-col justify-between gap-3">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Ticket Promedio</span>
          <div class="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-700 flex items-center justify-center shrink-0">
            <ng-icon name="matAnalyticsOutline" class="text-lg" />
          </div>
        </div>
        <div>
          <div class="text-2xl font-black tracking-tight text-foreground font-mono tabular-nums">
            {{ formatCurrency(averageTicket()) }}
          </div>
          <div class="flex items-center justify-between gap-2 mt-1.5 text-xs text-muted-foreground">
            <span>Por pedido confirmado</span>
            @if (ticketDelta(); as delta) {
              <span [class]="deltaClass(delta)" class="font-mono tabular-nums font-semibold text-[11px]">
                {{ delta.text }}
              </span>
            }
          </div>
        </div>
      </div>

      <!-- 4. Total Pedidos / Tasa Completados vs Cancelados -->
      <div class="p-4 rounded-2xl bg-card border border-border shadow-2xs flex flex-col justify-between gap-3">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Pedidos & Cumplimiento</span>
          <div class="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <ng-icon name="matReceiptLongOutline" class="text-lg" />
          </div>
        </div>
        <div>
          <div class="text-2xl font-black tracking-tight text-foreground font-mono tabular-nums">
            {{ totalOrders() }}
            <span class="text-sm font-bold text-emerald-700 ml-1">({{ completionRate() }}%)</span>
          </div>
          <div class="flex items-center justify-between gap-2 mt-1.5 text-xs text-muted-foreground">
            <span class="font-mono tabular-nums">{{ completedOrders() }} comp. · {{ cancelledOrders() }} canc.</span>
            @if (ordersDelta(); as delta) {
              <span [class]="deltaClass(delta)" class="font-mono tabular-nums font-semibold text-[11px]">
                {{ delta.text }}
              </span>
            }
          </div>
        </div>
      </div>

      <!-- 5. Comisión Efectiva -->
      <div class="p-4 rounded-2xl bg-card border border-border shadow-2xs flex flex-col justify-between gap-3">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Comisión Efectiva</span>
          <div class="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-700 flex items-center justify-center shrink-0">
            <ng-icon name="matPercentOutline" class="text-lg" />
          </div>
        </div>
        <div>
          <div class="text-2xl font-black tracking-tight text-foreground font-mono tabular-nums">
            {{ effectiveCommissionRate().toFixed(2) }}%
          </div>
          <div class="flex items-center justify-between gap-2 mt-1.5 text-xs text-muted-foreground">
            <span class="font-mono tabular-nums">{{ formatCurrency(totalCommissions()) }} total</span>
            <span class="text-[11px] font-medium">Tarifa plataforma</span>
          </div>
        </div>
      </div>

      <!-- 6. Utilidad Bruta Estimada (Post-Comisión & COGS) -->
      <div
        class="p-4 rounded-2xl bg-card border border-border shadow-2xs flex flex-col justify-between gap-3"
        title="Calculado sobre ítems con costo registrado: Ventas cubiertas − Comisión proporcional JaldiShop − Costo de insumos (COGS)."
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Utilidad Est. (Post-COGS)</span>
          <div class="w-8 h-8 rounded-xl bg-teal-500/10 text-teal-700 flex items-center justify-center shrink-0">
            <ng-icon name="matTrendingUpOutline" class="text-lg" />
          </div>
        </div>
        @if (hasCostData()) {
          <div>
            <div class="flex items-baseline gap-2">
              <span class="text-2xl font-black tracking-tight text-foreground font-mono tabular-nums">
                {{ formatCurrency(estimatedProfit()) }}
              </span>
              @if (marginPct() !== null) {
                <span
                  class="text-xs font-bold font-mono tabular-nums px-1.5 py-0.5 rounded-md"
                  [class.bg-emerald-500/15]="marginPct()! >= 0"
                  [class.text-emerald-700]="marginPct()! >= 0"
                  [class.bg-rose-500/15]="marginPct()! < 0"
                  [class.text-rose-700]="marginPct()! < 0"
                >
                  {{ marginPct()!.toFixed(1) }}% margen
                </span>
              }
            </div>
            <div class="flex items-center justify-between gap-2 mt-1.5 text-xs text-muted-foreground">
              <span class="font-mono tabular-nums">COGS {{ formatCurrency(totalCogs()) }}</span>
              <span class="text-[11px] font-medium tabular-nums">Sobre {{ costCoveragePct().toFixed(0) }}% ventas</span>
            </div>
          </div>
        } @else {
          <div>
            <div class="text-lg font-bold tracking-tight text-muted-foreground">Sin costos</div>
            <div class="mt-1.5 text-xs text-muted-foreground">
              Registra costos en tu catálogo para estimar margen
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class FinancesKpis {
  private readonly analyticsService = inject(AnalyticsService);

  readonly summary = computed(() => this.analyticsService.summary());
  readonly prev = computed(() => this.summary()?.previousPeriod);

  readonly grossSales = computed(() => this.summary()?.commercial?.historicalConfirmedGmv ?? 0);
  readonly netRevenue = computed(() => {
    const s = this.summary();
    if (!s) return 0;
    const netBeforeRefunds = s.commissions?.netMerchantRevenue ?? s.financial?.netFinancialInflow ?? 0;
    return s.commissions ? Math.max(0, netBeforeRefunds - (s.financial?.settledRefundsAmount ?? 0)) : netBeforeRefunds;
  });
  readonly averageTicket = computed(() => this.summary()?.commercial?.averageTicket ?? 0);
  readonly totalOrders = computed(() => this.summary()?.commercial?.historicalConfirmedOrdersCount ?? 0);
  readonly completedOrders = computed(() => this.summary()?.commercial?.completedOrdersCount ?? 0);
  readonly cancelledOrders = computed(() => this.summary()?.commercial?.cancelledOrdersCount ?? 0);
  readonly completionRate = computed(() => {
    const total = this.totalOrders() + this.cancelledOrders();
    if (total === 0) return 0;
    return Math.round((this.completedOrders() / total) * 100);
  });
  readonly totalCommissions = computed(() => this.summary()?.commissions?.totalCommissions ?? 0);
  readonly effectiveCommissionRate = computed(() => this.summary()?.commissions?.effectiveCommissionRate ?? 0);
  readonly profitability = computed(() => this.summary()?.profitability);
  readonly hasCostData = computed(() => !!this.profitability()?.hasCostData);
  readonly estimatedProfit = computed(() => this.profitability()?.estimatedProfit ?? 0);
  readonly marginPct = computed(() => this.profitability()?.marginPct ?? null);
  readonly totalCogs = computed(() => this.profitability()?.totalCogs ?? 0);
  readonly costCoveragePct = computed(() => this.profitability()?.costCoveragePct ?? 0);

  readonly grossDelta = computed(() => this.computeDelta(this.grossSales(), this.prev()?.grossSales));
  readonly netDelta = computed(() => this.computeDelta(this.netRevenue(), this.prev()?.netRevenue));
  readonly ticketDelta = computed(() => this.computeDelta(this.averageTicket(), this.prev()?.averageTicket));
  readonly ordersDelta = computed(() => this.computeDelta(this.totalOrders(), this.prev()?.ordersCount));

  formatCurrency(amount?: number | null): string {
    if (amount === undefined || amount === null) return 'S/ 0.00';
    return `S/ ${Number(amount).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  deltaClass(delta: DeltaBadge): string {
    if (delta.neutral) return 'text-muted-foreground';
    return delta.positive ? 'text-emerald-700' : 'text-rose-600';
  }

  private computeDelta(current: number, previous?: number): DeltaBadge | null {
    if (previous === undefined || previous === null) return null;
    if (previous === 0) {
      if (current === 0) return { text: '0.0% vs ant.', positive: false, neutral: true };
      return { text: 'Sin base ant.', positive: false, neutral: true };
    }
    const pct = ((current - previous) / previous) * 100;
    const sign = pct > 0 ? '+' : '';
    return {
      text: `${sign}${pct.toFixed(1)}% vs ant.`,
      positive: pct >= 0,
      neutral: Math.abs(pct) < 0.05,
    };
  }
}
