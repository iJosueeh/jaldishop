import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminClaimsBook } from './admin-claims-book';
import { AdminClaimsBookService } from '../../../core/services/admin-claims-book.service';

describe('AdminClaimsBook', () => {
  let fixture: ComponentFixture<AdminClaimsBook>;
  let component: AdminClaimsBook;
  let serviceMock: {
    claims: ReturnType<typeof signal>;
    totalClaims: ReturnType<typeof signal>;
    metrics: ReturnType<typeof signal>;
    isLoading: ReturnType<typeof signal>;
    isLoadingDetail: ReturnType<typeof signal>;
    isSubmitting: ReturnType<typeof signal>;
    loadClaims: ReturnType<typeof vi.fn>;
    loadSummaryMetrics: ReturnType<typeof vi.fn>;
    getClaimDetail: ReturnType<typeof vi.fn>;
    revealPii: ReturnType<typeof vi.fn>;
    updateStatus: ReturnType<typeof vi.fn>;
    respondClaim: ReturnType<typeof vi.fn>;
    exportCsv: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    serviceMock = {
      claims: signal([
        {
          id: 'c-1',
          claimCode: 'JALDI-REC-2026-000001',
          fullName: 'Carlos Mendoza',
          documentType: 'DNI',
          documentNumber: '12345678',
          email: 'carlos@test.com',
          goodType: 'PRODUCTO',
          claimedAmount: 50,
          orderNumber: 'ORD-100',
          storeName: 'Tienda Centro',
          claimType: 'RECLAMO',
          status: 'PENDIENTE',
          submittedAt: '2026-11-02T15:00:00Z',
          maxResponseDate: '2026-11-23',
          remainingBusinessDays: 3,
          respondedAt: null,
        },
      ]),
      totalClaims: signal(1),
      metrics: signal({
        pendingCount: 1,
        inReviewCount: 0,
        dueSoonCount: 1,
        overdueCount: 0,
        respondedCount: 0,
      }),
      isLoading: signal(false),
      isLoadingDetail: signal(false),
      isSubmitting: signal(false),
      loadClaims: vi.fn().mockReturnValue(of({ items: [], page: 0, size: 20, totalElements: 1, totalPages: 1 })),
      loadSummaryMetrics: vi.fn().mockReturnValue(of({})),
      getClaimDetail: vi.fn(),
      revealPii: vi.fn().mockReturnValue(of({})),
      updateStatus: vi.fn(),
      respondClaim: vi.fn(),
      exportCsv: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [AdminClaimsBook],
      providers: [{ provide: AdminClaimsBookService, useValue: serviceMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminClaimsBook);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads claims and renders SLA badge for urgent claim', () => {
    expect(serviceMock.loadClaims).toHaveBeenCalled();
    expect(serviceMock.loadSummaryMetrics).toHaveBeenCalled();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('JALDI-REC-2026-000001');
    expect(text).toContain('3d hábiles');
  });

  it('computes overdue and due-today SLA labels accurately', () => {
    expect(component.slaLabel({ status: 'PENDIENTE', remainingBusinessDays: -2 })).toBe('Vencido (2d)');
    expect(component.slaLabel({ status: 'EN_REVISION', remainingBusinessDays: 0 })).toBe('Vence hoy');
    expect(component.slaLabel({ status: 'RESPONDIDO', remainingBusinessDays: -1 })).toBe('Atendido');
  });

  it('masks sensitive PII in table and helper methods', () => {
    const text = fixture.nativeElement.textContent as string;
    expect(text).not.toContain('12345678');
    expect(text).toContain('••••5678');
    expect(component.maskName('Josue Royer Tanta Cieza')).toBe('Josue R. T. C.');
    expect(component.maskEmail('royer@gmail.com')).toBe('r•••@gmail.com');
  });

  it('reveals PII via service and auto-hides after 30 seconds countdown', () => {
    vi.useFakeTimers();
    try {
      serviceMock.revealPii.mockReturnValue(
        of({
          fullName: 'Carlos Mendoza',
          documentNumber: '12345678',
          email: 'carlos@test.com',
          phone: '987654321',
          address: 'Av. Lima 123',
          parentName: null,
        }),
      );
      component.selectedClaim.set({
        id: 'c-1',
        claimCode: 'JALDI-REC-2026-000001',
        fullName: 'Carlos M.',
        documentType: 'DNI',
        documentNumber: '••••5678',
        email: 'c***@test.com',
        phone: '••••••321',
        address: '••••••••••••',
        department: 'Lima',
        province: 'Lima',
        district: 'Miraflores',
        minor: false,
        parentName: null,
        goodType: 'PRODUCTO',
        claimedAmount: 50,
        orderNumber: null,
        storeName: null,
        orderId: null,
        storeId: null,
        goodDescription: 'Producto',
        claimType: 'RECLAMO',
        claimDetail: 'Detalle',
        consumerRequest: 'Pedido',
        status: 'PENDIENTE',
        submittedAt: '2026-11-02T15:00:00Z',
        maxResponseDate: '2026-11-23',
        remainingBusinessDays: 3,
        officialResponse: null,
        respondedBy: null,
        respondedByName: null,
        respondedAt: null,
        updatedAt: '2026-11-02T15:00:00Z',
      });

      component.togglePii();

      expect(serviceMock.revealPii).toHaveBeenCalledWith('c-1');
      expect(component.isPiiRevealed()).toBe(true);
      expect(component.piiRemainingSeconds()).toBe(30);

      vi.advanceTimersByTime(10_000);
      expect(component.piiRemainingSeconds()).toBe(20);
      expect(component.isPiiRevealed()).toBe(true);

      vi.advanceTimersByTime(20_000);
      expect(component.isPiiRevealed()).toBe(false);
      expect(component.revealedPii()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
