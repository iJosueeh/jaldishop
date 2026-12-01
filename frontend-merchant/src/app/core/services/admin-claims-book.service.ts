import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, Observable, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ToastService } from './toast.service';
import {
  AdminClaimDetail,
  AdminClaimPii,
  AdminClaimsSummaryMetrics,
  AdminClaimSummary,
  ClaimStatus,
  ClaimsBookPageResponse,
  ClaimsBookQuery,
  RespondClaimPayload,
} from '../models/admin-claims-book.models';

@Injectable({ providedIn: 'root' })
export class AdminClaimsBookService {
  private readonly http = inject(HttpClient);
  private readonly toastService = inject(ToastService);
  private readonly baseUrl = `${environment.apiUrl}/admin/claims-book`;

  readonly claims = signal<AdminClaimSummary[]>([]);
  readonly totalClaims = signal<number>(0);
  readonly metrics = signal<AdminClaimsSummaryMetrics>({
    pendingCount: 0,
    inReviewCount: 0,
    dueSoonCount: 0,
    overdueCount: 0,
    respondedCount: 0,
  });
  readonly isLoading = signal<boolean>(false);
  readonly isLoadingDetail = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);

  loadClaims(query: ClaimsBookQuery): Observable<ClaimsBookPageResponse> {
    this.isLoading.set(true);
    const params = this.buildParams(query);

    return this.http.get<ClaimsBookPageResponse>(this.baseUrl, { params }).pipe(
      tap((res) => {
        this.claims.set(res.items);
        this.totalClaims.set(res.totalElements);
      }),
      catchError((err) => {
        this.toastService.error('No se pudo cargar el Libro de Reclamaciones.');
        return throwError(() => err);
      }),
      finalize(() => this.isLoading.set(false)),
    );
  }

  loadSummaryMetrics(): Observable<AdminClaimsSummaryMetrics> {
    return this.http.get<AdminClaimsSummaryMetrics>(`${this.baseUrl}/summary`).pipe(
      tap((m) => this.metrics.set(m)),
      catchError((err) => throwError(() => err)),
    );
  }

  getClaimDetail(id: string): Observable<AdminClaimDetail> {
    this.isLoadingDetail.set(true);
    return this.http.get<AdminClaimDetail>(`${this.baseUrl}/${id}`).pipe(
      catchError((err) => {
        this.toastService.error('No se pudo cargar el detalle de la reclamación.');
        return throwError(() => err);
      }),
      finalize(() => this.isLoadingDetail.set(false)),
    );
  }

  revealPii(id: string): Observable<AdminClaimPii> {
    return this.http.post<AdminClaimPii>(`${this.baseUrl}/${id}/reveal-pii`, {}).pipe(
      catchError((err) => {
        this.toastService.error(
          err?.status === 429
            ? 'Límite de revelación de datos alcanzado. Intenta en unos minutos.'
            : 'No se pudieron revelar los datos personales.',
        );
        return throwError(() => err);
      }),
    );
  }

  updateStatus(id: string, status: ClaimStatus): Observable<AdminClaimDetail> {
    this.isSubmitting.set(true);
    return this.http.patch<AdminClaimDetail>(`${this.baseUrl}/${id}/status`, { status }).pipe(
      tap((updated) => {
        this.claims.update((list) =>
          list.map((c) => (c.id === updated.id ? { ...c, status: updated.status } : c)),
        );
        this.toastService.success(`Estado actualizado a ${updated.status}.`);
      }),
      catchError((err) => {
        this.toastService.error(err?.error?.message || 'No se pudo actualizar el estado.');
        return throwError(() => err);
      }),
      finalize(() => this.isSubmitting.set(false)),
    );
  }

  respondClaim(id: string, payload: RespondClaimPayload): Observable<AdminClaimDetail> {
    this.isSubmitting.set(true);
    return this.http.patch<AdminClaimDetail>(`${this.baseUrl}/${id}/respond`, payload).pipe(
      tap((updated) => {
        this.claims.update((list) =>
          list.map((c) =>
            c.id === updated.id
              ? { ...c, status: updated.status, respondedAt: updated.respondedAt }
              : c,
          ),
        );
        this.toastService.success(
          `Respuesta oficial registrada y enviada a ${updated.email}.`,
        );
      }),
      catchError((err) => {
        this.toastService.error(err?.error?.message || 'No se pudo registrar la respuesta.');
        return throwError(() => err);
      }),
      finalize(() => this.isSubmitting.set(false)),
    );
  }

  exportCsv(query: ClaimsBookQuery): Observable<Blob> {
    const params = this.buildParams({ ...query, page: undefined, size: undefined });
    return this.http.get(`${this.baseUrl}/export`, { params, responseType: 'blob' }).pipe(
      catchError((err) => {
        this.toastService.error('No se pudo exportar el archivo CSV.');
        return throwError(() => err);
      }),
    );
  }

  private buildParams(query: ClaimsBookQuery): HttpParams {
    let params = new HttpParams();
    if (query.status) params = params.set('status', query.status);
    if (query.claimType) params = params.set('claimType', query.claimType);
    if (query.fromDate) params = params.set('fromDate', query.fromDate);
    if (query.toDate) params = params.set('toDate', query.toDate);
    if (query.query?.trim()) params = params.set('query', query.query.trim());
    if (query.page !== undefined) params = params.set('page', String(query.page));
    if (query.size !== undefined) params = params.set('size', String(query.size));
    return params;
  }
}
