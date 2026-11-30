import {
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matMarkEmailUnreadOutline,
  matRefreshOutline,
  matCheckCircleOutline,
  matEditOutline,
  matArrowForwardOutline,
} from '@ng-icons/material-symbols/outline';
import { AlertError } from '../../../../../shared/components/alert-error/alert-error';
import { RegisterFooter } from '../../../../../shared/components/register-footer/register-footer';
import {
  EMAIL_VERIFIED_CHANNEL,
  EMAIL_VERIFIED_STORAGE_KEY,
} from '../../../verify-email/verify-email';

@Component({
  selector: 'app-register-verify-email',
  imports: [ReactiveFormsModule, RouterLink, AlertError, RegisterFooter, NgIcon],
  providers: [
    provideIcons({
      matMarkEmailUnreadOutline,
      matRefreshOutline,
      matCheckCircleOutline,
      matEditOutline,
      matArrowForwardOutline,
    }),
  ],
  templateUrl: './register-verify-email.html',
  styleUrl: './register-verify-email.css',
})
export class RegisterVerifyEmail implements OnInit {
  private readonly destroyRef = inject(DestroyRef);

  readonly email = input.required<string>();
  readonly hasPasswordInMemory = input<boolean>(false);
  readonly isLoading = input<boolean>(false);
  readonly isResending = input<boolean>(false);
  readonly errorMessage = input<string | null>(null);
  readonly infoMessage = input<string | null>(null);
  readonly cooldownSeconds = input<number>(0);

  readonly checkVerification = output<{ password?: string }>();
  readonly resendEmail = output<void>();
  readonly changeEmail = output<void>();

  readonly cooldown = signal<number>(0);
  readonly passwordControl = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.minLength(6)],
  });

  private cooldownTimer: ReturnType<typeof setInterval> | null = null;
  private lastAutoCheckAt = 0;
  private visibilityAutoChecks = 0;

  constructor() {
    effect(() => {
      const initial = this.cooldownSeconds();
      if (initial > 0) {
        this.startCooldown(initial);
      }
    });
  }

  ngOnInit(): void {
    this.setupCrossTabListeners();
    this.destroyRef.onDestroy(() => {
      this.clearCooldownTimer();
    });
  }

  onCheckClick(): void {
    if (this.isLoading()) return;
    if (!this.hasPasswordInMemory()) {
      if (this.passwordControl.invalid) {
        this.passwordControl.markAsTouched();
        return;
      }
      this.checkVerification.emit({ password: this.passwordControl.getRawValue() });
      return;
    }
    this.checkVerification.emit({});
  }

  onResendClick(): void {
    if (this.cooldown() > 0 || this.isResending()) return;
    this.resendEmail.emit();
  }

  onChangeEmailClick(): void {
    this.changeEmail.emit();
  }

  private startCooldown(seconds: number): void {
    this.clearCooldownTimer();
    this.cooldown.set(seconds);
    this.cooldownTimer = setInterval(() => {
      this.cooldown.update((current) => {
        if (current <= 1) {
          this.clearCooldownTimer();
          return 0;
        }
        return current - 1;
      });
    }, 1000);
  }

  private clearCooldownTimer(): void {
    if (this.cooldownTimer !== null) {
      clearInterval(this.cooldownTimer);
      this.cooldownTimer = null;
    }
  }

  private setupCrossTabListeners(): void {
    if (typeof window === 'undefined') return;

    const triggerVerifiedFromAnotherTab = () => {
      if (this.hasPasswordInMemory() && !this.isLoading()) {
        this.checkVerification.emit({});
      }
    };

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(EMAIL_VERIFIED_CHANNEL);
        channel.onmessage = () => triggerVerifiedFromAnotherTab();
      }
    } catch {
      channel = null;
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key === EMAIL_VERIFIED_STORAGE_KEY && event.newValue) {
        triggerVerifiedFromAnotherTab();
      }
    };

    // Throttled check on tab return (max 2 auto-checks, >=15s apart) to respect login-account rate limit (5/60s)
    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        this.hasPasswordInMemory() &&
        !this.isLoading() &&
        this.visibilityAutoChecks < 2
      ) {
        const now = Date.now();
        if (now - this.lastAutoCheckAt >= 15_000) {
          this.lastAutoCheckAt = now;
          this.visibilityAutoChecks++;
          this.checkVerification.emit({});
        }
      }
    };

    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisibilityChange);

    this.destroyRef.onDestroy(() => {
      channel?.close();
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    });
  }
}
