import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { StoreIdentityCard } from './components/store-identity-card/store-identity-card';
import { StoreDeliveryCard } from './components/store-delivery-card/store-delivery-card';
import { StoreLocationCard } from './components/store-location-card/store-location-card';
import { StorePreviewCard } from './components/store-preview-card/store-preview-card';
import { StoreDangerZoneCard } from './components/store-danger-zone-card/store-danger-zone-card';
import { StoreTaxCard } from './components/store-tax-card/store-tax-card';
import { DestructiveActionModal } from '../../shared/components/destructive-action-modal/destructive-action-modal';
import { SkeletonBlockComponent } from '../../shared/components/skeleton-loader';
import { ErrorHandlerService } from '../../core/services/error-handler.service';
import { ApiErrorMetadata } from '../../core/models/api-error.models';
import { NonNullableFormBuilder, Validators } from '@angular/forms';
import { StoreService } from '../../core/services/store.service';
import { AuthService } from '../../core/services/auth-service';
import { ToastService } from '../../core/services/toast.service';
import { StoreResponse, UpdateStoreRequest } from '../../core/models/store.models';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matOpenInNewOutline,
  matSaveOutline,
  matCheckCircleOutline,
  matErrorOutline,
  matDeleteOutline,
  matWarningOutline,
} from '@ng-icons/material-symbols/outline';

@Component({
  imports: [
    StoreIdentityCard,
    StoreTaxCard,
    StoreDeliveryCard,
    StoreLocationCard,
    StorePreviewCard,
    StoreDangerZoneCard,
    DestructiveActionModal,
    NgIcon,
    SkeletonBlockComponent,
  ],
  providers: [
    provideIcons({
      matOpenInNewOutline,
      matSaveOutline,
      matCheckCircleOutline,
      matErrorOutline,
      matDeleteOutline,
      matWarningOutline,
    }),
  ],
  selector: 'app-store',
  styleUrl: './store.css',
  templateUrl: './store.html',
})
export class Store {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly toastService = inject(ToastService);
  private readonly authService = inject(AuthService);
  readonly storeService = inject(StoreService);
  private readonly destroyRef = inject(DestroyRef);

  readonly saveSuccess = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly isDangerModalOpen = signal<boolean>(false);
  readonly isClosingStore = signal<boolean>(false);

