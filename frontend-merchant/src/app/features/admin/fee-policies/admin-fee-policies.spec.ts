import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminFeePolicies } from './admin-fee-policies';
import {
  AdminFeePolicy,
  AdminFeePolicyService,
} from '../../../core/services/admin-fee-policy.service';
import { AdminService } from '../../../core/services/admin.service';

describe('AdminFeePolicies', () => {
  let fixture: ComponentFixture<AdminFeePolicies>;
  let component: AdminFeePolicies;
  let feeServiceMock: Partial<AdminFeePolicyService>;

  const policies: AdminFeePolicy[] = [
    {
      id: 'DEFAULT_PERU_COMMERCE',
      name: 'Estándar',
      storeId: null,
      storeName: null,
      merchantTakeRatePct: 0.035,
      merchantCashTakeRatePct: 0.02,
      customerServiceFeeFixed: 0.9,
      customerServiceFeeThresholdWaive: 60,
      igvRate: 0.18,
      isActive: true,
      validFrom: null,
      validTo: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'STORE_VIP',
      name: 'Tienda VIP',
      storeId: 'store-1',
      storeName: 'Panadería Sol',
      merchantTakeRatePct: 0.02,
      merchantCashTakeRatePct: 0.01,
      customerServiceFeeFixed: 0.5,
      customerServiceFeeThresholdWaive: 50,
      igvRate: 0.18,
      isActive: false,
      validFrom: null,
      validTo: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];

  beforeEach(async () => {
    feeServiceMock = {
      policies: signal(policies),
      isLoading: signal(false),
      isRefreshing: signal(false),
      isLoaded: signal(true),
      initialLoading: signal(false).asReadonly(),
      error: signal<string | null>(null),
      mutatingIds: signal<Set<string>>(new Set()),
      deletingIds: signal<Set<string>>(new Set()),
      loadPolicies: vi.fn().mockReturnValue(of(policies)),
      create: vi.fn().mockReturnValue(of(policies[0])),
      update: vi.fn().mockReturnValue(of(policies[0])),
      updateStatus: vi.fn().mockReturnValue(of(policies[0])),
      delete: vi.fn().mockReturnValue(of(void 0)),
    };

    const adminServiceMock = {
      stores: signal([]).asReadonly(),
      loadStores: vi.fn().mockReturnValue(of([])),
      searchStores: vi.fn().mockReturnValue(
        of([
          {
            id: 'store-99',
            merchantId: 'm-1',
            name: 'Bodega Central',
            slug: 'bodega-central',
            contactPhone: '999888777',
            status: 'ACTIVE',
            pickupEnabled: true,
            deliveryEnabled: true,
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: '2026-01-01T00:00:00Z',
          },
        ]),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [AdminFeePolicies],
      providers: [
        { provide: AdminFeePolicyService, useValue: feeServiceMock },
        { provide: AdminService, useValue: adminServiceMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminFeePolicies);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('filtra por alcance GLOBAL y STORE y calcula KPIs', () => {
    expect(component.kpis()).toEqual({ total: 2, active: 1, global: 1, storeSpecific: 1 });

    component.setScopeFilter('STORE');
    expect(component.filteredPolicies()).toHaveLength(1);
    expect(component.filteredPolicies()[0].id).toBe('STORE_VIP');
  });

  it('valida rango de fechas en submitForm', () => {
    component.openCreateModal();
    component.form.patchValue({
      id: 'TEST_POLICY',
      name: 'Test Policy',
      validFrom: '2026-12-10T10:00',
      validTo: '2026-12-01T10:00',
    });

    component.submitForm();
    expect(component.formError()).toContain('posterior');
    expect(feeServiceMock.create).not.toHaveBeenCalled();
  });

  it('edita porcentajes en escala 0-100 y convierte a decimal 0-1 al guardar', () => {
    component.openEditModal(policies[0]);
    expect(component.form.getRawValue().merchantTakeRatePct).toBe(3.5);
    expect(component.form.getRawValue().merchantCashTakeRatePct).toBe(2);
    expect(component.form.getRawValue().igvRate).toBe(18);

    component.form.patchValue({
      merchantTakeRatePct: 4.25,
      merchantCashTakeRatePct: 2.5,
      igvRate: 18,
    });
    component.submitForm();

    expect(feeServiceMock.update).toHaveBeenCalledWith(
      'DEFAULT_PERU_COMMERCE',
      expect.objectContaining({
        merchantTakeRatePct: 0.0425,
        merchantCashTakeRatePct: 0.025,
        igvRate: 0.18,
      }),
    );
    expect(feeServiceMock.loadPolicies).toHaveBeenCalledWith(true);
    expect(component.isClosingForm()).toBe(true);
  });

  it('calcula simulador en vivo y exonera service fee cuando supera umbral', () => {
    component.openCreateModal();
    component.simulationAmount.set(100);
    expect(component.simulation().digitalCommission).toBeCloseTo(3.5, 2);
    expect(component.simulation().digitalIgv).toBeCloseTo(0.63, 2);
    expect(component.simulation().customerServiceFee).toBe(0);

    component.simulationAmount.set(40);
    expect(component.simulation().customerServiceFee).toBeCloseTo(0.9, 2);
  });

  it('alterna filtros desde KPIs y clasifica vigencia temporal', () => {
    component.toggleKpiScope('GLOBAL');
    expect(component.scopeFilter()).toBe('GLOBAL');
    component.toggleKpiScope('GLOBAL');
    expect(component.scopeFilter()).toBe('ALL');

    const future = new Date(Date.now() + 86_400_000).toISOString();
    const past = new Date(Date.now() - 86_400_000).toISOString();
    expect(component.getValidityState(policies[0])).toBe('ACTIVE');
    expect(component.getValidityState(policies[1])).toBe('INACTIVE');
    expect(component.getValidityState({ ...policies[0], validFrom: future })).toBe('SCHEDULED');
    expect(component.getValidityState({ ...policies[0], validTo: past })).toBe('EXPIRED');
  });

  it('busca tiendas de forma asíncrona con limit=20 y precarga tienda al editar', () => {
    component.openCreateModal();
    component.openStoreCombobox();
    expect(component.storeResults()).toHaveLength(1);
    expect(component.storeResults()[0].name).toBe('Bodega Central');

    component.selectStore(component.storeResults()[0]);
    expect(component.form.getRawValue().storeId).toBe('store-99');
    expect(component.selectedStoreLabel()).toBe('Bodega Central');

    component.selectGlobalStore();
    expect(component.form.getRawValue().storeId).toBe('');
    expect(component.selectedStoreLabel()).toBeNull();

    component.openEditModal(policies[1]);
    expect(component.selectedStoreLabel()).toBe('Panadería Sol');
    expect(component.storeSearchQuery()).toBe('Panadería Sol');
  });
});
