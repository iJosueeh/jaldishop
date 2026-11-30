import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  CloseStoreResponse,
  CreateStoreRequest,
  StoreCategory,
  StoreResponse,
  UpdateStoreRequest,
  UpdateStoreTaxProfileRequest,
} from '../models/store.models';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import {
  catchError,
  finalize,
  identity,
  MonoTypeOperatorFunction,
  Observable,
  of,
  shareReplay,
  tap,
  throwError,
} from 'rxjs';
import { StompService } from './stomp.service';
import { InvalidationBusService } from './invalidation-bus.service';
import { TokenService } from './token-service';

@Injectable({
  providedIn: 'root',
})
export class StoreService {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly stompService = inject(StompService, { optional: true });
  private readonly invalidationBus = inject(InvalidationBusService, { optional: true });
  private readonly tokenService = inject(TokenService, { optional: true });
  private readonly destroyRef = inject(DestroyRef, { optional: true });
  private readonly baseUrl = `${environment.apiUrl}/stores`;
  private readonly categoriesUrl = `${environment.apiUrl}/store-categories`;

  readonly currentStore = signal<StoreResponse | null>(null);
  readonly categories = signal<StoreCategory[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly isRefreshing = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly isLoadingCategories = signal<boolean>(false);
  private readonly isLoaded = signal<boolean>(false);
  readonly initialLoading = computed(() => this.isLoading() && !this.isLoaded() && !this.currentStore());

  private loadedUserId: string | null = null;
  private requestSequence = 0;
  private inFlightMyStore$: Observable<StoreResponse | null> | null = null;

  readonly hasStore = computed(() => !!this.currentStore());
  readonly storeName = computed(() => this.currentStore()?.name ?? 'Mi tienda');
  readonly storeSlug = computed(() => this.currentStore()?.slug ?? '');
  readonly storeStatus = computed(() => this.currentStore()?.status ?? 'INACTIVE');

  constructor() {
    this.invalidationBus?.sessionCleared$
      ?.pipe(this.withDestroy())
      .subscribe(() => this.clearStore());

    this.invalidationBus?.cacheInvalidated$
      ?.pipe(this.withDestroy())
      .subscribe((event) => {
        if (
          event.origin === 'ADMIN' &&
          this.isLoaded() &&
          (event.module === 'ADMIN_STORES' || event.module === 'STORE' || event.module === 'ALL')
        ) {
          const roles = this.tokenService?.getRoles?.() ?? [];
          if (roles.includes('MERCHANT')) {
            this.getMyStore(true).subscribe({ error: () => {} });
          }
        }
      });
  }

  private withDestroy<T>(): MonoTypeOperatorFunction<T> {
    return this.destroyRef ? takeUntilDestroyed(this.destroyRef) : identity;
  }

  getStoreCategories(forceRefresh = false): Observable<StoreCategory[]> {
    if (!this.http) {
      return of([]);
    }
    if (this.categories().length > 0 && !forceRefresh) {
      return of(this.categories());
    }

    this.isLoadingCategories.set(true);

    return this.http.get<StoreCategory[]>(this.categoriesUrl).pipe(
      tap((cats) => {
        this.categories.set(cats || []);
        this.isLoadingCategories.set(false);
      }),
      catchError(() => {
        this.isLoadingCategories.set(false);
        return of([]);
      }),
    );
  }

  getMyStore(forceRefresh = false): Observable<StoreResponse | null> {
    if (!this.http) {
      return of(null);
    }

    const activeUserId = this.tokenService?.getUserId?.() ?? null;
    if (activeUserId && this.loadedUserId && this.loadedUserId !== activeUserId) {
      this.clearStore();
    }

    if (this.isLoaded() && !forceRefresh) {
      return of(this.currentStore());
    }

    if (!forceRefresh && this.inFlightMyStore$) {
      return this.inFlightMyStore$;
    }

    const seq = ++this.requestSequence;
    if (this.isLoaded() && this.currentStore() !== null) {
      this.isRefreshing.set(true);
    } else {
      this.isLoading.set(true);
    }

    const req$ = this.http.get<StoreResponse>(`${this.baseUrl}/me`).pipe(
      tap((store) => {
        if (seq !== this.requestSequence) return;
        this.currentStore.set(store);
        this.loadedUserId = activeUserId ?? this.loadedUserId;
        this.isLoaded.set(true);
        this.isLoading.set(false);
        this.isRefreshing.set(false);
      }),
      catchError((error) => {
        if (seq === this.requestSequence) {
          this.isLoading.set(false);
          this.isRefreshing.set(false);
          if (error.status === 404) {
            this.currentStore.set(null);
            this.loadedUserId = activeUserId ?? this.loadedUserId;
            this.isLoaded.set(true);
            return of(null);
          }
        }
        return throwError(() => error);
      }),
      finalize(() => {
        if (this.inFlightMyStore$ === req$) {
          this.inFlightMyStore$ = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    if (!forceRefresh) {
      this.inFlightMyStore$ = req$;
    }

    return req$;
  }

  createStore(request: CreateStoreRequest): Observable<StoreResponse> {
    if (!this.http) {
      return throwError(() => new Error('HttpClient unavailable'));
    }
    this.isSaving.set(true);
    return this.http.post<StoreResponse>(this.baseUrl, request).pipe(
      tap((store) => {
        this.currentStore.set(store);
        this.loadedUserId = this.tokenService?.getUserId?.() ?? this.loadedUserId;
        this.isLoaded.set(true);
        this.isSaving.set(false);
        if (store.id) {
          this.invalidationBus?.dispatchStoreProfileMutated?.({ storeId: store.id });
          this.invalidationBus?.dispatchCacheInvalidated?.({
            storeId: store.id,
            module: 'STORE',
            origin: 'MERCHANT',
          });
        }
      }),
      catchError((error) => {
        this.isSaving.set(false);
        return throwError(() => error);
      }),
    );
  }

  updateStore(request: UpdateStoreRequest): Observable<StoreResponse> {
    if (!this.http) {
      return throwError(() => new Error('HttpClient unavailable'));
    }
    this.isSaving.set(true);
    return this.http.put<StoreResponse>(`${this.baseUrl}/me`, request).pipe(
      tap((updatedStore) => {
        this.currentStore.set(updatedStore);
        this.isSaving.set(false);
        if (updatedStore.id) {
          this.invalidationBus?.dispatchStoreProfileMutated?.({ storeId: updatedStore.id });
          this.invalidationBus?.dispatchCacheInvalidated?.({
            storeId: updatedStore.id,
            module: 'STORE',
            origin: 'MERCHANT',
          });
        }
      }),
      catchError((error) => {
        this.isSaving.set(false);
        return throwError(() => error);
      }),
    );
  }

  updateTaxProfile(request: UpdateStoreTaxProfileRequest): Observable<StoreResponse> {
    if (!this.http) {
      return throwError(() => new Error('HttpClient unavailable'));
    }
    this.isSaving.set(true);
    return this.http.put<StoreResponse>(`${this.baseUrl}/me/tax-profile`, request).pipe(
      tap((updatedStore) => {
        this.currentStore.set(updatedStore);
        this.isSaving.set(false);
        if (updatedStore.id) {
          this.invalidationBus?.dispatchStoreProfileMutated?.({ storeId: updatedStore.id });
          this.invalidationBus?.dispatchCacheInvalidated?.({
            storeId: updatedStore.id,
            module: 'STORE',
            origin: 'MERCHANT',
          });
        }
      }),
      catchError((error) => {
        this.isSaving.set(false);
        return throwError(() => error);
      }),
    );
  }

  closeMyStore(reason?: string): Observable<CloseStoreResponse> {
    if (!this.http) {
      return throwError(() => new Error('HttpClient unavailable'));
    }
    const previousStoreId = this.currentStore()?.id;
    this.isSaving.set(true);
    const body = reason ? { reason } : undefined;
    return this.http.delete<CloseStoreResponse>(`${this.baseUrl}/me`, { body }).pipe(
      tap((res) => {
        this.isSaving.set(false);
        if (res.action === 'DELETED') {
          this.currentStore.set(null);
          this.isLoaded.set(false);
        } else if (res.action === 'DEACTIVATED') {
          const current = this.currentStore();
          if (current) {
            this.currentStore.set({ ...current, status: 'INACTIVE' });
          }
        }
        if (previousStoreId) {
          this.invalidationBus?.dispatchStoreProfileMutated?.({ storeId: previousStoreId });
          this.invalidationBus?.dispatchCacheInvalidated?.({
            storeId: previousStoreId,
            module: 'STORE',
            origin: 'MERCHANT',
          });
        }
      }),
      catchError((error) => {
        this.isSaving.set(false);
        return throwError(() => error);
      }),
    );
  }

  deactivateMyStore(): Observable<CloseStoreResponse> {
    if (!this.http) {
      return throwError(() => new Error('HttpClient unavailable'));
    }
    this.isSaving.set(true);
    return this.http.patch<CloseStoreResponse>(`${this.baseUrl}/me/deactivate`, {}).pipe(
      tap((res) => {
        this.isSaving.set(false);
        const current = this.currentStore();
        if (current) {
          this.currentStore.set({ ...current, status: res.status ?? 'INACTIVE' });
          this.invalidationBus?.dispatchStoreProfileMutated?.({ storeId: current.id });
          this.invalidationBus?.dispatchCacheInvalidated?.({
            storeId: current.id,
            module: 'STORE',
            origin: 'MERCHANT',
          });
        }
      }),
      catchError((error) => {
        this.isSaving.set(false);
        return throwError(() => error);
      }),
    );
  }

  reactivateMyStore(): Observable<StoreResponse> {
    if (!this.http) {
      return throwError(() => new Error('HttpClient unavailable'));
    }
    this.isSaving.set(true);
    return this.http.patch<StoreResponse>(`${this.baseUrl}/me/reactivate`, {}).pipe(
      tap((updated) => {
        this.isSaving.set(false);
        this.currentStore.set(updated);
        if (updated.id) {
          this.invalidationBus?.dispatchStoreProfileMutated?.({ storeId: updated.id });
          this.invalidationBus?.dispatchCacheInvalidated?.({
            storeId: updated.id,
            module: 'STORE',
            origin: 'MERCHANT',
          });
        }
      }),
      catchError((error) => {
        this.isSaving.set(false);
        return throwError(() => error);
      }),
    );
  }

  clearStore(): void {
    this.requestSequence++;
    this.inFlightMyStore$ = null;
    this.loadedUserId = null;
    this.currentStore.set(null);
    this.isLoaded.set(false);
    this.isLoading.set(false);
    this.isRefreshing.set(false);
    this.isSaving.set(false);
    this.stompService?.unsubscribe?.();
  }
}
