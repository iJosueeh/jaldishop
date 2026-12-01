import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matGavelOutline,
  matSearchOutline,
  matRefreshOutline,
  matDownloadOutline,
  matVisibilityOutline,
  matVisibilityOffOutline,
  matCloseOutline,
  matSendOutline,
  matLockOutline,
} from '@ng-icons/material-symbols/outline';
import { AdminClaimsBookService } from '../../../core/services/admin-claims-book.service';
import {
  AdminClaimDetail,
  AdminClaimPii,
  AdminClaimSummary,
  ClaimStatus,
  ClaimType,
  ClaimsBookQuery,
} from '../../../core/models/admin-claims-book.models';
import { Pagination } from '../../../shared/components/pagination/pagination';

@Component({
  selector: 'app-admin-claims-book',
  imports: [CommonModule, FormsModule, NgIcon, Pagination],
  providers: [
    provideIcons({
      matGavelOutline,
      matSearchOutline,
      matRefreshOutline,
      matDownloadOutline,
      matVisibilityOutline,
      matVisibilityOffOutline,
      matCloseOutline,
      matSendOutline,
      matLockOutline,
    }),
  ],
  templateUrl: './admin-claims-book.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminClaimsBook implements OnInit {
  private readonly service = inject(AdminClaimsBookService);
  private readonly destroyRef = inject(DestroyRef);

  readonly claims = this.service.claims;
  readonly totalItems = this.service.totalClaims;
  readonly metrics = this.service.metrics;
  readonly isLoading = this.service.isLoading;
  readonly isLoadingDetail = this.service.isLoadingDetail;
  readonly isSubmitting = this.service.isSubmitting;

  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(20);
  readonly searchQuery = signal<string>('');
  readonly statusFilter = signal<ClaimStatus | ''>('');
  readonly typeFilter = signal<ClaimType | ''>('');
  readonly fromDate = signal<string>('');
  readonly toDate = signal<string>('');

  readonly selectedClaim = signal<AdminClaimDetail | null>(null);
  readonly isClosingModal = signal<boolean>(false);
  readonly isPiiRevealed = signal<boolean>(false);
  readonly revealedPii = signal<AdminClaimPii | null>(null);
  readonly isRevealingPii = signal<boolean>(false);
  readonly piiRemainingSeconds = signal<number>(0);
  readonly responseText = signal<string>('');
  readonly responseTargetStatus = signal<'RESPONDIDO' | 'CERRADO'>('RESPONDIDO');
  readonly isExporting = signal<boolean>(false);
  private closeTimeoutId?: ReturnType<typeof setTimeout>;
  private piiCountdownIntervalId?: ReturnType<typeof setInterval>;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.closeTimeoutId) {
        clearTimeout(this.closeTimeoutId);
      }
      if (this.piiCountdownIntervalId) {
        clearInterval(this.piiCountdownIntervalId);
      }
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.selectedClaim() && !this.isClosingModal()) {
      this.closeDetail();
    }
  }

  ngOnInit(): void {
    this.refreshAll();
  }

  refreshAll(): void {
    this.loadClaims();
    this.service.loadSummaryMetrics().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  loadClaims(): void {
    this.service
      .loadClaims(this.buildQuery(true))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  applyFilters(): void {
    this.currentPage.set(1);
    this.loadClaims();
  }

  clearFilters(): void {
    this.searchQuery.set('');
    this.statusFilter.set('');
    this.typeFilter.set('');
    this.fromDate.set('');
    this.toDate.set('');
    this.currentPage.set(1);
    this.loadClaims();
  }

  onPageChange(page: number): void {
    this.currentPage.set(page);
    this.loadClaims();
  }

  openDetail(item: AdminClaimSummary): void {
    if (this.closeTimeoutId) {
      clearTimeout(this.closeTimeoutId);
      this.closeTimeoutId = undefined;
    }
    this.hidePii();
    this.isClosingModal.set(false);
    this.service
      .getClaimDetail(item.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((detail) => {
        this.selectedClaim.set(detail);
        this.responseText.set(detail.officialResponse || '');
        this.responseTargetStatus.set('RESPONDIDO');
      });
  }

  closeDetail(): void {
    if (!this.selectedClaim() || this.isClosingModal()) return;
    this.isClosingModal.set(true);
    this.hidePii();
    this.closeTimeoutId = setTimeout(() => {
      this.selectedClaim.set(null);
      this.responseText.set('');
      this.isClosingModal.set(false);
      this.closeTimeoutId = undefined;
    }, 180);
  }

  togglePii(): void {
    if (this.isPiiRevealed()) {
      this.hidePii();
      return;
    }
    const claim = this.selectedClaim();
    if (!claim || this.isRevealingPii()) return;

    this.isRevealingPii.set(true);
    this.service
      .revealPii(claim.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pii) => {
          this.revealedPii.set(pii);
          this.isPiiRevealed.set(true);
          this.isRevealingPii.set(false);
          this.startPiiCountdown();
        },
        error: () => {
          this.isRevealingPii.set(false);
        },
      });
  }

  private startPiiCountdown(): void {
    if (this.piiCountdownIntervalId) {
      clearInterval(this.piiCountdownIntervalId);
    }
    this.piiRemainingSeconds.set(30);
    this.piiCountdownIntervalId = setInterval(() => {
      const next = this.piiRemainingSeconds() - 1;
      if (next <= 0) {
        this.hidePii();
        return;
      }
      this.piiRemainingSeconds.set(next);
    }, 1000);
  }

  private hidePii(): void {
    if (this.piiCountdownIntervalId) {
      clearInterval(this.piiCountdownIntervalId);
      this.piiCountdownIntervalId = undefined;
    }
    this.piiRemainingSeconds.set(0);
    this.isPiiRevealed.set(false);
    this.revealedPii.set(null);
  }

  maskName(fullName: string): string {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length <= 1) return fullName;
    return `${parts[0]} ${parts.slice(1).map((p) => `${p[0]}.`).join(' ')}`;
  }

  maskDocument(doc: string): string {
    if (!doc || doc.length <= 4) return '••••';
    return `••••${doc.slice(-4)}`;
  }

  maskEmail(email: string): string {
    const at = email.indexOf('@');
    if (at <= 1) return `***${at >= 0 ? email.slice(at) : ''}`;
    return `${email[0]}•••${email.slice(at)}`;
  }

  maskPhone(phone: string): string {
    if (!phone || phone.length <= 3) return '•••';
    return `••••••${phone.slice(-3)}`;
  }

  markInReview(): void {
    const claim = this.selectedClaim();
    if (!claim) return;
    this.service
      .updateStatus(claim.id, 'EN_REVISION')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated) => {
        this.selectedClaim.set(updated);
        this.service.loadSummaryMetrics().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
      });
  }

  submitResponse(): void {
    const claim = this.selectedClaim();
    const text = this.responseText().trim();
    if (!claim || text.length < 10) return;

    this.service
      .respondClaim(claim.id, {
        officialResponse: text,
        status: this.responseTargetStatus(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated) => {
        this.selectedClaim.set(updated);
        this.service.loadSummaryMetrics().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
      });
  }

  exportCsv(): void {
    this.isExporting.set(true);
    this.service
      .exportCsv(this.buildQuery(false))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = `libro-reclamaciones-${new Date().toISOString().slice(0, 10)}.csv`;
          anchor.click();
          URL.revokeObjectURL(url);
          this.isExporting.set(false);
        },
        error: () => {
          this.isExporting.set(false);
        },
      });
  }

  slaBadgeClass(item: { status: ClaimStatus; remainingBusinessDays: number }): string {
    if (item.status === 'RESPONDIDO' || item.status === 'CERRADO') {
      return 'bg-stone-100 text-stone-600 border-stone-200';
    }
    if (item.remainingBusinessDays <= 0) {
      return 'bg-rose-100 text-rose-800 border-rose-200';
    }
    if (item.remainingBusinessDays <= 5) {
      return 'bg-amber-100 text-amber-800 border-amber-200';
    }
    return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  }

  slaLabel(item: { status: ClaimStatus; remainingBusinessDays: number }): string {
    if (item.status === 'RESPONDIDO' || item.status === 'CERRADO') {
      return 'Atendido';
    }
    if (item.remainingBusinessDays < 0) {
      return `Vencido (${Math.abs(item.remainingBusinessDays)}d)`;
    }
    if (item.remainingBusinessDays === 0) {
      return 'Vence hoy';
    }
    return `${item.remainingBusinessDays}d hábiles`;
  }

  statusBadgeClass(status: ClaimStatus): string {
    switch (status) {
      case 'PENDIENTE':
        return 'bg-amber-500/10 text-amber-700 border-amber-500/20';
      case 'EN_REVISION':
        return 'bg-sky-500/10 text-sky-700 border-sky-500/20';
      case 'RESPONDIDO':
        return 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20';
      case 'CERRADO':
        return 'bg-stone-500/10 text-stone-700 border-stone-500/20';
    }
  }

  private buildQuery(includePagination: boolean): ClaimsBookQuery {
    return {
      status: this.statusFilter(),
      claimType: this.typeFilter(),
      fromDate: this.fromDate() || undefined,
      toDate: this.toDate() || undefined,
      query: this.searchQuery().trim() || undefined,
      page: includePagination ? this.currentPage() - 1 : undefined,
      size: includePagination ? this.pageSize() : undefined,
    };
  }
}
