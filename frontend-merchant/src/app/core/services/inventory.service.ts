import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import {
  InventoryResponse,
  UpdateStockRequest,
  UpdateThresholdRequest,
} from '../models/inventory.models';
import { TokenService } from './token-service';
import { StoreService } from './store.service';
import { StompService } from './stomp.service';
import { OrderService } from './order.service';
import { InvalidationBusService } from './invalidation-bus.service';
import { ToastService } from './toast.service';
import {
  auditTime,
  catchError,
  filter,
  finalize,
  identity,
  merge,
  MonoTypeOperatorFunction,
  Observable,
  of,
  shareReplay,
  tap,
  throwError,
} from 'rxjs';

export type InventoryFilterStatus = 'ALL' | 'CONFIGURED' | 'NOT_CONFIGURED' | 'NOT_TRACKED' | 'LOW_STOCK';

@Injectable({
  providedIn: 'root',
})
export class InventoryService {
  private readonly http = inject(HttpClient);
  private readonly tokenService = inject(TokenService);
  private readonly storeService = inject(StoreService, { optional: true });
  private readonly stompService = inject(StompService, { optional: true });
  private readonly orderService = inject(OrderService, { optional: true });
  private readonly invalidationBus = inject(InvalidationBusService, { optional: true });
  private readonly toastService = inject(ToastService, { optional: true });
  private readonly destroyRef = inject(DestroyRef, { optional: true });

  private readonly baseUrl = `${environment.apiUrl}/inventory`;

