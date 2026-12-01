import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminStoreCategories } from './admin-store-categories';
import {
  AdminStoreCategory,
  AdminStoreCategoryService,
} from '../../../core/services/admin-store-category.service';

describe('AdminStoreCategories', () => {
  let fixture: ComponentFixture<AdminStoreCategories>;
  let component: AdminStoreCategories;
  let categoriesSignal: ReturnType<typeof signal<AdminStoreCategory[]>>;
  let serviceMock: Partial<AdminStoreCategoryService>;

  const sampleList: AdminStoreCategory[] = [
    {
      id: 'c1',
      name: 'Panaderías',
      slug: 'panaderias',
      description: 'Pan artesanal',
      displayOrder: 1,
      status: 'ACTIVE',
      assignedStoresCount: 4,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'c2',
      name: 'Cafeterías',
      slug: 'cafeterias',
      description: null,
      displayOrder: 2,
      status: 'INACTIVE',
      assignedStoresCount: 0,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];

  beforeEach(async () => {
    categoriesSignal = signal<AdminStoreCategory[]>(sampleList);
    serviceMock = {
      categories: categoriesSignal,
      isLoading: signal(false),
      isRefreshing: signal(false),
      isLoaded: signal(true),
      initialLoading: signal(false).asReadonly(),
      error: signal<string | null>(null),
      mutatingIds: signal<Set<string>>(new Set()),
      deletingIds: signal<Set<string>>(new Set()),
      loadCategories: vi.fn().mockReturnValue(of(sampleList)),
      create: vi.fn().mockReturnValue(of(sampleList[0])),
      update: vi.fn().mockReturnValue(of(sampleList[0])),
      updateStatus: vi.fn().mockReturnValue(of({ ...sampleList[0], status: 'INACTIVE' })),
      delete: vi.fn().mockReturnValue(of(void 0)),
    };

    await TestBed.configureTestingModule({
      imports: [AdminStoreCategories],
      providers: [{ provide: AdminStoreCategoryService, useValue: serviceMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminStoreCategories);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('calcula KPIs y filtra por estado ACTIVE/INACTIVE', () => {
    expect(component.kpis()).toEqual({ total: 2, active: 1, inactive: 1, assigned: 1 });
    expect(component.filteredCategories()).toHaveLength(2);

    component.setStatusFilter('ACTIVE');
    expect(component.filteredCategories()).toHaveLength(1);
    expect(component.filteredCategories()[0].id).toBe('c1');
  });

  it('maneja error 409 al eliminar y permite desactivar mediante fallback', () => {
    (serviceMock.delete as ReturnType<typeof vi.fn>).mockReturnValue(
      throwError(() => ({
        status: 409,
        error: {
          message: 'En uso por 4 tiendas',
          metadata: { suggestedAction: 'DEACTIVATE', currentStatus: 'ACTIVE' },
        },
      })),
    );

    component.openDeleteModal(sampleList[0]);
    component.confirmDelete();

    expect(component.deleteErrorStatus()).toBe(409);
    expect(component.deleteConflictMetadata()?.suggestedAction).toBe('DEACTIVATE');

    component.deactivateFromConflict();
    expect(serviceMock.updateStatus).toHaveBeenCalledWith('c1', 'INACTIVE');
  });
});
