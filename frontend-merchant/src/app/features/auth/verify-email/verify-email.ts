import { Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matCheckCircleOutline,
  matErrorOutline,
  matMarkEmailReadOutline,
  matRefreshOutline,
  matArrowForwardOutline,
  matLoginOutline,
} from '@ng-icons/material-symbols/outline';
import { AuthService } from '../../../core/services/auth-service';
import { AlertError } from '../../../shared/components/alert-error/alert-error';
import { extractApiErrorMessage } from '../../../core/utils/error.utils';

export const VERIFY_TOKEN_REGEX = /^[A-Za-z0-9_-]{43}$/;
export const EMAIL_VERIFIED_CHANNEL = 'jaldi_merchant_email_verified';
export const EMAIL_VERIFIED_STORAGE_KEY = 'jaldi_email_verified_at';

@Component({
  selector: 'app-verify-email',
  imports: [ReactiveFormsModule, RouterLink, AlertError, NgIcon],
  providers: [
    provideIcons({
      matCheckCircleOutline,
      matErrorOutline,
      matMarkEmailReadOutline,
      matRefreshOutline,
      matArrowForwardOutline,
      matLoginOutline,
    }),
  ],
  templateUrl: './verify-email.html',
  styleUrl: './verify-email.css',
})
export class VerifyEmail implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);

  readonly status = signal<'loading' | 'success' | 'error'>('loading');
  readonly errorMessage = signal<string | null>(null);
  readonly isResending = signal<boolean>(false);
  readonly resendSuccessMessage = signal<string | null>(null);

  readonly resendForm = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
  });

  ngOnInit(): void {
    const token = this.route.snapshot.queryParamMap.get('token')?.trim() ?? '';
    if (!token || !VERIFY_TOKEN_REGEX.test(token)) {
      this.status.set('error');
      this.errorMessage.set('El enlace de verificación no es válido o está incompleto.');
      const pendingEmail = this.authService.getPendingVerificationEmail();
      if (pendingEmail) {
        this.resendForm.patchValue({ email: pendingEmail });
      }
      return;
    }

    this.authService.verifyEmail(token).subscribe({
      next: () => {
        this.status.set('success');
        this.notifyOtherTabs();
      },
      error: (err) => {
        this.status.set('error');
        const extracted = extractApiErrorMessage(
          err,
          'El enlace de verificación no es válido o ha vencido.',
        );
        this.errorMessage.set(extracted.summary);
        const pendingEmail = this.authService.getPendingVerificationEmail();
        if (pendingEmail) {
          this.resendForm.patchValue({ email: pendingEmail });
        }
      },
    });
  }

  onResendSubmit(): void {
    if (this.resendForm.invalid || this.isResending()) {
      this.resendForm.markAllAsTouched();
      return;
    }
    this.isResending.set(true);
    this.resendSuccessMessage.set(null);

    const email = this.resendForm.getRawValue().email.trim().toLowerCase();
    this.authService.resendVerification(email).subscribe({
      next: (res) => {
        this.isResending.set(false);
        this.authService.setPendingVerificationEmail(email, 60);
        this.resendSuccessMessage.set(
          res.message || 'Si tu correo está pendiente de verificación, recibirás un nuevo enlace.',
        );
      },
      error: (err) => {
        this.isResending.set(false);
        const extracted = extractApiErrorMessage(err, 'No se pudo reenviar el correo.');
        this.errorMessage.set(extracted.summary);
      },
    });
  }

  private notifyOtherTabs(): void {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel(EMAIL_VERIFIED_CHANNEL);
        channel.postMessage({ verifiedAt: Date.now() });
        channel.close();
      }
    } catch {
      // Ignorar si BroadcastChannel no está disponible
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(EMAIL_VERIFIED_STORAGE_KEY, String(Date.now()));
      }
    } catch {
      // Ignorar si localStorage no está disponible
    }
  }
}