  constructor() {
    this.storeService
      .getStoreCategories()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => {} });
  }

  openPublicCatalog(): void {
    const slug = this.storeService.currentStore()?.slug;
    if (slug) {
      window.open(`https://www.jaldishop.net/tienda/${slug}`, '_blank');
    } else {
      this.toastService.info('Configura y guarda el nombre de tu tienda para generar tu enlace público.');
    }
  }

  readonly storeForm = this.fb.group(
    {
      name: ['', [Validators.required, Validators.maxLength(160)]],
      description: [''],
      contactPhone: [''],
      address: [''],
      addressReference: [''],
      latitude: [null as number | null, [Validators.min(-90), Validators.max(90)]],
      longitude: [null as number | null, [Validators.min(-180), Validators.max(180)]],
      pickupEnabled: [true],
      deliveryEnabled: [true],
      deliveryFeeAmount: [5.0, [Validators.min(0)]],
      deliveryFeeCurrency: ['PEN'],
      taxRate: [18.0, [Validators.min(0), Validators.max(100)]],
      logoUrl: [''],
      bannerUrl: [''],
      instagramUrl: [''],
      facebookUrl: [''],
      whatsappNumber: [''],
      categoryIds: [[] as string[]],
    },
    {
      validators: [
        (control) => {
          const pickup = control.get('pickupEnabled')?.value;
          const delivery = control.get('deliveryEnabled')?.value;
          return !pickup && !delivery ? { requireAtLeastOneFulfillment: true } : null;
        },
        (control) => {
          const lat = control.get('latitude')?.value;
          const lng = control.get('longitude')?.value;
          const hasLat = lat !== null && lat !== undefined && lat !== '';
          const hasLng = lng !== null && lng !== undefined && lng !== '';
          return hasLat !== hasLng ? { coordinatesParityMismatch: true } : null;
        },
      ],
    }
  );

  private readonly _syncStoreFormEffect = effect(() => {
    const store = this.storeService.currentStore();
    if (store && !this.storeForm.dirty) {
      this.populateForm(store);
    }
  });

  onSave(): void {
    if (this.storeForm.invalid || (this.storeService.isSaving?.() ?? false)) {
      this.storeForm.markAllAsTouched();
      return;
    }

    this.resetFeedbackState();
    const request = this.buildUpdateRequest();

    this.storeService
      .updateStore(request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.populateForm(updated);
          this.storeForm.markAsPristine();
          this.handleSaveSuccess();
        },
        error: (err) => this.handleSaveError(err),
      });
  }

  private populateForm(store: StoreResponse): void {
    this.storeForm.patchValue({
      name: store.name,
      description: store.description ?? '',
      contactPhone: store.contactPhone ? store.contactPhone.replace(/^\+51\s*/, '') : '',
      address: store.address ?? '',
      addressReference: store.addressReference ?? '',
      latitude: store.latitude ?? null,
      longitude: store.longitude ?? null,
      pickupEnabled: store.pickupEnabled,
      deliveryEnabled: store.deliveryEnabled,
      deliveryFeeAmount: store.deliveryFeeAmount ?? 0,
      deliveryFeeCurrency: store.deliveryFeeCurrency ?? 'PEN',
      taxRate: store.taxRate ?? 18.0,
      logoUrl: store.logoUrl ?? '',
      bannerUrl: store.bannerUrl ?? '',
      instagramUrl: store.instagramUrl ?? '',
      facebookUrl: store.facebookUrl ?? '',
      whatsappNumber: store.whatsappNumber ? store.whatsappNumber.replace(/^\+51\s*/, '') : '',
      categoryIds: store.categoryIds ? Array.from(store.categoryIds) : [],
    });
  }

  private buildUpdateRequest(): UpdateStoreRequest {
    const value = this.storeForm.getRawValue();
    const rawPhone = value.contactPhone?.trim();
    const cleanPhone = rawPhone ? rawPhone.replace(/\D/g, '') : '';
    const normalizedPhone = cleanPhone
      ? (cleanPhone.startsWith('51') ? `+${cleanPhone}` : `+51${cleanPhone}`)
      : undefined;

    const rawWhatsapp = value.whatsappNumber?.trim();
    const cleanWhatsapp = rawWhatsapp ? rawWhatsapp.replace(/\D/g, '') : '';
    const normalizedWhatsapp = cleanWhatsapp
      ? (cleanWhatsapp.startsWith('51') ? `+${cleanWhatsapp}` : `+51${cleanWhatsapp}`)
      : undefined;

    const latVal = value.latitude !== null && value.latitude !== undefined && value.latitude !== ('' as any)
      ? Number(value.latitude)
      : undefined;
    const lngVal = value.longitude !== null && value.longitude !== undefined && value.longitude !== ('' as any)
      ? Number(value.longitude)
      : undefined;

    return {
      name: value.name.trim(),
      description: value.description.trim() || undefined,
      contactPhone: normalizedPhone,
      address: value.address.trim() || undefined,
      addressReference: value.addressReference.trim() || undefined,
      latitude: latVal,
      longitude: lngVal,
      pickupEnabled: value.pickupEnabled,
      deliveryEnabled: value.deliveryEnabled,
      deliveryFeeAmount: value.deliveryFeeAmount ?? undefined,
      deliveryFeeCurrency: value.deliveryFeeCurrency || 'PEN',
      taxRate: value.taxRate ?? undefined,
      logoUrl: value.logoUrl.trim() || undefined,
      bannerUrl: value.bannerUrl.trim() || undefined,
      instagramUrl: value.instagramUrl.trim() || undefined,
      facebookUrl: value.facebookUrl.trim() || undefined,
      whatsappNumber: normalizedWhatsapp,
      categoryIds: value.categoryIds && value.categoryIds.length > 0 ? value.categoryIds : undefined,
    };
  }

  private resetFeedbackState(): void {
    this.saveSuccess.set(false);
    this.errorMessage.set(null);
  }

  private handleSaveSuccess(): void {
    this.saveSuccess.set(true);
    setTimeout(() => this.saveSuccess.set(false), 3000);
  }

  private handleSaveError(error: any): void {
    const message = error?.error?.message ?? 'No se pudo guardar los cambios de la tienda.';
    this.errorMessage.set(message);
  }

  private readonly errorHandler = inject(ErrorHandlerService);

  readonly isReactivatingStore = signal<boolean>(false);
  readonly closeStoreErrorStatus = signal<number | null>(null);
  readonly closeStoreErrorMessage = signal<string | null>(null);
  readonly closeStoreConflictMetadata = signal<ApiErrorMetadata | null>(null);

  openDangerModal(): void {
    this.closeStoreErrorStatus.set(null);
    this.closeStoreErrorMessage.set(null);
    this.closeStoreConflictMetadata.set(null);
    this.isDangerModalOpen.set(true);
  }

  onConfirmCloseStore(): void {
    this.isClosingStore.set(true);
    this.storeService.closeMyStore().subscribe({
      next: (res) => {
        this.isClosingStore.set(false);
        this.isDangerModalOpen.set(false);
        const msg = res.message || 'Tu tienda y cuenta comercial han sido eliminadas permanentemente.';
        this.toastService.success(msg, 'Tienda Eliminada');
        setTimeout(() => {
          this.authService.logout();
        }, 1800);
      },
      error: (err) => {
        this.isClosingStore.set(false);
        const normalized = this.errorHandler.normalize(err);
        if (normalized.status === 409 || normalized.status === 403) {
          this.closeStoreErrorStatus.set(normalized.status);
          this.closeStoreErrorMessage.set(normalized.message);
          this.closeStoreConflictMetadata.set(normalized.metadata ?? null);
        } else {
          this.isDangerModalOpen.set(false);
          this.toastService.error(normalized.message);
        }
      },
    });
  }

  onFallbackDeactivateStore(): void {
    this.isClosingStore.set(true);
    this.storeService.deactivateMyStore().subscribe({
      next: (res) => {
        this.isClosingStore.set(false);
        this.isDangerModalOpen.set(false);
        this.toastService.info(res.message || 'Tu tienda ha sido desactivada.');
      },
      error: (err) => {
        this.isClosingStore.set(false);
        const normalized = this.errorHandler.normalize(err);
        this.toastService.error(normalized.message);
      },
    });
  }

  onReactivateStore(): void {
    this.isReactivatingStore.set(true);
    this.storeService.reactivateMyStore().subscribe({
      next: () => {
        this.isReactivatingStore.set(false);
        this.toastService.success('¡Tu tienda ha sido reactivada y ya es visible en el marketplace!');
      },
      error: (err) => {
        this.isReactivatingStore.set(false);
        const normalized = this.errorHandler.normalize(err);
        this.toastService.error(normalized.message);
      },
    });
  }
}
