import { Component, input, output } from '@angular/core';
import { AdminUserSummary } from '../../../../../core/models/admin.models';
import { SkeletonCardGridComponent } from '../../../../../shared/components/skeleton-loader';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matStorefrontOutline,
  matPersonOutline,
  matChatOutline,
  matVisibilityOutline,
  matCallOutline,
  matFilterAltOffOutline,
} from '@ng-icons/material-symbols/outline';

@Component({
  imports: [NgIcon, SkeletonCardGridComponent],
  providers: [
    provideIcons({
      matStorefrontOutline,
      matPersonOutline,
      matChatOutline,
      matVisibilityOutline,
      matCallOutline,
      matFilterAltOffOutline,
    }),
  ],
  selector: 'app-admin-merchants-grid',
  styleUrl: './admin-merchants-grid.css',
  templateUrl: './admin-merchants-grid.html',
})
export class AdminMerchantsGrid {
  readonly merchants = input.required<AdminUserSummary[]>();
  readonly isLoading = input<boolean>(false);
  readonly hasActiveFilters = input<boolean>(false);
  readonly selectMerchant = output<AdminUserSummary>();
  readonly toggleStatus = output<AdminUserSummary>();
  readonly clearFilters = output<void>();

  getWhatsAppUrl(phone: string): string {
    const clean = phone.replace(/\D/g, '');
    const normalized = clean.length === 9 ? `51${clean}` : clean;
    return `https://wa.me/${normalized}`;
  }
}
