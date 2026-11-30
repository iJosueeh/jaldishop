import { HttpClient, HttpParams } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../environments/environment';
import {
  CapacityConfiguration,
  CapacityException,
  CreateCapacityConfigRequest,
  CreateCapacityExceptionRequest,
  MerchantStoreCapacityOccupancy,
  UpdateCapacityConfigRequest,
  UpdateCapacityExceptionRequest,
} from '../models/capacity.models';
import { StoreService } from './store.service';
import { StompService } from './stomp.service';
import { OrderService } from './order.service';
import { InvalidationBusService } from './invalidation-bus.service';
import { getLimaTimeParts, getOperatingDateLima } from '../utils/date.utils';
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
  switchMap,
  tap,
  throwError,
} from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class CapacityService {
  private readonly http = inject(HttpClient);
  private readonly storeService = inject(StoreService);
  private readonly stompService = inject(StompService, { optional: true });
  private readonly orderService = inject(OrderService, { optional: true });
  private readonly invalidationBus = inject(InvalidationBusService, { optional: true });
  private readonly destroyRef = inject(DestroyRef, { optional: true });

  private readonly baseUrl = `${environment.apiUrl}/capacity-configurations`;
  private readonly exceptionsUrl = `${environment.apiUrl}/capacity-exceptions`;
  private readonly merchantsUrl = `${environment.apiUrl}/merchants/stores`;

  private readonly isLoaded = signal<boolean>(false);
  private readonly areExceptionsLoaded = signal<boolean>(false);

  readonly exceptions = signal<CapacityException[]>([]);
  readonly isLoadingExceptions = signal<boolean>(false);
  readonly isRefreshingExceptions = signal<boolean>(false);
  readonly initialLoadingExceptions = computed(
    () => this.isLoadingExceptions() && !this.areExceptionsLoaded() && this.exceptions().length === 0,
  );
  readonly configurations = signal<CapacityConfiguration[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly isRefreshing = signal<boolean>(false);
  readonly initialLoading = computed(
    () => this.isLoading() && !this.isLoaded() && this.configurations().length === 0,
  );
  readonly mutatingIds = signal<Set<string>>(new Set());

  isMutating(id: string): boolean {
    return this.mutatingIds().has(id);
  }

  // Signals para ocupación real respaldada por backend (PR 5)
  readonly dailyOccupancy = signal<MerchantStoreCapacityOccupancy | null>(null);
  readonly isLoadingOccupancy = signal<boolean>(false);
  readonly occupancyError = signal<string | null>(null);
  readonly isOccupancyOutdated = signal<boolean>(false);

  // Computed unificados para consumidores (Dashboard, Orders, Sidebar) con verificación multitienda
  readonly todayOccupied = computed<number | null>(() => {
    const occ = this.dailyOccupancy();
    const currStoreId = this.storeService.currentStore()?.id;
    if (!occ || (currStoreId && occ.storeId !== currStoreId)) {
      return null;
    }
    return occ.occupiedCapacity;
  });

  readonly todayAvailable = computed<number | null>(() => {
    const occ = this.dailyOccupancy();
    const currStoreId = this.storeService.currentStore()?.id;
    if (!occ || (currStoreId && occ.storeId !== currStoreId)) {
      return null;
    }
    return occ.availableCapacity;
  });

  readonly todayOccupancyPercentage = computed<number | null>(() => {
    const occ = this.dailyOccupancy();
    const currStoreId = this.storeService.currentStore()?.id;
    if (!occ || (currStoreId && occ.storeId !== currStoreId)) {
      return null;
    }
    return occ.occupancyPercentage;
  });

  readonly isTodayClosedReal = computed<boolean>(() => {
    const occ = this.dailyOccupancy();
    const currStoreId = this.storeService.currentStore()?.id;
    if (!occ || (currStoreId && occ.storeId !== currStoreId)) {
      return this.isTodayClosed();
    }
    return occ.isClosed;
  });

  readonly todayEffectiveCapacityReal = computed<number>(() => {
    const occ = this.dailyOccupancy();
    const currStoreId = this.storeService.currentStore()?.id;
    if (!occ || (currStoreId && occ.storeId !== currStoreId)) {
      return this.todayEffectiveCapacity();
    }
    return occ.effectiveCapacity;
  });

  private inFlightOccupancy$: Observable<MerchantStoreCapacityOccupancy | null> | null = null;
  private inFlightOccupancyKey: string | null = null;
  private hasPendingOccupancyRefresh = false;
  private pendingOccupancyStoreId: string | null = null;
  private pendingOccupancyDate: string | null = null;
  private activeOccupancyRequestId = 0;

  private inFlightConfigs$: Observable<CapacityConfiguration[]> | null = null;
  private inFlightExceptions$: Observable<CapacityException[]> | null = null;

  constructor() {
    this.initRealtimeSubscriptions();
  }

  private withDestroy<T>(): MonoTypeOperatorFunction<T> {
    return this.destroyRef ? takeUntilDestroyed(this.destroyRef) : identity;
  }

  private addMutatingId(id: string): void {
    this.mutatingIds.update((set) => {
      const next = new Set(set);
      next.add(id);
      return next;
    });
  }

  private removeMutatingId(id: string): void {
    this.mutatingIds.update((set) => {
      if (!set.has(id)) return set;
      const next = new Set(set);
      next.delete(id);
      return next;
    });
  }

  private dispatchLocalCapacityUpdate(): void {
    const storeId = this.storeService.currentStore()?.id;
    if (storeId) {
      this.invalidationBus?.dispatchCapacityUpdated?.({
        storeId,
        date: getOperatingDateLima(),
        source: 'LOCAL_MUTATION',
      });
    }
  }

  private initRealtimeSubscriptions(): void {
    if (this.invalidationBus) {
      this.invalidationBus.sessionCleared$
        ?.pipe(this.withDestroy())
        .subscribe(() => this.clearCache());

      const occupancyTriggers$: Observable<unknown>[] = [
        this.invalidationBus.orderCreated$.pipe(
          filter((event) => {
            const currentStoreId = this.storeService.currentStore()?.id;
            return !!currentStoreId && event.storeId === currentStoreId;
          }),
        ),
        this.invalidationBus.orderMutated$.pipe(
          filter((event) => {
            if (event.source === 'OPTIMISTIC') return false;
            const currentStoreId = this.storeService.currentStore()?.id;
            if (!currentStoreId || event.storeId !== currentStoreId) return false;
            return this.dailyOccupancy() !== null || this.isLoadingOccupancy();
          }),
        ),
        this.invalidationBus.capacityUpdated$.pipe(
          filter((event) => {
            const currentStoreId = this.storeService.currentStore()?.id;
            if (!currentStoreId || event.storeId !== currentStoreId) return false;
            if (event.source === 'LOCAL_MUTATION') {
              return this.dailyOccupancy() !== null || this.isLoadingOccupancy();
            }
            return true;
          }),
        ),
        this.invalidationBus.reconnected$.pipe(
          filter(() => !!this.storeService.currentStore()?.id),
        ),
        this.invalidationBus.cacheInvalidated$.pipe(
          filter(
            (event) =>
              (event.module === 'CAPACITY' || event.module === 'ALL') &&
              !!this.storeService.currentStore()?.id,
          ),
        ),
      ];

      merge(...occupancyTriggers$)
        .pipe(this.withDestroy())
        .subscribe(() => {
          const currentStoreId = this.storeService.currentStore()?.id;
          if (currentStoreId) {
            this.loadDailyOccupancy(currentStoreId, undefined, true).subscribe({ error: () => {} });
          }
        });
    }

    if (this.stompService) {
      this.stompService.orderConfirmed$
        .pipe(
          filter((event) => {
            const currentStoreId = this.storeService.currentStore()?.id;
            return !!currentStoreId && event.storeId === currentStoreId;
          }),
          this.withDestroy(),
        )
        .subscribe(() => {
          const currentStoreId = this.storeService.currentStore()?.id;
          if (currentStoreId) {
            this.loadDailyOccupancy(currentStoreId, undefined, true).subscribe({ error: () => {} });
          }
        });

      this.stompService.reconnected$
        .pipe(this.withDestroy())
        .subscribe(() => {
          const currentStoreId = this.storeService.currentStore()?.id;
          if (currentStoreId) {
            this.loadDailyOccupancy(currentStoreId, undefined, true).subscribe({ error: () => {} });
          }
        });
    }

    if (this.orderService) {
      this.orderService.orderMutated$
        .pipe(
          filter((event) => {
            const currentStoreId = this.storeService.currentStore()?.id;
            if (!currentStoreId || event.storeId !== currentStoreId) return false;
            return this.dailyOccupancy() !== null || this.isLoadingOccupancy();
          }),
          this.withDestroy(),
        )
        .subscribe(() => {
          const currentStoreId = this.storeService.currentStore()?.id;
          if (currentStoreId) {
            this.loadDailyOccupancy(currentStoreId, undefined, true).subscribe({ error: () => {} });
          }
        });
    }
  }

  readonly todayConfigurations = computed(() => {
    const todayDate = new Date();
    const parts = getLimaTimeParts(todayDate);
    const limaDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0));
    const currentDayOfWeek = limaDate.getUTCDay();
    return this.configurations().filter(
      (c) => c.dayOfWeek === currentDayOfWeek && c.status === 'ACTIVE',
    );
  });

  readonly todayTotalCapacity = computed(() => {
    return this.todayConfigurations().reduce((acc, c) => acc + c.maxCapacity, 0);
  });

  readonly todayException = computed<CapacityException | null>(() => {
    const todayStr = this.getTodayDateString();
    const allToday = this.exceptions().filter((e) => e.serviceDate === todayStr && e.status === 'ACTIVE');
    if (allToday.length === 0) return null;

    // Priorizar excepción de todo el día si existe
    const allDayExc = allToday.find((e) => !e.startTime && !e.endTime);
    return allDayExc || allToday[0];
  });

  readonly isTodayClosed = computed<boolean>(() => {
    const exc = this.todayException();
    if (exc) {
      return exc.exceptionCapacity === 0;
    }
    return this.todayConfigurations().length === 0 || this.todayTotalCapacity() === 0;
  });

  readonly todayEffectiveCapacity = computed<number>(() => {
    const todayExc = this.todayException();
    if (todayExc) {
      return todayExc.exceptionCapacity;
    }
    return this.todayTotalCapacity();
  });

  getConfigurations(forceRefresh = false): Observable<CapacityConfiguration[]> {
    if (this.isLoaded() && !forceRefresh) {
      return of(this.configurations());
    }

    if (!forceRefresh && this.inFlightConfigs$) {
      return this.inFlightConfigs$;
    }

    if (this.isLoaded() && this.configurations().length > 0) {
      this.isRefreshing.set(true);
    } else {
      this.isLoading.set(true);
    }

    const req$ = this.http.get<CapacityConfiguration[]>(this.baseUrl).pipe(
      tap({
        next: (config) => {
          this.configurations.set(config);
          this.isLoaded.set(true);
          this.isLoading.set(false);
          this.isRefreshing.set(false);
        },
        error: () => {
          this.isLoading.set(false);
          this.isRefreshing.set(false);
        },
      }),
      finalize(() => {
        if (this.inFlightConfigs$ === req$) {
          this.inFlightConfigs$ = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    if (!forceRefresh) {
      this.inFlightConfigs$ = req$;
    }

    return req$;
  }

  createConfiguration(request: CreateCapacityConfigRequest): Observable<CapacityConfiguration> {
    return this.http.post<CapacityConfiguration>(this.baseUrl, request).pipe(
      tap((created) => {
        this.configurations.update((list) => [...list, created]);
        this.dispatchLocalCapacityUpdate();
      }),
    );
  }

  updateConfiguration(
    id: string,
    request: UpdateCapacityConfigRequest,
  ): Observable<CapacityConfiguration> {
    return this.http.put<CapacityConfiguration>(`${this.baseUrl}/${id}`, request).pipe(
      tap((updated) => {
        this.configurations.update((list) => list.map((item) => (item.id === id ? updated : item)));
        this.dispatchLocalCapacityUpdate();
      }),
    );
  }

  activateConfiguration(id: string): Observable<CapacityConfiguration> {
    const previousItem = this.configurations().find((item) => item.id === id);
    this.addMutatingId(id);
    if (previousItem) {
      this.configurations.update((list) =>
        list.map((item) => (item.id === id ? { ...item, status: 'ACTIVE' } : item)),
      );
    }
    return this.http.patch<CapacityConfiguration>(`${this.baseUrl}/${id}/activate`, {}).pipe(
      tap((updated) => {
        this.configurations.update((list) => list.map((item) => (item.id === id ? updated : item)));
        this.dispatchLocalCapacityUpdate();
      }),
      catchError((err) => {
        if (previousItem) {
          this.configurations.update((list) =>
            list.map((item) => (item.id === id ? previousItem : item)),
          );
        }
        return throwError(() => err);
      }),
      finalize(() => this.removeMutatingId(id)),
    );
  }

  deactivateConfiguration(id: string): Observable<CapacityConfiguration> {
    const previousItem = this.configurations().find((item) => item.id === id);
    this.addMutatingId(id);
    if (previousItem) {
      this.configurations.update((list) =>
        list.map((item) => (item.id === id ? { ...item, status: 'INACTIVE' } : item)),
      );
    }
    return this.http.patch<CapacityConfiguration>(`${this.baseUrl}/${id}/deactivate`, {}).pipe(
      tap((updated) => {
        this.configurations.update((list) => list.map((item) => (item.id === id ? updated : item)));
        this.dispatchLocalCapacityUpdate();
      }),
      catchError((err) => {
        if (previousItem) {
          this.configurations.update((list) =>
            list.map((item) => (item.id === id ? previousItem : item)),
          );
        }
        return throwError(() => err);
      }),
      finalize(() => this.removeMutatingId(id)),
    );
  }

  getExceptions(forceRefresh = false): Observable<CapacityException[]> {
    if (this.areExceptionsLoaded() && !forceRefresh) {
      return of(this.exceptions());
    }

    if (!forceRefresh && this.inFlightExceptions$) {
      return this.inFlightExceptions$;
    }

    if (this.areExceptionsLoaded() && this.exceptions().length > 0) {
      this.isRefreshingExceptions.set(true);
    } else {
      this.isLoadingExceptions.set(true);
    }

    const req$ = this.http.get<CapacityException[]>(this.exceptionsUrl).pipe(
      tap({
        next: (list) => {
          this.exceptions.set(list);
          this.areExceptionsLoaded.set(true);
          this.isLoadingExceptions.set(false);
          this.isRefreshingExceptions.set(false);
        },
        error: () => {
          this.isLoadingExceptions.set(false);
          this.isRefreshingExceptions.set(false);
        },
      }),
      finalize(() => {
        if (this.inFlightExceptions$ === req$) {
          this.inFlightExceptions$ = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    if (!forceRefresh) {
      this.inFlightExceptions$ = req$;
    }

    return req$;
  }

  createException(request: CreateCapacityExceptionRequest): Observable<CapacityException> {
    return this.http.post<CapacityException>(this.exceptionsUrl, request).pipe(
      tap((created) => {
        this.exceptions.update((list) => [...list, created]);
        this.dispatchLocalCapacityUpdate();
      }),
    );
  }

  updateException(
    id: string,
    request: UpdateCapacityExceptionRequest,
  ): Observable<CapacityException> {
    return this.http.put<CapacityException>(`${this.exceptionsUrl}/${id}`, request).pipe(
      tap((updated) => {
        this.exceptions.update((list) => list.map((item) => (item.id === id ? updated : item)));
        this.dispatchLocalCapacityUpdate();
      }),
    );
  }

  activateException(id: string): Observable<CapacityException> {
    const previousItem = this.exceptions().find((item) => item.id === id);
    this.addMutatingId(id);
    if (previousItem) {
      this.exceptions.update((list) =>
        list.map((item) => (item.id === id ? { ...item, status: 'ACTIVE' } : item)),
      );
    }
    return this.http.patch<CapacityException>(`${this.exceptionsUrl}/${id}/activate`, {}).pipe(
      tap((updated) => {
        this.exceptions.update((list) => list.map((item) => (item.id === id ? updated : item)));
        this.dispatchLocalCapacityUpdate();
      }),
      catchError((err) => {
        if (previousItem) {
          this.exceptions.update((list) =>
            list.map((item) => (item.id === id ? previousItem : item)),
          );
        }
        return throwError(() => err);
      }),
      finalize(() => this.removeMutatingId(id)),
    );
  }

  deactivateException(id: string): Observable<CapacityException> {
    const previousItem = this.exceptions().find((item) => item.id === id);
    this.addMutatingId(id);
    if (previousItem) {
      this.exceptions.update((list) =>
        list.map((item) => (item.id === id ? { ...item, status: 'INACTIVE' } : item)),
      );
    }
    return this.http.patch<CapacityException>(`${this.exceptionsUrl}/${id}/deactivate`, {}).pipe(
      tap((updated) => {
        this.exceptions.update((list) => list.map((item) => (item.id === id ? updated : item)));
        this.dispatchLocalCapacityUpdate();
      }),
      catchError((err) => {
        if (previousItem) {
          this.exceptions.update((list) =>
            list.map((item) => (item.id === id ? previousItem : item)),
          );
        }
        return throwError(() => err);
      }),
      finalize(() => this.removeMutatingId(id)),
    );
  }

  deleteConfiguration(id: string): Observable<{ id: string; action: string; message: string }> {
    this.addMutatingId(id);
    return this.http
      .delete<{ id: string; action: string; message: string }>(`${this.baseUrl}/${id}`)
      .pipe(
        tap(() => {
          this.configurations.update((list) => list.filter((item) => item.id !== id));
          this.dispatchLocalCapacityUpdate();
        }),
        finalize(() => this.removeMutatingId(id)),
      );
  }

  deleteException(id: string): Observable<{ id: string; action: string; message: string }> {
    this.addMutatingId(id);
    return this.http
      .delete<{ id: string; action: string; message: string }>(`${this.exceptionsUrl}/${id}`)
      .pipe(
        tap(() => {
          this.exceptions.update((list) => list.filter((item) => item.id !== id));
          this.dispatchLocalCapacityUpdate();
        }),
        finalize(() => this.removeMutatingId(id)),
      );
  }

  // =========================================================================
  // Métodos de Ocupación Real para Comerciantes (PR 5)
  // =========================================================================

  getStoreCapacityOccupancy(
    storeId: string,
    date?: string,
  ): Observable<MerchantStoreCapacityOccupancy> {
    const url = `${this.merchantsUrl}/${storeId}/capacity/occupancy`;
    let params = new HttpParams();
    if (date) {
      params = params.set('date', date);
    }
    return this.http.get<MerchantStoreCapacityOccupancy>(url, { params });
  }

  loadDailyOccupancy(
    storeId?: string,
    date?: string,
    force = false,
  ): Observable<MerchantStoreCapacityOccupancy | null> {
    const targetStoreId = storeId ?? this.storeService.currentStore()?.id;
    const targetDate = date ?? getOperatingDateLima();

    if (!targetStoreId) {
      return this.storeService.getMyStore().pipe(
        switchMap((store) => {
          if (!store?.id) {
            this.isLoadingOccupancy.set(false);
            return of(null);
          }
          return this.fetchOccupancyDeduplicated(store.id, targetDate, force);
        }),
        catchError((err) => {
          this.isLoadingOccupancy.set(false);
          this.occupancyError.set(err?.message ?? 'Error al cargar capacidad');
          return of(null);
        }),
      );
    }

    return this.fetchOccupancyDeduplicated(targetStoreId, targetDate, force);
  }

  private fetchOccupancyDeduplicated(
    storeId: string,
    date: string,
    force: boolean,
  ): Observable<MerchantStoreCapacityOccupancy | null> {
    const cacheKey = `${storeId}_${date}`;
    if (this.inFlightOccupancy$ && this.inFlightOccupancyKey === cacheKey) {
      if (force) {
        this.hasPendingOccupancyRefresh = true;
        this.pendingOccupancyStoreId = storeId;
        this.pendingOccupancyDate = date;
      }
      return this.inFlightOccupancy$;
    }

    this.inFlightOccupancyKey = cacheKey;
    this.inFlightOccupancy$ = this.fetchOccupancyHttp(storeId, date).pipe(
      shareReplay({ bufferSize: 1, refCount: true }),
      finalize(() => {
        if (this.inFlightOccupancyKey === cacheKey) {
          this.inFlightOccupancy$ = null;
          this.inFlightOccupancyKey = null;
          if (this.hasPendingOccupancyRefresh) {
            const pStore = this.pendingOccupancyStoreId;
            const pDate = this.pendingOccupancyDate;
            this.hasPendingOccupancyRefresh = false;
            this.pendingOccupancyStoreId = null;
            this.pendingOccupancyDate = null;
            if (pStore && pDate && this.storeService.currentStore()?.id === pStore) {
              this.fetchOccupancyDeduplicated(pStore, pDate, false).subscribe({ error: () => {} });
            }
          }
        }
      }),
    );
    return this.inFlightOccupancy$;
  }

  private fetchOccupancyHttp(
    storeId: string,
    date: string,
  ): Observable<MerchantStoreCapacityOccupancy | null> {
    const requestId = ++this.activeOccupancyRequestId;
    this.isLoadingOccupancy.set(true);

    return this.getStoreCapacityOccupancy(storeId, date).pipe(
      tap({
        next: (occupancy) => {
          const currentStoreId = this.storeService.currentStore()?.id;
          if (
            requestId !== this.activeOccupancyRequestId ||
            (currentStoreId && currentStoreId !== storeId)
          ) {
            return;
          }
          this.dailyOccupancy.set(occupancy);
          this.occupancyError.set(null);
          this.isLoadingOccupancy.set(false);
        },
        error: (err) => {
          if (requestId === this.activeOccupancyRequestId) {
            this.occupancyError.set(err?.message ?? 'Error al cargar ocupación');
            this.isLoadingOccupancy.set(false);
          }
        },
      }),
      catchError((err) => {
        if (requestId === this.activeOccupancyRequestId) {
          this.occupancyError.set(err?.message ?? 'Error al cargar ocupación');
          this.isLoadingOccupancy.set(false);
        }
        return of(null);
      }),
    );
  }

  clearCache(): void {
    this.configurations.set([]);
    this.isLoaded.set(false);
    this.isLoading.set(false);
    this.isRefreshing.set(false);
    this.exceptions.set([]);
    this.areExceptionsLoaded.set(false);
    this.isLoadingExceptions.set(false);
    this.isRefreshingExceptions.set(false);
    this.mutatingIds.set(new Set());
    this.dailyOccupancy.set(null);
    this.occupancyError.set(null);
    this.isLoadingOccupancy.set(false);
    this.inFlightOccupancy$ = null;
    this.inFlightOccupancyKey = null;
    this.hasPendingOccupancyRefresh = false;
    this.pendingOccupancyStoreId = null;
    this.pendingOccupancyDate = null;
    this.inFlightConfigs$ = null;
    this.inFlightExceptions$ = null;
    this.activeOccupancyRequestId++;
  }

  private getTodayDateString(): string {
    return getOperatingDateLima();
  }
}
