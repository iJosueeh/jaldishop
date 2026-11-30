import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matCalendarMonthOutline,
  matPictureAsPdfOutline,
  matRefreshOutline,
  matSyncOutline,
} from '@ng-icons/material-symbols/outline';
import { AnalyticsService } from '../../../../core/services/analytics.service';
import { BillingService } from '../../../../core/services/billing.service';
import { ToastService } from '../../../../core/services/toast.service';

export type FinancesSectionMode = 'analytics' | 'settlements';

@Component({
  selector: 'app-finances-header',
  standalone: true,
  imports: [CommonModule, FormsModule, NgIcon],
  providers: [
    provideIcons({
      matCalendarMonthOutline,
      matPictureAsPdfOutline,
      matRefreshOutline,
      matSyncOutline,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="flex flex-col gap-4 pb-4 border-b border-border/60">
      <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <!-- Título & Estado de Sincronización -->
        <div class="min-w-0">
          <div class="flex items-center gap-2.5 flex-wrap">
            <h1 class="text-2xl font-bold tracking-tight text-foreground">
              {{ mode() === 'analytics' ? 'Análisis & Reportes' : 'Liquidaciones & Pagos' }}
            </h1>
            @if (isSyncing()) {
              <span
                class="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-primary/10 text-primary border border-primary/20"
                role="status"
              >
                <ng-icon name="matSyncOutline" class="text-xs animate-spin" />
                <span>Sincronizando</span>
              </span>
            }
          </div>
          <p class="text-sm text-muted-foreground mt-0.5">
            {{
              mode() === 'analytics'
                ? 'Ventas brutas, comisiones, ingresos netos y rendimiento de productos del comercio'
                : 'Saldo disponible para retiro, cuentas destino, lotes transferidos y comprobantes SUNAT'
            }}
          </p>
        </div>

        <!-- Barra de Filtros y Acciones -->
        @if (mode() === 'analytics') {
          <div class="flex flex-wrap items-center gap-2.5 shrink-0">
            <!-- Grupo 1: Selector de Período + Rango Actual -->
            <div class="flex flex-wrap items-center gap-2 p-1 rounded-xl bg-card border border-border shadow-2xs">
              <div class="flex items-center gap-0.5 p-0.5 rounded-lg bg-muted/70" role="group" aria-label="Filtro de período">
                <button
                  type="button"
                  (click)="selectPreset('7D')"
                  [attr.aria-pressed]="selectedPreset() === '7D'"
                  [class.bg-card]="selectedPreset() === '7D'"
                  [class.text-primary]="selectedPreset() === '7D'"
                  [class.shadow-2xs]="selectedPreset() === '7D'"
                  class="h-8 px-3 rounded-md text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer focus-ring"
                >
                  7 días
                </button>
                <button
                  type="button"
                  (click)="selectPreset('30D')"
                  [attr.aria-pressed]="selectedPreset() === '30D'"
                  [class.bg-card]="selectedPreset() === '30D'"
                  [class.text-primary]="selectedPreset() === '30D'"
                  [class.shadow-2xs]="selectedPreset() === '30D'"
                  class="h-8 px-3 rounded-md text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer focus-ring"
                >
                  30 días
                </button>
                <button
                  type="button"
                  (click)="selectPreset('90D')"
                  [attr.aria-pressed]="selectedPreset() === '90D'"
                  [class.bg-card]="selectedPreset() === '90D'"
                  [class.text-primary]="selectedPreset() === '90D'"
                  [class.shadow-2xs]="selectedPreset() === '90D'"
                  class="h-8 px-3 rounded-md text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer focus-ring"
                >
                  90 días
                </button>
                <button
                  type="button"
                  (click)="toggleCustomPicker()"
                  [attr.aria-pressed]="selectedPreset() === 'CUSTOM' || showCustomRange()"
                  [class.bg-card]="selectedPreset() === 'CUSTOM' || showCustomRange()"
                  [class.text-primary]="selectedPreset() === 'CUSTOM' || showCustomRange()"
                  [class.shadow-2xs]="selectedPreset() === 'CUSTOM' || showCustomRange()"
                  class="h-8 px-3 rounded-md text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer focus-ring"
                >
                  Personalizado
                </button>
              </div>

              <div class="hidden sm:flex items-center gap-1.5 px-2.5 h-8 text-xs text-muted-foreground font-mono tabular-nums border-l border-border/60">
                <ng-icon name="matCalendarMonthOutline" class="text-sm text-primary shrink-0" />
                <span>{{ formattedDateRange() }}</span>
              </div>
            </div>

            <!-- Grupo 2: Reporte y Recarga -->
            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="exportPdf()"
                [disabled]="isExportingPdf() || isLoading()"
                class="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-primary text-primary-foreground font-semibold text-xs shadow-2xs hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-50 focus-ring"
              >
                @if (isExportingPdf()) {
                  <span class="w-3.5 h-3.5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin"></span>
                  <span>Generando...</span>
                } @else {
                  <ng-icon name="matPictureAsPdfOutline" class="text-base" />
                  <span>Exportar PDF</span>
                }
              </button>

              <button
                type="button"
                (click)="refreshAnalytics()"
                [disabled]="isLoading()"
                title="Actualizar métricas"
                aria-label="Actualizar métricas"
                class="w-10 h-10 rounded-xl border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center focus-ring"
              >
                <ng-icon name="matRefreshOutline" class="text-base" [class.animate-spin]="isLoading()" />
              </button>
            </div>
          </div>
        } @else {
          <div class="flex items-center gap-2 shrink-0">
            <button
              type="button"
              (click)="refreshBilling()"
              [disabled]="isBillingBusy()"
              class="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-border bg-card text-foreground hover:bg-muted/50 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 focus-ring"
            >
              <ng-icon name="matRefreshOutline" class="text-base" [class.animate-spin]="isBillingBusy()" />
              <span>Actualizar saldos</span>
            </button>
          </div>
        }
      </div>

      @if (mode() === 'analytics' && showCustomRange()) {
        <form
          (ngSubmit)="applyCustomRange()"
          class="p-3.5 rounded-2xl bg-card border border-border shadow-2xs flex flex-wrap items-end gap-3"
        >
          <label class="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
            <span>Desde</span>
            <input
              type="date"
              name="customFrom"
              [(ngModel)]="customFrom"
              [max]="customTo()"
              required
              class="h-9 px-3 rounded-lg border border-input bg-background text-foreground text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
          <label class="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
            <span>Hasta</span>
            <input
              type="date"
              name="customTo"
              [(ngModel)]="customTo"
              [min]="customFrom()"
              required
              class="h-9 px-3 rounded-lg border border-input bg-background text-foreground text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
          <div class="flex items-center gap-2 ml-auto">
            <button
              type="button"
              (click)="showCustomRange.set(false)"
              class="h-9 px-3 rounded-lg border border-border text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              [disabled]="isLoading()"
              class="h-9 px-4 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer disabled:opacity-50"
            >
              Aplicar rango
            </button>
          </div>
        </form>
      }
    </header>
  `,
})
export class FinancesHeader {
  private readonly analyticsService = inject(AnalyticsService);
  private readonly billingService = inject(BillingService);
  private readonly toastService = inject(ToastService, { optional: true });

  readonly mode = input<FinancesSectionMode>('analytics');

  readonly showCustomRange = signal<boolean>(false);
  readonly customFrom = signal<string>(this.analyticsService.fromDate());
  readonly customTo = signal<string>(this.analyticsService.toDate());

  readonly selectedPreset = computed(() => this.analyticsService.selectedPreset());
  readonly fromDate = computed(() => this.analyticsService.fromDate());
  readonly toDate = computed(() => this.analyticsService.toDate());
  readonly isLoading = computed(() => this.analyticsService.isLoading());
  readonly isExportingPdf = computed(() => this.analyticsService.isExportingPdf());
  readonly isBillingBusy = computed(
    () =>
      this.billingService.isLoading() ||
      this.billingService.isBatchesLoading() ||
      this.billingService.isReceiptsLoading(),
  );
  readonly isSyncing = computed(() =>
    this.mode() === 'analytics'
      ? this.analyticsService.isRefreshing()
      : this.billingService.isRefreshing() ||
        this.billingService.isBatchesRefreshing() ||
        this.billingService.isReceiptsRefreshing(),
  );

  readonly formattedDateRange = computed(() => {
    const from = this.fromDate();
    const to = this.toDate();
    if (!from || !to) return '';
    try {
      const d1 = new Date(from + 'T00:00:00');
      const d2 = new Date(to + 'T00:00:00');
      const f1 = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short' }).format(d1);
      const f2 = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', year: 'numeric' }).format(d2);
      return `${f1} – ${f2}`;
    } catch {
      return `${from} al ${to}`;
    }
  });

  selectPreset(preset: '7D' | '30D' | '90D'): void {
    this.showCustomRange.set(false);
    this.analyticsService.setPreset(preset).subscribe({ error: () => {} });
  }

  toggleCustomPicker(): void {
    this.customFrom.set(this.fromDate());
    this.customTo.set(this.toDate());
    this.showCustomRange.update((v) => !v);
  }

  applyCustomRange(): void {
    const from = this.customFrom();
    const to = this.customTo();
    if (!from || !to) return;
    if (from > to) {
      this.toastService?.error('La fecha inicial no puede ser mayor a la final.');
      return;
    }
    const diffDays = Math.round(
      (new Date(to + 'T00:00:00Z').getTime() - new Date(from + 'T00:00:00Z').getTime()) / 86_400_000,
    );
    if (diffDays > 90) {
      this.toastService?.error('El rango máximo permitido es de 90 días.');
      return;
    }
    this.showCustomRange.set(false);
    this.analyticsService.setCustomRange(from, to).subscribe({ error: () => {} });
  }

  refreshAnalytics(): void {
    this.analyticsService.loadSummary().subscribe({ error: () => {} });
  }

  refreshBilling(): void {
    this.billingService.loadSummary().subscribe({ error: () => {} });
    this.billingService.loadBatches(true).subscribe({ error: () => {} });
    this.billingService.loadReceipts(true).subscribe({ error: () => {} });
  }

  exportPdf(): void {
    this.analyticsService.exportPdf().subscribe({ error: () => {} });
  }
}
