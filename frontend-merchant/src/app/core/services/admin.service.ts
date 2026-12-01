import { HttpClient, HttpParams } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  Observable,
  of,
  tap,
  catchError,
  throwError,
  finalize,
  shareReplay,
  MonoTypeOperatorFunction,
  identity,
} from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AdminAnalyticsSummary,
  AdminAuditLog,
  AdminAuditLogPage,
  AdminDashboardMetrics,
  AdminInvitation,
  AdminPlatformSettings,
  AdminStoreDetail,
  AdminStoreSummary,
  AdminUserRole,
  AdminUserStatus,
  AdminUserSummary,
  InviteAdminRequest,
  OrderInvestigationResult,
  OrderReconciliationResult,
} from '../models/admin.models';
import { ToastService } from './toast.service';
import { InvalidationBusService } from './invalidation-bus.service';
import { TokenService } from './token-service';

@Injectable({
  providedIn: 'root',
})
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly toastService = inject(ToastService);
  private readonly invalidationBus = inject(InvalidationBusService);
  private readonly tokenService = inject(TokenService, { optional: true });
  private readonly destroyRef = inject(DestroyRef, { optional: true });

  private static readonly MAX_STORE_DETAIL_CACHE = 50;

  // Estados Reactivos Principales (Single Source of Truth)
  readonly users = signal<AdminUserSummary[]>([]);
  readonly stores = signal<AdminStoreSummary[]>([]);
  readonly isLoadingUsers = signal<boolean>(false);
  readonly isRefreshingUsers = signal<boolean>(false);
  readonly isLoadingStores = signal<boolean>(false);
  readonly isRefreshingStores = signal<boolean>(false);
  private readonly isUsersLoaded = signal<boolean>(false);
  private readonly isStoresLoaded = signal<boolean>(false);
  readonly initialLoadingUsers = computed(
    () => this.isLoadingUsers() && !this.isUsersLoaded() && this.users().length === 0,
  );
  readonly initialLoadingStores = computed(
    () => this.isLoadingStores() && !this.isStoresLoaded() && this.stores().length === 0,
  );
  private lastUsersSync = 0;
  private lastStoresSync = 0;
  private readonly STALE_THRESHOLD_MS = 60_000; // 60 segundos para SWR

  // Analíticas Globales de Plataforma
  readonly analyticsSummary = signal<AdminAnalyticsSummary | null>(null);
  readonly isLoadingAnalytics = signal<boolean>(false);
  readonly isRefreshingAnalytics = signal<boolean>(false);
  readonly initialLoadingAnalytics = computed(
    () => this.isLoadingAnalytics() && this.analyticsSummary() === null,
  );
  readonly isExportingPdf = signal<boolean>(false);

  // Auditoría
  readonly auditLogs = signal<AdminAuditLog[]>([]);
  readonly totalAuditLogs = signal<number>(0);
  readonly isLoadingAuditLogs = signal<boolean>(false);
  readonly isRefreshingAuditLogs = signal<boolean>(false);
  readonly isAuditLogsLoaded = signal<boolean>(false);
  readonly initialLoadingAuditLogs = computed(
    () => this.isLoadingAuditLogs() && !this.isAuditLogsLoaded() && this.auditLogs().length === 0,
  );

  // Invitaciones de Administradores
  readonly invitations = signal<AdminInvitation[]>([]);
  readonly isLoadingInvitations = signal<boolean>(false);

  // Bloqueos por ítem
  readonly mutatingUserIds = signal<Set<string>>(new Set());
  readonly mutatingStoreIds = signal<Set<string>>(new Set());
  readonly mutatingInvitationIds = signal<Set<string>>(new Set());

  // Parámetros Globales de la Plataforma
  readonly settings = signal<AdminPlatformSettings>({
    allowMerchantRegistration: true,
    requireStoreApproval: false,
    maintenanceMode: false,
    maintenanceNotice: 'La plataforma se encuentra en mantenimiento programado. Volveremos pronto.',
    marketplaceCommissionRate: 5.0,
    customerServiceFeeRate: 0.0,
    customerServiceFeeCap: null,
  });
  readonly isLoadingSettings = signal<boolean>(false);
  readonly isSavingSettings = signal<boolean>(false);
  private isSettingsLoaded = signal<boolean>(false);
  private lastSettingsSync = 0;

  // Filtros de Usuarios
  readonly userSearchQuery = signal<string>('');
  readonly userRoleFilter = signal<string>('ALL');
  readonly userStatusFilter = signal<string>('ALL');

  // Filtros de Tiendas
  readonly storeSearchQuery = signal<string>('');
  readonly storeStatusFilter = signal<string>('ALL');
  readonly storeModalityFilter = signal<string>('ALL');

  // Filtros de Comerciantes
  readonly merchantSearchQuery = signal<string>('');
  readonly merchantStatusFilter = signal<string>('ALL');

  // Cache en memoria acotada para detalles completos de tiendas
  private readonly storeDetailCache = new Map<string, AdminStoreDetail>();

  // Secuencias y deduplicación in-flight
  private usersSeq = 0;
  private storesSeq = 0;
  private analyticsSeq = 0;
  private auditSeq = 0;
  private inFlightUsers$: Observable<AdminUserSummary[]> | null = null;
  private inFlightStores$: Observable<AdminStoreSummary[]> | null = null;
  private lastAnalyticsParams: { from?: string; to?: string } = {};
  private lastAuditQuery: { action?: string; status?: string; page?: number; size?: number } = {
    page: 0,
    size: 20,
  };

  constructor() {
    this.invalidationBus.sessionCleared$
      ?.pipe(this.withDestroy())
      .subscribe(() => this.clearCache());

    this.invalidationBus.userProfileMutated$
      ?.pipe(this.withDestroy())
      .subscribe((event) => {
        if (!event.userId || !event.fullName) return;
        this.users.update((list) =>
          list.map((u) => (u.id === event.userId ? { ...u, fullName: event.fullName! } : u)),
        );
        this.stores.update((list) =>
          list.map((s) =>
            s.merchant?.id === event.userId
              ? { ...s, merchant: { ...s.merchant, fullName: event.fullName! } }
              : s,
          ),
        );
      });

    // Sincronización reactiva en tiempo real mediante InvalidationBus (con guardia de rol Admin)
    this.invalidationBus.cacheInvalidated$
      .pipe(this.withDestroy())
      .subscribe((event) => {
        if (!this.canHandleAdminBusEvent()) return;

        if (event.module === 'ALL' || event.module === 'STORE' || event.module === 'ADMIN_STORES') {
          if (event.storeId && event.storeId !== 'GLOBAL' && event.storeId !== 'ALL') {
            this.storeDetailCache.delete(event.storeId);
          } else {
            this.storeDetailCache.clear();
          }
          if (event.origin !== 'ADMIN') {
            this.loadStores(true).subscribe({ error: () => {} });
          }
        }
        if (event.module === 'ALL' || event.module === 'ANALYTICS') {
          this.loadAnalyticsSummary(this.lastAnalyticsParams.from, this.lastAnalyticsParams.to).subscribe({
            error: () => {},
          });
        }
        if (event.module === 'AUDIT' && this.isAuditLogsLoaded()) {
          this.loadAuditLogs(this.lastAuditQuery, true).subscribe({ error: () => {} });
        }
      });

    this.invalidationBus.storeProfileMutated$
      .pipe(this.withDestroy())
      .subscribe((event) => {
        if (!this.canHandleAdminBusEvent()) return;
        if (event.storeId) {
          this.storeDetailCache.delete(event.storeId);
        }
        if (this.isStoresLoaded()) {
          this.loadStores(true).subscribe({ error: () => {} });
        }
      });
  }

  private withDestroy<T>(): MonoTypeOperatorFunction<T> {
    return this.destroyRef ? takeUntilDestroyed(this.destroyRef) : identity;
  }

  private canHandleAdminBusEvent(): boolean {
    const token = this.tokenService?.getToken?.();
    if (token && this.tokenService?.hasValidToken?.(token)) {
      const roles = this.tokenService.getRoles(token);
      return roles.includes('ADMIN') || roles.includes('PLATFORM_ADMIN');
    }
    return true;
  }

  private addId(sig: typeof this.mutatingUserIds, id: string): void {
    sig.update((s) => {
      const next = new Set(s);
      next.add(id);
      return next;
    });
  }

  private removeId(sig: typeof this.mutatingUserIds, id: string): void {
    sig.update((s) => {
      if (!s.has(id)) return s;
      const next = new Set(s);
      next.delete(id);
      return next;
    });
  }

  private syncMerchantInStores(user: AdminUserSummary): void {
    this.stores.update((list) =>
      list.map((s) =>
        s.merchant?.id === user.id
          ? { ...s, merchant: { ...s.merchant, status: user.status, fullName: user.fullName } }
          : s,
      ),
    );
  }

  private refreshAuditLogsIfLoaded(): void {
    if (this.isAuditLogsLoaded()) {
      this.loadAuditLogs(this.lastAuditQuery, true).subscribe({ error: () => {} });
    }
  }

  // Métricas Computadas del Dashboard Global
  readonly metrics = computed<AdminDashboardMetrics>(() => {
    const allUsers = this.users();
    const allStores = this.stores();

    return {
      totalUsers: allUsers.length,
      totalMerchants: allUsers.filter((u) => u.roles.includes('MERCHANT')).length,
      totalCustomers: allUsers.filter((u) => u.roles.includes('CUSTOMER')).length,
      totalAdmins: allUsers.filter((u) => u.roles.includes('ADMIN')).length,
      activeUsers: allUsers.filter((u) => u.status === 'ACTIVE').length,
      suspendedUsers: allUsers.filter((u) => u.status === 'SUSPENDED').length,
      totalStores: allStores.length,
      activeStores: allStores.filter((s) => s.status === 'ACTIVE').length,
      suspendedStores: allStores.filter((s) => s.status === 'SUSPENDED').length,
    };
  });

  // Usuarios Filtrados Reactivos
  readonly filteredUsers = computed(() => {
    const query = this.userSearchQuery().toLowerCase().trim();
    const role = this.userRoleFilter();
    const status = this.userStatusFilter();

    return this.users().filter((user) => {
      if (role !== 'ALL' && !user.roles.includes(role as AdminUserRole)) {
        return false;
      }
      if (status !== 'ALL' && user.status !== status) {
        return false;
      }
      if (query) {
        const matchName = user.fullName.toLowerCase().includes(query);
        const matchEmail = user.email.toLowerCase().includes(query);
        const matchPhone = user.phone?.includes(query);
        const matchStore = user.storeName?.toLowerCase().includes(query);
        if (!matchName && !matchEmail && !matchPhone && !matchStore) {
          return false;
        }
      }
      return true;
    });
  });

  // Comerciantes Filtrados Reactivos
  readonly merchants = computed(() => {
    return this.users().filter((u) => u.roles.includes('MERCHANT'));
  });

  readonly filteredMerchants = computed(() => {
    const query = this.merchantSearchQuery().toLowerCase().trim();
    const status = this.merchantStatusFilter();

    return this.merchants().filter((merchant) => {
      if (status !== 'ALL' && merchant.status !== status) {
        return false;
      }
      if (query) {
        const matchName = merchant.fullName.toLowerCase().includes(query);
        const matchEmail = merchant.email.toLowerCase().includes(query);
        const matchPhone = merchant.phone?.includes(query);
        const matchStore = merchant.storeName?.toLowerCase().includes(query);
        if (!matchName && !matchEmail && !matchPhone && !matchStore) {
          return false;
        }
      }
      return true;
    });
  });

  // Tiendas Filtradas Reactivas
  readonly filteredStores = computed(() => {
    const query = this.storeSearchQuery().toLowerCase().trim();
    const status = this.storeStatusFilter();
    const modality = this.storeModalityFilter();

    return this.stores().filter((store) => {
      if (status !== 'ALL' && store.status !== status) {
        return false;
      }
      if (modality === 'DELIVERY' && !store.deliveryEnabled) {
        return false;
      }
      if (modality === 'PICKUP' && !store.pickupEnabled) {
        return false;
      }
      if (query) {
        const matchName = store.name.toLowerCase().includes(query);
        const matchSlug = store.slug.toLowerCase().includes(query);
        const matchOwner = store.merchant?.fullName.toLowerCase().includes(query);
        const matchEmail = store.merchant?.email.toLowerCase().includes(query);
        if (!matchName && !matchSlug && !matchOwner && !matchEmail) {
          return false;
        }
      }
      return true;
    });
  });

  // 1. CARGA DE USUARIOS (Cache-First + SWR)
  loadUsers(forceRefresh = false): Observable<AdminUserSummary[]> {
    const now = Date.now();
    const isStale = now - this.lastUsersSync > this.STALE_THRESHOLD_MS;

    if (this.isUsersLoaded() && !forceRefresh) {
      if (isStale) {
        this.fetchUsersSilently();
      }
      return of(this.users());
    }

    if (!forceRefresh && this.inFlightUsers$) {
      return this.inFlightUsers$;
    }

    const seq = ++this.usersSeq;
    if (this.isUsersLoaded() && this.users().length > 0) {
      this.isRefreshingUsers.set(true);
    } else {
      this.isLoadingUsers.set(true);
    }

    const req$ = this.http.get<AdminUserSummary[]>(`${environment.apiUrl}/admin/users`).pipe(
      tap({
        next: (data) => {
          if (seq !== this.usersSeq) return;
          this.users.set(data);
          this.isUsersLoaded.set(true);
          this.lastUsersSync = Date.now();
          this.isLoadingUsers.set(false);
          this.isRefreshingUsers.set(false);
        },
        error: () => {
          if (seq === this.usersSeq) {
            this.isLoadingUsers.set(false);
            this.isRefreshingUsers.set(false);
          }
        },
      }),
      finalize(() => {
        if (this.inFlightUsers$ === req$) {
          this.inFlightUsers$ = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    if (!forceRefresh) {
      this.inFlightUsers$ = req$;
    }

    return req$;
  }

  private fetchUsersSilently(): void {
    const seq = ++this.usersSeq;
    this.isRefreshingUsers.set(true);
    this.http.get<AdminUserSummary[]>(`${environment.apiUrl}/admin/users`).subscribe({
      next: (data) => {
        if (seq === this.usersSeq) {
          this.users.set(data);
          this.lastUsersSync = Date.now();
        }
        this.isRefreshingUsers.set(false);
      },
      error: () => this.isRefreshingUsers.set(false),
    });
  }

  // 2. CARGA DE TIENDAS (Cache-First + SWR)
  loadStores(forceRefresh = false): Observable<AdminStoreSummary[]> {
    const now = Date.now();
    const isStale = now - this.lastStoresSync > this.STALE_THRESHOLD_MS;

    if (this.isStoresLoaded() && !forceRefresh) {
      if (isStale) {
        this.fetchStoresSilently();
      }
      return of(this.stores());
    }

    if (!forceRefresh && this.inFlightStores$) {
      return this.inFlightStores$;
    }

    const seq = ++this.storesSeq;
    if (this.isStoresLoaded() && this.stores().length > 0) {
      this.isRefreshingStores.set(true);
    } else {
      this.isLoadingStores.set(true);
    }

    const req$ = this.http.get<AdminStoreSummary[]>(`${environment.apiUrl}/admin/stores`).pipe(
      tap({
        next: (data) => {
          if (seq !== this.storesSeq) return;
          this.stores.set(data);
          this.isStoresLoaded.set(true);
          this.lastStoresSync = Date.now();
          this.isLoadingStores.set(false);
          this.isRefreshingStores.set(false);
        },
        error: () => {
          if (seq === this.storesSeq) {
            this.isLoadingStores.set(false);
            this.isRefreshingStores.set(false);
          }
        },
      }),
      finalize(() => {
        if (this.inFlightStores$ === req$) {
          this.inFlightStores$ = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    if (!forceRefresh) {
      this.inFlightStores$ = req$;
    }

    return req$;
  }

  searchStores(query: string, limit = 20): Observable<AdminStoreSummary[]> {
    let params = new HttpParams().set('limit', String(limit));
    const trimmed = query.trim();
    if (trimmed) {
      params = params.set('query', trimmed);
    }
    return this.http.get<AdminStoreSummary[]>(`${environment.apiUrl}/admin/stores`, { params });
  }

  private fetchStoresSilently(): void {
    const seq = ++this.storesSeq;
    this.isRefreshingStores.set(true);
    this.http.get<AdminStoreSummary[]>(`${environment.apiUrl}/admin/stores`).subscribe({
      next: (data) => {
        if (seq === this.storesSeq) {
          this.stores.set(data);
          this.lastStoresSync = Date.now();
        }
        this.isRefreshingStores.set(false);
      },
      error: () => this.isRefreshingStores.set(false),
    });
  }

  // 3. MUTACIONES CON OPTIMISTIC UI Y ROLLBACK ATÓMICO POR ID
  suspendUser(userId: string): Observable<AdminUserSummary> {
    const prevUser = this.users().find((u) => u.id === userId);
    this.addId(this.mutatingUserIds, userId);
    // Optimistic Update
    this.users.update((list) =>
      list.map((u) => (u.id === userId ? { ...u, status: 'SUSPENDED' as AdminUserStatus } : u)),
    );

    return this.http.patch<AdminUserSummary>(`${environment.apiUrl}/admin/users/${userId}/suspend`, {}).pipe(
      tap({
        next: (updatedUser) => {
          this.users.update((list) => list.map((u) => (u.id === userId ? updatedUser : u)));
          this.syncMerchantInStores(updatedUser);
          this.toastService.warning(`Usuario ${updatedUser.fullName} suspendido exitosamente.`);
          this.invalidationBus.dispatchCacheInvalidated({ storeId: 'GLOBAL', module: 'ADMIN_USERS', origin: 'ADMIN' });
          this.invalidationBus.dispatchCacheInvalidated({ storeId: 'GLOBAL', module: 'ADMIN_MERCHANTS', origin: 'ADMIN' });
          this.refreshAuditLogsIfLoaded();
        },
        error: (err) => {
          if (prevUser) {
            this.users.update((list) => list.map((u) => (u.id === userId ? prevUser : u)));
          }
          if (err.status === 409) {
            this.toastService.error('No puedes suspender tu propia cuenta de administrador.');
          } else {
            this.toastService.error('Error al suspender el usuario.');
          }
        },
      }),
      finalize(() => this.removeId(this.mutatingUserIds, userId)),
    );
  }

  activateUser(userId: string): Observable<AdminUserSummary> {
    const prevUser = this.users().find((u) => u.id === userId);
    this.addId(this.mutatingUserIds, userId);
    // Optimistic Update
    this.users.update((list) =>
      list.map((u) => (u.id === userId ? { ...u, status: 'ACTIVE' as AdminUserStatus } : u)),
    );

    return this.http.patch<AdminUserSummary>(`${environment.apiUrl}/admin/users/${userId}/activate`, {}).pipe(
      tap({
        next: (updatedUser) => {
          this.users.update((list) => list.map((u) => (u.id === userId ? updatedUser : u)));
          this.syncMerchantInStores(updatedUser);
          this.toastService.success(`Usuario ${updatedUser.fullName} reactivado.`);
          this.invalidationBus.dispatchCacheInvalidated({ storeId: 'GLOBAL', module: 'ADMIN_USERS', origin: 'ADMIN' });
          this.invalidationBus.dispatchCacheInvalidated({ storeId: 'GLOBAL', module: 'ADMIN_MERCHANTS', origin: 'ADMIN' });
          this.refreshAuditLogsIfLoaded();
        },
        error: () => {
          if (prevUser) {
            this.users.update((list) => list.map((u) => (u.id === userId ? prevUser : u)));
          }
          this.toastService.error('Error al reactivar el usuario.');
        },
      }),
      finalize(() => this.removeId(this.mutatingUserIds, userId)),
    );
  }

  updateUserRoles(userId: string, roles: AdminUserRole[]): Observable<AdminUserSummary> {
    const prevUser = this.users().find((u) => u.id === userId);
    this.addId(this.mutatingUserIds, userId);
    this.users.update((list) =>
      list.map((u) => (u.id === userId ? { ...u, roles } : u)),
    );

    return this.http
      .patch<AdminUserSummary>(`${environment.apiUrl}/admin/users/${userId}/roles`, { roles })
      .pipe(
        tap({
          next: (updatedUser) => {
            this.users.update((list) => list.map((u) => (u.id === userId ? updatedUser : u)));
            this.syncMerchantInStores(updatedUser);
            this.toastService.success(
              `Roles de ${updatedUser.fullName} actualizados correctamente.`,
              'Seguridad y Accesos',
            );
            this.invalidationBus.dispatchCacheInvalidated({ storeId: 'GLOBAL', module: 'ADMIN_USERS', origin: 'ADMIN' });
            this.invalidationBus.dispatchCacheInvalidated({ storeId: 'GLOBAL', module: 'ADMIN_MERCHANTS', origin: 'ADMIN' });
            this.refreshAuditLogsIfLoaded();
          },
          error: (err) => {
            if (prevUser) {
              this.users.update((list) => list.map((u) => (u.id === userId ? prevUser : u)));
            }
            if (err.status === 400 || err.status === 409) {
              this.toastService.error(
                err.error?.message || 'No puedes removerte tu propio rol de administrador.',
              );
            } else {
              this.toastService.error('Error al actualizar los roles del usuario.');
            }
          },
        }),
        finalize(() => this.removeId(this.mutatingUserIds, userId)),
      );
  }

  suspendStore(storeId: string): Observable<AdminStoreSummary> {
    const prevStore = this.stores().find((s) => s.id === storeId);
    this.addId(this.mutatingStoreIds, storeId);
    this.stores.update((list) =>
      list.map((s) => (s.id === storeId ? { ...s, status: 'SUSPENDED' } : s)),
    );

    return this.http.patch<AdminStoreSummary>(`${environment.apiUrl}/admin/stores/${storeId}/suspend`, {}).pipe(
      tap({
        next: (updatedStore) => {
          this.stores.update((list) => list.map((s) => (s.id === storeId ? updatedStore : s)));
          this.storeDetailCache.delete(storeId);
          this.toastService.warning(`Tienda ${updatedStore.name} suspendida.`);
          this.invalidationBus.dispatchCacheInvalidated({ storeId, module: 'ADMIN_STORES', origin: 'ADMIN' });
          this.invalidationBus.dispatchCacheInvalidated({ storeId, module: 'STORE', origin: 'ADMIN' });
          this.refreshAuditLogsIfLoaded();
        },
        error: () => {
          if (prevStore) {
            this.stores.update((list) => list.map((s) => (s.id === storeId ? prevStore : s)));
          }
          this.toastService.error('Error al suspender la tienda.');
        },
      }),
      finalize(() => this.removeId(this.mutatingStoreIds, storeId)),
    );
  }

  activateStore(storeId: string): Observable<AdminStoreSummary> {
    const prevStore = this.stores().find((s) => s.id === storeId);
    this.addId(this.mutatingStoreIds, storeId);
    this.stores.update((list) =>
      list.map((s) => (s.id === storeId ? { ...s, status: 'ACTIVE' } : s)),
    );

    return this.http.patch<AdminStoreSummary>(`${environment.apiUrl}/admin/stores/${storeId}/activate`, {}).pipe(
      tap({
        next: (updatedStore) => {
          this.stores.update((list) => list.map((s) => (s.id === storeId ? updatedStore : s)));
          this.storeDetailCache.delete(storeId);
          this.toastService.success(`Tienda ${updatedStore.name} reactivada.`);
          this.invalidationBus.dispatchCacheInvalidated({ storeId, module: 'ADMIN_STORES', origin: 'ADMIN' });
          this.invalidationBus.dispatchCacheInvalidated({ storeId, module: 'STORE', origin: 'ADMIN' });
          this.refreshAuditLogsIfLoaded();
        },
        error: () => {
          if (prevStore) {
            this.stores.update((list) => list.map((s) => (s.id === storeId ? prevStore : s)));
          }
          this.toastService.error('Error al reactivar la tienda.');
        },
      }),
      finalize(() => this.removeId(this.mutatingStoreIds, storeId)),
    );
  }

  // 4. DETALLE DE TIENDA Y PERFIL FISCAL (Lazy-loaded con Cache acotada)
  getStoreDetail(storeId: string, forceRefresh = false): Observable<AdminStoreDetail> {
    if (!forceRefresh && this.storeDetailCache.has(storeId)) {
      return of(this.storeDetailCache.get(storeId)!);
    }

    return this.http.get<AdminStoreDetail>(`${environment.apiUrl}/admin/stores/${storeId}`).pipe(
      tap((detail) => {
        if (!this.storeDetailCache.has(storeId) && this.storeDetailCache.size >= AdminService.MAX_STORE_DETAIL_CACHE) {
          const oldest = this.storeDetailCache.keys().next().value;
          if (oldest) this.storeDetailCache.delete(oldest);
        }
        this.storeDetailCache.set(storeId, detail);
      }),
    );
  }

  getStoreBySlug(slug: string): Observable<any> {
    return this.http.get<any>(`${environment.apiUrl}/stores/slug/${slug}`);
  }

  // 5. ANALÍTICAS CONSOLIDADAS Y EXPORTACIÓN PDF
  loadAnalyticsSummary(from?: string, to?: string, storeId?: string): Observable<AdminAnalyticsSummary> {
    const seq = !storeId ? ++this.analyticsSeq : this.analyticsSeq;
    if (!storeId) {
      this.lastAnalyticsParams = { from, to };
      if (this.analyticsSummary() !== null) {
        this.isRefreshingAnalytics.set(true);
      } else {
        this.isLoadingAnalytics.set(true);
      }
    }

    let params = new HttpParams();
    if (from) params = params.set('from', from);
    if (to) params = params.set('to', to);
    if (storeId) params = params.set('storeId', storeId);

    return this.http
      .get<AdminAnalyticsSummary>(`${environment.apiUrl}/admin/analytics/summary`, { params })
      .pipe(
        tap({
          next: (data) => {
            if (!storeId && seq === this.analyticsSeq) {
              this.analyticsSummary.set(data);
              this.isLoadingAnalytics.set(false);
              this.isRefreshingAnalytics.set(false);
            }
          },
          error: () => {
            if (!storeId && seq === this.analyticsSeq) {
              this.isLoadingAnalytics.set(false);
              this.isRefreshingAnalytics.set(false);
            }
          },
        }),
      );
  }

  downloadAnalyticsPdf(from?: string, to?: string, storeId?: string): Observable<Blob> {
    let params = new HttpParams();
    if (from) params = params.set('from', from);
    if (to) params = params.set('to', to);
    if (storeId) params = params.set('storeId', storeId);

    return this.http.get(`${environment.apiUrl}/admin/analytics/export/pdf`, {
      params,
      responseType: 'blob',
    });
  }

  exportAnalyticsPdf(from?: string, to?: string, storeId?: string): void {
    this.isExportingPdf.set(true);
    this.downloadAnalyticsPdf(from, to, storeId).subscribe({
      next: (blob) => {
        this.isExportingPdf.set(false);
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        const filename = `jaldishop-admin-analytics-${new Date().toISOString().slice(0, 10)}.pdf`;
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        this.toastService.success('Reporte ejecutivo descargado correctamente.', 'Exportación Completa');
      },
      error: () => {
        this.isExportingPdf.set(false);
        this.toastService.error('Error al generar el reporte en PDF de analíticas.', 'Error de Exportación');
      },
    });
  }

  // 6. PISTAS DE AUDITORÍA (AdminAuditLogController)
  loadAuditLogs(
    options?: {
      action?: string;
      status?: string;
      page?: number;
      size?: number;
    },
    silent = false,
  ): Observable<AdminAuditLogPage> {
    this.lastAuditQuery = options ? { ...options } : { page: 0, size: 20 };
    const seq = ++this.auditSeq;
    if (silent && this.isAuditLogsLoaded() && this.auditLogs().length > 0) {
      this.isRefreshingAuditLogs.set(true);
    } else {
      this.isLoadingAuditLogs.set(true);
    }

    let params = new HttpParams();
    if (options?.action) params = params.set('action', options.action);
    if (options?.status) params = params.set('status', options.status);
    params = params.set('page', (options?.page ?? 0).toString());
    params = params.set('size', (options?.size ?? 20).toString());

    return this.http
      .get<AdminAuditLogPage>(`${environment.apiUrl}/admin/audit-logs`, { params })
      .pipe(
        tap({
          next: (pageData) => {
            if (seq !== this.auditSeq) return;
            this.auditLogs.set(pageData.content || []);
            this.totalAuditLogs.set(pageData.totalElements || 0);
            this.isAuditLogsLoaded.set(true);
            this.isLoadingAuditLogs.set(false);
            this.isRefreshingAuditLogs.set(false);
          },
          error: (err) => {
            if (seq !== this.auditSeq) return;
            this.isLoadingAuditLogs.set(false);
            this.isRefreshingAuditLogs.set(false);
            if (!silent) {
              if (err.status === 403) {
                this.toastService.warning(
                  'Solo el administrador principal tiene permisos para consultar los registros de auditoría.',
                  'Acceso Restringido',
                );
              } else {
                this.toastService.error('Error al cargar pistas de auditoría.');
              }
            }
          },
        }),
      );
  }

  // 7. GOBIERNO DE ADMINISTRADORES E INVITACIONES (AdminAdministratorController)
  loadInvitations(status?: string, page = 0, size = 20): Observable<any> {
    this.isLoadingInvitations.set(true);
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    if (status) params = params.set('status', status);

    return this.http
      .get<{ content: AdminInvitation[] }>(`${environment.apiUrl}/admin/administrators/invitations`, { params })
      .pipe(
        tap({
          next: (res) => {
            this.invitations.set(res.content || []);
            this.isLoadingInvitations.set(false);
          },
          error: (err) => {
            this.isLoadingInvitations.set(false);
            if (err.status === 403) {
              this.toastService.warning(
                'Solo el administrador principal puede gestionar invitaciones de administradores.',
                'Acceso Restringido'
              );
            }
          },
        }),
      );
  }

  inviteAdmin(request: InviteAdminRequest): Observable<AdminInvitation> {
    return this.http
      .post<AdminInvitation>(`${environment.apiUrl}/admin/administrators/invitations`, request)
      .pipe(
        tap({
          next: (invitation) => {
            this.invitations.update((list) => [invitation, ...list]);
            this.toastService.success(
              `Invitación enviada a ${invitation.email}. Vigente por 48 horas.`,
              'Invitación Creada',
            );
            this.invalidationBus.dispatchCacheInvalidated({ storeId: 'GLOBAL', module: 'ADMIN_USERS', origin: 'ADMIN' });
            this.refreshAuditLogsIfLoaded();
          },
          error: (err) => {
            if (err.status === 409) {
              this.toastService.error(
                err.error?.message ||
                  'Ya existe un usuario con este correo. Utilice la opción Promover en su ficha.',
                'Usuario Ya Registrado',
              );
            } else if (err.status === 403) {
              this.toastService.error('Solo el administrador principal puede invitar administradores.');
            } else {
              this.toastService.error('Error al generar la invitación de administrador.');
            }
          },
        }),
      );
  }

  revokeAdminInvitation(invitationId: string): Observable<void> {
    const prevInv = this.invitations().find((i) => i.id === invitationId);
    this.addId(this.mutatingInvitationIds, invitationId);
    this.invitations.update((list) =>
      list.map((inv) => (inv.id === invitationId ? { ...inv, status: 'REVOKED' } : inv)),
    );

    return this.http
      .post<void>(`${environment.apiUrl}/admin/administrators/invitations/${invitationId}/revoke`, {})
      .pipe(
        tap({
          next: () => {
            this.toastService.warning('Invitación administrativa revocada.');
            this.invalidationBus.dispatchCacheInvalidated({ storeId: 'GLOBAL', module: 'ADMIN_USERS', origin: 'ADMIN' });
            this.refreshAuditLogsIfLoaded();
          },
          error: () => {
            if (prevInv) {
              this.invitations.update((list) =>
                list.map((inv) => (inv.id === invitationId ? prevInv : inv)),
              );
            }
            this.toastService.error('Error al revocar la invitación.');
          },
        }),
        finalize(() => this.removeId(this.mutatingInvitationIds, invitationId)),
      );
  }

  promoteUserToAdmin(userId: string): Observable<AdminUserSummary> {
    this.addId(this.mutatingUserIds, userId);
    return this.http
      .post<AdminUserSummary>(`${environment.apiUrl}/admin/administrators/${userId}/promote`, {})
      .pipe(
        tap({
          next: (promoted) => {
            this.users.update((list) => list.map((u) => (u.id === userId ? promoted : u)));
            this.syncMerchantInStores(promoted);
            this.toastService.success(
              `Usuario ${promoted.fullName} promovido a Administrador con éxito.`,
              'Gobierno de Accesos',
            );
            this.invalidationBus.dispatchCacheInvalidated({ storeId: 'GLOBAL', module: 'ADMIN_USERS', origin: 'ADMIN' });
            this.refreshAuditLogsIfLoaded();
          },
          error: (err) => {
            if (err.status === 409) {
              this.toastService.error(
                err.error?.message || 'No se permite la promoción de comerciantes con tiendas activas.',
                'Restricción de Privilegios',
              );
            } else if (err.status === 403) {
              this.toastService.error('Solo el administrador principal puede promover administradores.');
            } else {
              this.toastService.error('Error al promover usuario a administrador.');
            }
          },
        }),
        finalize(() => this.removeId(this.mutatingUserIds, userId)),
      );
  }

  revokeAdminRole(userId: string): Observable<AdminUserSummary> {
    this.addId(this.mutatingUserIds, userId);
    return this.http
      .post<AdminUserSummary>(`${environment.apiUrl}/admin/administrators/${userId}/revoke`, {})
      .pipe(
        tap({
          next: (revoked) => {
            this.users.update((list) => list.map((u) => (u.id === userId ? revoked : u)));
            this.syncMerchantInStores(revoked);
            this.toastService.warning(`Privilegios administrativos revocados a ${revoked.fullName}.`);
            this.invalidationBus.dispatchCacheInvalidated({ storeId: 'GLOBAL', module: 'ADMIN_USERS', origin: 'ADMIN' });
            this.refreshAuditLogsIfLoaded();
          },
          error: (err) => {
            if (err.status === 409) {
              this.toastService.error(err.error?.message || 'No puedes revocar tus propios privilegios.');
            } else if (err.status === 403) {
              this.toastService.error('Solo el administrador principal puede revocar privilegios administrativos.');
            } else {
              this.toastService.error('Error al revocar rol de administrador.');
            }
          },
        }),
        finalize(() => this.removeId(this.mutatingUserIds, userId)),
      );
  }

  // 8. CONCILIACIÓN E INVESTIGACIÓN DE PAGOS (AdminOrderInvestigationController)
  investigatePaymentAttempt(attemptId: string): Observable<OrderInvestigationResult> {
    return this.http
      .post<OrderInvestigationResult>(
        `${environment.apiUrl}/admin/payments/attempts/${attemptId}/investigate-order`,
        {},
      )
      .pipe(
        tap({
          next: () => {
            this.invalidationBus.dispatchCacheInvalidated({ storeId: 'GLOBAL', module: 'ADMIN_RECONCILIATION', origin: 'ADMIN' });
            this.refreshAuditLogsIfLoaded();
          },
          error: () => {
            this.toastService.error('Error al investigar el intento de pago.');
          },
        }),
      );
  }

  reconcilePaymentAttempt(attemptId: string): Observable<OrderReconciliationResult> {
    return this.http
      .post<OrderReconciliationResult>(
        `${environment.apiUrl}/admin/payments/attempts/${attemptId}/reconcile-order`,
        {},
      )
      .pipe(
        tap({
          next: (result) => {
            this.toastService.success(
              `Conciliación completada: ${result.detail || result.status}`,
              'Orden Conciliada',
            );
            // Notificar al bus reactivo para refrescar datos de órdenes/tiendas/analíticas
            this.invalidationBus.invalidateAll('ALL');
            this.invalidationBus.dispatchCacheInvalidated({
              storeId: 'GLOBAL',
              module: 'ADMIN_RECONCILIATION',
              origin: 'ADMIN',
            });
            this.refreshAuditLogsIfLoaded();
          },
          error: (err) => {
            this.toastService.error(
              err.error?.message || 'Error al ejecutar conciliación de orden.',
              'Fallo de Conciliación',
            );
          },
        }),
      );
  }

  getReconciliationCandidates(limit: number = 15): Observable<import('../models/admin.models').ReconciliationCandidateItem[]> {
    return this.http.get<import('../models/admin.models').ReconciliationCandidateItem[]>(
      `${environment.apiUrl}/admin/payments/attempts/candidates`,
      { params: { limit: limit.toString() } }
    );
  }

  // 9. FILTROS Y PARÁMETROS
  setUserSearchQuery(query: string): void {
    this.userSearchQuery.set(query);
  }

  setUserRoleFilter(role: string): void {
    this.userRoleFilter.set(role);
  }

  setUserStatusFilter(status: string): void {
    this.userStatusFilter.set(status);
  }

  setStoreSearchQuery(query: string): void {
    this.storeSearchQuery.set(query);
  }

  setStoreStatusFilter(status: string): void {
    this.storeStatusFilter.set(status);
  }

  setStoreModalityFilter(modality: string): void {
    this.storeModalityFilter.set(modality);
  }

  setMerchantSearchQuery(query: string): void {
    this.merchantSearchQuery.set(query);
  }

  setMerchantStatusFilter(status: string): void {
    this.merchantStatusFilter.set(status);
  }

  updateSettings(partial: Partial<AdminPlatformSettings>): void {
    this.settings.update((current) => ({ ...current, ...partial }));
  }

  loadSettings(force = false): Observable<AdminPlatformSettings | null> {
    const now = Date.now();
    const isStale = now - this.lastSettingsSync > this.STALE_THRESHOLD_MS;

    if (this.isSettingsLoaded() && !isStale && !force) {
      return of(this.settings());
    }

    if (!this.isSettingsLoaded()) {
      this.isLoadingSettings.set(true);
    }

    return this.http.get<AdminPlatformSettings>(`${environment.apiUrl}/admin/settings`).pipe(
      tap((data) => {
        this.settings.set(data);
        this.isLoadingSettings.set(false);
        this.isSettingsLoaded.set(true);
        this.lastSettingsSync = Date.now();
      }),
      catchError((err) => {
        this.isLoadingSettings.set(false);
        return of(this.settings());
      })
    );
  }

  saveSettings(): void {
    if (this.isSavingSettings()) {
      return;
    }
    const current = this.settings();
    const previous = { ...current };
    this.isSavingSettings.set(true);

    this.http.put<AdminPlatformSettings>(`${environment.apiUrl}/admin/settings`, current).pipe(
      tap((saved) => {
        this.settings.set(saved);
        this.isSavingSettings.set(false);
        this.lastSettingsSync = Date.now();
        this.toastService.success('Parámetros de la plataforma guardados exitosamente.', 'Configuración Actualizada');

        // Disparar sincronización reactiva a través del InvalidationBus
        this.invalidationBus.dispatchCacheInvalidated({ storeId: 'GLOBAL', module: 'SETTINGS', origin: 'ADMIN' });
        this.refreshAuditLogsIfLoaded();
      }),
      catchError((err) => {
        this.settings.set(previous);
        this.isSavingSettings.set(false);
        this.toastService.error(
          err?.error?.message || 'Error al guardar la configuración en la base de datos.',
          'Error al Guardar',
        );
        return of(null);
      }),
    ).subscribe();
  }

  getReconciliationHistory(limit = 10): Observable<
    Array<{
      attemptId: string;
      action: string;
      outcome: string;
      reason: string;
      reconciled: boolean;
      orderNumber?: string;
      actorEmail?: string;
      timestamp: string;
    }>
  > {
    return this.http.get<
      Array<{
        attemptId: string;
        action: string;
        outcome: string;
        reason: string;
        reconciled: boolean;
        orderNumber?: string;
        actorEmail?: string;
        timestamp: string;
      }>
    >(`${environment.apiUrl}/admin/payments/attempts/history`, {
      params: { limit: String(limit) },
    });
  }

  deleteStore(storeId: string): Observable<{ id: string; action: string; message: string }> {
    this.addId(this.mutatingStoreIds, storeId);
    return this.http
      .delete<{ id: string; action: string; message: string }>(
        `${environment.apiUrl}/admin/stores/${storeId}`,
      )
      .pipe(
        tap(() => {
          this.stores.update((list) => list.filter((s) => s.id !== storeId));
          this.storeDetailCache.delete(storeId);
          // Sincronizar usuarios/comerciantes vinculados a la tienda eliminada (rol MERCHANT y storeName)
          this.users.update((list) =>
            list.map((u) =>
              u.storeId === storeId
                ? {
                    ...u,
                    storeId: undefined,
                    storeName: undefined,
                    roles: u.roles.filter((r) => r !== 'MERCHANT'),
                  }
                : u,
            ),
          );
          if (this.isUsersLoaded()) {
            this.loadUsers(true).subscribe({ error: () => {} });
          }
          this.invalidationBus.dispatchCacheInvalidated({ storeId, module: 'STORE', origin: 'ADMIN' });
          this.invalidationBus.dispatchCacheInvalidated({ storeId, module: 'ADMIN_STORES', origin: 'ADMIN' });
          this.refreshAuditLogsIfLoaded();
        }),
        finalize(() => this.removeId(this.mutatingStoreIds, storeId)),
      );
  }

  deleteUser(userId: string): Observable<{ id: string; action: string; message: string }> {
    const deletedUser = this.users().find((u) => u.id === userId);
    this.addId(this.mutatingUserIds, userId);
    return this.http
      .delete<{ id: string; action: string; message: string }>(
        `${environment.apiUrl}/admin/users/${userId}`,
      )
      .pipe(
        tap(() => {
          this.users.update((list) => list.filter((u) => u.id !== userId));
          if (deletedUser?.storeId) {
            this.stores.update((list) => list.filter((s) => s.id !== deletedUser.storeId));
            this.storeDetailCache.delete(deletedUser.storeId);
          }
          this.invalidationBus.dispatchCacheInvalidated({ storeId: 'GLOBAL', module: 'ADMIN_USERS', origin: 'ADMIN' });
          this.invalidationBus.dispatchCacheInvalidated({ storeId: 'GLOBAL', module: 'ADMIN_MERCHANTS', origin: 'ADMIN' });
          this.refreshAuditLogsIfLoaded();
        }),
        finalize(() => this.removeId(this.mutatingUserIds, userId)),
      );
  }

  clearCache(): void {
    this.usersSeq++;
    this.storesSeq++;
    this.analyticsSeq++;
    this.auditSeq++;
    this.inFlightUsers$ = null;
    this.inFlightStores$ = null;
    this.lastUsersSync = 0;
    this.lastStoresSync = 0;
    this.lastSettingsSync = 0;
    this.users.set([]);
    this.stores.set([]);
    this.analyticsSummary.set(null);
    this.auditLogs.set([]);
    this.totalAuditLogs.set(0);
    this.invitations.set([]);
    this.storeDetailCache.clear();
    this.isUsersLoaded.set(false);
    this.isStoresLoaded.set(false);
    this.isAuditLogsLoaded.set(false);
    this.isSettingsLoaded.set(false);
    this.isLoadingUsers.set(false);
    this.isRefreshingUsers.set(false);
    this.isLoadingStores.set(false);
    this.isRefreshingStores.set(false);
    this.isLoadingAnalytics.set(false);
    this.isRefreshingAnalytics.set(false);
    this.isLoadingAuditLogs.set(false);
    this.isRefreshingAuditLogs.set(false);
    this.mutatingUserIds.set(new Set());
    this.mutatingStoreIds.set(new Set());
    this.mutatingInvitationIds.set(new Set());
    this.userSearchQuery.set('');
    this.userRoleFilter.set('ALL');
    this.userStatusFilter.set('ALL');
    this.storeSearchQuery.set('');
    this.storeStatusFilter.set('ALL');
    this.storeModalityFilter.set('ALL');
    this.merchantSearchQuery.set('');
    this.merchantStatusFilter.set('ALL');
  }
}
