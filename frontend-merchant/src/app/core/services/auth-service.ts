import { HttpClient } from '@angular/common/http';
import { computed, DestroyRef, inject, Service, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TokenService } from './token-service';
import { Router } from '@angular/router';
import {
  AuthResult,
  ForgotPasswordRequest,
  ForgotPasswordResponse,
  LoginRequest,
  RegisterCustomerRequest,
  RegisterMerchantRequest,
  ResendVerificationRequest,
  ResendVerificationResponse,
  ResetPasswordRequest,
  UserResponse,
  VerifyEmailRequest,
} from '../models/auth.models';
import { identity, MonoTypeOperatorFunction, Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CapacityService } from './capacity.service';
import { StoreService } from './store.service';
import { ProfileService } from './profile.service';
import { ProductService } from './product.service';
import { CustomerService } from './customer.service';
import { OrderService } from './order.service';
import { StompService } from './stomp.service';
import { NotificationService } from './notification.service';
import { InventoryService } from './inventory.service';
import { InvalidationBusService } from './invalidation-bus.service';

@Service()
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly tokenService = inject(TokenService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef, { optional: true });
  private readonly invalidationBus = inject(InvalidationBusService, { optional: true });
  private readonly capacityService = inject(CapacityService);
  private readonly storeService = inject(StoreService);
  private readonly profileService = inject(ProfileService);
  private readonly productService = inject(ProductService);
  private readonly customerService = inject(CustomerService);
  private readonly orderService = inject(OrderService);
  private readonly stompService = inject(StompService);
  private readonly notificationService = inject(NotificationService);
  private readonly inventoryService = inject(InventoryService, { optional: true });

  private readonly PENDING_VERIFICATION_EMAIL_KEY = 'jaldi_pending_verification_email';
  private readonly PENDING_VERIFICATION_COOLDOWN_KEY = 'jaldi_pending_verification_cooldown_until';

  readonly token = signal<string | null>(this.tokenService.getToken());
  readonly currentUser = signal<AuthResult | null>(null);
  readonly pendingVerificationEmail = signal<string | null>(
    typeof sessionStorage !== 'undefined'
      ? sessionStorage.getItem('jaldi_pending_verification_email')
      : null,
  );

  constructor() {
    this.invalidationBus?.userProfileMutated$
      ?.pipe(this.withDestroy())
      .subscribe((event) => {
        if (event.fullName) {
          this.currentUser.update((user) =>
            user ? { ...user, fullName: event.fullName! } : user,
          );
        }
      });
  }

  private withDestroy<T>(): MonoTypeOperatorFunction<T> {
    return this.destroyRef ? takeUntilDestroyed(this.destroyRef) : identity;
  }

  readonly isAuthenticated = computed(() => {
    const t = this.token();
    return !!t && this.tokenService.hasValidToken(t);
  });
  readonly userRoles = computed(() => {
    const t = this.token();
    return t && this.tokenService.hasValidToken(t) ? this.tokenService.getRoles(t) : [];
  });
  readonly isMerchant = computed(() => this.userRoles().includes('MERCHANT'));
  readonly isAdmin = computed(() =>
    this.userRoles().includes('ADMIN') || this.userRoles().includes('PLATFORM_ADMIN'),
  );
  readonly isDualRole = computed(() => this.isMerchant() && this.isAdmin());
  readonly isEmailVerified = computed(() => {
    const user = this.currentUser();
    return user ? user.emailVerified !== false : true;
  });

  login(credentials: LoginRequest): Observable<AuthResult> {
    return this.http.post<AuthResult>(`${environment.apiUrl}/auth/login`, credentials).pipe(
      tap((result) => {
        this.invalidationBus?.dispatchSessionCleared?.();
        this.inventoryService?.clearCache();
        this.tokenService.setToken(result.token);
        this.token.set(result.token);
        this.currentUser.set(result);
        if (result.emailVerified !== false) {
          this.clearPendingVerification();
        }
      }),
    );
  }

  registerAccount(request: RegisterCustomerRequest): Observable<UserResponse> {
    return this.http.post<UserResponse>(`${environment.apiUrl}/auth/register`, request);
  }

  verifyEmail(token: string): Observable<void> {
    const payload: VerifyEmailRequest = { token };
    return this.http.post<void>(`${environment.apiUrl}/auth/verify-email`, payload);
  }

  resendVerification(email: string): Observable<ResendVerificationResponse> {
    const payload: ResendVerificationRequest = { email };
    return this.http.post<ResendVerificationResponse>(
      `${environment.apiUrl}/auth/resend-verification`,
      payload,
    );
  }

  setPendingVerificationEmail(email: string, cooldownSeconds = 60): void {
    const normalized = email.trim().toLowerCase();
    this.pendingVerificationEmail.set(normalized);
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(this.PENDING_VERIFICATION_EMAIL_KEY, normalized);
    }
    if (cooldownSeconds > 0) {
      this.setPendingVerificationCooldown(cooldownSeconds);
    }
  }

  getPendingVerificationEmail(): string | null {
    return this.pendingVerificationEmail();
  }

  setPendingVerificationCooldown(seconds = 60): void {
    if (typeof sessionStorage === 'undefined') return;
    const until = Date.now() + seconds * 1000;
    sessionStorage.setItem(this.PENDING_VERIFICATION_COOLDOWN_KEY, String(until));
  }

  getPendingVerificationCooldownRemaining(): number {
    if (typeof sessionStorage === 'undefined') return 0;
    const raw = sessionStorage.getItem(this.PENDING_VERIFICATION_COOLDOWN_KEY);
    if (!raw) return 0;
    const until = Number(raw);
    if (!Number.isFinite(until)) return 0;
    const remaining = Math.ceil((until - Date.now()) / 1000);
    return remaining > 0 ? remaining : 0;
  }

  clearPendingVerification(): void {
    this.pendingVerificationEmail.set(null);
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(this.PENDING_VERIFICATION_EMAIL_KEY);
      sessionStorage.removeItem(this.PENDING_VERIFICATION_COOLDOWN_KEY);
    }
  }

  refreshToken(): Observable<AuthResult> {
    return this.http.post<AuthResult>(`${environment.apiUrl}/auth/refresh`, {}).pipe(
      tap((result) => {
        this.tokenService.setToken(result.token);
        this.token.set(result.token);
        this.currentUser.set(result);
      }),
    );
  }

  registerMerchant(request: RegisterMerchantRequest): Observable<AuthResult> {
    return this.http.post<AuthResult>(`${environment.apiUrl}/auth/register/merchant`, request).pipe(
      tap((result) => {
        this.invalidationBus?.dispatchSessionCleared?.();
        this.inventoryService?.clearCache();
        this.tokenService.setToken(result.token);
        this.token.set(result.token);
        this.currentUser.set(result);
      }),
    );
  }

  forgotPassword(email: string): Observable<ForgotPasswordResponse> {
    const payload: ForgotPasswordRequest = { email };
    return this.http.post<ForgotPasswordResponse>(
      `${environment.apiUrl}/auth/forgot-password`,
      payload,
    );
  }

  resetPassword(payload: ResetPasswordRequest): Observable<void> {
    return this.http.post<void>(`${environment.apiUrl}/auth/reset-password`, payload);
  }

  logout(): void {
    this.tokenService.removeToken();
    this.token.set(null);
    this.currentUser.set(null);
    this.clearPendingVerification();

    this.capacityService.clearCache();
    this.storeService.clearStore();
    this.profileService.clearProfile();
    this.productService.clearCache();
    this.customerService.clearCache();
    this.orderService.clearOrders();
    this.stompService.disconnect();
    this.notificationService.clearCache();
    this.inventoryService?.clearCache();
    this.invalidationBus?.dispatchSessionCleared?.();

    this.router.navigate(['/login']);
  }
}
