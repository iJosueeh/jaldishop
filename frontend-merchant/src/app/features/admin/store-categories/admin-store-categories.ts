import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matAddOutline,
  matCategoryOutline,
  matCloseOutline,
  matDeleteOutline,
  matEditOutline,
  matPauseCircleOutline,
  matPlayCircleOutline,
  matRefreshOutline,
  matSearchOutline,
} from '@ng-icons/material-symbols/outline';
import {
  AdminStoreCategory,
  AdminStoreCategoryService,
  StoreCategoryStatus,
} from '../../../core/services/admin-store-category.service';
import { ApiErrorMetadata } from '../../../core/models/api-error.models';
import { SkeletonTableComponent } from '../../../shared/components/skeleton-loader/skeleton-presets';
import { DestructiveActionModal } from '../../../shared/components/destructive-action-modal/destructive-action-modal';

@Component({
  selector: 'app-admin-store-categories',
  standalone: true,
  imports: [ReactiveFormsModule, NgIcon, SkeletonTableComponent, DestructiveActionModal],
  providers: [
    provideIcons({
      matAddOutline,
      matCategoryOutline,
      matCloseOutline,
      matDeleteOutline,
      matEditOutline,
      matPauseCircleOutline,
      matPlayCircleOutline,
      matRefreshOutline,
      matSearchOutline,
    }),
  ],
  host: {
    '(document:keydown.escape)': 'onEscapeKey()',
  },
  templateUrl: './admin-store-categories.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminStoreCategories implements OnInit {
  readonly service = inject(AdminStoreCategoryService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly searchInput = signal<string>('');
  readonly debouncedQuery = signal<string>('');
  readonly statusFilter = signal<'ALL' | StoreCategoryStatus>('ALL');
  private readonly search$ = new Subject<string>();

  readonly showFormModal = signal<boolean>(false);
  readonly isClosingForm = signal<boolean>(false);
  readonly editingCategory = signal<AdminStoreCategory | null>(null);
  private closeFormTimer: ReturnType<typeof setTimeout> | null = null;
  readonly isSaving = signal<boolean>(false);
  readonly formError = signal<string | null>(null);

  readonly deleteTarget = signal<AdminStoreCategory | null>(null);
  readonly deleteErrorStatus = signal<number | null>(null);
  readonly deleteErrorMessage = signal<string | null>(null);
  readonly deleteConflictMetadata = signal<ApiErrorMetadata | null>(null);

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    slug: [
      '',
      [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(140),
        Validators.pattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
      ],
    ],
    description: ['', [Validators.maxLength(500)]],
    displayOrder: [0, [Validators.required, Validators.min(0)]],
  });

  readonly kpis = computed(() => {
    const all = this.service.categories();
    const active = all.filter((c) => c.status === 'ACTIVE').length;
    const inactive = all.length - active;
    const assigned = all.filter((c) => c.assignedStoresCount > 0).length;
    return { total: all.length, active, inactive, assigned };
  });

  readonly filteredCategories = computed(() => {
    const q = this.debouncedQuery().trim().toLowerCase();
    const status = this.statusFilter();
    return this.service.categories().filter((c) => {
      if (status !== 'ALL' && c.status !== status) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        (c.description ?? '').toLowerCase().includes(q)
      );
    });
  });

  readonly hasActiveFilters = computed(
    () => this.debouncedQuery().trim().length > 0 || this.statusFilter() !== 'ALL',
  );

  constructor() {
    this.search$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.debouncedQuery.set(value));
  }

  ngOnInit(): void {
    this.load();
  }

  load(force = false): void {
    this.service
      .loadCategories(force)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => {} });
  }

  onSearchChange(value: string): void {
    this.searchInput.set(value);
    this.search$.next(value);
  }

  setStatusFilter(status: 'ALL' | StoreCategoryStatus): void {
    this.statusFilter.set(status);
  }

  clearFilters(): void {
    this.searchInput.set('');
    this.debouncedQuery.set('');
    this.statusFilter.set('ALL');
  }

  onNameInput(nameValue: string): void {
    if (!this.editingCategory() && !this.form.controls.slug.dirty) {
      this.form.controls.slug.setValue(this.slugify(nameValue));
    }
  }

  onEscapeKey(): void {
    if (this.deleteTarget()) {
      this.closeDeleteModal();
      return;
    }
    if (this.showFormModal()) {
      this.closeFormModal();
    }
  }

  openCreateModal(): void {
    if (this.closeFormTimer) {
      clearTimeout(this.closeFormTimer);
      this.closeFormTimer = null;
    }
    this.isClosingForm.set(false);
    this.editingCategory.set(null);
    this.formError.set(null);
    this.form.reset({ name: '', slug: '', description: '', displayOrder: 0 });
    this.showFormModal.set(true);
  }

  openEditModal(category: AdminStoreCategory): void {
    if (this.closeFormTimer) {
      clearTimeout(this.closeFormTimer);
      this.closeFormTimer = null;
    }
    this.isClosingForm.set(false);
    this.editingCategory.set(category);
    this.formError.set(null);
    this.form.reset({
      name: category.name,
      slug: category.slug,
      description: category.description ?? '',
      displayOrder: category.displayOrder,
    });
    this.showFormModal.set(true);
  }

  closeFormModal(): void {
    if (this.isSaving() || this.isClosingForm() || !this.showFormModal()) return;
    this.isClosingForm.set(true);
    this.closeFormTimer = setTimeout(() => {
      this.showFormModal.set(false);
      this.isClosingForm.set(false);
      this.editingCategory.set(null);
      this.formError.set(null);
      this.closeFormTimer = null;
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

    this.isSaving.set(true);
    this.formError.set(null);
    const raw = this.form.getRawValue();
    const payload = {
      name: raw.name.trim(),
      slug: raw.slug.trim().toLowerCase(),
      description: raw.description.trim() || null,
      displayOrder: Number(raw.displayOrder) || 0,
    };

    const editing = this.editingCategory();
    const request$ = editing ? this.service.update(editing.id, payload) : this.service.create(payload);

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.closeFormModal();
        this.load(true);
      },
      error: (err) => {
        this.isSaving.set(false);
        this.formError.set(err?.error?.message || 'No se pudo guardar el rubro.');
      },
    });
  }

  toggleStatus(category: AdminStoreCategory): void {
    if (this.service.mutatingIds().has(category.id)) return;
    const nextStatus: StoreCategoryStatus = category.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    this.service
      .updateStatus(category.id, nextStatus)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(true),
        error: () => {},
      });
  }

  openDeleteModal(category: AdminStoreCategory): void {
    this.deleteTarget.set(category);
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
          this.deleteErrorStatus.set(err?.status ?? 500);
          this.deleteErrorMessage.set(err?.error?.message || 'No se pudo eliminar el rubro.');
          this.deleteConflictMetadata.set(err?.error?.metadata ?? null);
        },
      });
  }

  deactivateFromConflict(): void {
    const target = this.deleteTarget();
    if (!target || this.service.mutatingIds().has(target.id)) return;
    this.service
      .updateStatus(target.id, 'INACTIVE')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.deleteTarget.set(null);
          this.load(true);
        },
        error: () => {},
      });
  }

  private slugify(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }
}
