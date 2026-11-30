import { HttpClient } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
import { environment } from '../../../environments/environment';
import { PromoCode, UpsertPromoCodePayload } from '../models/promo-code.models';
import { InvalidationBusService } from './invalidation-bus.service';

@Injectable({
  providedIn: 'root',
})
export class PromoCodeService {
  private readonly http = inject(HttpClient);
  private readonly invalidationBus = inject(InvalidationBusService, { optional: true });
  private readonly destroyRef = inject(DestroyRef, { optional: true });
  private readonly adminBaseUrl = `${environment.apiUrl}/admin/promo-codes`;
  private readonly merchantBaseUrl = `${environment.apiUrl}/merchants/stores`;

  readonly globalPromos = signal<PromoCode[]>([]);
  readonly storePromos = signal<PromoCode[]>([]);
  readonly isLoadingGlobal = signal<boolean>(false);
  readonly isLoadingStore = signal<boolean>(false);
  readonly isRefreshing = signal<boolean>(false);
  readonly isGlobalLoaded = signal<boolean>(false);
  readonly isStoreLoaded = signal<boolean>(false);
  readonly initialLoadingGlobal = computed(
    () => this.isLoadingGlobal() && !this.isGlobalLoaded() && this.globalPromos().length === 0,
  );
  readonly initialLoadingStore = computed(
    () => this.isLoadingStore() && !this.isStoreLoaded() && this.storePromos().length === 0,
  );
  readonly mutatingIds = signal<Set<string>>(new Set());
  readonly deletingIds = signal<Set<string>>(new Set());

  private loadedStoreId: string | null = null;
  private globalSeq = 0;
  private storeSeq = 0;
  private inFlightGlobal$: Observable<PromoCode[]> | null = null;
  private inFlightStore$: Observable<PromoCode[]> | null = null;

  constructor() {
    this.invalidationBus?.sessionCleared$
      ?.pipe(this.withDestroy())
      .subscribe(() => this.clearCache());
  }

  private withDestroy<T>(): MonoTypeOperatorFunction<T> {
    return this.destroyRef ? takeUntilDestroyed(this.destroyRef) : identity;
  }

  private addId(sig: typeof this.mutatingIds, id: string): void {
    sig.update((s) => {
      const next = new Set(s);
      next.add(id);
      return next;
    });
  }

  private removeId(sig: typeof this.mutatingIds, id: string): void {
    sig.update((s) => {
      if (!s.has(id)) return s;
      const next = new Set(s);
      next.delete(id);
      return next;
    });
  }

  private applyBannerExclusivity(list: PromoCode[], winner: PromoCode): PromoCode[] {
    if (!winner.showInBanner || !winner.active) {
      return list;
    }
    return list.map((p) => (p.id !== winner.id && p.showInBanner ? { ...p, showInBanner: false } : p));
  }

