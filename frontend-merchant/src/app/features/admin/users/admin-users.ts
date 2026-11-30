import { Component, computed, DestroyRef, effect, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AdminService } from '../../../core/services/admin.service';
import { AdminUserRole, AdminUserSummary } from '../../../core/models/admin.models';
import { AdminUsersHeader } from './components/admin-users-header/admin-users-header';
import { AdminUsersFilterBar } from './components/admin-users-filter-bar/admin-users-filter-bar';
import { AdminUsersTable } from './components/admin-users-table/admin-users-table';
import { AdminUserDrawer } from './components/admin-user-drawer/admin-user-drawer';
import { UserStatusModal } from './components/user-status-modal/user-status-modal';
import { UserRoleModal } from './components/user-role-modal/user-role-modal';
import { InviteAdminModal } from './components/invite-admin-modal/invite-admin-modal';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { ToastService } from '../../../core/services/toast.service';
import { extractApiErrorMessage } from '../../../core/utils/error.utils';

@Component({
  imports: [
    AdminUsersHeader,
    AdminUsersFilterBar,
    AdminUsersTable,
    AdminUserDrawer,
    UserStatusModal,
    UserRoleModal,
    InviteAdminModal,
    Pagination,
  ],
  selector: 'app-admin-users',
  styleUrl: './admin-users.css',
  templateUrl: './admin-users.html',
})
export class AdminUsers implements OnInit {
  readonly adminService = inject(AdminService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly selectedUserSnapshot = signal<AdminUserSummary | null>(null);
  readonly selectedUser = computed<AdminUserSummary | null>(() => {
    const snap = this.selectedUserSnapshot();
    if (!snap) return null;
    return this.adminService.users().find((u) => u.id === snap.id) ?? snap;
  });
  readonly isModalOpen = signal<boolean>(false);
  readonly isDrawerOpen = signal<boolean>(false);
  readonly isInviteModalOpen = signal<boolean>(false);

  // Modal de Seguridad de Cambio de Rol
  readonly isRoleModalOpen = signal<boolean>(false);
  private readonly roleModalUserSnapshot = signal<AdminUserSummary | null>(null);
  readonly roleModalUser = computed<AdminUserSummary | null>(() => {
    const snap = this.roleModalUserSnapshot();
    if (!snap) return null;
    return this.adminService.users().find((u) => u.id === snap.id) ?? snap;
  });
  readonly targetRole = signal<AdminUserRole | null>(null);
  readonly roleAction = signal<'ADD' | 'REMOVE'>('ADD');

  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(10);

  constructor() {
    effect(() => {
      const maxPage = Math.max(1, Math.ceil(this.adminService.filteredUsers().length / this.pageSize()));
      if (this.currentPage() > maxPage) {
        this.currentPage.set(maxPage);
      }
    });
  }

  readonly paginatedUsers = computed(() => {
    const list = this.adminService.filteredUsers();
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

  onOpenInviteModal(): void {
    this.isInviteModalOpen.set(true);
  }

  onCloseInviteModal(): void {
    this.isInviteModalOpen.set(false);
  }

  onPageChange(page: number): void {
    this.currentPage.set(page);
  }

  onSearchChange(query: string): void {
    this.currentPage.set(1);
    this.adminService.setUserSearchQuery(query);
  }

  onRoleChange(role: string): void {
    this.currentPage.set(1);
    this.adminService.setUserRoleFilter(role);
  }

  onStatusChange(status: string): void {
    this.currentPage.set(1);
    this.adminService.setUserStatusFilter(status);
  }

  onOpenStatusModal(user: AdminUserSummary): void {
    this.selectedUserSnapshot.set(user);
    this.isModalOpen.set(true);
  }

  onCloseModal(): void {
    this.isModalOpen.set(false);
    this.selectedUserSnapshot.set(null);
  }

  onOpenUserDrawer(user: AdminUserSummary): void {
    this.selectedUserSnapshot.set(user);
    this.isDrawerOpen.set(true);
  }

  onCloseUserDrawer(): void {
    this.isDrawerOpen.set(false);
    this.selectedUserSnapshot.set(null);
  }

  onOpenRoleModal(event: {
    user: AdminUserSummary;
    targetRole: AdminUserRole;
    action: 'ADD' | 'REMOVE';
  }): void {
    this.roleModalUserSnapshot.set(event.user);
    this.targetRole.set(event.targetRole);
    this.roleAction.set(event.action);
    this.isRoleModalOpen.set(true);
  }

  onCloseRoleModal(): void {
    this.isRoleModalOpen.set(false);
    this.roleModalUserSnapshot.set(null);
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
        next: (updatedUser) => {
          this.onCloseRoleModal();
          if (this.selectedUser()?.id === updatedUser.id) {
            this.selectedUserSnapshot.set(updatedUser);
          }
        },
        error: (err) => {
          this.onCloseRoleModal();
          this.toastService.error(extractApiErrorMessage(err, 'No se pudo actualizar el rol del usuario.').summary);
        },
      });
  }

  onConfirmStatusChange(user: AdminUserSummary): void {
    if (this.adminService.mutatingUserIds?.()?.has(user.id)) return;
    const req$ =
      user.status === 'ACTIVE'
        ? this.adminService.suspendUser(user.id)
        : this.adminService.activateUser(user.id);

    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updatedUser) => {
        this.onCloseModal();
        if (this.selectedUser()?.id === updatedUser.id) {
          this.selectedUserSnapshot.set(updatedUser);
        }
      },
      error: (err) => {
        this.onCloseModal();
        this.toastService.error(extractApiErrorMessage(err, 'No se pudo actualizar el estado del usuario.').summary);
      },
    });
  }
}
