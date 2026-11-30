import { HttpClient } from '@angular/common/http';
import { computed, DestroyRef, inject, Service, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../environments/environment';
import {
  EmailChangeStatusResponse,
  RequestEmailChangeRequest,
  UpdateUserProfileRequest,
  UserProfile,
} from '../models/user-profile.models';
import {
  Observable,
  tap,
  catchError,
  throwError,
  of,
  finalize,
  shareReplay,
  MonoTypeOperatorFunction,
  identity,
} from 'rxjs';
import { InvalidationBusService } from './invalidation-bus.service';
import { TokenService } from './token-service';

@Service()
export class ProfileService {
  private readonly http = inject(HttpClient);
  private readonly invalidationBus = inject(InvalidationBusService, { optional: true });
  private readonly tokenService = inject(TokenService, { optional: true });
  private readonly destroyRef = inject(DestroyRef, { optional: true });
  private readonly baseUrl = `${environment.apiUrl}/users`;

  readonly currentProfile = signal<UserProfile | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly isRefreshing = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly initialLoading = computed(() => this.isLoading() && this.currentProfile() === null);

  private loadedUserId: string | null = null;
  private requestSequence = 0;
  private inFlightProfile$: Observable<UserProfile> | null = null;

  constructor() {
    this.invalidationBus?.sessionCleared$
      ?.pipe(this.withDestroy())
      .subscribe(() => this.clearProfile());
  }

  private withDestroy<T>(): MonoTypeOperatorFunction<T> {
    return this.destroyRef ? takeUntilDestroyed(this.destroyRef) : identity;
  }

  readonly fullName = computed(() => {
    const profile = this.currentProfile();
    return profile ? `${profile.firstName} ${profile.lastName}`.trim() : 'Usuario';
  });

  readonly userInitials = computed(() => {
    const profile = this.currentProfile();
    if (!profile) return 'U';
    const first = profile.firstName?.[0]?.toUpperCase() ?? '';
    const last = profile.lastName?.[0]?.toUpperCase() ?? '';
    return `${first}${last}` || 'U';
  });

  getMyProfile(forceRefresh = false): Observable<UserProfile> {
    const activeUserId = this.tokenService?.getUserId?.() ?? null;
    if (activeUserId && this.loadedUserId && this.loadedUserId !== activeUserId) {
      this.clearProfile();
    }

    if (this.currentProfile() !== null && !forceRefresh) {
      return of(this.currentProfile()!);
    }

    if (!forceRefresh && this.inFlightProfile$) {
      return this.inFlightProfile$;
    }

    const seq = ++this.requestSequence;
    if (this.currentProfile() !== null) {
      this.isRefreshing.set(true);
    } else {
      this.isLoading.set(true);
    }

    const req$ = this.http.get<UserProfile>(`${this.baseUrl}/me`).pipe(
      tap((profile) => {
        if (seq !== this.requestSequence) return;
        this.currentProfile.set(profile);
        this.loadedUserId = activeUserId ?? profile.id ?? this.loadedUserId;
        this.isLoading.set(false);
        this.isRefreshing.set(false);
      }),
      catchError((error) => {
        if (seq === this.requestSequence) {
          this.isLoading.set(false);
          this.isRefreshing.set(false);
        }
        return throwError(() => error);
      }),
      finalize(() => {
        if (this.inFlightProfile$ === req$) {
          this.inFlightProfile$ = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    if (!forceRefresh) {
      this.inFlightProfile$ = req$;
    }

    return req$;
  }

  updateProfile(request: UpdateUserProfileRequest): Observable<UserProfile> {
    const previous = this.currentProfile();
    if (previous) {
      this.currentProfile.set({
        ...previous,
        firstName: request.firstName,
        lastName: request.lastName,
        phone: request.phone !== undefined ? request.phone : previous.phone,
      });
    }

    this.isSaving.set(true);
    return this.http.put<UserProfile>(`${this.baseUrl}/me`, request).pipe(
      tap((updated) => {
        this.currentProfile.set(updated);
        this.loadedUserId = this.tokenService?.getUserId?.() ?? updated.id ?? this.loadedUserId;
        this.isSaving.set(false);
        const fullName = `${updated.firstName} ${updated.lastName}`.trim();
        this.invalidationBus?.dispatchUserProfileMutated?.({
          userId: updated.id,
          fullName,
          firstName: updated.firstName,
          lastName: updated.lastName,
          phone: updated.phone,
        });
        this.invalidationBus?.dispatchCacheInvalidated?.({
          storeId: 'GLOBAL',
          module: 'PROFILE',
          origin: 'MERCHANT',
        });
      }),
      catchError((error) => {
        if (previous !== null) {
          this.currentProfile.set(previous);
        }
        this.isSaving.set(false);
        return throwError(() => error);
      }),
    );
  }

  requestEmailChange(payload: RequestEmailChangeRequest): Observable<EmailChangeStatusResponse> {
    return this.http.post<EmailChangeStatusResponse>(`${this.baseUrl}/me/email-change`, payload).pipe(
      tap((res) => {
        const previous = this.currentProfile();
        if (previous) {
          this.currentProfile.set({ ...previous, pendingEmail: res.pendingEmail });
        }
      }),
    );
  }

  resendEmailChange(): Observable<EmailChangeStatusResponse> {
    return this.http.post<EmailChangeStatusResponse>(`${this.baseUrl}/me/email-change/resend`, {}).pipe(
      tap((res) => {
        const previous = this.currentProfile();
        if (previous) {
          this.currentProfile.set({ ...previous, pendingEmail: res.pendingEmail });
        }
      }),
    );
  }

  cancelEmailChange(): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/me/email-change`).pipe(
      tap(() => {
        const previous = this.currentProfile();
        if (previous) {
          this.currentProfile.set({ ...previous, pendingEmail: null });
        }
      }),
    );
  }

  confirmEmailChange(token: string): Observable<void> {
    return this.http.post<void>(`${environment.apiUrl}/auth/confirm-email-change`, { token });
  }

  clearProfile(): void {
    this.requestSequence++;
    this.inFlightProfile$ = null;
    this.loadedUserId = null;
    this.currentProfile.set(null);
    this.isLoading.set(false);
    this.isRefreshing.set(false);
    this.isSaving.set(false);
  }
}
