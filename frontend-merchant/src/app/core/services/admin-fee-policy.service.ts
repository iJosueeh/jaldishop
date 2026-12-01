import { HttpClient, HttpParams } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, Observable, of, shareReplay, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ToastService } from './toast.service';
import { InvalidationBusService } from './invalidation-bus.service';

export type FeePolicyScope = 'ALL' | 'GLOBAL' | 'STORE';

export interface AdminFeePolicy {
  id: string;
  name: string;
  storeId: string | null;
  storeName: string | null;
  merchantTakeRatePct: number;
  merchantCashTakeRatePct: number;
  customerServiceFeeFixed: number;
  customerServiceFeeThresholdWaive: number;
  igvRate: number;
  isActive: boolean;
  validFrom: string | null;
  validTo: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertFeePolicyPayload {
  id?: string;
  name: string;
  storeId?: string | null;
  merchantTakeRatePct: number;
  merchantCashTakeRatePct: number;
  customerServiceFeeFixed: number;
  customerServiceFeeThresholdWaive: number;
  igvRate: number;
  isActive?: boolean;
  validFrom?: string | null;
  validTo?: string | null;
}

@Injectable({ providedIn: 'root' })
export class AdminFeePolicyService {
  private readonly http = inject(HttpClient);
  private readonly toastService = inject(ToastService);
  private readonly invalidationBus = inject(InvalidationBusService);
  private readonly destroyRef = inject(DestroyRef, { optional: true });
  private readonly baseUrl = `${environment.apiUrl}/admin/fee-policies`;

  readonly policies = signal<AdminFeePolicy[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly isRefreshing = signal<boolean>(false);
  readonly isLoaded = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  readonly mutatingIds = signal<Set<string>>(new Set());
  readonly deletingIds = signal<Set<string>>(new Set());

  readonly initialLoading = computed(
    () => this.isLoading() && !this.isLoaded() && this.policies().length === 0,
  );

  private inFlightLoad$: Observable<AdminFeePolicy[]> | null = null;
  private lastQueryKey = '';

  constructor() {
    this.invalidationBus.sessionCleared$
      .pipe(takeUntilDestroyed(this.destroyRef ?? undefined))
      .subscribe(() => this.clearCache());
  }

  clearCache(): void {
    this.policies.set([]);
    this.isLoaded.set(false);
    this.error.set(null);
    this.mutatingIds.set(new Set());
    this.deletingIds.set(new Set());
    this.inFlightLoad$ = null;
  }

  loadPolicies(
    forceRefresh = false,
    query?: string,
    isActive?: boolean | null,
    scope: FeePolicyScope = 'ALL',
  ): Observable<AdminFeePolicy[]> {
    const key = `${query ?? ''}|${isActive ?? 'ALL'}|${scope}`;
    if (!forceRefresh && this.isLoaded() && key === this.lastQueryKey) {
      return of(this.policies());
    }
    if (this.inFlightLoad$ && key === this.lastQueryKey && !forceRefresh) {
      return this.inFlightLoad$;
    }

    this.lastQueryKey = key;
    this.error.set(null);
    if (this.isLoaded()) {
      this.isRefreshing.set(true);
    } else {
      this.isLoading.set(true);
    }

    let params = new HttpParams().set('scope', scope);
    if (query?.trim()) params = params.set('query', query.trim());
    if (isActive !== null && isActive !== undefined) params = params.set('isActive', String(isActive));

    const request$ = this.http.get<AdminFeePolicy[]>(this.baseUrl, { params }).pipe(
      tap((items) => {
        this.policies.set(items ?? []);
        this.isLoaded.set(true);
      }),
      catchError((err) => {
        this.error.set(err?.error?.message || 'No se pudieron cargar las políticas de tarifas.');
        return throwError(() => err);
      }),
      finalize(() => {
        this.isLoading.set(false);
        this.isRefreshing.set(false);
        this.inFlightLoad$ = null;
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    this.inFlightLoad$ = request$;
    return request$;
  }

  create(payload: UpsertFeePolicyPayload): Observable<AdminFeePolicy> {
    return this.http.post<AdminFeePolicy>(this.baseUrl, payload).pipe(
      tap((created) => {
        this.policies.update((list) => [created, ...list]);
        this.toastService.success(`Política "${created.id}" creada.`);
      }),
    );
  }

  update(id: string, payload: UpsertFeePolicyPayload): Observable<AdminFeePolicy> {
    this.addId(this.mutatingIds, id);
    return this.http.put<AdminFeePolicy>(`${this.baseUrl}/${id}`, payload).pipe(
      tap((updated) => {
        this.policies.update((list) => list.map((p) => (p.id === id ? updated : p)));
        this.toastService.success(`Política "${updated.id}" actualizada.`);
      }),
      finalize(() => this.removeId(this.mutatingIds, id)),
    );
  }

  updateStatus(id: string, isActive: boolean): Observable<AdminFeePolicy> {
    this.addId(this.mutatingIds, id);
    return this.http.patch<AdminFeePolicy>(`${this.baseUrl}/${id}/status`, { isActive }).pipe(
      tap((updated) => {
        this.policies.update((list) => list.map((p) => (p.id === id ? updated : p)));
        this.toastService.success(
          isActive ? `Política "${updated.id}" activada.` : `Política "${updated.id}" desactivada.`,
        );
      }),
      finalize(() => this.removeId(this.mutatingIds, id)),
    );
  }

  delete(id: string): Observable<void> {
    this.addId(this.deletingIds, id);
    return this.http.delete<void>(`${this.baseUrl}/${id}`).pipe(
      tap(() => {
        this.policies.update((list) => list.filter((p) => p.id !== id));
        this.toastService.success(`Política "${id}" eliminada.`);
      }),
      finalize(() => this.removeId(this.deletingIds, id)),
    );
  }

  private addId(target: ReturnType<typeof signal<Set<string>>>, id: string): void {
    target.update((set) => {
      const next = new Set(set);
      next.add(id);
      return next;
    });
  }

  private removeId(target: ReturnType<typeof signal<Set<string>>>, id: string): void {
    target.update((set) => {
      const next = new Set(set);
      next.delete(id);
      return next;
    });
  }
}