  listGlobal(forceRefresh = false): Observable<PromoCode[]> {
    if (this.isGlobalLoaded() && !forceRefresh) {
      return of(this.globalPromos());
    }
    if (!forceRefresh && this.inFlightGlobal$) {
      return this.inFlightGlobal$;
    }

    const seq = ++this.globalSeq;
    if (this.isGlobalLoaded() && this.globalPromos().length > 0) {
      this.isRefreshing.set(true);
    } else {
      this.isLoadingGlobal.set(true);
    }

    const req$ = this.http.get<PromoCode[]>(this.adminBaseUrl).pipe(
      tap((list) => {
        if (seq !== this.globalSeq) return;
        this.globalPromos.set(list || []);
        this.isGlobalLoaded.set(true);
      }),
      finalize(() => {
        if (seq === this.globalSeq) {
          this.isLoadingGlobal.set(false);
          this.isRefreshing.set(false);
        }
        if (this.inFlightGlobal$ === req$) {
          this.inFlightGlobal$ = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    if (!forceRefresh) {
      this.inFlightGlobal$ = req$;
    }

    return req$;
  }

  createGlobal(payload: UpsertPromoCodePayload): Observable<PromoCode> {
    return this.http.post<PromoCode>(this.adminBaseUrl, payload).pipe(
      tap((created) => {
        this.globalPromos.update((list) => this.applyBannerExclusivity([created, ...list], created));
        this.isGlobalLoaded.set(true);
        this.invalidationBus?.dispatchPromoCodesMutated?.({
          storeId: 'GLOBAL',
          scope: 'GLOBAL',
          promoId: created.id,
          action: 'CREATED',
        });
        this.invalidationBus?.dispatchCacheInvalidated?.({
          storeId: 'GLOBAL',
          module: 'ADMIN_PROMOS',
          origin: 'ADMIN',
        });
        this.invalidationBus?.dispatchCacheInvalidated?.({
          storeId: 'GLOBAL',
          module: 'AUDIT',
          origin: 'ADMIN',
        });
      }),
    );
  }

  updateGlobal(id: string, payload: UpsertPromoCodePayload): Observable<PromoCode> {
    const prev = this.globalPromos().find((p) => p.id === id);
    return this.http.put<PromoCode>(`${this.adminBaseUrl}/${id}`, payload).pipe(
      tap((updated) => {
        this.globalPromos.update((list) =>
          this.applyBannerExclusivity(
            list.map((p) => (p.id === id ? updated : p)),
            updated,
          ),
        );
        this.invalidationBus?.dispatchPromoCodesMutated?.({
          storeId: 'GLOBAL',
          scope: 'GLOBAL',
          promoId: id,
          action: 'UPDATED',
        });
        this.invalidationBus?.dispatchCacheInvalidated?.({
          storeId: 'GLOBAL',
          module: 'ADMIN_PROMOS',
          origin: 'ADMIN',
        });
        this.invalidationBus?.dispatchCacheInvalidated?.({
          storeId: 'GLOBAL',
          module: 'AUDIT',
          origin: 'ADMIN',
        });
      }),
      catchError((err) => {
        if (prev) {
          this.globalPromos.update((list) => list.map((p) => (p.id === id ? prev : p)));
        }
        return throwError(() => err);
      }),
    );
  }

  toggleGlobal(id: string, active: boolean): Observable<PromoCode> {
    const prev = this.globalPromos().find((p) => p.id === id);
    this.addId(this.mutatingIds, id);
    if (prev) {
      this.globalPromos.update((list) =>
        list.map((p) => (p.id === id ? { ...p, active } : p)),
      );
    }

    return this.http.patch<PromoCode>(`${this.adminBaseUrl}/${id}/toggle`, { active }).pipe(
      tap((updated) => {
        this.globalPromos.update((list) =>
          this.applyBannerExclusivity(
            list.map((p) => (p.id === id ? updated : p)),
            updated,
          ),
        );
        this.invalidationBus?.dispatchPromoCodesMutated?.({
          storeId: 'GLOBAL',
          scope: 'GLOBAL',
          promoId: id,
          action: 'STATUS_CHANGED',
        });
        this.invalidationBus?.dispatchCacheInvalidated?.({
          storeId: 'GLOBAL',
          module: 'ADMIN_PROMOS',
          origin: 'ADMIN',
        });
        this.invalidationBus?.dispatchCacheInvalidated?.({
          storeId: 'GLOBAL',
          module: 'AUDIT',
          origin: 'ADMIN',
        });
      }),
      catchError((err) => {
        if (prev) {
          this.globalPromos.update((list) => list.map((p) => (p.id === id ? prev : p)));
        }
        return throwError(() => err);
      }),
      finalize(() => this.removeId(this.mutatingIds, id)),
    );
  }

  deleteGlobal(id: string): Observable<void> {
    this.addId(this.deletingIds, id);
    return this.http.delete<void>(`${this.adminBaseUrl}/${id}`).pipe(
      tap(() => {
        this.globalPromos.update((list) => list.filter((p) => p.id !== id));
        this.invalidationBus?.dispatchPromoCodesMutated?.({
          storeId: 'GLOBAL',
          scope: 'GLOBAL',
          promoId: id,
          action: 'DELETED',
        });
        this.invalidationBus?.dispatchCacheInvalidated?.({
          storeId: 'GLOBAL',
          module: 'ADMIN_PROMOS',
          origin: 'ADMIN',
        });
        this.invalidationBus?.dispatchCacheInvalidated?.({
          storeId: 'GLOBAL',
          module: 'AUDIT',
          origin: 'ADMIN',
        });
      }),
      finalize(() => this.removeId(this.deletingIds, id)),
    );
  }

  listByStore(storeId: string, forceRefresh = false): Observable<PromoCode[]> {
    if (this.loadedStoreId && this.loadedStoreId !== storeId) {
      this.storePromos.set([]);
      this.isStoreLoaded.set(false);
    }

    if (this.isStoreLoaded() && this.loadedStoreId === storeId && !forceRefresh) {
      return of(this.storePromos());
    }
    if (!forceRefresh && this.inFlightStore$ && this.loadedStoreId === storeId) {
      return this.inFlightStore$;
    }

    const seq = ++this.storeSeq;
    if (this.isStoreLoaded() && this.storePromos().length > 0) {
      this.isRefreshing.set(true);
    } else {
      this.isLoadingStore.set(true);
    }

    const req$ = this.http.get<PromoCode[]>(`${this.merchantBaseUrl}/${storeId}/promo-codes`).pipe(
      tap((list) => {
        if (seq !== this.storeSeq) return;
        this.loadedStoreId = storeId;
        this.storePromos.set(list || []);
        this.isStoreLoaded.set(true);
      }),
      finalize(() => {
        if (seq === this.storeSeq) {
          this.isLoadingStore.set(false);
          this.isRefreshing.set(false);
        }
        if (this.inFlightStore$ === req$) {
          this.inFlightStore$ = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    if (!forceRefresh) {
      this.inFlightStore$ = req$;
    }

    return req$;
  }

  createForStore(storeId: string, payload: UpsertPromoCodePayload): Observable<PromoCode> {
    return this.http.post<PromoCode>(`${this.merchantBaseUrl}/${storeId}/promo-codes`, payload).pipe(
      tap((created) => {
        this.loadedStoreId = storeId;
        this.storePromos.update((list) => [created, ...list]);
        this.isStoreLoaded.set(true);
        this.invalidationBus?.dispatchPromoCodesMutated?.({
          storeId,
          scope: 'STORE',
          promoId: created.id,
          action: 'CREATED',
        });
        this.invalidationBus?.dispatchCacheInvalidated?.({
          storeId,
          module: 'PROMO_CODES',
          origin: 'MERCHANT',
        });
      }),
    );
  }

  updateForStore(storeId: string, promoId: string, payload: UpsertPromoCodePayload): Observable<PromoCode> {
    const prev = this.storePromos().find((p) => p.id === promoId);
    return this.http.put<PromoCode>(`${this.merchantBaseUrl}/${storeId}/promo-codes/${promoId}`, payload).pipe(
      tap((updated) => {
        this.storePromos.update((list) => list.map((p) => (p.id === promoId ? updated : p)));
        this.invalidationBus?.dispatchPromoCodesMutated?.({
          storeId,
          scope: 'STORE',
          promoId,
          action: 'UPDATED',
        });
        this.invalidationBus?.dispatchCacheInvalidated?.({
          storeId,
          module: 'PROMO_CODES',
          origin: 'MERCHANT',
        });
      }),
      catchError((err) => {
        if (prev) {
          this.storePromos.update((list) => list.map((p) => (p.id === promoId ? prev : p)));
        }
        return throwError(() => err);
      }),
    );
  }

  toggleForStore(storeId: string, promoId: string, active: boolean): Observable<PromoCode> {
    const prev = this.storePromos().find((p) => p.id === promoId);
    this.addId(this.mutatingIds, promoId);
    if (prev) {
      this.storePromos.update((list) =>
        list.map((p) => (p.id === promoId ? { ...p, active } : p)),
      );
    }

    return this.http
      .patch<PromoCode>(`${this.merchantBaseUrl}/${storeId}/promo-codes/${promoId}/toggle`, { active })
      .pipe(
        tap((updated) => {
          this.storePromos.update((list) => list.map((p) => (p.id === promoId ? updated : p)));
          this.invalidationBus?.dispatchPromoCodesMutated?.({
            storeId,
            scope: 'STORE',
            promoId,
            action: 'STATUS_CHANGED',
          });
          this.invalidationBus?.dispatchCacheInvalidated?.({
            storeId,
            module: 'PROMO_CODES',
            origin: 'MERCHANT',
          });
        }),
        catchError((err) => {
          if (prev) {
            this.storePromos.update((list) => list.map((p) => (p.id === promoId ? prev : p)));
          }
          return throwError(() => err);
        }),
        finalize(() => this.removeId(this.mutatingIds, promoId)),
      );
  }

  deleteForStore(storeId: string, promoId: string): Observable<void> {
    this.addId(this.deletingIds, promoId);
    return this.http.delete<void>(`${this.merchantBaseUrl}/${storeId}/promo-codes/${promoId}`).pipe(
      tap(() => {
        this.storePromos.update((list) => list.filter((p) => p.id !== promoId));
        this.invalidationBus?.dispatchPromoCodesMutated?.({
          storeId,
          scope: 'STORE',
          promoId,
          action: 'DELETED',
        });
        this.invalidationBus?.dispatchCacheInvalidated?.({
          storeId,
          module: 'PROMO_CODES',
          origin: 'MERCHANT',
        });
      }),
      finalize(() => this.removeId(this.deletingIds, promoId)),
    );
  }

  clearCache(): void {
    this.globalSeq++;
    this.storeSeq++;
    this.loadedStoreId = null;
    this.inFlightGlobal$ = null;
    this.inFlightStore$ = null;
    this.globalPromos.set([]);
    this.storePromos.set([]);
    this.isGlobalLoaded.set(false);
    this.isStoreLoaded.set(false);
    this.isLoadingGlobal.set(false);
    this.isLoadingStore.set(false);
    this.isRefreshing.set(false);
    this.mutatingIds.set(new Set());
    this.deletingIds.set(new Set());
  }
}
