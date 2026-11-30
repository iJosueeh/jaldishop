import { Component, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matPersonOutline,
  matMailOutline,
  matCallOutline,
  matNotificationsOutline,
  matShieldOutline,
  matSupportAgentOutline,
} from '@ng-icons/material-symbols/outline';
import { SettingsService } from '../../../../core/services/settings.service';
import { ProfileService } from '../../../../core/services/profile.service';
import { extractApiErrorMessage } from '../../../../core/utils/error.utils';

@Component({
  imports: [ReactiveFormsModule, FormsModule, RouterLink, NgIcon],
  providers: [
    provideIcons({
      matPersonOutline,
      matMailOutline,
      matCallOutline,
      matNotificationsOutline,
      matShieldOutline,
      matSupportAgentOutline,
    }),
  ],
  selector: 'app-profile-info-card',
  styleUrl: './profile-info-card.css',
  templateUrl: './profile-info-card.html',
})
export class ProfileInfoCard {
  readonly settingsService = inject(SettingsService);
  private readonly profileService = inject(ProfileService);

  readonly form = input<FormGroup>(
    new FormGroup({
      firstName: new FormControl(''),
      lastName: new FormControl(''),
      phone: new FormControl(''),
    }),
  );

  readonly email = input<string>('');
  readonly pendingEmail = input<string | null>(null);
  readonly isLoading = input<boolean>(false);
  readonly save = output<void>();
  readonly discard = output<void>();

  readonly isEmailPanelOpen = signal<boolean>(false);
  readonly newEmail = signal<string>('');
  readonly currentPassword = signal<string>('');
  readonly emailChangeLoading = signal<boolean>(false);
  readonly emailChangeError = signal<string | null>(null);
  readonly emailChangeStatus = signal<string | null>(null);

  onSubmit(): void {
    this.save.emit();
  }

  toggleEmailPanel(): void {
    this.isEmailPanelOpen.update((v) => !v);
    this.emailChangeError.set(null);
    this.emailChangeStatus.set(null);
  }

  submitEmailChange(): void {
    const trimmedEmail = this.newEmail().trim().toLowerCase();
    const password = this.currentPassword();

    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      this.emailChangeError.set('Ingresa un correo electrónico válido.');
      return;
    }
    if (trimmedEmail === this.email().trim().toLowerCase()) {
      this.emailChangeError.set('El nuevo correo debe ser diferente al actual.');
      return;
    }
    if (!password) {
      this.emailChangeError.set('Ingresa tu contraseña actual para confirmar.');
      return;
    }

    this.emailChangeLoading.set(true);
    this.emailChangeError.set(null);
    this.emailChangeStatus.set(null);

    this.profileService
      .requestEmailChange({ newEmail: trimmedEmail, currentPassword: password })
      .subscribe({
        next: () => {
          this.emailChangeLoading.set(false);
          this.newEmail.set('');
          this.currentPassword.set('');
          this.isEmailPanelOpen.set(false);
          this.emailChangeStatus.set('Te enviamos un enlace de confirmación a tu nuevo correo.');
        },
        error: (err) => {
          this.emailChangeLoading.set(false);
          this.emailChangeError.set(
            extractApiErrorMessage(err, 'No pudimos iniciar el cambio de correo.').summary,
          );
        },
      });
  }

  resendEmailChange(): void {
    this.emailChangeLoading.set(true);
    this.emailChangeError.set(null);
    this.emailChangeStatus.set(null);

    this.profileService.resendEmailChange().subscribe({
      next: () => {
        this.emailChangeLoading.set(false);
        this.emailChangeStatus.set('Enlace de confirmación reenviado.');
      },
      error: (err) => {
        this.emailChangeLoading.set(false);
        this.emailChangeError.set(
          extractApiErrorMessage(err, 'No pudimos reenviar el enlace.').summary,
        );
      },
    });
  }

  cancelEmailChange(): void {
    this.emailChangeLoading.set(true);
    this.emailChangeError.set(null);
    this.emailChangeStatus.set(null);

    this.profileService.cancelEmailChange().subscribe({
      next: () => {
        this.emailChangeLoading.set(false);
        this.emailChangeStatus.set('Solicitud de cambio de correo cancelada.');
      },
      error: (err) => {
        this.emailChangeLoading.set(false);
        this.emailChangeError.set(
          extractApiErrorMessage(err, 'No pudimos cancelar la solicitud.').summary,
        );
      },
    });
  }

  onToggleOrderSoundAlert(checked: boolean): void {
    this.settingsService.saveSettings({ ...this.settingsService.settings(), orderSoundAlert: checked });
  }

  onToggleCapacityAlert(checked: boolean): void {
    this.settingsService.saveSettings({ ...this.settingsService.settings(), lowStockVisualAlert: checked });
  }
}

