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
  RegisterMerchantRequest,
  ResetPasswordRequest,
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

  readonly token = signal<string | null>(this.tokenService.getToken());
  readonly currentUser = signal<AuthResult | null>(null);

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

  login(credentials: LoginRequest): Observable<AuthResult> {
    return this.http.post<AuthResult>(`${environment.apiUrl}/auth/login`, credentials).pipe(
      tap((result) => {
        this.invalidationBus?.dispatchSessionCleared?.();
        this.inventoryService?.clearCache();
        this.tokenService.setToken(result.token);
        this.token.set(result.token);
        this.currentUser.set(result);
      }),
    );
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
