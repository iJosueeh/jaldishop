import { Component, computed, DestroyRef, effect, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AdminService } from '../../../core/services/admin.service';
import { AdminStoreSummary } from '../../../core/models/admin.models';
import { AdminStoresHeader } from './components/admin-stores-header/admin-stores-header';
import { AdminStoresFilterBar } from './components/admin-stores-filter-bar/admin-stores-filter-bar';
import { AdminStoresTable } from './components/admin-stores-table/admin-stores-table';
import { StoreStatusModal } from './components/store-status-modal/store-status-modal';
import { AdminStoreDrawer } from './components/admin-store-drawer/admin-store-drawer';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { ToastService } from '../../../core/services/toast.service';
import { extractApiErrorMessage } from '../../../core/utils/error.utils';

@Component({
  imports: [
    AdminStoresHeader,
    AdminStoresFilterBar,
    AdminStoresTable,
    StoreStatusModal,
    AdminStoreDrawer,
    Pagination,
  ],
  selector: 'app-admin-stores',
  styleUrl: './admin-stores.css',
  templateUrl: './admin-stores.html',
})
export class AdminStores implements OnInit {
  readonly adminService = inject(AdminService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toastService = inject(ToastService);

  readonly selectedStore = signal<AdminStoreSummary | null>(null);
  readonly isModalOpen = signal<boolean>(false);

  private readonly drawerStoreSnapshot = signal<AdminStoreSummary | null>(null);
  readonly drawerStore = computed<AdminStoreSummary | null>(() => {
    const snap = this.drawerStoreSnapshot();
    if (!snap) return null;
    return this.adminService.stores().find((s) => s.id === snap.id) ?? snap;
  });
  readonly isDrawerOpen = signal<boolean>(false);

  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(10);

  constructor() {
    effect(() => {
      const maxPage = Math.max(1, Math.ceil(this.adminService.filteredStores().length / this.pageSize()));
      if (this.currentPage() > maxPage) {
        this.currentPage.set(maxPage);
      }
    });
  }

  readonly paginatedStores = computed(() => {
    const list = this.adminService.filteredStores();
    const start = (this.currentPage() - 1) * this.pageSize();
    return list.slice(start, start + this.pageSize());
  });

  ngOnInit(): void {
    if (this.adminService.stores().length === 0) {
      this.adminService.loadStores().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
    }
  }

  onRefresh(): void {
    this.adminService.loadStores(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
  }

  onPageChange(page: number): void {
    this.currentPage.set(page);
  }

  onSearchChange(query: string): void {
    this.currentPage.set(1);
    this.adminService.setStoreSearchQuery(query);
  }

  onStatusChange(status: string): void {
    this.currentPage.set(1);
    this.adminService.setStoreStatusFilter(status);
  }

  onModalityChange(modality: string): void {
    this.currentPage.set(1);
    this.adminService.setStoreModalityFilter(modality);
  }

  onOpenStatusModal(store: AdminStoreSummary): void {
    this.selectedStore.set(store);
    this.isModalOpen.set(true);
  }

  onCloseModal(): void {
    this.isModalOpen.set(false);
    this.selectedStore.set(null);
  }

  onSelectStore(store: AdminStoreSummary): void {
    this.drawerStoreSnapshot.set(store);
    this.isDrawerOpen.set(true);
  }

  onCloseDrawer(): void {
    this.isDrawerOpen.set(false);
    this.drawerStoreSnapshot.set(null);
  }

  onDrawerStatusChange(store: AdminStoreSummary): void {
    this.onCloseDrawer();
    this.onOpenStatusModal(store);
  }

  onConfirmStatusChange(store: AdminStoreSummary): void {
    if (this.adminService.mutatingStoreIds?.()?.has(store.id)) return;
    const req$ =
      store.status === 'ACTIVE'
        ? this.adminService.suspendStore(store.id)
        : this.adminService.activateStore(store.id);

    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.onCloseModal(),
      error: (err) => {
        this.onCloseModal();
        this.toastService.error(extractApiErrorMessage(err, 'No se pudo actualizar el estado de la tienda.').summary);
      },
    });
  }
}
