import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { CustomerFilterTab, CustomerKpis, StoreCustomer } from '../models/customer.models';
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
import { InvalidationBusService } from './invalidation-bus.service';
import { StoreService } from './store.service';

@Injectable({
  providedIn: 'root',
})
export class CustomerService {
  private readonly http = inject(HttpClient);
  private readonly invalidationBus = inject(InvalidationBusService, { optional: true });
  private readonly storeService = inject(StoreService, { optional: true });
  private readonly destroyRef = inject(DestroyRef, { optional: true });
  private readonly baseUrl = `${environment.apiUrl}/merchant/customers`;

  private readonly isLoaded = signal<boolean>(false);
  readonly customers = signal<StoreCustomer[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly isRefreshing = signal<boolean>(false);
  readonly initialLoading = computed(
    () => this.isLoading() && !this.isLoaded() && this.customers().length === 0,
  );
  readonly isOutdated = signal<boolean>(false);
  readonly isViewActive = signal<boolean>(false);
  readonly searchQuery = signal<string>('');
  readonly activeFilter = signal<CustomerFilterTab>('all');

  private loadedStoreId: string | null = null;
  private requestSequence = 0;
  private inFlightCustomers$: Observable<StoreCustomer[]> | null = null;

  constructor() {
    this.initEventSubscriptions();
  }

  private withDestroy<T>(): MonoTypeOperatorFunction<T> {
    return this.destroyRef ? takeUntilDestroyed(this.destroyRef) : identity;
  }

  private initEventSubscriptions(): void {
    if (!this.invalidationBus) return;

    this.invalidationBus.sessionCleared$
      ?.pipe(this.withDestroy())
      .subscribe(() => this.clearCache());

    const triggers$: Observable<unknown>[] = [
      this.invalidationBus.orderCreated$.pipe(
        filter((e) => {
          const activeStoreId = this.storeService?.currentStore()?.id;
          return !activeStoreId || e.storeId === activeStoreId;
        }),
      ),
      this.invalidationBus.orderMutated$.pipe(
        filter((e) => {
          if (e.source === 'OPTIMISTIC') return false;
          const activeStoreId = this.storeService?.currentStore()?.id;
          return !activeStoreId || e.storeId === activeStoreId;
        }),
      ),
      this.invalidationBus.reconnected$,
      this.invalidationBus.cacheInvalidated$.pipe(
        filter((e) => e.module === 'CUSTOMERS' || e.module === 'ALL'),
      ),
    ];

    merge(...triggers$)
      .pipe(auditTime(100), this.withDestroy())
      .subscribe(() => {
        if (this.isViewActive()) {
          const query = this.searchQuery().trim();
          this.loadCustomers(true, query || undefined).subscribe({ error: () => {} });
        } else if (this.isLoaded()) {
          this.isOutdated.set(true);
        }
      });
  }

  setViewActive(active: boolean): void {
    this.isViewActive.set(active);
  }

  readonly filteredCustomers = computed(() => {
    const list = this.customers();
    const filter = this.activeFilter();
    const query = this.searchQuery().trim().toLowerCase();

    return list.filter((c) => {
      // 1. Filtro por pestaña de segmento
      let matchesTab = true;
      if (filter === 'vip') {
        matchesTab = c.ordersCount >= 3;
      } else if (filter === 'frequent') {
        matchesTab = c.ordersCount === 2;
      } else if (filter === 'new') {
        matchesTab = c.ordersCount <= 1;
      }

      if (!matchesTab) {
        return false;
      }

      // 2. Filtro por búsqueda textual
      if (query.length > 0) {
        const fullName = `${c.firstName} ${c.lastName}`.toLowerCase();
        const email = c.email.toLowerCase();
        const phone = c.phone ? c.phone.toLowerCase() : '';
        return fullName.includes(query) || email.includes(query) || phone.includes(query);
      }

      return true;
    });
  });

  readonly kpis = computed<CustomerKpis>(() => {
    const list = this.customers();
    const totalCustomers = list.length;
    if (totalCustomers === 0) {
      return {
        totalCustomers: 0,
        repeatCustomersCount: 0,
        repeatPercentage: 0,
        averageTicketAmount: 0,
        totalSpentOverall: 0,
      };
    }

    const repeatCustomersCount = list.filter((c) => c.ordersCount >= 2).length;
    const repeatPercentage = Math.round((repeatCustomersCount / totalCustomers) * 100);

    const totalSpentOverall = list.reduce((acc, c) => acc + (c.totalSpentAmount || 0), 0);
    const totalOrdersOverall = list.reduce((acc, c) => acc + (c.ordersCount || 0), 0);
    const averageTicketAmount =
      totalOrdersOverall > 0 ? Number((totalSpentOverall / totalOrdersOverall).toFixed(2)) : 0;

    return {
      totalCustomers,
      repeatCustomersCount,
      repeatPercentage,
      averageTicketAmount,
      totalSpentOverall: Number(totalSpentOverall.toFixed(2)),
    };
  });

  loadCustomers(forceRefresh = false, query?: string): Observable<StoreCustomer[]> {
    const activeStoreId = this.storeService?.currentStore()?.id ?? null;
    if (activeStoreId && this.loadedStoreId && this.loadedStoreId !== activeStoreId) {
      this.clearCache();
    }

    if (this.isLoaded() && !forceRefresh && !this.isOutdated() && (!query || query.trim().length === 0)) {
      return of(this.customers());
    }

    if (!forceRefresh && !query && this.inFlightCustomers$) {
      return this.inFlightCustomers$;
    }

    const seq = ++this.requestSequence;
    if (this.isLoaded() && this.customers().length > 0) {
      this.isRefreshing.set(true);
    } else {
      this.isLoading.set(true);
    }

    let params = new HttpParams();
    if (query && query.trim().length > 0) {
      params = params.set('query', query.trim());
    }

    const req$ = this.http.get<StoreCustomer[]>(this.baseUrl, { params }).pipe(
      tap((data) => {
        if (seq !== this.requestSequence) return;
        this.loadedStoreId = activeStoreId;
        this.customers.set(data || []);
        if (!query || query.trim().length === 0) {
          this.isLoaded.set(true);
          this.isOutdated.set(false);
        }
        this.isLoading.set(false);
        this.isRefreshing.set(false);
      }),
      catchError((error) => {
        if (seq === this.requestSequence) {
          this.isLoading.set(false);
          this.isRefreshing.set(false);
        }
        return throwError(() => error);
      }),
      finalize(() => {
        if (this.inFlightCustomers$ === req$) {
          this.inFlightCustomers$ = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    if (!forceRefresh && !query) {
      this.inFlightCustomers$ = req$;
    }

    return req$;
  }

  setFilter(filter: CustomerFilterTab): void {
    this.activeFilter.set(filter);
  }

  setSearchQuery(query: string): void {
    this.searchQuery.set(query);
  }

  clearCache(): void {
    this.requestSequence++;
    this.inFlightCustomers$ = null;
    this.loadedStoreId = null;
    this.customers.set([]);
    this.isLoaded.set(false);
    this.isLoading.set(false);
    this.isRefreshing.set(false);
    this.isOutdated.set(false);
    this.searchQuery.set('');
    this.activeFilter.set('all');
  }
}
