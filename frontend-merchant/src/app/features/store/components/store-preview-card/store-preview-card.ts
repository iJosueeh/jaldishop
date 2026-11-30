import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormGroup } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matPreviewOutline,
  matStorefrontOutline,
  matStoreOutline,
  matMopedOutline,
  matCheckOutline,
  matContentCopyOutline,
  matPowerSettingsNewOutline,
  matPauseCircleOutline,
  matChatOutline,
  matPinDropOutline,
  matReceiptOutline,
  matShareOutline,
  matLinkOutline,
} from '@ng-icons/material-symbols/outline';
import { switchMap } from 'rxjs';
import { DecimalPipe } from '@angular/common';
import { ToastService } from '../../../../core/services/toast.service';
import { StoreResponse } from '../../../../core/models/store.models';
import { isValidImageUrl } from '../../../../core/utils/image.utils';
import { environment } from '../../../../../environments/environment';

@Component({
  imports: [NgIcon, DecimalPipe],
  providers: [
    provideIcons({
      matPreviewOutline,
      matStorefrontOutline,
      matStoreOutline,
      matMopedOutline,
      matCheckOutline,
      matContentCopyOutline,
      matPowerSettingsNewOutline,
      matPauseCircleOutline,
      matChatOutline,
      matPinDropOutline,
      matReceiptOutline,
      matShareOutline,
      matLinkOutline,
    }),
  ],
  selector: 'app-store-preview-card',
  styleUrl: './store-preview-card.css',
  templateUrl: './store-preview-card.html',
})
export class StorePreviewCard {
  private readonly toastService = inject(ToastService);

  readonly form = input<FormGroup>(new FormGroup({}));
  readonly store = input<StoreResponse | null>(null);

  private readonly form$ = toObservable(this.form);
  private readonly formValues = toSignal(
    this.form$.pipe(switchMap((f) => f.valueChanges)),
    { initialValue: null },
  );

  readonly isCopied = signal<boolean>(false);

  handlePauseStore(): void {
    this.toastService.info(
      'Para pausar temporalmente o configurar horarios, gestiona tus franjas en el módulo de Capacidad.',
    );
  }

  private getVal<T>(key: string, fallback: T): T {
    const liveVal = this.formValues()?.[key];
    if (liveVal !== undefined && liveVal !== null && liveVal !== '') {
      return liveVal;
    }
    const currentFormVal = this.form()?.get(key)?.value;
    if (currentFormVal !== undefined && currentFormVal !== null && currentFormVal !== '') {
      return currentFormVal;
    }
    return fallback;
  }

  readonly name = computed(() =>
    this.getVal('name', this.store()?.name || 'Nombre de tu Tienda'),
  );

  readonly description = computed(() =>
    this.getVal(
      'description',
      this.store()?.description ||
        'Productos preparados con la mejor dedicación. Realiza tu pedido con anticipación.',
    ),
  );

  readonly contactPhone = computed(() =>
    this.getVal('contactPhone', this.store()?.contactPhone || ''),
  );

  readonly displayContactPhone = computed(() => {
    const phone = this.contactPhone();
    if (!phone) return '';
    const clean = phone.replace(/^\+51\s*/, '').trim();
    return `+51 ${clean}`;
  });

  readonly address = computed(() =>
    this.getVal('address', this.store()?.address || ''),
  );

  readonly addressReference = computed(() =>
    this.getVal('addressReference', this.store()?.addressReference || ''),
  );

  readonly pickupEnabled = computed(() => {
    const live = this.formValues()?.pickupEnabled;
    if (live !== undefined && live !== null) return Boolean(live);
    const formVal = this.form()?.get('pickupEnabled')?.value;
    if (formVal !== undefined && formVal !== null) return Boolean(formVal);
    return this.store()?.pickupEnabled ?? true;
  });

  readonly deliveryEnabled = computed(() => {
    const live = this.formValues()?.deliveryEnabled;
    if (live !== undefined && live !== null) return Boolean(live);
    const formVal = this.form()?.get('deliveryEnabled')?.value;
    if (formVal !== undefined && formVal !== null) return Boolean(formVal);
    return this.store()?.deliveryEnabled ?? true;
  });

  readonly deliveryFeeAmount = computed(() => {
    const live = this.formValues()?.deliveryFeeAmount;
    if (live !== undefined && live !== null) return Number(live);
    const formVal = this.form()?.get('deliveryFeeAmount')?.value;
    if (formVal !== undefined && formVal !== null) return Number(formVal);
    return this.store()?.deliveryFeeAmount ?? 5.0;
  });

  readonly deliveryFeeCurrency = computed(() =>
    this.getVal('deliveryFeeCurrency', this.store()?.deliveryFeeCurrency || 'PEN'),
  );

  readonly taxRate = computed(() => {
    const live = this.formValues()?.taxRate;
    if (live !== undefined && live !== null && live !== '') return Number(live);
    const formVal = this.form()?.get('taxRate')?.value;
    if (formVal !== undefined && formVal !== null && formVal !== '') return Number(formVal);
    return this.store()?.taxRate ?? 18.0;
  });

  readonly logoUrl = computed(() =>
    this.getVal('logoUrl', this.store()?.logoUrl || ''),
  );

  readonly bannerUrl = computed(() =>
    this.getVal('bannerUrl', this.store()?.bannerUrl || ''),
  );

  readonly logoImageError = signal<boolean>(false);
  readonly bannerImageError = signal<boolean>(false);

  constructor() {
    effect(() => {
      this.logoUrl();
      this.logoImageError.set(false);
    });
    effect(() => {
      this.bannerUrl();
      this.bannerImageError.set(false);
    });
  }

  readonly hasValidLogo = computed(() => {
    const url = this.logoUrl();
    return isValidImageUrl(url) && !this.logoImageError();
  });

  readonly hasValidBanner = computed(() => {
    const url = this.bannerUrl();
    return isValidImageUrl(url) && !this.bannerImageError();
  });

  onLogoError(): void {
    this.logoImageError.set(true);
  }

  onBannerError(): void {
    this.bannerImageError.set(true);
  }

  readonly instagramUrl = computed(() =>
    this.getVal('instagramUrl', this.store()?.instagramUrl || ''),
  );

  readonly facebookUrl = computed(() =>
    this.getVal('facebookUrl', this.store()?.facebookUrl || ''),
  );

  readonly slug = computed(() => this.store()?.slug || 'mi-tienda');

  copyLink(): void {
    const url = `${environment.marketplaceUrl}/tienda/${this.slug()}`;
    navigator.clipboard.writeText(url).then(() => {
      this.isCopied.set(true);
      setTimeout(() => this.isCopied.set(false), 2000);
    });
  }
}
