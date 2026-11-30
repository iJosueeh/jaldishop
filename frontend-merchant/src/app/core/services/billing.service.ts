import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpClient, HttpParams } from '@angular/common/http';
import {
  auditTime,
  catchError,
  filter,
  finalize,
  identity,
  map,
  merge,
  MonoTypeOperatorFunction,
  Observable,
  of,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  BillingPageResponse,
  FiscalReceiptResponse,
  MerchantBillingSummaryResponse,
  MerchantPayoutBatchResponse,
  MerchantPayoutDestinationResponse,
  RequestPayoutResponse,
  UpdatePayoutDestinationRequest,
} from '../models/billing.models';
import { StoreService } from './store.service';
import { ToastService } from './toast.service';
import { InvalidationBusService } from './invalidation-bus.service';

@Injectable({
  providedIn: 'root',
})
export class BillingService {
  private readonly http = inject(HttpClient);
  private readonly storeService = inject(StoreService);
  private readonly toastService = inject(ToastService);
  private readonly invalidationBus = inject(InvalidationBusService, { optional: true });
  private readonly destroyRef = inject(DestroyRef, { optional: true });

  readonly summary = signal<MerchantBillingSummaryResponse | null>(null);
  readonly batches = signal<MerchantPayoutBatchResponse[]>([]);
  readonly receipts = signal<FiscalReceiptResponse[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly isRefreshing = signal<boolean>(false);
  readonly initialLoading = computed(() => this.isLoading() && this.summary() === null);
  readonly isBatchesLoading = signal<boolean>(false);
  readonly isBatchesRefreshing = signal<boolean>(false);
  readonly isReceiptsLoading = signal<boolean>(false);
  readonly isReceiptsRefreshing = signal<boolean>(false);
  readonly isRequestingPayout = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  readonly isViewActive = signal<boolean>(false);
  readonly isOutdated = signal<boolean>(false);

  readonly batchesPage = signal<number>(0);
  readonly batchesPageSize = signal<number>(10);
  readonly batchesTotalElements = signal<number>(0);
  readonly batchesTotalPages = signal<number>(0);

  readonly receiptsPage = signal<number>(0);
  readonly receiptsPageSize = signal<number>(10);
  readonly receiptsTotalElements = signal<number>(0);
  readonly receiptsTotalPages = signal<number>(0);
  readonly receiptsDocTypeFilter = signal<string>('');

  readonly hasBatchesLoaded = signal<boolean>(false);
  readonly hasReceiptsLoaded = signal<boolean>(false);
  readonly initialBatchesLoading = computed(
    () => this.isBatchesLoading() && !this.hasBatchesLoaded(),
  );
  readonly initialReceiptsLoading = computed(
    () => this.isReceiptsLoading() && !this.hasReceiptsLoaded(),
  );
  private loadedStoreId: string | null = null;
  private requestSequence = 0;

  readonly availableBalance = computed(() => this.summary()?.availableBalance ?? 0);
  readonly lockedBalance = computed(() => this.summary()?.lockedBalance ?? 0);
  readonly totalPaidOut = computed(() => this.summary()?.totalPaidOut ?? 0);
  readonly minThreshold = computed(() => this.summary()?.minPayoutThreshold ?? 50);
  readonly payoutDestination = computed(() => this.summary()?.payoutDestination ?? null);
  readonly hasDestination = computed(() => !!this.payoutDestination());
  readonly canRequestPayout = computed(() =>
    this.availableBalance() >= this.minThreshold() &&
    this.hasDestination() &&
    !this.isRequestingPayout()
  );

  constructor() {
    this.initRealtimeSubscriptions();
  }

  private withDestroy<T>(): MonoTypeOperatorFunction<T> {
    return this.destroyRef ? takeUntilDestroyed(this.destroyRef) : identity;
  }

  setViewActive(active: boolean): void {
    this.isViewActive.set(active);
  }

  private initRealtimeSubscriptions(): void {
    if (!this.invalidationBus) return;

    this.invalidationBus.sessionCleared$
      ?.pipe(this.withDestroy())
      .subscribe(() => this.clearCache());

    const refreshTriggers$: Observable<unknown>[] = [
      this.invalidationBus.orderMutated$.pipe(
        filter((event) => {
          if (event.source === 'OPTIMISTIC') return false;
          const activeStoreId = this.storeService.currentStore()?.id;
          if (activeStoreId && event.storeId !== activeStoreId) return false;
          return event.status === 'COMPLETED' || event.status === 'CANCELLED';
        }),
      ),
      this.invalidationBus.orderCreated$.pipe(
        filter((event) => {
          const activeStoreId = this.storeService.currentStore()?.id;
          return !activeStoreId || event.storeId === activeStoreId;
        }),
      ),
      this.invalidationBus.reconnected$,
      this.invalidationBus.cacheInvalidated$.pipe(
        filter((event) => event.module === 'BILLING' || event.module === 'STORE' || event.module === 'ALL'),
      ),
    ];

    merge(...refreshTriggers$)
      .pipe(auditTime(400), this.withDestroy())
      .subscribe(() => {
        if (!this.isViewActive() && this.summary() === null) {
          this.isOutdated.set(true);
          return;
        }
        this.loadSummarySilently();
        if (this.isViewActive() || this.hasReceiptsLoaded()) {
          this.loadReceipts(true).subscribe({ error: () => {} });
        }
        if (this.isViewActive() || this.hasBatchesLoaded()) {
          this.loadBatches(true).subscribe({ error: () => {} });
        }
      });
  }

  private ensureBaseUrl(): Observable<string> {
    const storeId = this.storeService.currentStore()?.id;
    if (storeId) {
      return of(`${environment.apiUrl}/merchants/stores/${storeId}/billing`);
    }

    return this.storeService.getMyStore().pipe(
      switchMap((store) => {
        if (!store?.id) {
          return throwError(() => new Error('No hay una tienda activa seleccionada.'));
        }
        return of(`${environment.apiUrl}/merchants/stores/${store.id}/billing`);
      })
    );
  }

  loadSummary(silent = false): Observable<MerchantBillingSummaryResponse> {
    const activeStoreId = this.storeService.currentStore()?.id ?? null;
    if (activeStoreId && this.loadedStoreId && this.loadedStoreId !== activeStoreId) {
      this.summary.set(null);
      this.batches.set([]);
      this.receipts.set([]);
      this.batchesPage.set(0);
    this.batchesTotalElements.set(0);
    this.batchesTotalPages.set(0);
    this.receiptsPage.set(0);
    this.receiptsTotalElements.set(0);
    this.receiptsTotalPages.set(0);
    this.receiptsDocTypeFilter.set('');
    this.hasBatchesLoaded.set(false);
      this.hasReceiptsLoaded.set(false);
    }

    const seq = ++this.requestSequence;
    if (silent && this.summary() !== null) {
      this.isRefreshing.set(true);
    } else if (!silent) {
      this.isLoading.set(true);
    }
    this.error.set(null);

    return this.ensureBaseUrl().pipe(
      switchMap((url) => this.http.get<MerchantBillingSummaryResponse>(`${url}/summary`)),
      tap((res) => {
        if (seq !== this.requestSequence) return;
        this.loadedStoreId = this.storeService.currentStore()?.id ?? this.loadedStoreId;
        this.summary.set(res);
        this.isOutdated.set(false);
        this.isLoading.set(false);
        this.isRefreshing.set(false);
      }),
      catchError((err) => {
        if (seq === this.requestSequence) {
          this.isLoading.set(false);
          this.isRefreshing.set(false);
          const msg = err.error?.message || 'Error al cargar balance de liquidaciones';
          this.error.set(msg);
        }
        return throwError(() => err);
      }),
    );
  }

  loadSummarySilently(): void {
    this.loadSummary(true).subscribe({
      error: () => {}, // Silencioso en fondo
    });
  }

  loadBatches(
    silent = false,
    page = this.batchesPage(),
    size = this.batchesPageSize(),
  ): Observable<MerchantPayoutBatchResponse[]> {
    if (silent && this.hasBatchesLoaded() && this.batches().length > 0) {
      this.isBatchesRefreshing.set(true);
    } else {
      this.isBatchesLoading.set(true);
    }

    const params = new HttpParams().set('page', page).set('size', size);

    return this.ensureBaseUrl().pipe(
      switchMap((url) =>
        this.http.get<BillingPageResponse<MerchantPayoutBatchResponse>>(`${url}/payouts/page`, { params }),
      ),
      tap((res) => {
        this.batches.set(res.items);
        this.batchesPage.set(res.page);
        this.batchesPageSize.set(res.size);
        this.batchesTotalElements.set(res.totalElements);
        this.batchesTotalPages.set(res.totalPages);
        this.hasBatchesLoaded.set(true);
        this.isBatchesLoading.set(false);
        this.isBatchesRefreshing.set(false);
      }),
      map((res) => res.items),
      catchError((err) => {
        this.isBatchesLoading.set(false);
        this.isBatchesRefreshing.set(false);
        return throwError(() => err);
      }),
    );
  }

  requestPayout(): Observable<RequestPayoutResponse> {
    const current = this.summary();
    const storeId = this.storeService.currentStore()?.id;

    if (!current) {
      return throwError(() => new Error('Datos de liquidación no disponibles.'));
    }

    const requestedAmount = current.availableBalance;
    if (requestedAmount < (current.minPayoutThreshold || 50)) {
      this.toastService.error(`El monto mínimo de retiro es S/ ${(current.minPayoutThreshold || 50).toFixed(2)}`);
      return throwError(() => new Error('PAYOUT_BELOW_MINIMUM'));
    }

    this.isRequestingPayout.set(true);

    // Optimistic UI: mover saldo disponible a bloqueado
    this.summary.set({
      ...current,
      availableBalance: 0,
      lockedBalance: current.lockedBalance + requestedAmount,
    });

    return this.ensureBaseUrl().pipe(
      switchMap((url) => this.http.post<RequestPayoutResponse>(`${url}/payouts/request`, {})),
      tap((res) => {
        this.isRequestingPayout.set(false);
        this.toastService.success(res.message || 'Liquidación solicitada exitosamente');

        const activeStoreId = storeId || this.storeService.currentStore()?.id || '';
        const newBatch: MerchantPayoutBatchResponse = {
          id: res.batchId,
          storeId: activeStoreId,
          status: 'PROCESSING',
          grossAmount: requestedAmount,
          bankingFee: 0,
          netDisbursedAmount: requestedAmount,
          currency: 'PEN',
          scheduledFor: new Date().toISOString().split('T')[0],
          createdAt: new Date().toISOString(),
        };

        this.batches.set([newBatch, ...this.batches()]);

        if (activeStoreId) {
          this.invalidationBus?.dispatchSettlementRequested({
            storeId: activeStoreId,
            batchId: res.batchId,
            amount: requestedAmount,
          });
        }
      }),
      catchError((err) => {
        this.isRequestingPayout.set(false);
        // Rollback optimistic update
        this.summary.set(current);
        const errorMsg = err.error?.message || 'No se pudo procesar la solicitud de liquidación.';
        this.toastService.error(errorMsg);
        return throwError(() => err);
      }),
    );
  }

  updatePayoutDestination(request: UpdatePayoutDestinationRequest): Observable<MerchantPayoutDestinationResponse> {
    return this.ensureBaseUrl().pipe(
      switchMap((url) => this.http.put<MerchantPayoutDestinationResponse>(`${url}/payout-destination`, request)),
      tap((saved) => {
        this.toastService.success('Cuenta de liquidación guardada exitosamente.');
        const current = this.summary();
        if (current) {
          this.summary.set({
            ...current,
            payoutDestination: saved,
          });
        }

        const storeId = this.storeService.currentStore()?.id;
        if (storeId) {
          this.invalidationBus?.dispatchCacheInvalidated({ storeId, module: 'BILLING' });
        }
      }),
      catchError((err) => {
        const errorMsg = err.error?.message || 'Error al guardar la cuenta de liquidación.';
        this.toastService.error(errorMsg);
        return throwError(() => err);
      }),
    );
  }

  loadReceipts(
    silent = false,
    page = this.receiptsPage(),
    size = this.receiptsPageSize(),
    documentTypeCode = this.receiptsDocTypeFilter(),
  ): Observable<FiscalReceiptResponse[]> {
    if (silent && this.hasReceiptsLoaded() && this.receipts().length > 0) {
      this.isReceiptsRefreshing.set(true);
    } else {
      this.isReceiptsLoading.set(true);
    }

    let params = new HttpParams().set('page', page).set('size', size);
    if (documentTypeCode) {
      params = params.set('documentTypeCode', documentTypeCode);
    }

    return this.ensureBaseUrl().pipe(
      switchMap((url) =>
        this.http.get<BillingPageResponse<FiscalReceiptResponse>>(`${url}/receipts/page`, { params }),
      ),
      tap((res) => {
        this.receipts.set(res.items);
        this.receiptsPage.set(res.page);
        this.receiptsPageSize.set(res.size);
        this.receiptsTotalElements.set(res.totalElements);
        this.receiptsTotalPages.set(res.totalPages);
        this.receiptsDocTypeFilter.set(documentTypeCode);
        this.hasReceiptsLoaded.set(true);
      }),
      map((res) => res.items),
      catchError((err) => {
        return throwError(() => err);
      }),
      finalize(() => {
        this.isReceiptsLoading.set(false);
        this.isReceiptsRefreshing.set(false);
      }),
    );
  }

  clearCache(): void {
    this.requestSequence++;
    this.loadedStoreId = null;
    this.summary.set(null);
    this.batches.set([]);
    this.receipts.set([]);
    this.batchesPage.set(0);
    this.batchesTotalElements.set(0);
    this.batchesTotalPages.set(0);
    this.receiptsPage.set(0);
    this.receiptsTotalElements.set(0);
    this.receiptsTotalPages.set(0);
    this.receiptsDocTypeFilter.set('');
    this.hasBatchesLoaded.set(false);
    this.hasReceiptsLoaded.set(false);
    this.isLoading.set(false);
    this.isRefreshing.set(false);
    this.isBatchesLoading.set(false);
    this.isBatchesRefreshing.set(false);
    this.isReceiptsLoading.set(false);
    this.isReceiptsRefreshing.set(false);
    this.isRequestingPayout.set(false);
    this.isOutdated.set(false);
    this.error.set(null);
  }
}
