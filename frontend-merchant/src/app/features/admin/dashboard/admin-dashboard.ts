import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { AdminService } from '../../../core/services/admin.service';
import { AdminStoreSummary, AdminUserRole, AdminUserSummary } from '../../../core/models/admin.models';
import { AdminDashboardKpis } from './components/admin-dashboard-kpis/admin-dashboard-kpis';
import { AdminPlatformHealth } from './components/admin-platform-health/admin-platform-health';
import { AdminQuickUsers } from './components/admin-quick-users/admin-quick-users';
import { AdminQuickStores } from './components/admin-quick-stores/admin-quick-stores';
import { AdminUserDrawer } from '../users/components/admin-user-drawer/admin-user-drawer';
import { UserRoleModal } from '../users/components/user-role-modal/user-role-modal';
import { AdminStoreDrawer } from '../stores/components/admin-store-drawer/admin-store-drawer';
import { PaymentReconciliationModal } from './components/payment-reconciliation-modal/payment-reconciliation-modal';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matRefreshOutline,
  matPictureAsPdfOutline,
  matBoltOutline,
} from '@ng-icons/material-symbols/outline';

@Component({
  imports: [
    AdminDashboardKpis,
    AdminPlatformHealth,
    AdminQuickUsers,
    AdminQuickStores,
    AdminUserDrawer,
    UserRoleModal,
    AdminStoreDrawer,
    PaymentReconciliationModal,
    NgIcon,
  ],
  providers: [
    provideIcons({
      matRefreshOutline,
      matPictureAsPdfOutline,
      matBoltOutline,
    }),
  ],
  selector: 'app-admin-dashboard',
  styleUrl: './admin-dashboard.css',
  templateUrl: './admin-dashboard.html',
})
export class AdminDashboard implements OnInit {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly adminService = inject(AdminService);

  readonly drawerUser = signal<AdminUserSummary | null>(null);
  readonly isUserDrawerOpen = signal<boolean>(false);

  readonly isRoleModalOpen = signal<boolean>(false);
  readonly roleModalUser = signal<AdminUserSummary | null>(null);
  readonly targetRole = signal<AdminUserRole | null>(null);
  readonly roleAction = signal<'ADD' | 'REMOVE'>('ADD');

  readonly drawerStore = signal<AdminStoreSummary | null>(null);
  readonly isStoreDrawerOpen = signal<boolean>(false);

  readonly isReconciliationModalOpen = signal<boolean>(false);

  readonly recentUsers = computed(() => {
    return this.adminService.users().slice(0, 5);
  });

  readonly recentStores = computed(() => {
    return this.adminService.stores().slice(0, 5);
  });

  ngOnInit(): void {
    this.adminService.loadUsers().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
    this.adminService.loadStores().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
    this.adminService.loadAnalyticsSummary().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
  }

  refreshData(): void {
    this.adminService.loadUsers(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
    this.adminService.loadStores(true).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
    this.adminService.loadAnalyticsSummary().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
  }

  exportPdf(): void {
    this.adminService.exportAnalyticsPdf();
  }

  openReconciliationModal(): void {
    this.isReconciliationModalOpen.set(true);
  }

  closeReconciliationModal(): void {
    this.isReconciliationModalOpen.set(false);
  }

  onSelectUser(user: AdminUserSummary): void {
    this.drawerUser.set(user);
    this.isUserDrawerOpen.set(true);
  }

  onCloseUserDrawer(): void {
    this.isUserDrawerOpen.set(false);
    this.drawerUser.set(null);
  }

  onUserDrawerStatusChange(user: AdminUserSummary): void {
    if (this.adminService.mutatingUserIds?.()?.has(user.id)) return;
    const req$ =
      user.status === 'ACTIVE'
        ? this.adminService.suspendUser(user.id)
        : this.adminService.activateUser(user.id);

    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.onCloseUserDrawer(),
      error: () => {},
    });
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
          if (this.drawerUser()?.id === updated.id) {
            this.drawerUser.set(updated);
          }
        },
        error: () => this.onCloseRoleModal(),
      });
  }

  onSelectStore(store: AdminStoreSummary): void {
    this.drawerStore.set(store);
    this.isStoreDrawerOpen.set(true);
  }

  onCloseStoreDrawer(): void {
    this.isStoreDrawerOpen.set(false);
    this.drawerStore.set(null);
  }

  onStoreDrawerStatusChange(store: AdminStoreSummary): void {
    if (this.adminService.mutatingStoreIds?.()?.has(store.id)) return;
    const req$ =
      store.status === 'ACTIVE'
        ? this.adminService.suspendStore(store.id)
        : this.adminService.activateStore(store.id);

    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.onCloseStoreDrawer(),
      error: () => {},
    });
  }

  onFilterSuspendedStores(): void {
    this.adminService.setStoreStatusFilter('SUSPENDED');
    this.router.navigate(['/admin/stores']);
  }
}
