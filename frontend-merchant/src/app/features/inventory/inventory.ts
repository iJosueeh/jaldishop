import { Component, DestroyRef, effect, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import {
  InventoryFilterStatus,
  InventoryService,
} from '../../core/services/inventory.service';
import { SettingsService } from '../../core/services/settings.service';
import { ToastService } from '../../core/services/toast.service';
import { InventoryResponse } from '../../core/models/inventory.models';
import { InventoryHeader } from './components/inventory-header/inventory-header';
import { InventoryFilterBar } from './components/inventory-filter-bar/inventory-filter-bar';
import { InventoryTable } from './components/inventory-table/inventory-table';
import { Pagination } from '../../shared/components/pagination/pagination';
import { InventoryStockDrawer } from './components/inventory-stock-drawer/inventory-stock-drawer';

@Component({
  selector: 'app-inventory',
  standalone: true,
  imports: [
    CommonModule,
    InventoryHeader,
    InventoryFilterBar,
    InventoryTable,
    Pagination,
    InventoryStockDrawer,
  ],
  templateUrl: './inventory.html',
  styleUrl: './inventory.css',
})
export class Inventory implements OnInit, OnDestroy {
  readonly inventoryService = inject(InventoryService);
  readonly settingsService = inject(SettingsService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(10);

  private readonly selectedStockSnapshot = signal<InventoryResponse | null>(null);
  readonly selectedVariantForStock = computed<InventoryResponse | null>(() => {
    const snap = this.selectedStockSnapshot();
    if (!snap) return null;
    return this.inventoryService.inventory().find((i) => i.variantId === snap.variantId) ?? snap;
  });
  readonly isStockDrawerOpen = signal<boolean>(false);

  constructor() {
    effect(() => {
      const total = this.inventoryService.filteredInventory().length;
      const maxPage = Math.max(1, Math.ceil(total / this.pageSize()));
      if (this.currentPage() > maxPage) {
        this.currentPage.set(maxPage);
      }
    });
  }

  readonly pagedInventory = computed(() => {
    const items = this.inventoryService.filteredInventory();
    const page = this.currentPage();
    const size = this.pageSize();
    const start = (page - 1) * size;
    return items.slice(start, start + size);
  });

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap.get('q');
    if (query) {
      this.inventoryService.setSearchQuery(query);
    }
    this.inventoryService.setViewActive(true);
    this.settingsService.loadSettings();
    this.inventoryService
      .getStoreInventory()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: () => {
          this.toast.error('No se pudo cargar el inventario de la tienda.');
        },
      });
  }

  ngOnDestroy(): void {
    this.inventoryService.setViewActive(false);
  }

  onRefresh(): void {
    this.inventoryService
      .getStoreInventory(true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toast.success('Inventario sincronizado.');
        },
        error: () => {
          this.toast.error('Error al sincronizar el inventario.');
        },
      });
  }

  onSearchChange(term: string): void {
    this.inventoryService.setSearchQuery(term);
    this.currentPage.set(1);
  }

  onFilterChange(status: InventoryFilterStatus): void {
    this.inventoryService.setStatusFilter(status);
    this.currentPage.set(1);
  }

  onClearFilters(): void {
    this.inventoryService.clearFilters();
    this.currentPage.set(1);
  }

  onPageChange(page: number): void {
    this.currentPage.set(page);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      try {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch {
        // Ignorar en entornos de test sin implementación completa de scrollTo
      }
    }
  }

  openStockDrawer(item: InventoryResponse): void {
    this.selectedStockSnapshot.set(item);
    this.isStockDrawerOpen.set(true);
  }

  closeStockDrawer(): void {
    this.isStockDrawerOpen.set(false);
    this.selectedStockSnapshot.set(null);
  }

  onStockSaved(item: InventoryResponse): void {
    this.toast.success(
      `Stock físico actualizado a ${item.physicalQuantity ?? 0} unidades.`,
    );
  }
}
