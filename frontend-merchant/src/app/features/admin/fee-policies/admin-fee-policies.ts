import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subject, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap, tap } from 'rxjs/operators';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matAddOutline,
  matCloseOutline,
  matDeleteOutline,
  matEditOutline,
  matLockOutline,
  matPauseCircleOutline,
  matPercentOutline,
  matPlayCircleOutline,
  matRefreshOutline,
  matSearchOutline,
} from '@ng-icons/material-symbols/outline';
import {
  AdminFeePolicy,
  AdminFeePolicyService,
  FeePolicyScope,
} from '../../../core/services/admin-fee-policy.service';
import { AdminService } from '../../../core/services/admin.service';
import { AdminStoreSummary } from '../../../core/models/admin.models';
import { ApiErrorMetadata } from '../../../core/models/api-error.models';
import { SkeletonTableComponent } from '../../../shared/components/skeleton-loader/skeleton-presets';
import { DestructiveActionModal } from '../../../shared/components/destructive-action-modal/destructive-action-modal';

export type FeePolicyValidityState = 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'INACTIVE';

@Component({
  selector: 'app-admin-fee-policies',
  standalone: true,
  imports: [ReactiveFormsModule, NgIcon, SkeletonTableComponent, DestructiveActionModal],
  providers: [
    provideIcons({
      matAddOutline,
      matCloseOutline,
      matDeleteOutline,
      matEditOutline,
      matLockOutline,
      matPauseCircleOutline,
      matPercentOutline,
      matPlayCircleOutline,
      matRefreshOutline,
      matSearchOutline,
    }),
  ],
  host: {
    '(document:keydown.escape)': 'onEscapeKey()',
  },
  templateUrl: './admin-fee-policies.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminFeePolicies implements OnInit {
  readonly service = inject(AdminFeePolicyService);
  readonly adminService = inject(AdminService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly drawerCloseBtn = viewChild<ElementRef<HTMLButtonElement>>('drawerCloseBtn');
  private previousFocusedElement: HTMLElement | null = null;

  readonly searchInput = signal<string>('');
  readonly debouncedQuery = signal<string>('');
  readonly scopeFilter = signal<FeePolicyScope>('ALL');
  readonly statusFilter = signal<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  private readonly search$ = new Subject<string>();

  readonly showFormModal = signal<boolean>(false);
  readonly isClosingForm = signal<boolean>(false);
  readonly editingPolicy = signal<AdminFeePolicy | null>(null);
  private closeFormTimer: ReturnType<typeof setTimeout> | null = null;
  readonly isSaving = signal<boolean>(false);
  readonly formError = signal<string | null>(null);
  readonly primaryAdminRequiredError = signal<boolean>(false);

  readonly deleteTarget = signal<AdminFeePolicy | null>(null);
  readonly deleteErrorStatus = signal<number | null>(null);
  readonly deleteErrorMessage = signal<string | null>(null);
  readonly deleteConflictMetadata = signal<ApiErrorMetadata | null>(null);

  readonly simulationAmount = signal<number>(100);

  readonly form = this.fb.nonNullable.group({
    id: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(50), Validators.pattern(/^[A-Z0-9_]+$/)]],
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(120)]],
    storeId: [''],
    merchantTakeRatePct: [3.5, [Validators.required, Validators.min(0), Validators.max(100)]],
    merchantCashTakeRatePct: [2.0, [Validators.required, Validators.min(0), Validators.max(100)]],
    customerServiceFeeFixed: [0.9, [Validators.required, Validators.min(0)]],
    customerServiceFeeThresholdWaive: [60.0, [Validators.required, Validators.min(0)]],
    igvRate: [18.0, [Validators.required, Validators.min(0), Validators.max(100)]],
    isActive: [true],
    validFrom: [''],
    validTo: [''],
  });

  private readonly formValue = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  readonly dateRangeInvalid = computed(() => {
    const v = this.formValue();
    if (!v.validFrom || !v.validTo) return false;
    return new Date(v.validTo) <= new Date(v.validFrom);
  });

  readonly simulation = computed(() => {
    const v = this.formValue();
    const amount = Math.max(0, Number(this.simulationAmount()) || 0);
    const takePct = Math.max(0, Number(v.merchantTakeRatePct ?? 0)) / 100;
    const cashPct = Math.max(0, Number(v.merchantCashTakeRatePct ?? 0)) / 100;
    const igvPct = Math.max(0, Number(v.igvRate ?? 0)) / 100;
    const serviceFixed = Math.max(0, Number(v.customerServiceFeeFixed ?? 0));
    const thresholdWaive = Math.max(0, Number(v.customerServiceFeeThresholdWaive ?? 0));

    const digitalCommission = amount * takePct;
    const digitalIgv = digitalCommission * igvPct;
    const digitalTotalRetained = digitalCommission + digitalIgv;
    const digitalMerchantNet = Math.max(0, amount - digitalTotalRetained);

    const cashCommission = amount * cashPct;
    const cashIgv = cashCommission * igvPct;
    const cashTotalRetained = cashCommission + cashIgv;

    const isWaived = thresholdWaive > 0 && amount >= thresholdWaive;
    const customerServiceFee = isWaived ? 0 : serviceFixed;

    return {
      amount,
      digitalCommission,
      digitalIgv,
      digitalTotalRetained,
      digitalMerchantNet,
      cashCommission,
      cashIgv,
      cashTotalRetained,
      customerServiceFee,
      isWaived,
    };
  });

  readonly kpis = computed(() => {
    const all = this.service.policies();
    const active = all.filter((p) => p.isActive).length;
    const global = all.filter((p) => !p.storeId).length;
    const storeSpecific = all.length - global;
    return { total: all.length, active, global, storeSpecific };
  });

  readonly filteredPolicies = computed(() => {
    const q = this.debouncedQuery().trim().toLowerCase();
    const scope = this.scopeFilter();
    const status = this.statusFilter();

    return this.service.policies().filter((p) => {
      if (scope === 'GLOBAL' && p.storeId !== null) return false;
      if (scope === 'STORE' && p.storeId === null) return false;
      if (status === 'ACTIVE' && !p.isActive) return false;
      if (status === 'INACTIVE' && p.isActive) return false;
      if (!q) return true;
      return (
        p.id.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.storeName ?? '').toLowerCase().includes(q)
      );
    });
  });

  readonly hasActiveFilters = computed(
    () =>
      this.debouncedQuery().trim().length > 0 ||
      this.scopeFilter() !== 'ALL' ||
      this.statusFilter() !== 'ALL',
  );

  readonly storeSearchQuery = signal<string>('');
  readonly storeComboboxOpen = signal<boolean>(false);
  readonly storeSearchLoading = signal<boolean>(false);
  readonly storeResults = signal<AdminStoreSummary[]>([]);
  readonly selectedStoreLabel = signal<string | null>(null);
  readonly storeActiveIndex = signal<number>(-1);
  private readonly storeSearch$ = new Subject<string>();

  constructor() {
    this.search$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.debouncedQuery.set(value));

    this.storeSearch$
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        tap(() => this.storeSearchLoading.set(true)),
        switchMap((q) =>
          this.adminService.searchStores(q, 20).pipe(
            catchError(() => of([] as AdminStoreSummary[])),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((stores) => {
        this.storeResults.set(stores);
        this.storeSearchLoading.set(false);
        this.storeActiveIndex.set(-1);
      });
  }

  ngOnInit(): void {
    this.load();
  }

  load(force = false): void {
    this.service
      .loadPolicies(force)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => {} });
  }

  onSearchChange(value: string): void {
    this.searchInput.set(value);
    this.search$.next(value);
  }

  setScopeFilter(scope: FeePolicyScope): void {
    this.scopeFilter.set(scope);
  }

  setStatusFilter(status: 'ALL' | 'ACTIVE' | 'INACTIVE'): void {
    this.statusFilter.set(status);
  }

  toggleKpiScope(scope: 'GLOBAL' | 'STORE'): void {
    this.scopeFilter.update((current) => (current === scope ? 'ALL' : scope));
  }

  toggleKpiActive(): void {
    this.statusFilter.update((current) => (current === 'ACTIVE' ? 'ALL' : 'ACTIVE'));
  }

  clearFilters(): void {
    this.searchInput.set('');
    this.debouncedQuery.set('');
    this.scopeFilter.set('ALL');
    this.statusFilter.set('ALL');
  }

  onEscapeKey(): void {
    if (this.storeComboboxOpen()) {
      this.storeComboboxOpen.set(false);
      return;
    }
    if (this.deleteTarget()) {
      this.closeDeleteModal();
      return;
    }
    if (this.showFormModal()) {
      this.closeFormModal();
    }
  }

  openStoreCombobox(): void {
    this.storeComboboxOpen.set(true);
    if (this.storeResults().length === 0) {
      const q = this.selectedStoreLabel() ? '' : this.storeSearchQuery();
      this.storeSearchLoading.set(true);
      this.adminService
        .searchStores(q, 20)
        .pipe(
          catchError(() => of([] as AdminStoreSummary[])),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((stores) => {
          this.storeResults.set(stores);
          this.storeSearchLoading.set(false);
          this.storeActiveIndex.set(-1);
        });
    }
  }

  onStoreSearchInput(value: string): void {
    this.storeSearchQuery.set(value);
    this.storeComboboxOpen.set(true);
    this.storeSearch$.next(value);
  }

  selectGlobalStore(): void {
    this.form.controls.storeId.setValue('');
    this.selectedStoreLabel.set(null);
    this.storeSearchQuery.set('');
    this.storeComboboxOpen.set(false);
    this.storeActiveIndex.set(-1);
  }

  selectStore(store: AdminStoreSummary): void {
    this.form.controls.storeId.setValue(store.id);
    this.selectedStoreLabel.set(store.name);
    this.storeSearchQuery.set(store.name);
    this.storeComboboxOpen.set(false);
    this.storeActiveIndex.set(-1);
  }

  onStoreComboboxKeydown(event: KeyboardEvent): void {
    const results = this.storeResults();
    const total = 1 + results.length;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!this.storeComboboxOpen()) {
        this.openStoreCombobox();
      }
      this.storeActiveIndex.update((idx) => (idx + 1) % total);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.storeActiveIndex.update((idx) => (idx <= 0 ? total - 1 : idx - 1));
      return;
    }

    if (event.key === 'Enter' && this.storeComboboxOpen()) {
      const idx = this.storeActiveIndex();
      if (idx >= 0) {
        event.preventDefault();
        if (idx === 0) {
          this.selectGlobalStore();
        } else {
          const picked = results[idx - 1];
          if (picked) this.selectStore(picked);
        }
      }
      return;
    }

    if (event.key === 'Escape' && this.storeComboboxOpen()) {
      event.stopPropagation();
      this.storeComboboxOpen.set(false);
    }
  }

  openCreateModal(): void {
    this.clearCloseTimer();
    this.captureFocusOrigin();
    this.editingPolicy.set(null);
    this.formError.set(null);
    this.isClosingForm.set(false);
    this.selectedStoreLabel.set(null);
    this.storeSearchQuery.set('');
    this.storeComboboxOpen.set(false);
    this.form.controls.id.enable();
    this.form.reset({
      id: '',
      name: '',
      storeId: '',
      merchantTakeRatePct: 3.5,
      merchantCashTakeRatePct: 2.0,
      customerServiceFeeFixed: 0.9,
      customerServiceFeeThresholdWaive: 60.0,
      igvRate: 18.0,
      isActive: true,
      validFrom: '',
      validTo: '',
    });
    this.showFormModal.set(true);
    this.focusDrawer();
  }

  openEditModal(policy: AdminFeePolicy): void {
    this.clearCloseTimer();
    this.captureFocusOrigin();
    this.editingPolicy.set(policy);
    this.formError.set(null);
    this.isClosingForm.set(false);
    const label = policy.storeId ? (policy.storeName ?? policy.storeId) : null;
    this.selectedStoreLabel.set(label);
    this.storeSearchQuery.set(label ?? '');
    this.storeComboboxOpen.set(false);
    this.form.controls.id.disable();
    this.form.reset({
      id: policy.id,
      name: policy.name,
      storeId: policy.storeId ?? '',
      merchantTakeRatePct: Number((policy.merchantTakeRatePct * 100).toFixed(2)),
      merchantCashTakeRatePct: Number((policy.merchantCashTakeRatePct * 100).toFixed(2)),
      customerServiceFeeFixed: policy.customerServiceFeeFixed,
      customerServiceFeeThresholdWaive: policy.customerServiceFeeThresholdWaive,
      igvRate: Number((policy.igvRate * 100).toFixed(2)),
      isActive: policy.isActive,
      validFrom: policy.validFrom ? policy.validFrom.slice(0, 16) : '',
      validTo: policy.validTo ? policy.validTo.slice(0, 16) : '',
    });
    this.showFormModal.set(true);
    this.focusDrawer();
  }

  closeFormModal(): void {
    if (this.isSaving() || this.isClosingForm() || !this.showFormModal()) return;
    this.isClosingForm.set(true);
    this.closeFormTimer = setTimeout(() => {
      this.showFormModal.set(false);
      this.isClosingForm.set(false);
      this.editingPolicy.set(null);
      this.formError.set(null);
      this.restoreFocusOrigin();
    }, 180);
  }

  onFormBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closeFormModal();
    }
  }

  submitForm(): void {
    if (this.form.invalid || this.isSaving()) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    if (raw.validFrom && raw.validTo && new Date(raw.validTo) <= new Date(raw.validFrom)) {
      this.formError.set('La fecha de fin debe ser posterior a la fecha de inicio.');
      return;
    }

    this.isSaving.set(true);
    this.formError.set(null);

    const payload = {
      id: raw.id.trim().toUpperCase(),
      name: raw.name.trim(),
      storeId: raw.storeId || null,
      merchantTakeRatePct: Number((Number(raw.merchantTakeRatePct) / 100).toFixed(4)),
      merchantCashTakeRatePct: Number((Number(raw.merchantCashTakeRatePct) / 100).toFixed(4)),
      customerServiceFeeFixed: Number(raw.customerServiceFeeFixed),
      customerServiceFeeThresholdWaive: Number(raw.customerServiceFeeThresholdWaive),
      igvRate: Number((Number(raw.igvRate) / 100).toFixed(4)),
      isActive: raw.isActive,
      validFrom: raw.validFrom ? new Date(raw.validFrom).toISOString() : null,
      validTo: raw.validTo ? new Date(raw.validTo).toISOString() : null,
    };

    const editing = this.editingPolicy();
    const request$ = editing ? this.service.update(editing.id, payload) : this.service.create(payload);

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.closeFormModal();
        this.load(true);
      },
      error: (err) => {
        this.isSaving.set(false);
        if (err?.status === 403) {
          this.primaryAdminRequiredError.set(true);
          this.formError.set('Solo un PRIMARY_ADMIN puede crear o modificar políticas de tarifas.');
          return;
        }
        this.formError.set(err?.error?.message || 'No se pudo guardar la política.');
      },
    });
  }

  toggleStatus(policy: AdminFeePolicy): void {
    if (this.service.mutatingIds().has(policy.id) || this.isDefaultPolicy(policy)) return;
    this.service
      .updateStatus(policy.id, !policy.isActive)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(true),
        error: (err) => {
          if (err?.status === 403) {
            this.primaryAdminRequiredError.set(true);
          }
        },
      });
  }

  openDeleteModal(policy: AdminFeePolicy): void {
    if (this.isDefaultPolicy(policy)) return;
    this.deleteTarget.set(policy);
    this.deleteErrorStatus.set(null);
    this.deleteErrorMessage.set(null);
    this.deleteConflictMetadata.set(null);
  }

  closeDeleteModal(): void {
    const target = this.deleteTarget();
    if (target && this.service.deletingIds().has(target.id)) return;
    this.deleteTarget.set(null);
    this.deleteErrorStatus.set(null);
    this.deleteErrorMessage.set(null);
    this.deleteConflictMetadata.set(null);
  }

  confirmDelete(): void {
    const target = this.deleteTarget();
    if (!target || this.service.deletingIds().has(target.id)) return;

    this.service
      .delete(target.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.deleteTarget.set(null);
          this.load(true);
        },
        error: (err) => {
          if (err?.status === 403) {
            this.primaryAdminRequiredError.set(true);
          }
          this.deleteErrorStatus.set(err?.status ?? 500);
          this.deleteErrorMessage.set(err?.error?.message || 'No se pudo eliminar la política.');
          this.deleteConflictMetadata.set(err?.error?.metadata ?? null);
        },
      });
  }

  deactivateFromConflict(): void {
    const target = this.deleteTarget();
    if (!target || this.service.mutatingIds().has(target.id)) return;
    this.service
      .updateStatus(target.id, false)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.deleteTarget.set(null);
          this.load(true);
        },
        error: () => {},
      });
  }

  isDefaultPolicy(policy: AdminFeePolicy): boolean {
    return policy.id === 'DEFAULT_PERU_COMMERCE';
  }

  getValidityState(policy: AdminFeePolicy): FeePolicyValidityState {
    if (!policy.isActive) return 'INACTIVE';
    const now = Date.now();
    if (policy.validFrom && new Date(policy.validFrom).getTime() > now) return 'SCHEDULED';
    if (policy.validTo && new Date(policy.validTo).getTime() <= now) return 'EXPIRED';
    return 'ACTIVE';
  }

  validityLabel(state: FeePolicyValidityState): string {
    switch (state) {
      case 'ACTIVE':
        return 'Vigente';
      case 'SCHEDULED':
        return 'Programada';
      case 'EXPIRED':
        return 'Expirada';
      case 'INACTIVE':
        return 'Inactiva';
    }
  }

  validityClass(state: FeePolicyValidityState): string {
    switch (state) {
      case 'ACTIVE':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'SCHEDULED':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'EXPIRED':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'INACTIVE':
        return 'bg-stone-100 text-stone-600 border-stone-200';
    }
  }

  formatWindow(policy: AdminFeePolicy): string {
    if (!policy.validFrom && !policy.validTo) return 'Permanente';
    const fmt = (iso: string | null) =>
      iso ? new Date(iso).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: '2-digit' }) : '∞';
    return `${fmt(policy.validFrom)} → ${fmt(policy.validTo)}`;
  }

  formatPct(rate: number): string {
    return `${(rate * 100).toFixed(2)}%`;
  }

  setSimulationAmount(raw: string): void {
    const parsed = Number(raw);
    this.simulationAmount.set(Number.isFinite(parsed) && parsed >= 0 ? parsed : 0);
  }

  private clearCloseTimer(): void {
    if (this.closeFormTimer) {
      clearTimeout(this.closeFormTimer);
      this.closeFormTimer = null;
    }
  }

  private captureFocusOrigin(): void {
    this.previousFocusedElement =
      typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
  }

  private focusDrawer(): void {
    queueMicrotask(() => this.drawerCloseBtn()?.nativeElement.focus());
  }

  private restoreFocusOrigin(): void {
    queueMicrotask(() => {
      this.previousFocusedElement?.focus?.();
      this.previousFocusedElement = null;
    });
  }
}
