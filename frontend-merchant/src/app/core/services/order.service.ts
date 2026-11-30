import { computed, DestroyRef, inject, Injectable, OnDestroy, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpClient, HttpParams } from '@angular/common/http';
import {
  ChangeOrderStatusRequest,
  CreateMerchantOrderRequest,
  MerchantOrder,
  MerchantOrderDetailResponse,
  MerchantOrderPageResponse,
  MerchantOrderStatusCounts,
  OrderFilterTab,
  OrderStatus,
} from '../models/order.models';
import { DashboardPriorityOrder } from '../models/dashboard.models';
import { FiscalReceiptResponse } from '../models/billing.models';
import {
  mapDetailToDashboardPriorityOrder,
  mapDetailToMerchantOrder,
  mapSummaryToMerchantOrder,
} from '../adapters/order.adapter';
import { ToastService } from './toast.service';
import { SettingsService } from './settings.service';
import { StoreService } from './store.service';
import { StompService } from './stomp.service';
import { InvalidationBusService } from './invalidation-bus.service';
import { getMsUntilNextMidnightLima, getOperatingDateLima } from '../utils/date.utils';
import {
  catchError,
  finalize,
  identity,
  MonoTypeOperatorFunction,
  Observable,
  of,
  shareReplay,
  Subject,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class OrderService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly toastService = inject(ToastService);
  private readonly settingsService = inject(SettingsService);
  private readonly storeService = inject(StoreService);
  private readonly stompService = inject(StompService);
  private readonly invalidationBus = inject(InvalidationBusService, { optional: true });
  private readonly destroyRef = inject(DestroyRef, { optional: true });

  private readonly orderMutatedSubject = new Subject<{
    storeId: string;
    orderId: string;
    status: OrderStatus;
  }>();
  readonly orderMutated$ = this.orderMutatedSubject.asObservable();

  private realtimeCoalesceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingCoalescedStoreId: string | null = null;
  private lastRealtimeReloadTimestamp = 0;
  private static readonly COALESCE_WINDOW_MS = 600;
  private static readonly MAX_ORDERS_CACHE = 30;
  private static readonly MAX_DETAIL_CACHE = 50;
  private static readonly STOMP_ECHO_TTL_MS = 5000;

  private readonly recentLocalMutations = new Map<string, { status: OrderStatus; ts: number }>();
  private readonly recentLocalCreatedOrderIds = new Map<string, number>();

  private readonly baseUrl = `${environment.apiUrl}/merchants/stores`;

  constructor() {
    this.initRealtimeSubscriptions();
    this.scheduleMidnightCheck();
    this.destroyRef?.onDestroy(() => this.ngOnDestroy());
  }

  private withDestroy<T>(): MonoTypeOperatorFunction<T> {
    return this.destroyRef ? takeUntilDestroyed(this.destroyRef) : identity;
  }

  // Listado y Paginación
  readonly orders = signal<MerchantOrder[]>([]);
  readonly dashboardOrders = signal<MerchantOrder[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly isRefreshing = signal<boolean>(false);
  readonly isLoaded = signal<boolean>(false);
  readonly initialLoading = computed(
    () => this.isLoading() && !this.isLoaded() && this.orders().length === 0,
  );
  readonly error = signal<string | null>(null);

  readonly totalElements = signal<number>(0);
  readonly totalPages = signal<number>(0);
  readonly currentPage = signal<number>(0); // 0-based en backend
  readonly pageSize = signal<number>(10);

  // Filtros y Búsqueda
  readonly activeTab = signal<OrderFilterTab>('ALL');
  readonly searchQuery = signal<string>('');
  readonly appliedSearchQuery = signal<string>('');
  readonly channelFilter = signal<string>('ALL');
  private searchDebounceTimer: any = null;

  // Detalle y Drawer
  readonly selectedOrder = signal<MerchantOrder | null>(null);
  readonly selectedOrderDetail = signal<DashboardPriorityOrder | null>(null);
  readonly isDetailLoading = signal<boolean>(false);
  readonly isDetailRefreshing = signal<boolean>(false);
  readonly detailError = signal<string | null>(null);
  readonly isDrawerOpen = signal<boolean>(false);
  readonly isCreateModalOpen = signal<boolean>(false);

  // Caché en memoria para estrategia Cache-First
  private readonly ordersCache = new Map<
    string,
    { response: MerchantOrderPageResponse; orders: MerchantOrder[] }
  >();
  private readonly detailCache = new Map<
    string,
    { detail: DashboardPriorityOrder; outdated: boolean }
  >();
  private readonly receiptCache = new Map<string, FiscalReceiptResponse>();
  private cachedStoreId: string | null = null;
  private cachedDetailStoreId: string | null = null;
  private cachedReceiptStoreId: string | null = null;
  private cachedCountsStoreId: string | null = null;
  private cachedTodayCountsKey: string | null = null;

  // Control de Concurrencia, Mutaciones en Vuelo e Incertidumbre
  private activeListRequestId = 0;
  private isListHttpInFlight = false;
  private activeCountsRequestId = 0;
  private activeTodayCountsRequestId = 0;
  private activeDetailRequestId = 0;
  private activeDetailOrderId: string | null = null;
  readonly updatingOrderIds = signal<Set<string>>(new Set<string>());
  readonly pendingVerificationOrderIds = signal<Set<string>>(new Set<string>());

  // Estado de Contadores Históricos (sin fecha)
  readonly orderCounts = signal<MerchantOrderStatusCounts | null>(null);
  readonly isCountsLoading = signal<boolean>(false);
  readonly countsError = signal<string | null>(null);

  // Estado de Contadores Diarios Operativos (fecha operativa America/Lima)
  readonly todayOrderCounts = signal<MerchantOrderStatusCounts | null>(null);
  readonly todayOperatingDate = signal<string | null>(null);
  readonly isTodayCountsLoading = signal<boolean>(false);
  readonly todayCountsError = signal<string | null>(null);

  // Fecha operativa actual reactiva en Lima
  readonly currentOperatingDate = signal<string>(getOperatingDateLima());
  private midnightTimerId: any = null;

  // Control de solicitudes concurrentes en vuelo (deduplicación)
  private inFlightCounts$: Observable<MerchantOrderStatusCounts | null> | null = null;
  private inFlightCountsStoreId: string | null = null;
  private inFlightTodayCounts$: Observable<MerchantOrderStatusCounts | null> | null = null;
  private inFlightTodayCountsKey: string | null = null;

  // Indicador de obsolescencia de contadores de hoy (por error HTTP o cambio de fecha operativa)
  readonly isTodayOutdated = computed(() => {
    if (this.todayCountsError()) return true;
    const recordedDate = this.todayOperatingDate();
    if (!recordedDate) return false;
    return recordedDate !== this.currentOperatingDate();
  });

  // KPIs derivados exclusivamente de los contadores agregados reales del backend
  readonly totalOrdersCount = computed(() => this.orderCounts()?.all ?? 0);
  readonly confirmedCount = computed(() => this.orderCounts()?.confirmed ?? 0);
  readonly inPrepCount = computed(() => this.orderCounts()?.inPreparation ?? 0);
  readonly readyCount = computed(() => this.orderCounts()?.ready ?? 0);
  readonly completedCount = computed(() => this.orderCounts()?.completed ?? 0);

  readonly remainingDeliveriesCount = computed(() => {
    return this.inPrepCount() + this.readyCount();
  });

  // Pedidos activos del día operativo actual (para Badge de Sidebar: confirmed + inPreparation + ready)
  readonly activeOrdersTodayCount = computed(() => {
    const counts = this.todayOrderCounts();
    if (!counts) return 0;
    return counts.confirmed + counts.inPreparation + counts.ready;
  });

  // Formateadores reactivos para los contadores de las pestañas de Orders
  readonly tabCounts = computed(() => {
    const counts = this.orderCounts();
    const loading = this.isCountsLoading();
    const error = this.countsError();

    const format = (value?: number): number | string => {
      if (error && !counts) return '—';
      if (loading && !counts) return '...';
      return value !== undefined ? value : '—';
    };

    return {
      all: format(counts?.all),
      confirmed: format(counts?.confirmed),
      inPreparation: format(counts?.inPreparation),
      ready: format(counts?.ready),
      completed: format(counts?.completed),
      cancelled: format(counts?.cancelled),
    };
  });

  readonly urgentOrder = computed<MerchantOrder | null>(() => {
    return this.orders().find((o) => o.isUrgent && o.status !== 'COMPLETED') || null;
  });

  readonly averagePrepTimeMin = computed<number | null>(() => {
    return null;
  });

  // Lista Filtrada Reactiva: la respuesta paginada del backend es la fuente de verdad
  readonly filteredOrders = computed(() => {
    const tab = this.activeTab();
    if (tab === 'ALL') {
      return this.orders();
    }
    return this.orders().filter((order) => order.status === tab);
  });

  // Estados Vacíos
  readonly isEmptyOrders = computed(() => {
    return (
      !this.isLoading() &&
      this.isLoaded() &&
      this.totalElements() === 0 &&
      this.activeTab() === 'ALL' &&
      !this.appliedSearchQuery().trim()
    );
  });

  readonly isFilterEmpty = computed(() => {
    return (
      !this.isLoading() &&
      this.isLoaded() &&
      this.totalElements() === 0 &&
      this.activeTab() !== 'ALL' &&
      !this.appliedSearchQuery().trim()
    );
  });

  readonly isSearchEmpty = computed(() => {
    return (
      !this.isLoading() &&
      this.isLoaded() &&
      this.totalElements() === 0 &&
      this.appliedSearchQuery().trim().length > 0
    );
  });

  isUpdating(orderId: string): boolean {
    return this.updatingOrderIds().has(orderId);
  }

  private clearUpdating(orderId: string): void {
    this.updatingOrderIds.update((set) => {
      const next = new Set(set);
      next.delete(orderId);
      return next;
    });
  }

  isPendingVerification(orderId: string): boolean {
    return this.pendingVerificationOrderIds().has(orderId);
  }

  private clearPendingVerification(orderId: string): void {
    this.pendingVerificationOrderIds.update((set) => {
      const next = new Set(set);
      next.delete(orderId);
      return next;
    });
  }

  private setPendingVerification(orderId: string): void {
    this.pendingVerificationOrderIds.update((set) => new Set(set).add(orderId));
  }

  private executeRealtimeReload(storeId: string): void {
    this.invalidateCache();
    if (this.searchDebounceTimer === null) {
      this.loadOrders(
        this.currentPage(),
        this.pageSize(),
        this.activeTab(),
        storeId,
        this.appliedSearchQuery(),
        true,
      ).subscribe();
    }
    if (this.orderCounts() !== null || this.isCountsLoading() || this.countsError() !== null) {
      this.loadOrderCounts(storeId, true).subscribe();
    }
    if (
      this.todayOrderCounts() !== null ||
      this.isTodayCountsLoading() ||
      this.todayCountsError() !== null ||
      this.isTodayOutdated()
    ) {
      this.loadTodayOrderCounts(storeId, true).subscribe();
    }
  }

  private triggerCoalescedReload(storeId: string): void {
    const now = Date.now();
    const elapsed = now - this.lastRealtimeReloadTimestamp;

    if (elapsed > OrderService.COALESCE_WINDOW_MS) {
      this.lastRealtimeReloadTimestamp = now;
      this.executeRealtimeReload(storeId);
    } else {
      this.pendingCoalescedStoreId = storeId;
      if (!this.realtimeCoalesceTimer) {
        this.realtimeCoalesceTimer = setTimeout(() => {
          this.realtimeCoalesceTimer = null;
          this.lastRealtimeReloadTimestamp = Date.now();
          if (this.pendingCoalescedStoreId) {
            const pendingId = this.pendingCoalescedStoreId;
            this.pendingCoalescedStoreId = null;
            this.executeRealtimeReload(pendingId);
          }
        }, OrderService.COALESCE_WINDOW_MS - elapsed);
      }
    }
  }

  private initRealtimeSubscriptions(): void {
    this.invalidationBus?.sessionCleared$
      ?.pipe(this.withDestroy())
      .subscribe(() => this.clearOrders());

    this.invalidationBus?.cacheInvalidated$
      ?.pipe(this.withDestroy())
      .subscribe((event) => {
        if (event.module === 'ORDERS' || event.module === 'ALL') {
          const currentStoreId = this.storeService.currentStore()?.id;
          if (currentStoreId && (!event.storeId || event.storeId === currentStoreId)) {
            this.markAllDetailsOutdated();
            this.triggerCoalescedReload(currentStoreId);
            this.refreshOpenDrawerIfNeeded(currentStoreId);
          }
        }
      });

    this.stompService.orderConfirmed$
      .pipe(this.withDestroy())
      .subscribe((event) => {
        const currentStoreId = this.storeService.currentStore()?.id;
        if (!currentStoreId || event.storeId !== currentStoreId) {
          return; // Ignorar eventos de tiendas inactivas o ajenas
        }
        const createdTs = event.orderId ? this.recentLocalCreatedOrderIds.get(event.orderId) : undefined;
        if (createdTs && Date.now() - createdTs < OrderService.STOMP_ECHO_TTL_MS) {
          this.recentLocalCreatedOrderIds.delete(event.orderId!);
          return; // Suprimir eco STOMP de comanda creada localmente
        }
        this.toastService.info(`Nuevo pedido recibido: ${event.orderNumber}`);
        this.settingsService.playNotificationSound();
        this.triggerCoalescedReload(currentStoreId);
      });

    this.stompService.orderStatusChanged$
      .pipe(this.withDestroy())
      .subscribe((event) => {
        const currentStoreId = this.storeService.currentStore()?.id;
        if (!currentStoreId || event.storeId !== currentStoreId) {
          return;
        }

        const recentMutation = this.recentLocalMutations.get(event.orderId);
        if (
          recentMutation &&
          recentMutation.status === event.newStatus &&
          Date.now() - recentMutation.ts < OrderService.STOMP_ECHO_TTL_MS
        ) {
          this.recentLocalMutations.delete(event.orderId);
          return; // Suprimir eco STOMP de mutación local ya aplicada
        }

        const statusLabels: Record<OrderStatus, string> = {
          CONFIRMED: 'Confirmado',
          IN_PREPARATION: 'En Preparación',
          READY: 'Listo para Entrega',
          OUT_FOR_DELIVERY: 'En Camino',
          COMPLETED: 'Entregado',
          CANCELLED: 'Cancelado',
        };
        const label = statusLabels[event.newStatus] || event.newStatus;
        this.toastService.info(`Pedido ${event.orderNumber} cambió a ${label}`);

        this.orders.update((orders) =>
          orders.map((o) =>
            o.id === event.orderId
              ? { ...o, status: event.newStatus }
              : o,
          ),
        );

        const selected = this.selectedOrder();
        if (selected && selected.id === event.orderId) {
          this.selectedOrder.set({
            ...selected,
            status: event.newStatus,
          });
        }

        this.orderMutatedSubject.next({
          storeId: currentStoreId,
          orderId: event.orderId,
          status: event.newStatus,
        });

        this.markDetailOutdated(event.orderId);
        this.refreshOpenDrawerIfNeeded(currentStoreId, event.orderId);

        this.triggerCoalescedReload(currentStoreId);
      });

    this.stompService.reconnected$
      .pipe(this.withDestroy())
      .subscribe(() => {
        const currentStoreId = this.storeService.currentStore()?.id;
        if (currentStoreId) {
          this.markAllDetailsOutdated();
          this.triggerCoalescedReload(currentStoreId);
          this.refreshOpenDrawerIfNeeded(currentStoreId);
        }
      });
  }

  loadOrders(
    page = this.currentPage(),
    size = this.pageSize(),
    status = this.activeTab(),
    storeId?: string,
    search = this.appliedSearchQuery(),
    forceRefresh = false,
  ): Observable<MerchantOrderPageResponse | null> {
    const targetStoreId = storeId ?? this.storeService.currentStore()?.id;
    if (!targetStoreId) {
      return this.storeService.getMyStore().pipe(
        switchMap((store) => {
          if (!store?.id) {
            this.isLoading.set(false);
            this.isLoaded.set(true);
            return of(null);
          }
          return this.executeLoadOrders(store.id, page, size, status, search, forceRefresh);
        }),
        catchError((err) => {
          this.handleHttpError(err);
          return of(null);
        }),
      );
    }

    return this.executeLoadOrders(targetStoreId, page, size, status, search, forceRefresh);
  }

  private executeLoadOrders(
    storeId: string,
    page: number,
    size: number,
    status: OrderFilterTab,
    search?: string,
    forceRefresh = false,
  ): Observable<MerchantOrderPageResponse | null> {
    const effectiveSearch = (
      search !== undefined ? search : this.appliedSearchQuery()
    )
      .trim()
      .slice(0, 100);

    const cacheKey = `${storeId}:${status}:${page}:${size}:${effectiveSearch}`;

    // Cache-First: Si los datos ya están en caché para esta tienda y consulta exacta, devolver sin HTTP
    if (!forceRefresh && this.cachedStoreId === storeId && this.ordersCache.has(cacheKey)) {
      const cached = this.ordersCache.get(cacheKey)!;
      this.orders.set(cached.orders);
      this.totalElements.set(cached.response.totalElements);
      this.totalPages.set(cached.response.totalPages);
      this.currentPage.set(cached.response.page);
      this.pageSize.set(cached.response.size);
      this.activeTab.set(status);
      this.appliedSearchQuery.set(effectiveSearch);
      this.isLoading.set(false);
      this.isLoaded.set(true);
      this.error.set(null);
      return of(cached.response);
    }

    return this.fetchOrdersHttp(storeId, page, size, status, effectiveSearch, cacheKey);
  }

  private fetchOrdersHttp(
    storeId: string,
    page: number,
    size: number,
    status: OrderFilterTab,
    search?: string,
    cacheKey?: string,
  ): Observable<MerchantOrderPageResponse | null> {
    const requestId = ++this.activeListRequestId;
    this.isListHttpInFlight = true;
    if (this.isLoaded() && this.orders().length > 0) {
      this.isRefreshing.set(true);
    } else {
      this.isLoading.set(true);
    }
    this.error.set(null);

    let params = new HttpParams().set('page', page.toString()).set('size', size.toString());

    if (status && status !== 'ALL') {
      params = params.set('status', status);
    }

    const effectiveSearch = (
      search !== undefined ? search : this.appliedSearchQuery()
    )
      .trim()
      .slice(0, 100);
    if (effectiveSearch.length > 0) {
      params = params.set('search', effectiveSearch);
    }

    const url = `${this.baseUrl}/${storeId}/orders`;

    return this.http.get<MerchantOrderPageResponse>(url, { params }).pipe(
      tap((response) => {
        const currentActiveStoreId = this.storeService.currentStore()?.id;
        if (
          requestId !== this.activeListRequestId ||
          !currentActiveStoreId ||
          currentActiveStoreId !== storeId
        ) {
          return; // Descartar respuesta obsoleta o si no hay tienda activa o cambió
        }
        this.isListHttpInFlight = false;
        const mapped = (response.content || []).map(mapSummaryToMerchantOrder);
        // Protección de mutaciones en vuelo: preservar el estado en memoria de pedidos en actualización
        const currentOrdersMap = new Map(this.orders().map((o) => [o.id, o]));
        const merged = mapped.map((order) => {
          if (this.updatingOrderIds().has(order.id)) {
            const current = currentOrdersMap.get(order.id);
            if (current) return current;
          }
          return order;
        });

        // Si la página actual quedó vacía pero existen resultados en páginas anteriores, retroceder y recargar en silencio
        if (merged.length === 0 && response.totalElements > 0 && page > 0) {
          const targetPage = Math.min(page - 1, Math.max(0, (response.totalPages || 1) - 1));
          this.currentPage.set(targetPage);
          this.loadOrders(targetPage, size, status, storeId, effectiveSearch, true).subscribe({
            error: () => {},
          });
          return;
        }

        this.orders.set(merged);
        if (page === 0 && status === 'ALL' && effectiveSearch.length === 0) {
          this.dashboardOrders.set(merged);
        }
        this.totalElements.set(response.totalElements);
        this.totalPages.set(response.totalPages);
        this.currentPage.set(response.page);
        this.pageSize.set(response.size);
        this.isLoading.set(false);
        this.isRefreshing.set(false);
        this.isLoaded.set(true);
        this.error.set(null);

        // Guardar en caché reactiva acotada
        const key = cacheKey ?? `${storeId}:${status}:${page}:${size}:${effectiveSearch}`;
        this.cachedStoreId = storeId;
        if (!this.ordersCache.has(key) && this.ordersCache.size >= OrderService.MAX_ORDERS_CACHE) {
          const oldest = this.ordersCache.keys().next().value;
          if (oldest) {
            this.ordersCache.delete(oldest);
          }
        }
        this.ordersCache.set(key, { response, orders: merged });

        if (this.cachedDetailStoreId === storeId && this.detailCache.size > 0) {
          for (const order of merged) {
            const cachedDetail = this.detailCache.get(order.id);
            if (cachedDetail && cachedDetail.detail.status !== order.status) {
              cachedDetail.outdated = true;
            }
          }
        }
      }),
      catchError((err) => {
        const currentActiveStoreId = this.storeService.currentStore()?.id;
        if (
          requestId === this.activeListRequestId &&
          currentActiveStoreId === storeId
        ) {
          this.isListHttpInFlight = false;
          this.isLoading.set(false);
          this.isRefreshing.set(false);
          this.isLoaded.set(true);
          this.handleHttpError(err);
        }
        return of(null);
      }),
    );
  }

  getOrderReceipt(orderId: string): Observable<FiscalReceiptResponse | null> {
    const storeId = this.storeService.currentStore()?.id ?? null;
    if (storeId && this.cachedReceiptStoreId !== null && this.cachedReceiptStoreId !== storeId) {
      this.receiptCache.clear();
      this.cachedReceiptStoreId = storeId;
    }

    const cached = this.receiptCache.get(orderId);
    if (cached) {
      return of(cached);
    }

    const url = `${environment.apiUrl}/orders/${encodeURIComponent(orderId)}/receipt`;
    return this.http.get<FiscalReceiptResponse>(url).pipe(
      tap((receipt) => {
        const currentStoreId = this.storeService.currentStore()?.id ?? null;
        if (storeId && currentStoreId !== storeId) {
          return;
        }
        if (receipt) {
          if (currentStoreId) {
            this.cachedReceiptStoreId = currentStoreId;
          }
          if (this.receiptCache.has(orderId)) {
            this.receiptCache.delete(orderId);
          } else if (this.receiptCache.size >= OrderService.MAX_DETAIL_CACHE) {
            const oldest = this.receiptCache.keys().next().value;
            if (oldest) {
              this.receiptCache.delete(oldest);
            }
          }
          this.receiptCache.set(orderId, receipt);
        }
      }),
      catchError(() => of(null)),
    );
  }

  getOrderDetail(
    storeId: string,
    orderId: string,
    silent = false,
    bindToDrawer = true,
  ): Observable<MerchantOrderDetailResponse | null> {
    const requestId = bindToDrawer ? ++this.activeDetailRequestId : 0;
    if (bindToDrawer) {
      this.activeDetailOrderId = orderId;
      if (silent) {
        this.isDetailRefreshing.set(true);
      } else {
        this.isDetailLoading.set(true);
        this.detailError.set(null);
      }
    }

    const url = `${this.baseUrl}/${storeId}/orders/${orderId}`;

    return this.http.get<MerchantOrderDetailResponse>(url).pipe(
      tap((detail) => {
        const currentActiveStoreId = this.storeService.currentStore()?.id;
        if (!currentActiveStoreId || currentActiveStoreId !== storeId) {
          return;
        }
        if (
          bindToDrawer &&
          (requestId !== this.activeDetailRequestId || this.activeDetailOrderId !== orderId)
        ) {
          return; // Descartar respuesta obsoleta
        }
        const mapped = mapDetailToDashboardPriorityOrder(detail);
        this.setDetailCache(storeId, orderId, mapped, false);
        if (bindToDrawer) {
          this.selectedOrderDetail.set(mapped);
          this.detailError.set(null);
          if (silent) {
            this.isDetailRefreshing.set(false);
          } else {
            this.isDetailLoading.set(false);
          }
        }
      }),
      catchError((err) => {
        const currentActiveStoreId = this.storeService.currentStore()?.id;
        if (
          bindToDrawer &&
          requestId === this.activeDetailRequestId &&
          this.activeDetailOrderId === orderId &&
          currentActiveStoreId === storeId
        ) {
          if (silent) {
            this.isDetailRefreshing.set(false);
          } else {
            this.isDetailLoading.set(false);
            const errorMsg =
              err?.status === 404
                ? 'Pedido no encontrado en esta tienda'
                : err?.status === 403
                  ? 'No tienes permiso para ver este pedido'
                  : 'Error al obtener el detalle del pedido';
            this.detailError.set(errorMsg);
            this.toastService.error(errorMsg);
          }
        }
        return of(null);
      }),
    );
  }

  updateOrderStatus(
    orderId: string,
    newStatus: OrderStatus,
    storeId?: string,
    reason?: string,
  ): Observable<MerchantOrderDetailResponse | null> {
    if (this.isUpdating(orderId) || this.isPendingVerification(orderId)) {
      return of(null); // Evitar solicitudes duplicadas o clics ciegos mientras esté en incertidumbre
    }

    const targetStoreId = storeId ?? this.storeService.currentStore()?.id;
    if (!targetStoreId) {
      this.toastService.error('No se pudo determinar la tienda activa.');
      return of(null);
    }

    // 1. Snapshot del estado previo para rollback en caso de fallo o rechazo
    const existingOrder = this.orders().find((o) => o.id === orderId);
    const prevStatus = existingOrder?.status;
    const prevSelected = this.selectedOrder();
    const prevSelectedDetail = this.selectedOrderDetail();
    const prevCachedDetail =
      this.cachedDetailStoreId === targetStoreId ? this.detailCache.get(orderId) : undefined;

    this.updatingOrderIds.update((set) => new Set(set).add(orderId));

    // 2. Optimistic UI: actualización inmediata en memoria (< 5ms) para feedback instantáneo
    if (existingOrder && prevStatus !== newStatus) {
      this.orders.update((list) =>
        list.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o)),
      );
    }
    if (prevSelected && prevSelected.id === orderId) {
      this.selectedOrder.set({ ...prevSelected, status: newStatus });
    }
    if (prevSelectedDetail && prevSelectedDetail.id === orderId) {
      this.selectedOrderDetail.set({ ...prevSelectedDetail, status: newStatus });
    }
    if (prevCachedDetail) {
      this.detailCache.set(orderId, {
        detail: { ...prevCachedDetail.detail, status: newStatus },
        outdated: true,
      });
    }

    // 3. Notificación inmediata al bus reactivo para que módulos (Capacidad, etc.) respondan al instante
    this.invalidationBus?.dispatchOrderMutated({
      storeId: targetStoreId,
      orderId,
      status: newStatus,
      previousStatus: prevStatus,
      source: 'OPTIMISTIC',
    });

    const url = `${this.baseUrl}/${targetStoreId}/orders/${orderId}/status`;
    const body: ChangeOrderStatusRequest = {
      status: newStatus,
      ...(reason ? { reason: reason.trim() } : {}),
    };

    return this.http.patch<MerchantOrderDetailResponse>(url, body).pipe(
      tap((response) => {
        const currentActiveStoreId = this.storeService.currentStore()?.id;
        if (!currentActiveStoreId || currentActiveStoreId !== targetStoreId) {
          this.clearUpdating(orderId);
          return;
        }
        this.applyUpdatedOrder(response, targetStoreId);
        this.clearUpdating(orderId);
        this.clearPendingVerification(orderId);
        this.toastService.success(`Pedido actualizado a ${this.getStatusLabel(newStatus)}.`);
      }),
      catchError((err) => {
        this.clearUpdating(orderId);

        // Rollback seguro al estado previo
        if (existingOrder && prevStatus) {
          this.orders.update((list) =>
            list.map((o) => (o.id === orderId ? { ...o, status: prevStatus } : o)),
          );
        }
        if (prevSelected && prevSelected.id === orderId) {
          this.selectedOrder.set(prevSelected);
        }
        if (prevSelectedDetail && prevSelectedDetail.id === orderId) {
          this.selectedOrderDetail.set(prevSelectedDetail);
        }
        if (prevCachedDetail && this.cachedDetailStoreId === targetStoreId) {
          this.detailCache.set(orderId, prevCachedDetail);
        }
        if (prevStatus) {
          this.invalidationBus?.dispatchOrderMutated({
            storeId: targetStoreId,
            orderId,
            status: prevStatus,
            previousStatus: newStatus,
            source: 'OPTIMISTIC',
          });
        }

        this.handlePatchError(err, targetStoreId, orderId, newStatus);
        return of(null);
      }),
    );
  }

  private applyUpdatedOrder(detail: MerchantOrderDetailResponse, storeId: string): void {
    const currentActiveStoreId = this.storeService.currentStore()?.id;
    if (!currentActiveStoreId || currentActiveStoreId !== storeId) {
      return;
    }

    this.recentLocalMutations.set(detail.id, { status: detail.status, ts: Date.now() });

    const hadInFlightListHttp = this.isListHttpInFlight;
    this.isListHttpInFlight = false;

    // Invalidar cualquier petición de listado en vuelo anterior para que no sobreescriba esta actualización confirmada
    this.activeListRequestId++;
    if (this.activeDetailOrderId === detail.id) {
      this.activeDetailRequestId++;
    }
    const updatedMerchantOrder = mapDetailToMerchantOrder(detail);
    const mappedDetail = mapDetailToDashboardPriorityOrder(detail);
    this.setDetailCache(storeId, detail.id, mappedDetail, false);

    // 1. Sincronizar el Drawer si corresponde a este pedido
    if (this.selectedOrder()?.id === detail.id) {
      this.selectedOrder.set(updatedMerchantOrder);
    }
    if (this.selectedOrderDetail()?.id === detail.id) {
      this.selectedOrderDetail.set(mappedDetail);
    }

    // 2. Actualizar en memoria el pedido para reflejar de inmediato su nuevo estado
    this.orders.update((list) =>
      list.map((o) => (o.id === detail.id ? updatedMerchantOrder : o)),
    );
    this.dashboardOrders.update((list) =>
      list.map((o) => (o.id === detail.id ? updatedMerchantOrder : o)),
    );

    // 3. Evaluar si se requiere recarga remota del listado o resolución de carga
    const tab = this.activeTab();
    const isOutdatedTab = tab !== 'ALL' && detail.status !== tab;
    // Si la mutación invalida una solicitud HTTP de listado vigente, o el pedido cambió de pestaña:
    const requiresRemoteReload = isOutdatedTab || hadInFlightListHttp;

    this.invalidateCache();

    // Retroceder de página solo cuando no quedan ítems en la pestaña y no hay páginas posteriores con ítems
    let targetPage = this.currentPage();
    if (isOutdatedTab && targetPage > 0) {
      const remainingInTab = this.orders().filter((o) => o.status === tab).length;
      if (remainingInTab === 0 && this.totalElements() <= targetPage * this.pageSize() + 1) {
        targetPage = targetPage - 1;
        this.currentPage.set(targetPage);
      }
    }

    // Solo recargar si no hay un debounce de búsqueda activo en curso
    if (this.searchDebounceTimer === null) {
      if (requiresRemoteReload) {
        this.loadOrders(
          targetPage,
          this.pageSize(),
          tab,
          storeId,
          this.appliedSearchQuery(),
          true,
        ).subscribe();
      }
    }

    // 4. Refrescar contadores reales confirmados forzando petición fresca tras mutación
    if (this.orderCounts() !== null || this.isCountsLoading() || this.countsError() !== null) {
      this.loadOrderCounts(storeId, true).subscribe();
    }
    if (
      this.todayOrderCounts() !== null ||
      this.isTodayCountsLoading() ||
      this.todayCountsError() !== null ||
      this.isTodayOutdated()
    ) {
      this.loadTodayOrderCounts(storeId, true).subscribe();
    }

    // 5. Emitir evento reactivo de mutación de pedido para consumidores externos (ej. CapacityService, InvalidationBus)
    this.orderMutatedSubject.next({
      storeId,
      orderId: detail.id,
      status: detail.status,
    });
    this.invalidationBus?.dispatchOrderMutated({
      storeId,
      orderId: detail.id,
      status: detail.status,
      source: 'LOCAL_MERCHANT',
    });
  }

  private handlePatchError(
    err: any,
    storeId: string,
    orderId: string,
    targetStatus: OrderStatus,
  ): void {
    if (err?.status === 401) {
      this.toastService.error('Sesión no autorizada');
    } else if (err?.status === 403) {
      this.toastService.error('No tienes permisos para modificar pedidos de esta tienda.');
    } else if (err?.status === 404) {
      this.toastService.error('El pedido no existe o no pertenece a esta tienda.');
    } else if (err?.status === 422) {
      const message =
        err?.error?.message || 'Transición de estado no permitida según las reglas de negocio.';
      this.toastService.error(message);
    } else {
      // Error 500, error de red (status 0) o timeout: resultado incierto. Reconciliar vía GET
      this.toastService.error(
        'Error de comunicación con el servidor. Reconciliando estado del pedido...',
      );
      this.reconcileOrderStatus(storeId, orderId);
    }
  }

  private reconcileOrderStatus(storeId: string, orderId: string): void {
    this.getOrderDetail(storeId, orderId, false, false).subscribe({
      next: (detail) => {
        if (detail) {
          this.clearPendingVerification(orderId);
          this.applyUpdatedOrder(detail, storeId);
          this.toastService.info('Estado del pedido sincronizado con el servidor.');
        } else {
          this.setPendingVerification(orderId);
          this.toastService.warning(
            'No se pudo verificar el estado en el servidor. El pedido quedó marcado como pendiente de verificación.',
          );
        }
      },
      error: () => {
        this.setPendingVerification(orderId);
        this.toastService.warning(
          'No se pudo verificar el estado en el servidor. El pedido quedó marcado como pendiente de verificación.',
        );
      },
    });
  }

  verifyOrderStatus(
    orderId: string,
    storeId?: string,
  ): Observable<MerchantOrderDetailResponse | null> {
    const targetStoreId = storeId ?? this.storeService.currentStore()?.id;
    if (!targetStoreId) {
      this.toastService.error('No se pudo determinar la tienda activa.');
      return of(null);
    }

    return this.getOrderDetail(targetStoreId, orderId, false, false).pipe(
      tap((detail) => {
        if (detail) {
          this.clearPendingVerification(orderId);
          this.applyUpdatedOrder(detail, targetStoreId);
          this.toastService.success('Estado del pedido verificado y sincronizado con el servidor.');
        }
      }),
      catchError(() => {
        this.toastService.error('Error al conectar con el servidor para verificar el estado.');
        return of(null);
      }),
    );
  }

  private getStatusLabel(status: OrderStatus): string {
    const labelMap: Record<OrderStatus, string> = {
      CONFIRMED: 'confirmado',
      IN_PREPARATION: 'en preparación',
      READY: 'listo para entrega',
      OUT_FOR_DELIVERY: 'en camino / despacho',
      COMPLETED: 'completado / entregado',
      CANCELLED: 'cancelado',
    };
    return labelMap[status] || status;
  }

  private handleHttpError(err: any): void {
    if (err?.status === 401) {
      this.error.set('Sesión no autorizada');
    } else if (err?.status === 403) {
      this.error.set('No tienes permisos para ver los pedidos de esta tienda');
      this.toastService.error('No tienes permisos para ver los pedidos de esta tienda.');
    } else {
      this.error.set('Error al cargar pedidos del servidor');
      this.toastService.error('No se pudieron cargar los pedidos.');
    }
  }

  setActiveTab(tab: OrderFilterTab): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
      this.appliedSearchQuery.set(this.searchQuery().trim().slice(0, 100));
    }
    this.activeTab.set(tab);
    this.currentPage.set(0);
    this.loadOrders(0, this.pageSize(), tab, undefined, this.appliedSearchQuery()).subscribe({
      error: () => {},
    });
  }

  setPage(pageIndex: number): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
      this.appliedSearchQuery.set(this.searchQuery().trim().slice(0, 100));
    }
    this.currentPage.set(pageIndex);
    this.loadOrders(
      pageIndex,
      this.pageSize(),
      this.activeTab(),
      undefined,
      this.appliedSearchQuery(),
    ).subscribe({
      error: () => {},
    });
  }

  setSearchQuery(query: string): void {
    this.searchQuery.set(query);

    const normalized = query.trim().slice(0, 100);
    if (normalized === this.appliedSearchQuery()) {
      if (this.searchDebounceTimer) {
        clearTimeout(this.searchDebounceTimer);
        // Si hay una invalidación previa activa (isLoading es true), programar applySearch
        // al expirar el debounce para reconciliar los resultados y no dejar isLoading bloqueado.
        if (this.isLoading()) {
          this.searchDebounceTimer = setTimeout(() => {
            this.searchDebounceTimer = null;
            this.applySearch(normalized);
          }, 300);
        } else {
          this.searchDebounceTimer = null;
        }
      }
      return;
    }

    // Invalida inmediatamente solicitudes de listado en vuelo previas sin blanquear tabla existente
    this.activeListRequestId++;
    if (this.isLoaded() && this.orders().length > 0) {
      this.isRefreshing.set(true);
    } else {
      this.isLoading.set(true);
    }

    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }

    this.searchDebounceTimer = setTimeout(() => {
      this.searchDebounceTimer = null;
      this.applySearch(normalized);
    }, 300);
  }

  private applySearch(normalizedSearch: string): void {
    this.appliedSearchQuery.set(normalizedSearch);
    this.currentPage.set(0);
    this.loadOrders(0, this.pageSize(), this.activeTab(), undefined, normalizedSearch).subscribe({
      error: () => {},
    });
  }

  clearSearch(): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
    this.searchQuery.set('');
    this.appliedSearchQuery.set('');
    this.currentPage.set(0);
    this.activeListRequestId++;
    this.loadOrders(0, this.pageSize(), this.activeTab(), undefined, '').subscribe({
      error: () => {},
    });
  }

  setChannelFilter(_channel: string): void {
    // El backend no soporta canales en Fase 1; mantener siempre en 'ALL' para evitar filtros residuales
    this.channelFilter.set('ALL');
  }

  clearFilters(): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
    this.activeTab.set('ALL');
    this.searchQuery.set('');
    this.appliedSearchQuery.set('');
    this.channelFilter.set('ALL');
    this.currentPage.set(0);
  }

  resetFilters(): void {
    this.clearFilters();
    this.activeListRequestId++;
    this.loadOrders(0, this.pageSize(), 'ALL', undefined, '').subscribe({
      error: () => {},
    });
  }

  openCreateModal(): void {
    this.isCreateModalOpen.set(true);
  }

  closeCreateModal(): void {
    this.isCreateModalOpen.set(false);
  }

  createMerchantOrder(
    storeId: string,
    request: CreateMerchantOrderRequest,
  ): Observable<MerchantOrderDetailResponse> {
    return this.http.post<MerchantOrderDetailResponse>(`${this.baseUrl}/${storeId}/orders`, request).pipe(
      tap((newOrder) => {
        this.recentLocalCreatedOrderIds.set(newOrder.id, Date.now());
        this.toastService.success(`Comanda ${newOrder.orderNumber} creada con éxito`);
        this.closeCreateModal();
        this.invalidateCache();

        const mapped = mapDetailToMerchantOrder(newOrder);
        this.dashboardOrders.update((list) => [mapped, ...list.filter((o) => o.id !== mapped.id)]);
        const matchesTab = this.activeTab() === 'ALL' || this.activeTab() === newOrder.status;
        if (this.currentPage() === 0 && matchesTab && !this.appliedSearchQuery().trim()) {
          this.orders.update((list) => [mapped, ...list.filter((o) => o.id !== mapped.id)]);
          this.totalElements.update((count) => count + 1);
        }

        this.invalidationBus?.dispatchOrderCreated({
          storeId,
          orderId: newOrder.id,
          orderNumber: newOrder.orderNumber,
          origin: newOrder.origin,
          source: 'LOCAL_MERCHANT',
        });
        this.loadOrders(
          0,
          this.pageSize(),
          this.activeTab(),
          storeId,
          this.appliedSearchQuery(),
          true,
        ).subscribe({ error: () => {} });
        this.loadOrderCounts(storeId, true).subscribe({ error: () => {} });
        this.loadTodayOrderCounts(storeId, true).subscribe({ error: () => {} });
      }),
      catchError((err) => {
        const msg = err.error?.message || 'Error al registrar la comanda directa';
        this.toastService.error(msg);
        return throwError(() => err);
      }),
    );
  }

  addOrder(_order: MerchantOrder): void {
    // La creación manual está deshabilitada hasta implementar el endpoint real en backend (Fase 1)
    this.toastService.info('La creación manual de pedidos estará disponible próximamente.');
  }

  openDrawer(order: MerchantOrder): void {
    this.isDetailLoading.set(false);
    this.isDetailRefreshing.set(false);
    this.selectedOrder.set(order);
    this.detailError.set(null);
    this.isDrawerOpen.set(true);

    const storeId = this.storeService.currentStore()?.id;
    if (storeId && this.cachedDetailStoreId && this.cachedDetailStoreId !== storeId) {
      this.detailCache.clear();
      this.cachedDetailStoreId = storeId;
    }

    const cached = storeId ? this.detailCache.get(order.id) : undefined;
    if (cached && storeId) {
      this.activeDetailOrderId = order.id;
      this.activeDetailRequestId++;
      const statusChanged = cached.detail.status !== order.status;
      this.selectedOrderDetail.set(
        statusChanged ? { ...cached.detail, status: order.status } : cached.detail,
      );
      if ((cached.outdated || statusChanged) && !this.isUpdating(order.id)) {
        this.getOrderDetail(storeId, order.id, true).subscribe({
          error: () => {},
        });
      }
      return;
    }

    this.selectedOrderDetail.set(null);
    if (storeId) {
      this.getOrderDetail(storeId, order.id).subscribe({
        error: () => {},
      });
    }
  }

  closeDrawer(): void {
    this.activeDetailRequestId++;
    this.isDrawerOpen.set(false);
    this.selectedOrder.set(null);
    this.selectedOrderDetail.set(null);
    this.isDetailLoading.set(false);
    this.isDetailRefreshing.set(false);
    this.detailError.set(null);
    this.activeDetailOrderId = null;
  }

  notifyViaWhatsApp(order: MerchantOrder): void {
    if (!order.customerPhone) {
      this.toastService.info('No hay teléfono registrado para este cliente.');
      return;
    }
    const cleanPhone = order.customerPhone.replace(/\D/g, '');
    const clientFirstName = order.customerName.split(' ')[0];
    const storeName = this.storeService.storeName() || 'JaldiShop';
    const totalFormatted = `S/ ${order.totalAmount.toFixed(2)}`;
    const modality =
      order.deliveryMode === 'DELIVERY' ? 'Delivery a domicilio' : 'Recojo en tienda';

    let template = '¡Hola {cliente}! Tu pedido #{numero_pedido} está en camino. Total: {total}. ¡Gracias por tu compra en {tienda}!';
    if (order.status === 'READY') {
      template = '¡Hola {cliente}! Tu pedido #{numero_pedido} está listo para entrega/recojo. Total: {total}. ¡Gracias por tu compra en {tienda}!';
    } else if (order.status === 'COMPLETED') {
      template = '¡Muchas gracias por tu compra en {tienda}, {cliente}! Esperamos que disfrutes tu pedido #{numero_pedido}. ¡Que tengas un excelente día!';
    }

    const formattedMessage = template
      .replace(/{cliente}/g, clientFirstName)
      .replace(/{numero_pedido}/g, order.orderNumber)
      .replace(/{tienda}/g, storeName)
      .replace(/{total}/g, totalFormatted)
      .replace(/{modalidad}/g, modality);

    const encoded = encodeURIComponent(formattedMessage);
    window.open(`https://wa.me/51${cleanPhone}?text=${encoded}`, '_blank');
    this.toastService.success(`WhatsApp abierto para ${order.customerName}.`);
  }

  clearOrders(): void {
    this.activeListRequestId++;
    this.activeDetailRequestId++;
    this.isListHttpInFlight = false;
    this.activeDetailOrderId = null;
    this.updatingOrderIds.set(new Set());
    this.pendingVerificationOrderIds.set(new Set());
    this.ordersCache.clear();
    this.detailCache.clear();
    this.receiptCache.clear();
    this.cachedStoreId = null;
    this.cachedDetailStoreId = null;
    this.cachedReceiptStoreId = null;
    this.recentLocalMutations.clear();
    this.recentLocalCreatedOrderIds.clear();
    this.orders.set([]);
    this.dashboardOrders.set([]);
    this.totalElements.set(0);
    this.totalPages.set(0);
    this.currentPage.set(0);
    this.isLoaded.set(false);
    this.isLoading.set(false);
    this.isRefreshing.set(false);
    this.error.set(null);
    this.selectedOrder.set(null);
    this.selectedOrderDetail.set(null);
    this.isDetailLoading.set(false);
    this.isDetailRefreshing.set(false);
    this.detailError.set(null);
    this.isDrawerOpen.set(false);
    this.isCreateModalOpen.set(false);
    this.resetCounts();
    this.clearFilters();
  }

  invalidateCache(): void {
    this.ordersCache.clear();
    this.markAllDetailsOutdated();
    this.cachedCountsStoreId = null;
    this.cachedTodayCountsKey = null;
  }

  private setDetailCache(
    storeId: string,
    orderId: string,
    detail: DashboardPriorityOrder,
    outdated: boolean,
  ): void {
    if (this.cachedDetailStoreId !== null && this.cachedDetailStoreId !== storeId) {
      this.detailCache.clear();
    }
    this.cachedDetailStoreId = storeId;
    if (this.detailCache.has(orderId)) {
      this.detailCache.delete(orderId);
    } else if (this.detailCache.size >= OrderService.MAX_DETAIL_CACHE) {
      const oldest = this.detailCache.keys().next().value;
      if (oldest) {
        this.detailCache.delete(oldest);
      }
    }
    this.detailCache.set(orderId, { detail, outdated });
  }

  private markDetailOutdated(orderId: string): void {
    const entry = this.detailCache.get(orderId);
    if (entry) {
      entry.outdated = true;
    }
  }

  private markAllDetailsOutdated(): void {
    for (const entry of this.detailCache.values()) {
      entry.outdated = true;
    }
  }

  private refreshOpenDrawerIfNeeded(storeId: string, targetOrderId?: string): void {
    const openOrderId = this.activeDetailOrderId;
    if (
      !this.isDrawerOpen() ||
      !openOrderId ||
      (targetOrderId && openOrderId !== targetOrderId) ||
      this.isUpdating(openOrderId) ||
      this.isDetailRefreshing()
    ) {
      return;
    }
    this.getOrderDetail(storeId, openOrderId, true).subscribe({
      error: () => {},
    });
  }

  clearCache(): void {
    this.clearOrders();
  }

  resetCounts(): void {
    this.activeCountsRequestId++;
    this.activeTodayCountsRequestId++;
    this.inFlightCounts$ = null;
    this.inFlightCountsStoreId = null;
    this.inFlightTodayCounts$ = null;
    this.inFlightTodayCountsKey = null;
    this.cachedCountsStoreId = null;
    this.cachedTodayCountsKey = null;
    this.orderCounts.set(null);
    this.isCountsLoading.set(false);
    this.countsError.set(null);
    this.todayOrderCounts.set(null);
    this.todayOperatingDate.set(null);
    this.isTodayCountsLoading.set(false);
    this.todayCountsError.set(null);
  }

  /**
   * Mecanismo para detectar el cruce de medianoche en Lima durante una sesión activa.
   */
  checkOperatingDateChange(): boolean {
    const freshDate = getOperatingDateLima();
    if (freshDate !== this.currentOperatingDate()) {
      this.handleOperatingDateTransition(freshDate);
      return true;
    }
    return false;
  }

  private handleOperatingDateTransition(newDate: string): void {
    this.currentOperatingDate.set(newDate);
    // Invalidar datos del día anterior para no presentarlos como vigentes
    this.todayOrderCounts.set(null);
    this.todayOperatingDate.set(null);
    this.todayCountsError.set(null);
    this.inFlightTodayCounts$ = null;
    this.inFlightTodayCountsKey = null;

    // Refrescar contadores diarios para la nueva fecha si hay tienda activa
    const currentStoreId = this.storeService.currentStore()?.id;
    if (currentStoreId) {
      this.loadTodayOrderCounts(currentStoreId, true).subscribe();
    }
  }

  private scheduleMidnightCheck(): void {
    if (this.midnightTimerId) {
      clearTimeout(this.midnightTimerId);
      this.midnightTimerId = null;
    }
    const ms = getMsUntilNextMidnightLima();
    // Añadir holgura de 200ms para asegurar que el reloj sobrepasó el segundo 00:00:00
    this.midnightTimerId = setTimeout(
      () => {
        this.checkOperatingDateChange();
        this.scheduleMidnightCheck();
      },
      Math.max(200, ms + 200),
    );
  }

  ngOnDestroy(): void {
    if (this.realtimeCoalesceTimer) {
      clearTimeout(this.realtimeCoalesceTimer);
      this.realtimeCoalesceTimer = null;
    }
    if (this.midnightTimerId) {
      clearTimeout(this.midnightTimerId);
      this.midnightTimerId = null;
    }
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
      this.searchDebounceTimer = null;
    }
    this.inFlightCounts$ = null;
    this.inFlightTodayCounts$ = null;
  }

  getOrderStatusCounts(storeId?: string, date?: string): Observable<MerchantOrderStatusCounts> {
    const targetStoreId = storeId ?? this.storeService.currentStore()?.id;
    if (!targetStoreId) {
      return throwError(() => new Error('No se pudo determinar la tienda activa.'));
    }

    let params = new HttpParams();
    if (date) {
      params = params.set('date', date);
    }

    const url = `${this.baseUrl}/${targetStoreId}/orders/counts`;
    return this.http.get<MerchantOrderStatusCounts>(url, { params });
  }

  loadOrderCounts(storeId?: string, force = false): Observable<MerchantOrderStatusCounts | null> {
    const targetStoreId = storeId ?? this.storeService.currentStore()?.id;
    if (!targetStoreId) {
      return this.storeService.getMyStore().pipe(
        switchMap((store) => {
          if (!store?.id) {
            this.isCountsLoading.set(false);
            return of(null);
          }
          return this.fetchCountsDeduplicated(store.id, force);
        }),
        catchError((err) => {
          this.isCountsLoading.set(false);
          this.handleCountsError(err);
          return of(null);
        }),
      );
    }

    return this.fetchCountsDeduplicated(targetStoreId, force);
  }

  private fetchCountsDeduplicated(
    storeId: string,
    force: boolean,
  ): Observable<MerchantOrderStatusCounts | null> {
    // Cache-First: Retornar contadores en memoria si ya están cargados para esta tienda
    if (!force && this.orderCounts() !== null && this.cachedCountsStoreId === storeId) {
      return of(this.orderCounts());
    }

    if (!force && this.inFlightCounts$ && this.inFlightCountsStoreId === storeId) {
      return this.inFlightCounts$;
    }

    this.inFlightCountsStoreId = storeId;
    this.inFlightCounts$ = this.fetchCountsHttp(storeId).pipe(
      shareReplay({ bufferSize: 1, refCount: true }),
      finalize(() => {
        if (this.inFlightCountsStoreId === storeId) {
          this.inFlightCounts$ = null;
          this.inFlightCountsStoreId = null;
        }
      }),
    );
    return this.inFlightCounts$;
  }

  private fetchCountsHttp(storeId: string): Observable<MerchantOrderStatusCounts | null> {
    const requestId = ++this.activeCountsRequestId;
    this.isCountsLoading.set(true);

    return this.getOrderStatusCounts(storeId).pipe(
      tap((counts) => {
        const currentActiveStoreId = this.storeService.currentStore()?.id;
        if (
          requestId !== this.activeCountsRequestId ||
          !currentActiveStoreId ||
          currentActiveStoreId !== storeId
        ) {
          return;
        }
        this.orderCounts.set(counts);
        this.cachedCountsStoreId = storeId;
        this.countsError.set(null);
        this.isCountsLoading.set(false);
      }),
      catchError((err) => {
        const currentActiveStoreId = this.storeService.currentStore()?.id;
        if (
          requestId === this.activeCountsRequestId &&
          currentActiveStoreId === storeId
        ) {
          this.isCountsLoading.set(false);
          this.handleCountsError(err);
        }
        return of(null);
      }),
    );
  }

  loadTodayOrderCounts(
    storeId?: string,
    force = false,
  ): Observable<MerchantOrderStatusCounts | null> {
    const targetStoreId = storeId ?? this.storeService.currentStore()?.id;
    if (!targetStoreId) {
      return this.storeService.getMyStore().pipe(
        switchMap((store) => {
          if (!store?.id) {
            this.isTodayCountsLoading.set(false);
            return of(null);
          }
          return this.fetchTodayCountsDeduplicated(store.id, force);
        }),
        catchError((err) => {
          this.isTodayCountsLoading.set(false);
          this.handleTodayCountsError(err);
          return of(null);
        }),
      );
    }

    return this.fetchTodayCountsDeduplicated(targetStoreId, force);
  }

  private fetchTodayCountsDeduplicated(
    storeId: string,
    force: boolean,
  ): Observable<MerchantOrderStatusCounts | null> {
    const todayLima = this.currentOperatingDate();
    const key = `${storeId}:${todayLima}`;

    // Cache-First: Retornar contadores diarios en memoria si ya están cargados para la fecha operativa
    if (
      !force &&
      this.todayOrderCounts() !== null &&
      this.todayOperatingDate() === todayLima &&
      this.cachedTodayCountsKey === key &&
      !this.isTodayOutdated()
    ) {
      return of(this.todayOrderCounts());
    }

    if (!force && this.inFlightTodayCounts$ && this.inFlightTodayCountsKey === key) {
      return this.inFlightTodayCounts$;
    }

    this.inFlightTodayCountsKey = key;
    this.inFlightTodayCounts$ = this.fetchTodayCountsHttp(storeId, todayLima).pipe(
      shareReplay({ bufferSize: 1, refCount: true }),
      finalize(() => {
        if (this.inFlightTodayCountsKey === key) {
          this.inFlightTodayCounts$ = null;
          this.inFlightTodayCountsKey = null;
        }
      }),
    );
    return this.inFlightTodayCounts$;
  }

  private fetchTodayCountsHttp(
    storeId: string,
    todayLima = this.currentOperatingDate(),
  ): Observable<MerchantOrderStatusCounts | null> {
    const requestId = ++this.activeTodayCountsRequestId;
    this.isTodayCountsLoading.set(true);

    return this.getOrderStatusCounts(storeId, todayLima).pipe(
      tap((counts) => {
        const currentActiveStoreId = this.storeService.currentStore()?.id;
        if (
          requestId !== this.activeTodayCountsRequestId ||
          !currentActiveStoreId ||
          currentActiveStoreId !== storeId
        ) {
          return;
        }
        this.todayOrderCounts.set(counts);
        this.todayOperatingDate.set(todayLima);
        this.cachedTodayCountsKey = `${storeId}:${todayLima}`;
        this.todayCountsError.set(null);
        this.isTodayCountsLoading.set(false);
      }),
      catchError((err) => {
        const currentActiveStoreId = this.storeService.currentStore()?.id;
        if (
          requestId === this.activeTodayCountsRequestId &&
          currentActiveStoreId === storeId
        ) {
          this.isTodayCountsLoading.set(false);
          this.handleTodayCountsError(err);
        }
        return of(null);
      }),
    );
  }

  private handleCountsError(err: any): void {
    const msg =
      err?.status === 403
        ? 'No tienes permisos para consultar contadores de esta tienda'
        : err?.status === 404
          ? 'Tienda no encontrada para consultar contadores'
          : 'Error al consultar contadores de pedidos';
    this.countsError.set(msg);
  }

  private handleTodayCountsError(err: any): void {
    const msg =
      err?.status === 403
        ? 'No tienes permisos para consultar contadores de hoy'
        : err?.status === 404
          ? 'Tienda no encontrada para consultar contadores de hoy'
          : 'Error al consultar contadores del día';
    this.todayCountsError.set(msg);
  }
}
