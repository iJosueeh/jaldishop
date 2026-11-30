import { Component, computed, DestroyRef, effect, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AdminService } from '../../../core/services/admin.service';
import { AdminUserRole, AdminUserSummary } from '../../../core/models/admin.models';
import { AdminMerchantsHeader } from './components/admin-merchants-header/admin-merchants-header';
import { AdminMerchantsFilterBar } from './components/admin-merchants-filter-bar/admin-merchants-filter-bar';
import { AdminMerchantsGrid } from './components/admin-merchants-grid/admin-merchants-grid';
import { UserStatusModal } from '../users/components/user-status-modal/user-status-modal';
import { UserRoleModal } from '../users/components/user-role-modal/user-role-modal';
import { AdminUserDrawer } from '../users/components/admin-user-drawer/admin-user-drawer';
import { Pagination } from '../../../shared/components/pagination/pagination';

@Component({
  imports: [
    AdminMerchantsHeader,
    AdminMerchantsFilterBar,
    AdminMerchantsGrid,
    UserStatusModal,
    UserRoleModal,
    AdminUserDrawer,
    Pagination,
  ],
  selector: 'app-admin-merchants',
  styleUrl: './admin-merchants.css',
  templateUrl: './admin-merchants.html',
})
export class AdminMerchants implements OnInit {
  readonly adminService = inject(AdminService);
  private readonly destroyRef = inject(DestroyRef);

  readonly selectedMerchant = signal<AdminUserSummary | null>(null);
  readonly isModalOpen = signal<boolean>(false);

  private readonly drawerMerchantSnapshot = signal<AdminUserSummary | null>(null);
  readonly drawerMerchant = computed<AdminUserSummary | null>(() => {
    const snap = this.drawerMerchantSnapshot();
    if (!snap) return null;
    return this.adminService.users().find((u) => u.id === snap.id) ?? snap;
  });
  readonly isDrawerOpen = signal<boolean>(false);

  readonly isRoleModalOpen = signal<boolean>(false);
  readonly roleModalUser = signal<AdminUserSummary | null>(null);
  readonly targetRole = signal<AdminUserRole | null>(null);
  readonly roleAction = signal<'ADD' | 'REMOVE'>('ADD');

  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(9); // 3x3 grid layout
  readonly pageSizeOptions = [9, 18, 36];

  readonly totalMerchantsCount = computed(() => this.adminService.merchants().length);
  readonly activeMerchantsCount = computed(
    () => this.adminService.merchants().filter((m) => m.status === 'ACTIVE').length,
  );
  readonly suspendedMerchantsCount = computed(
    () => this.adminService.merchants().filter((m) => m.status === 'SUSPENDED').length,
  );
  readonly hasActiveFilters = computed(
    () =>
      this.adminService.merchantSearchQuery().trim().length > 0 ||
      this.adminService.merchantStatusFilter() !== 'ALL',
  );

  constructor() {
    effect(() => {
      const maxPage = Math.max(1, Math.ceil(this.adminService.filteredMerchants().length / this.pageSize()));
      if (this.currentPage() > maxPage) {
        this.currentPage.set(maxPage);
      }
    });
  }

  readonly paginatedMerchants = computed(() => {
    const list = this.adminService.filteredMerchants();
    const start = (this.currentPage() - 1) * this.pageSize();
    return list.slice(start, start + this.pageSize());
  });

  ngOnInit(): void {
    if (this.adminService.users().length === 0) {
      this.adminService.loadUsers().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
    }
  }

  onRefresh(): void {
    this.adminService.loadUsers(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
  }

  onPageChange(page: number): void {
    this.currentPage.set(page);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      const reduceMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  }

  onPageSizeChange(size: number): void {
    this.pageSize.set(size);
    this.currentPage.set(1);
  }

  onClearFilters(): void {
    this.currentPage.set(1);
    this.adminService.setMerchantSearchQuery('');
    this.adminService.setMerchantStatusFilter('ALL');
  }

  onSearchChange(query: string): void {
    this.currentPage.set(1);
    this.adminService.setMerchantSearchQuery(query);
  }

  onStatusChange(status: string): void {
    this.currentPage.set(1);
    this.adminService.setMerchantStatusFilter(status);
  }

  onOpenStatusModal(merchant: AdminUserSummary): void {
    this.selectedMerchant.set(merchant);
    this.isModalOpen.set(true);
  }

  onCloseModal(): void {
    this.isModalOpen.set(false);
    this.selectedMerchant.set(null);
  }

  onSelectMerchant(merchant: AdminUserSummary): void {
    this.drawerMerchantSnapshot.set(merchant);
    this.isDrawerOpen.set(true);
  }

  onCloseDrawer(): void {
    this.isDrawerOpen.set(false);
    this.drawerMerchantSnapshot.set(null);
  }

  onDrawerStatusChange(merchant: AdminUserSummary): void {
    this.onCloseDrawer();
    this.onOpenStatusModal(merchant);
  }

  onOpenRoleModal(event: {
    user: AdminUserSummary;
    targetRole: AdminUserRole;
    action: 'ADD' | 'REMOVE';
  }): void {
    this.roleModalUser.set(event.user);
    this.targetRole.set(event.targetRole);
    this.roleAction.set(event.action);
    this.isRoleModalOpen.set(true);
  }

  onCloseRoleModal(): void {
    this.isRoleModalOpen.set(false);
    this.roleModalUser.set(null);
    this.targetRole.set(null);
  }

  onConfirmRoleChange(event: {
    user: AdminUserSummary;
    targetRole: AdminUserRole;
    action: 'ADD' | 'REMOVE';
    newRoles: AdminUserRole[];
  }): void {
    if (this.adminService.mutatingUserIds?.()?.has(event.user.id)) return;
    this.adminService
      .updateUserRoles(event.user.id, event.newRoles)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.onCloseRoleModal();
          if (this.drawerMerchant()?.id === updated.id) {
            this.drawerMerchantSnapshot.set(updated);
          }
        },
        error: () => this.onCloseRoleModal(),
      });
  }

  onConfirmStatusChange(merchant: AdminUserSummary): void {
    if (this.adminService.mutatingUserIds?.()?.has(merchant.id)) return;
    const req$ =
      merchant.status === 'ACTIVE'
        ? this.adminService.suspendUser(merchant.id)
        : this.adminService.activateUser(merchant.id);

    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.onCloseModal(),
      error: () => this.onCloseModal(),
    });
  }
}