  // Estado Reactivo (Signals)
  readonly inventory = signal<InventoryResponse[]>([]);
  readonly lowStock = signal<InventoryResponse[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly isRefreshing = signal<boolean>(false);
  readonly isLoaded = signal<boolean>(false);
  readonly initialLoading = computed(
    () => this.isLoading() && !this.isLoaded() && this.inventory().length === 0,
  );
  readonly isLowStockLoading = signal<boolean>(false);
  readonly isLowStockLoaded = signal<boolean>(false);
  readonly mutatingVariantIds = signal<Set<string>>(new Set());
  readonly updatingVariantId = computed<string | null>(() => {
    const first = this.mutatingVariantIds().values().next();
    return first.done ? null : first.value;
  });
  readonly error = signal<string | null>(null);

  // Visibilidad de la vista de inventario (/inventory)
  readonly isViewActive = signal<boolean>(false);

  // Filtros y Búsqueda para la Vista de Inventario
  readonly searchQuery = signal<string>('');
  readonly statusFilter = signal<InventoryFilterStatus>('ALL');

  // Computados de Estado
  readonly lowStockCount = computed(() => this.lowStock().length);
  readonly totalCount = computed(() => this.inventory().length);
  readonly configuredCount = computed(() =>
    this.inventory().filter((item) => item.inventoryStatus === 'CONFIGURED').length
  );
  readonly notConfiguredCount = computed(() =>
    this.inventory().filter((item) => item.inventoryStatus === 'NOT_CONFIGURED').length
  );
  readonly notTrackedCount = computed(() =>
    this.inventory().filter((item) => item.inventoryStatus === 'NOT_TRACKED').length
  );

  // Inventario Filtrado para la UI
  readonly filteredInventory = computed(() => {
    const list = this.inventory();
    const query = this.searchQuery().trim().toLowerCase();
    const filter = this.statusFilter();

    return list.filter((item) => {
      // Filtro por estado
      if (filter === 'CONFIGURED' && item.inventoryStatus !== 'CONFIGURED') {
        return false;
      }
      if (filter === 'NOT_CONFIGURED' && item.inventoryStatus !== 'NOT_CONFIGURED') {
        return false;
      }
      if (filter === 'NOT_TRACKED' && item.inventoryStatus !== 'NOT_TRACKED') {
        return false;
      }
      if (filter === 'LOW_STOCK' && !item.isLowStock) {
        return false;
      }

      // Filtro por texto (nombre de producto, presentación o SKU)
      if (query.length > 0) {
        const prodMatch = item.productName?.toLowerCase().includes(query) ?? false;
        const presMatch = item.presentationName?.toLowerCase().includes(query) ?? false;
        const skuMatch = item.sku?.toLowerCase().includes(query) ?? false;
        return prodMatch || presMatch || skuMatch;
      }

      return true;
    });
  });

  // Deduplicación de Peticiones en Tránsito y Gestión de Sesión / Concurrencia
  private inFlightInventory$: Observable<InventoryResponse[]> | null = null;
  private inFlightLowStock$: Observable<InventoryResponse[]> | null = null;
  private currentUserId: string | null = null;
  private requestSequence = 0;
  private lowStockRequestSequence = 0;
  private hasPendingRefresh = false;
  private hasPendingLowStockRefresh = false;

  constructor() {
    this.initEventSubscriptions();
  }

  private withDestroy<T>(): MonoTypeOperatorFunction<T> {
    return this.destroyRef ? takeUntilDestroyed(this.destroyRef) : identity;
  }

  private addMutatingVariantId(variantId: string): void {
    this.mutatingVariantIds.update((set) => {
      const next = new Set(set);
      next.add(variantId);
      return next;
    });
  }

  private removeMutatingVariantId(variantId: string): void {
    this.mutatingVariantIds.update((set) => {
      if (!set.has(variantId)) return set;
      const next = new Set(set);
      next.delete(variantId);
      return next;
    });
  }

  private emitInventoryChanged(item: InventoryResponse): void {
    const storeId = this.storeService?.currentStore()?.id;
    if (!storeId) return;
    const allItems = this.inventory().length > 0 ? this.inventory() : [item];
    this.invalidationBus?.dispatchInventoryChanged?.({
      storeId,
      variantId: item.variantId,
      productId: item.productId,
      item,
      items: allItems,
      reason: 'STOCK_UPDATED',
      source: 'LOCAL_MUTATION',
    });
  }

  /**
   * Conecta las suscripciones a eventos de órdenes y WebSockets para sincronizar inventario reactivamente.
   */
  private initEventSubscriptions(): void {
    if (this.invalidationBus) {
      this.invalidationBus.sessionCleared$
        ?.pipe(this.withDestroy())
        .subscribe(() => this.clearCache());

      const invalidationSources$: Observable<unknown>[] = [];

      invalidationSources$.push(
        this.invalidationBus.orderCreated$.pipe(
          filter((event) => {
            const currStoreId = this.storeService?.currentStore()?.id;
            return !currStoreId || event.storeId === currStoreId;
          }),
        ),
      );

      invalidationSources$.push(
        this.invalidationBus.orderMutated$.pipe(
          filter((event) => {
            if (event.source === 'OPTIMISTIC') return false;
            const currStoreId = this.storeService?.currentStore()?.id;
            if (currStoreId && event.storeId !== currStoreId) return false;
            return (
              event.status === 'CANCELLED' ||
              event.status === 'IN_PREPARATION' ||
              event.status === 'COMPLETED'
            );
          }),
        ),
      );

      invalidationSources$.push(
        this.invalidationBus.inventoryChanged$.pipe(
          filter((event) => {
            if (event.source === 'LOCAL_MUTATION' || event.source === 'API_SYNC') return false;
            const currStoreId = this.storeService?.currentStore()?.id;
            return !currStoreId || event.storeId === currStoreId;
          }),
        ),
      );

      invalidationSources$.push(this.invalidationBus.reconnected$);

      invalidationSources$.push(
        this.invalidationBus.cacheInvalidated$.pipe(
          filter((event) => event.module === 'INVENTORY' || event.module === 'ALL'),
        ),
      );

      if (this.invalidationBus.productCatalogMutated$) {
        this.invalidationBus.productCatalogMutated$
          .pipe(this.withDestroy())
          .subscribe((event) => {
            const currStoreId = this.storeService?.currentStore()?.id;
            if (currStoreId && event.storeId !== currStoreId) return;
            if (event.action === 'DELETED') {
              if (event.variantId) {
                this.inventory.update((list) => list.filter((i) => i.variantId !== event.variantId));
                this.lowStock.update((list) => list.filter((i) => i.variantId !== event.variantId));
              } else if (event.productId) {
                this.inventory.update((list) => list.filter((i) => i.productId !== event.productId));
                this.lowStock.update((list) => list.filter((i) => i.productId !== event.productId));
              }
            }
            this.handleInventoryInvalidation();
          });
      }

      merge(...invalidationSources$)
        .pipe(this.withDestroy())
        .subscribe(() => this.handleInventoryInvalidation());
    }

    if (this.stompService) {
      this.stompService.orderConfirmed$
        .pipe(
          filter((event) => {
            const currStoreId = this.storeService?.currentStore()?.id;
            return !currStoreId || event.storeId === currStoreId;
          }),
          this.withDestroy(),
        )
        .subscribe(() => this.handleInventoryInvalidation());

      this.stompService.reconnected$
        .pipe(this.withDestroy())
        .subscribe(() => this.handleInventoryInvalidation());
    }

    if (this.orderService) {
      this.orderService.orderMutated$
        .pipe(
          filter((event) => {
            const currStoreId = this.storeService?.currentStore()?.id;
            if (currStoreId && event.storeId !== currStoreId) return false;
            return (
              event.status === 'CANCELLED' ||
              event.status === 'IN_PREPARATION' ||
              event.status === 'COMPLETED'
            );
          }),
          this.withDestroy(),
        )
        .subscribe(() => this.handleInventoryInvalidation());
    }
  }

  /**
   * Actualiza el indicador de visibilidad de la vista de inventario.
   */
  setViewActive(active: boolean): void {
    this.isViewActive.set(active);
  }

  /**
   * Invalida la validez de la caché en memoria sin blanquear la vista de usuario.
   */
  invalidateCache(): void {
    this.isLoaded.set(false);
    this.isLowStockLoaded.set(false);
  }

  /**
   * Reacciona ante eventos de dominio de pedidos para refrescar o invalidar inventario según la visibilidad.
   */
  handleInventoryInvalidation(): void {
    if (!this.tokenService.hasValidToken()) {
      return;
    }

    // 1. Si la vista de inventario está activa, refrescamos el inventario completo inmediatamente
    if (this.isViewActive()) {
      if (this.inFlightInventory$) {
        this.hasPendingRefresh = true;
        return;
      }
      this.getStoreInventory(true).subscribe({ error: () => {} });
      return;
    }

    // 2. Si la vista de inventario NO está activa, invalidamos la caché general
    this.isLoaded.set(false);

    // 3. Si las alertas de stock bajo están cargadas en memoria (sidebar o dashboard), las refrescamos
    if (this.isLowStockLoaded() || this.lowStock().length > 0) {
      if (this.inFlightLowStock$) {
        this.hasPendingLowStockRefresh = true;
        return;
      }
      this.getLowStockInventory(true).subscribe({ error: () => {} });
    }
  }

  /**
   * Garantiza la coherencia de la sesión activa del usuario.
   * Si el token no existe, expiró o cambió de usuario, invalida y limpia el caché de inmediato.
   */
  private ensureActiveSession(): string | null {
    const activeUserId = this.tokenService.getUserId();
    if (!activeUserId || !this.tokenService.hasValidToken()) {
      if (this.currentUserId !== null || this.inventory().length > 0 || this.lowStock().length > 0) {
        this.clearCache();
      }
      return null;
    }

    if (this.currentUserId !== null && this.currentUserId !== activeUserId) {
      this.clearCache();
    }

    this.currentUserId = activeUserId;
    return activeUserId;
  }

  /**
   * 1. GET /api/v1/inventory
   * Consulta el inventario general de todas las variantes de la tienda.
   * Aplica estrategia Cache-First y deduplica llamadas concurrentes en tránsito.
   */
  getStoreInventory(forceRefresh = false): Observable<InventoryResponse[]> {
    const activeUserId = this.ensureActiveSession();
    if (!activeUserId) {
      return of([]);
    }

    const requestSeq = ++this.requestSequence;
    const requestUserId = activeUserId;
    const requestToken = this.tokenService.getToken();

    if (this.isLoaded() && !forceRefresh) {
      return of(this.inventory());
    }

    if (this.inFlightInventory$) {
      if (forceRefresh) {
        this.hasPendingRefresh = true;
      }
      return this.inFlightInventory$;
    }

    if (this.isLoaded() && this.inventory().length > 0) {
      this.isRefreshing.set(true);
    } else {
      this.isLoading.set(true);
    }
    this.error.set(null);

    this.inFlightInventory$ = this.http.get<InventoryResponse[]>(this.baseUrl).pipe(
      tap((data) => {
        // Ignorar respuesta si la sesión cambió o expiró mientras la petición estaba en tránsito
        if (
          requestSeq !== this.requestSequence ||
          this.currentUserId !== requestUserId ||
          this.tokenService.getToken() !== requestToken ||
          !this.tokenService.hasValidToken()
        ) {
          return;
        }

        const items = data || [];
        this.inventory.set(items);
        this.isLoaded.set(true);
        this.error.set(null);

        // Prellenar lowStock coherentemente a partir del inventario completo
        this.lowStock.set(items.filter((item) => item.isLowStock));
        this.isLowStockLoaded.set(true);

        const storeId = this.storeService?.currentStore()?.id;
        if (storeId) {
          this.invalidationBus?.dispatchInventoryChanged?.({
            storeId,
            items,
            reason: 'INVENTORY_LOADED',
            source: 'API_SYNC',
          });
        }
      }),
      catchError((err) => {
        if (
          requestSeq === this.requestSequence &&
          this.currentUserId === requestUserId &&
          this.tokenService.hasValidToken()
        ) {
          const errorMsg = err?.message || 'Error al consultar inventario de la tienda.';
          this.error.set(errorMsg);
        }
        return throwError(() => err);
      }),
      finalize(() => {
        this.isLoading.set(false);
        this.isRefreshing.set(false);
        this.inFlightInventory$ = null;

        if (this.hasPendingRefresh) {
          this.hasPendingRefresh = false;
          if (this.tokenService.hasValidToken()) {
            if (this.isViewActive()) {
              this.getStoreInventory(true).subscribe({ error: () => {} });
            } else {
              this.isLoaded.set(false);
            }
          }
        }
      }),
      shareReplay({ bufferSize: 1, refCount: true })
    );

    return this.inFlightInventory$;
  }

  /**
   * 2. GET /api/v1/inventory/variants/{variantId}
   * Consulta el estado de inventario de una variante específica.
   * Sincroniza la respuesta en el estado local de variantes.
   */
  getVariantInventory(variantId: string): Observable<InventoryResponse> {
    const activeUserId = this.ensureActiveSession();
    if (!activeUserId) {
      return of({} as InventoryResponse);
    }
    const requestUserId = activeUserId;
    const requestToken = this.tokenService.getToken();

    return this.http.get<InventoryResponse>(`${this.baseUrl}/variants/${variantId}`).pipe(
      tap((item) => {
        if (
          this.currentUserId !== requestUserId ||
          this.tokenService.getToken() !== requestToken ||
          !this.tokenService.hasValidToken()
        ) {
          return;
        }
        if (item) {
          this.upsertLocalItem(item);
        }
      }),
      catchError((err) => {
        return throwError(() => err);
      })
    );
  }

  /**
   * 3. GET /api/v1/inventory/low-stock
   * Consulta las variantes que se encuentran en umbral de alerta de stock bajo.
   * Aplica estrategia Cache-First y deduplicación en tránsito.
   */
  getLowStockInventory(forceRefresh = false): Observable<InventoryResponse[]> {
    const activeUserId = this.ensureActiveSession();
    if (!activeUserId) {
      return of([]);
    }

    const requestSeq = ++this.lowStockRequestSequence;
    const requestUserId = activeUserId;
    const requestToken = this.tokenService.getToken();

    if (this.isLowStockLoaded() && !forceRefresh) {
      return of(this.lowStock());
    }

    if (this.inFlightLowStock$) {
      if (forceRefresh) {
        this.hasPendingLowStockRefresh = true;
      }
      return this.inFlightLowStock$;
    }

    this.isLowStockLoading.set(true);

    this.inFlightLowStock$ = this.http.get<InventoryResponse[]>(`${this.baseUrl}/low-stock`).pipe(
      tap((data) => {
        if (
          requestSeq !== this.lowStockRequestSequence ||
          this.currentUserId !== requestUserId ||
          this.tokenService.getToken() !== requestToken ||
          !this.tokenService.hasValidToken()
        ) {
          return;
        }

        const lowStockItems = data || [];
        this.lowStock.set(lowStockItems);
        this.isLowStockLoaded.set(true);

        // Si el inventario general ya estaba cargado, sincronizar coherentemente los datos actualizados
        if (this.isLoaded()) {
          const lowStockMap = new Map(lowStockItems.map((i) => [i.variantId, i]));
          this.inventory.update((current) =>
            current.map((item) => {
              const freshLowStock = lowStockMap.get(item.variantId);
              if (freshLowStock) {
                return freshLowStock;
              }
              return {
                ...item,
                isLowStock: false,
              };
            })
          );
        }
      }),
      catchError((err) => {
        return throwError(() => err);
      }),
      finalize(() => {
        this.isLowStockLoading.set(false);
        this.inFlightLowStock$ = null;

        if (this.hasPendingLowStockRefresh) {
          this.hasPendingLowStockRefresh = false;
          if (
            this.tokenService.hasValidToken() &&
            (this.isLowStockLoaded() || this.lowStock().length > 0)
          ) {
            this.getLowStockInventory(true).subscribe({ error: () => {} });
          }
        }
      }),
      shareReplay({ bufferSize: 1, refCount: true })
    );

    return this.inFlightLowStock$;
  }

  /**
   * 4. PUT /api/v1/inventory/variants/{variantId}/stock
   * Configura o ajusta la cantidad física absoluta de una variante.
   * Aplica actualización optimista inmediata en 0ms y rollback transparente con retry si la red falla.
   */
  updateStock(
    variantId: string,
    request: UpdateStockRequest | number
  ): Observable<InventoryResponse> {
    const activeUserId = this.ensureActiveSession();
    if (!activeUserId) {
      return of({} as InventoryResponse);
    }
    const requestUserId = activeUserId;
    const requestToken = this.tokenService.getToken();

    const payload: UpdateStockRequest =
      typeof request === 'number' ? { quantity: request } : request;

    this.addMutatingVariantId(variantId);

    // 0ms Optimistic UI: captura snapshot atómico por ID y actualiza señal local inmediatamente
    const previousItem = this.inventory().find((i) => i.variantId === variantId);
    const previousLowStockItem = this.lowStock().find((i) => i.variantId === variantId);
    const targetItem = previousItem ?? previousLowStockItem;

    if (targetItem) {
      const newQty = payload.quantity;
      const reserved = targetItem.reservedQuantity ?? 0;
      const available = Math.max(0, newQty - reserved);
      const isLowStock =
        targetItem.lowStockThreshold !== null && targetItem.lowStockThreshold !== undefined
          ? newQty <= targetItem.lowStockThreshold
          : false;

      const optimisticItem: InventoryResponse = {
        ...targetItem,
        physicalQuantity: newQty,
        availableQuantity: available,
        isLowStock,
        inventoryStatus: 'CONFIGURED',
      };

      this.upsertLocalItem(optimisticItem);
    }

    return this.http
      .put<InventoryResponse>(`${this.baseUrl}/variants/${variantId}/stock`, payload)
      .pipe(
        tap((updatedItem) => {
          if (
            this.currentUserId !== requestUserId ||
            this.tokenService.getToken() !== requestToken ||
            !this.tokenService.hasValidToken()
          ) {
            return;
          }
          if (updatedItem) {
            this.upsertLocalItem(updatedItem);
            this.emitInventoryChanged(updatedItem);
          }
        }),
        catchError((err) => {
          // Rollback atómico por variantId sin pisar mutaciones concurrentes
          this.rollbackLocalItem(variantId, previousItem, previousLowStockItem);

          this.toastService?.errorWithAction(
            'No se pudo sincronizar el stock con el servidor.',
            {
              label: 'Reintentar',
              run: () => {
                this.updateStock(variantId, payload).subscribe({ error: () => {} });
              },
            },
            'Error de Sincronización',
          );

          return throwError(() => err);
        }),
        finalize(() => {
          this.removeMutatingVariantId(variantId);
        })
      );
  }

  /**
   * 5. PATCH /api/v1/inventory/variants/{variantId}/threshold
   * Configura o actualiza el umbral de alerta de stock bajo (o null para desactivarlo).
   * Aplica actualización optimista inmediata en 0ms y rollback transparente con retry si la red falla.
   */
  updateThreshold(
    variantId: string,
    request: UpdateThresholdRequest | number | null
  ): Observable<InventoryResponse> {
    const activeUserId = this.ensureActiveSession();
    if (!activeUserId) {
      return of({} as InventoryResponse);
    }
    const requestUserId = activeUserId;
    const requestToken = this.tokenService.getToken();

    const payload: UpdateThresholdRequest =
      typeof request === 'object' && request !== null
        ? request
        : { lowStockThreshold: request };

    this.addMutatingVariantId(variantId);

    // 0ms Optimistic UI: captura snapshot atómico por ID y actualiza señal local inmediatamente
    const previousItem = this.inventory().find((i) => i.variantId === variantId);
    const previousLowStockItem = this.lowStock().find((i) => i.variantId === variantId);
    const targetItem = previousItem ?? previousLowStockItem;

    if (targetItem) {
      const newThreshold = payload.lowStockThreshold;
      const physical = targetItem.physicalQuantity ?? 0;
      const isLowStock =
        newThreshold !== null && newThreshold !== undefined
          ? physical <= newThreshold
          : false;

      const optimisticItem: InventoryResponse = {
        ...targetItem,
        lowStockThreshold: newThreshold,
        isLowStock,
      };

      this.upsertLocalItem(optimisticItem);
    }

    return this.http
      .patch<InventoryResponse>(`${this.baseUrl}/variants/${variantId}/threshold`, payload)
      .pipe(
        tap((updatedItem) => {
          if (
            this.currentUserId !== requestUserId ||
            this.tokenService.getToken() !== requestToken ||
            !this.tokenService.hasValidToken()
          ) {
            return;
          }
          if (updatedItem) {
            this.upsertLocalItem(updatedItem);
            this.emitInventoryChanged(updatedItem);
          }
        }),
        catchError((err) => {
          // Rollback atómico por variantId sin pisar mutaciones concurrentes
          this.rollbackLocalItem(variantId, previousItem, previousLowStockItem);

          this.toastService?.errorWithAction(
            'No se pudo sincronizar el umbral de existencias con el servidor.',
            {
              label: 'Reintentar',
              run: () => {
                this.updateThreshold(variantId, payload).subscribe({ error: () => {} });
              },
            },
            'Error de Sincronización',
          );

          return throwError(() => err);
        }),
        finalize(() => {
          this.removeMutatingVariantId(variantId);
        })
      );
  }

  private rollbackLocalItem(
    variantId: string,
    previousItem?: InventoryResponse,
    previousLowStockItem?: InventoryResponse,
  ): void {
    if (this.isLoaded()) {
      this.inventory.update((current) =>
        previousItem
          ? current.map((i) => (i.variantId === variantId ? previousItem : i))
          : current.filter((i) => i.variantId !== variantId),
      );
    }

    this.lowStock.update((current) => {
      if (previousLowStockItem) {
        const exists = current.some((i) => i.variantId === variantId);
        return exists
          ? current.map((i) => (i.variantId === variantId ? previousLowStockItem : i))
          : [...current, previousLowStockItem];
      }
      return current.filter((i) => i.variantId !== variantId);
    });
  }

  /**
   * Actualiza o inserta un registro de inventario en el estado en memoria,
   * manteniendo la sincronización entre inventory() y lowStock().
   */
  private upsertLocalItem(item: InventoryResponse): void {
    if (this.isLoaded()) {
      this.inventory.update((current) => {
        const index = current.findIndex((i) => i.variantId === item.variantId);
        if (index >= 0) {
          const next = [...current];
          next[index] = item;
          return next;
        }
        return [...current, item];
      });
    }

    // Sincronización reactiva bidireccional de la señal lowStock
    this.lowStock.update((current) => {
      const exists = current.some((i) => i.variantId === item.variantId);
      if (item.isLowStock) {
        if (exists) {
          return current.map((i) => (i.variantId === item.variantId ? item : i));
        }
        return [...current, item];
      } else if (exists) {
        return current.filter((i) => i.variantId !== item.variantId);
      }
      return current;
    });
  }

  setSearchQuery(query: string): void {
    this.searchQuery.set(query);
  }

  setStatusFilter(filter: InventoryFilterStatus): void {
    this.statusFilter.set(filter);
  }

  clearFilters(): void {
    this.searchQuery.set('');
    this.statusFilter.set('ALL');
  }

  /**
   * Limpia toda la memoria reactiva, estados de carga y peticiones en tránsito.
   * Usado en logout o alternancia de usuario autenticado.
   */
  clearCache(): void {
    this.requestSequence++;
    this.lowStockRequestSequence++;
    this.hasPendingRefresh = false;
    this.hasPendingLowStockRefresh = false;
    this.inFlightInventory$ = null;
    this.inFlightLowStock$ = null;
    this.currentUserId = null;

    this.inventory.set([]);
    this.lowStock.set([]);
    this.isLoading.set(false);
    this.isLoaded.set(false);
    this.isLowStockLoading.set(false);
    this.isLowStockLoaded.set(false);
    this.isRefreshing.set(false);
    this.mutatingVariantIds.set(new Set());
    this.error.set(null);
    this.searchQuery.set('');
    this.statusFilter.set('ALL');
  }
}
