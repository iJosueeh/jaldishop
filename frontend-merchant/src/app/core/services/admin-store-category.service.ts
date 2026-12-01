import { HttpClient, HttpParams } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, Observable, of, shareReplay, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ToastService } from './toast.service';
import { InvalidationBusService } from './invalidation-bus.service';

export type StoreCategoryStatus = 'ACTIVE' | 'INACTIVE';

export interface AdminStoreCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  displayOrder: number;
  status: StoreCategoryStatus;
  assignedStoresCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertStoreCategoryPayload {
  name: string;
  slug: string;
  description?: string | null;
  displayOrder: number;
}

@Injectable({ providedIn: 'root' })
export class AdminStoreCategoryService {
  private readonly http = inject(HttpClient);
  private readonly toastService = inject(ToastService);
  private readonly invalidationBus = inject(InvalidationBusService);
  private readonly destroyRef = inject(DestroyRef, { optional: true });
  private readonly baseUrl = `${environment.apiUrl}/admin/store-categories`;

  readonly categories = signal<AdminStoreCategory[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly isRefreshing = signal<boolean>(false);
  readonly isLoaded = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  readonly mutatingIds = signal<Set<string>>(new Set());
  readonly deletingIds = signal<Set<string>>(new Set());

  readonly initialLoading = computed(
    () => this.isLoading() && !this.isLoaded() && this.categories().length === 0,
  );

  private inFlightLoad$: Observable<AdminStoreCategory[]> | null = null;
  private lastQueryKey = '';

  constructor() {
    this.invalidationBus.sessionCleared$
      .pipe(takeUntilDestroyed(this.destroyRef ?? undefined))
      .subscribe(() => this.clearCache());
  }

  clearCache(): void {
    this.categories.set([]);
    this.isLoaded.set(false);
    this.error.set(null);
    this.mutatingIds.set(new Set());
    this.deletingIds.set(new Set());
    this.inFlightLoad$ = null;
  }

  loadCategories(forceRefresh = false, query?: string, status?: StoreCategoryStatus | 'ALL'): Observable<AdminStoreCategory[]> {
    const key = `${query ?? ''}|${status ?? 'ALL'}`;
    if (!forceRefresh && this.isLoaded() && key === this.lastQueryKey) {
      return of(this.categories());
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

    let params = new HttpParams();
    if (query?.trim()) params = params.set('query', query.trim());
    if (status && status !== 'ALL') params = params.set('status', status);

    const request$ = this.http.get<AdminStoreCategory[]>(this.baseUrl, { params }).pipe(
      tap((items) => {
        this.categories.set(items ?? []);
        this.isLoaded.set(true);
      }),
      catchError((err) => {
        this.error.set(err?.error?.message || 'No se pudieron cargar los rubros de tiendas.');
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

  create(payload: UpsertStoreCategoryPayload): Observable<AdminStoreCategory> {
    return this.http.post<AdminStoreCategory>(this.baseUrl, payload).pipe(
      tap((created) => {
        this.categories.update((list) =>
          [...list, created].sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name)),
        );
        this.toastService.success(`Rubro "${created.name}" creado correctamente.`);
      }),
    );
  }

  update(id: string, payload: UpsertStoreCategoryPayload): Observable<AdminStoreCategory> {
    this.addId(this.mutatingIds, id);
    return this.http.put<AdminStoreCategory>(`${this.baseUrl}/${id}`, payload).pipe(
      tap((updated) => {
        this.categories.update((list) =>
          list
            .map((item) => (item.id === id ? updated : item))
            .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name)),
        );
        this.toastService.success(`Rubro "${updated.name}" actualizado.`);
      }),
      finalize(() => this.removeId(this.mutatingIds, id)),
    );
  }

  updateStatus(id: string, status: StoreCategoryStatus): Observable<AdminStoreCategory> {
    this.addId(this.mutatingIds, id);
    return this.http.patch<AdminStoreCategory>(`${this.baseUrl}/${id}/status`, { status }).pipe(
      tap((updated) => {
        this.categories.update((list) => list.map((item) => (item.id === id ? updated : item)));
        this.toastService.success(
          status === 'ACTIVE' ? `Rubro "${updated.name}" activado.` : `Rubro "${updated.name}" desactivado.`,
        );
      }),
      finalize(() => this.removeId(this.mutatingIds, id)),
    );
  }

  delete(id: string): Observable<void> {
    this.addId(this.deletingIds, id);
    return this.http.delete<void>(`${this.baseUrl}/${id}`).pipe(
      tap(() => {
        this.categories.update((list) => list.filter((item) => item.id !== id));
        this.toastService.success('Rubro eliminado permanentemente.');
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
