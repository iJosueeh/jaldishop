import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { SettingsHeader } from './components/settings-header/settings-header';
import { SettingsPaymentsDeliveryTab } from './components/settings-payments-delivery-tab/settings-payments-delivery-tab';
import { SettingsPoliciesTab } from './components/settings-policies-tab/settings-policies-tab';
import { SettingsAlertsTab } from './components/settings-alerts-tab/settings-alerts-tab';
import { SettingsService } from '../../core/services/settings.service';
import { SkeletonBlockComponent } from '../../shared/components/skeleton-loader';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matPaymentsOutline,
  matGavelOutline,
  matNotificationsOutline,
} from '@ng-icons/material-symbols/outline';

export type SettingsTabType = 'payments' | 'policies' | 'alerts';

@Component({
  imports: [
    SettingsHeader,
    SettingsPaymentsDeliveryTab,
    SettingsPoliciesTab,
    SettingsAlertsTab,
    NgIcon,
    SkeletonBlockComponent,
  ],
  providers: [
    provideIcons({
      matPaymentsOutline,
      matGavelOutline,
      matNotificationsOutline,
    }),
  ],
  selector: 'app-settings',
  styleUrl: './settings.css',
  templateUrl: './settings.html',
})
export class Settings implements OnInit {
  readonly settingsService = inject(SettingsService);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  readonly currentTab = signal<SettingsTabType>('payments');

  ngOnInit(): void {
    this.settingsService.loadSettings();
    this.route?.queryParamMap
      ?.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const tab = params.get('tab');
        if (tab === 'payments' || tab === 'policies' || tab === 'alerts') {
          this.currentTab.set(tab);
        }
      });
  }

  setTab(tab: SettingsTabType): void {
    this.currentTab.set(tab);
  }
}
