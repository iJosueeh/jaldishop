import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  HostListener,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matAddOutline,
  matCalendarTodayOutline,
  matCallOutline,
  matCheckOutline,
  matCloseOutline,
  matDeleteOutline,
  matErrorOutline,
  matKeyboardArrowDownOutline,
  matKeyboardArrowUpOutline,
  matLocationOnOutline,
  matMailOutline,
  matMapOutline,
  matNotesOutline,
  matPaymentsOutline,
  matPersonOutline,
  matReceiptLongOutline,
  matRefreshOutline,
  matRemoveOutline,
  matScheduleOutline,
  matSearchOutline,
  matShoppingBagOutline,
  matStorefrontOutline,
  matTimerOutline,
  matTwoWheelerOutline,
} from '@ng-icons/material-symbols/outline';
import { catchError, distinctUntilChanged, of, startWith, Subject, switchMap, tap } from 'rxjs';
import {
  CreateMerchantOrderItemRequest,
  CreateMerchantOrderRequest,
  DeliveryMode,
  MerchantOrder,
  PaymentMethod,
} from '../../../core/models/order.models';
import {
  MerchantCapacitySlotOccupancy,
  MerchantStoreCapacityOccupancy,
} from '../../../core/models/capacity.models';
import { NormalizedApiError } from '../../../core/models/api-error.models';
import { ProductService } from '../../../core/services/product.service';
import { StoreService } from '../../../core/services/store.service';
import { OrderService } from '../../../core/services/order.service';
import { ToastService } from '../../../core/services/toast.service';
import { CapacityService } from '../../../core/services/capacity.service';
import { ErrorHandlerService } from '../../../core/services/error-handler.service';
import { mapDetailToMerchantOrder } from '../../../core/adapters/order.adapter';
import { getOperatingDateLima } from '../../../core/utils/date.utils';
import { LocationPickerMapComponent } from '../location-picker-map/location-picker-map';
import { GeocodingResult } from '../../../core/services/geocoding.service';

export interface CatalogProductItem {
  id: string;
  variantId: string;
  productId: string;
  name: string;
  presentationName: string;
  sku: string;
  price: number;
  category: string;
}

export interface PaymentMethodOption {
  value: PaymentMethod;
  label: string;
}

export const PAYMENT_METHOD_OPTIONS: PaymentMethodOption[] = [
  { value: 'YAPE', label: 'Yape' },
  { value: 'PLIN', label: 'Plin' },
  { value: 'EFECTIVO', label: 'Efectivo' },
  { value: 'TARJETA', label: 'Tarjeta' },
  { value: 'TRANSFERENCIA', label: 'Transferencia' },
  { value: 'BCP', label: 'BCP' },
  { value: 'MERCADO_PAGO', label: 'Mercado Pago' },
];

export const PHONE_PATTERN = /^\+?[0-9]{9,15}$/;

@Component({
  selector: 'app-create-order-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, ReactiveFormsModule, NgIcon, LocationPickerMapComponent],
  viewProviders: [
    provideIcons({
      matAddOutline,
      matCalendarTodayOutline,
      matCallOutline,
      matCheckOutline,
      matCloseOutline,
      matDeleteOutline,
      matErrorOutline,
      matKeyboardArrowDownOutline,
      matKeyboardArrowUpOutline,
      matLocationOnOutline,
      matMailOutline,
      matMapOutline,
      matNotesOutline,
      matPaymentsOutline,
      matPersonOutline,
      matReceiptLongOutline,
      matRefreshOutline,
      matRemoveOutline,
      matScheduleOutline,
      matSearchOutline,
      matShoppingBagOutline,
      matStorefrontOutline,
      matTimerOutline,
      matTwoWheelerOutline,
    }),
  ],
  templateUrl: './create-order-modal.html',
  styleUrl: './create-order-modal.css',
})
export class CreateOrderModal {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  readonly productService = inject(ProductService);
  readonly storeService = inject(StoreService);
  readonly orderService = inject(OrderService);
  readonly capacityService = inject(CapacityService);
  readonly errorHandler = inject(ErrorHandlerService);
  readonly toastService = inject(ToastService);
  readonly Number = Number;

  readonly customerNameInput = viewChild<ElementRef<HTMLInputElement>>('customerNameInput');

  isOpen = input<boolean>(false);
  closeModal = output<void>();
  orderCreated = output<MerchantOrder>();

  readonly paymentMethodOptions = PAYMENT_METHOD_OPTIONS;
  readonly todayOperatingDate = getOperatingDateLima();

  readonly activeMobileTab = signal<'DATA' | 'ITEMS'>('DATA');
  readonly productSearchQuery = signal<string>('');
  readonly isSearchDropdownOpen = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly isClosing = signal<boolean>(false);
  readonly showMapPicker = signal<boolean>(false);
  readonly submitAttempted = signal<boolean>(false);
  readonly submitError = signal<NormalizedApiError | null>(null);
  readonly recentlyAddedVariantId = signal<string | null>(null);

  // Capacidad / Franjas horarias
  readonly occupancy = signal<MerchantStoreCapacityOccupancy | null>(null);
  readonly isLoadingCapacity = signal<boolean>(false);
  readonly capacityError = signal<string | null>(null);
  readonly selectedSlotKey = signal<string | null>(null);

  private readonly capacityDateTrigger$ = new Subject<{ storeId: string; date: string; force?: boolean }>();
  private recentAddTimer: ReturnType<typeof setTimeout> | null = null;
  private closeTimer: ReturnType<typeof setTimeout> | null = null;

  readonly orderForm: FormGroup = this.fb.group({
    customerName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(200)]],
    customerPhone: ['', [Validators.required, Validators.pattern(PHONE_PATTERN)]],
    customerEmail: ['', [Validators.email]],
    deliveryMode: ['DELIVERY' as DeliveryMode, [Validators.required]],
    deliveryAddress: ['', [Validators.required]],
    deliveryReference: [''],
    deliveryLatitude: [null as number | null],
    deliveryLongitude: [null as number | null],
    deliveryFee: [5.0, [Validators.min(0)]],
    serviceDate: [this.todayOperatingDate, [Validators.required]],
    scheduledTime: [this.getDefaultScheduledTime(), [Validators.required]],
    serviceStartTime: [''],
    serviceEndTime: [''],
    paymentMethod: ['YAPE' as PaymentMethod, [Validators.required]],
    notes: [''],
    items: this.fb.array([], (control) => {
      return (control as FormArray).length > 0 ? null : { required: true };
    }),
  });

  get itemsFormArray(): FormArray {
    return this.orderForm.get('items') as FormArray;
  }

  private readonly itemsValue = toSignal(
    this.itemsFormArray.valueChanges.pipe(startWith(this.itemsFormArray.value)),
    { initialValue: this.itemsFormArray.value },
  );

  private readonly deliveryModeValue = toSignal(
    this.orderForm.get('deliveryMode')!.valueChanges.pipe(
      startWith(this.orderForm.get('deliveryMode')?.value as DeliveryMode),
    ),
    { initialValue: (this.orderForm.get('deliveryMode')?.value as DeliveryMode) ?? 'DELIVERY' },
  );

  private readonly deliveryFeeValue = toSignal(
    this.orderForm.get('deliveryFee')!.valueChanges.pipe(
      startWith(this.orderForm.get('deliveryFee')?.value as number),
    ),
    { initialValue: Number(this.orderForm.get('deliveryFee')?.value ?? 0) },
  );

  private readonly paymentMethodValue = toSignal(
    this.orderForm.get('paymentMethod')!.valueChanges.pipe(
      startWith(this.orderForm.get('paymentMethod')?.value as PaymentMethod),
    ),
    { initialValue: (this.orderForm.get('paymentMethod')?.value as PaymentMethod) ?? 'YAPE' },
  );

  private readonly serviceDateValue = toSignal(
    this.orderForm.get('serviceDate')!.valueChanges.pipe(
      startWith(this.orderForm.get('serviceDate')?.value as string),
    ),
    { initialValue: (this.orderForm.get('serviceDate')?.value as string) ?? this.todayOperatingDate },
  );

  readonly scheduledTimeValue = toSignal(
    this.orderForm.get('scheduledTime')!.valueChanges.pipe(
      startWith(this.orderForm.get('scheduledTime')?.value as string),
    ),
    { initialValue: this.orderForm.get('scheduledTime')?.value as string },
  );

  readonly deliveryLatValue = toSignal(
    this.orderForm.get('deliveryLatitude')!.valueChanges.pipe(
      startWith(this.orderForm.get('deliveryLatitude')?.value as number | null),
    ),
    { initialValue: null as number | null },
  );

  readonly deliveryLngValue = toSignal(
    this.orderForm.get('deliveryLongitude')!.valueChanges.pipe(
      startWith(this.orderForm.get('deliveryLongitude')?.value as number | null),
    ),
    { initialValue: null as number | null },
  );

  // Totales reactivos sin recálculo imperativo en template
  readonly currentDeliveryMode = computed<DeliveryMode>(() => this.deliveryModeValue() ?? 'DELIVERY');
  readonly currentPaymentMethod = computed<PaymentMethod>(() => this.paymentMethodValue() ?? 'YAPE');

  readonly totalUnits = computed<number>(() => {
    const rawItems = (this.itemsValue() ?? []) as Array<{ quantity?: number }>;
    return rawItems.reduce((acc, curr) => acc + Math.max(0, Number(curr.quantity) || 0), 0);
  });

  readonly itemsSubtotal = computed<number>(() => {
    const rawItems = (this.itemsValue() ?? []) as Array<{ quantity?: number; unitPrice?: number }>;
    return rawItems.reduce(
      (acc, curr) => acc + Math.max(0, Number(curr.quantity) || 0) * Math.max(0, Number(curr.unitPrice) || 0),
      0,
    );
  });

  readonly effectiveDeliveryFee = computed<number>(() => {
    if (this.currentDeliveryMode() !== 'DELIVERY') return 0;
    const fee = Number(this.deliveryFeeValue());
    return Number.isFinite(fee) && fee >= 0 ? fee : 0;
  });

  readonly grandTotal = computed<number>(() => this.itemsSubtotal() + this.effectiveDeliveryFee());

  readonly isDateClosed = computed<boolean>(() => this.occupancy()?.isClosed ?? false);

  readonly capacitySlots = computed<MerchantCapacitySlotOccupancy[]>(() => this.occupancy()?.slots ?? []);

  readonly hasConfiguredSlots = computed<boolean>(() => this.capacitySlots().length > 0);

  readonly scheduledTimeRelativeText = computed(() => {
    const dateStr = this.serviceDateValue();
    if (dateStr && dateStr !== getOperatingDateLima()) {
      return `Programado (${dateStr})`;
    }
    const timeStr = this.scheduledTimeValue();
    if (!timeStr || typeof timeStr !== 'string' || !timeStr.includes(':')) {
      return '';
    }

    const [hours, minutes] = timeStr.split(':').map(Number);
    if (isNaN(hours) || isNaN(minutes)) return '';

    const now = new Date();
    const scheduledDate = new Date();
    scheduledDate.setHours(hours, minutes, 0, 0);

    const diffMinutes = Math.round((scheduledDate.getTime() - now.getTime()) / (60 * 1000));

    if (diffMinutes < -10) {
      return 'Hora anterior a la actual';
    }
    if (diffMinutes >= -10 && diffMinutes < 5) {
      return 'Inmediato (ahora)';
    }
    if (diffMinutes >= 5 && diffMinutes < 60) {
      return `En ~${diffMinutes} min`;
    }
    const h = Math.floor(diffMinutes / 60);
    const m = diffMinutes % 60;
    return m === 0 ? `En ~${h} h` : `En ~${h}h ${m}m`;
  });

  readonly catalogProducts = computed<CatalogProductItem[]>(() => {
    const products = this.productService.products();
    if (!products || products.length === 0) {
      return [];
    }
    const items: CatalogProductItem[] = [];
    for (const p of products) {
      if (p.status !== 'ACTIVE') continue;
      const categoryName = p.categoryName || 'General';

      if (p.variants && p.variants.length > 0) {
        const activeVariants = p.variants.filter((v) => v.status === 'ACTIVE');
        const targetVariants = activeVariants.length > 0 ? activeVariants : p.variants;
        for (const v of targetVariants) {
          items.push({
            id: v.id,
            variantId: v.id,
            productId: p.id,
            name:
              targetVariants.length > 1 && v.presentationName
                ? `${p.name} (${v.presentationName})`
                : p.name,
            presentationName: v.presentationName || '',
            sku: v.sku || '',
            price: v.priceAmount,
            category: categoryName,
          });
        }
      } else {
        items.push({
          id: p.id,
          variantId: p.id,
          productId: p.id,
          name: p.name,
          presentationName: '',
          sku: '',
          price: p.minPrice || 0,
          category: categoryName,
        });
      }
    }
    return items;
  });

  readonly filteredCatalogProducts = computed(() => {
    const q = this.productSearchQuery().trim().toLowerCase();
    const list = this.catalogProducts();
    if (!q) {
      return list.slice(0, 20);
    }
    return list
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.presentationName.toLowerCase().includes(q),
      )
      .slice(0, 20);
  });

  constructor() {
    this.capacityDateTrigger$
      .pipe(
        distinctUntilChanged(
          (a, b) => !b.force && a.storeId === b.storeId && a.date === b.date,
        ),
        tap(() => {
          this.isLoadingCapacity.set(true);
          this.capacityError.set(null);
        }),
        switchMap(({ storeId, date }) =>
          this.capacityService.getStoreCapacityOccupancy(storeId, date).pipe(
            catchError((err) => {
              const normalized = this.errorHandler.normalize(err);
              this.capacityError.set(normalized.message);
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.isLoadingCapacity.set(false);
        this.occupancy.set(result);
        this.syncDefaultSlotFromOccupancy(result);
      });

    effect(() => {
      const open = this.isOpen();
      if (open) {
        const storeId = this.storeService.currentStore()?.id;
        if (storeId) {
          if (this.productService.products().length === 0) {
            this.productService
              .loadProducts(storeId)
              .pipe(takeUntilDestroyed(this.destroyRef))
              .subscribe();
          }
          const date = this.orderForm.get('serviceDate')?.value || getOperatingDateLima();
          this.capacityDateTrigger$.next({ storeId, date });
        }
        queueMicrotask(() => {
          this.customerNameInput()?.nativeElement?.focus();
        });
      }
    });

    this.destroyRef.onDestroy(() => {
      if (this.recentAddTimer) clearTimeout(this.recentAddTimer);
      if (this.closeTimer) clearTimeout(this.closeTimer);
    });
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscapeKey(event: Event): void {
    if (!this.isOpen() || this.isSubmitting()) return;
    if (this.isSearchDropdownOpen()) {
      event.stopPropagation();
      this.isSearchDropdownOpen.set(false);
      return;
    }
    this.handleClose();
  }

  setMobileTab(tab: 'DATA' | 'ITEMS'): void {
    this.activeMobileTab.set(tab);
  }

  onServiceDateChange(event: Event): void {
    const date = (event.target as HTMLInputElement).value;
    if (!date) return;
    this.orderForm.patchValue({ serviceDate: date });
    this.selectedSlotKey.set(null);
    this.orderForm.patchValue({ serviceStartTime: '', serviceEndTime: '' });
    const storeId = this.storeService.currentStore()?.id;
    if (storeId) {
      this.capacityDateTrigger$.next({ storeId, date, force: true });
    }
  }

  retryLoadCapacity(): void {
    const storeId = this.storeService.currentStore()?.id;
    const date = this.orderForm.get('serviceDate')?.value || getOperatingDateLima();
    if (storeId) {
      this.capacityDateTrigger$.next({ storeId, date, force: true });
    }
  }

  selectCapacitySlot(slot: MerchantCapacitySlotOccupancy): void {
    if (slot.availableCapacity <= 0 || this.isDateClosed()) return;
    const key = this.getSlotKey(slot);
    this.selectedSlotKey.set(key);
    this.orderForm.patchValue({
      serviceStartTime: slot.startTime,
      serviceEndTime: slot.endTime,
      scheduledTime: slot.startTime.slice(0, 5),
    });
    this.orderForm.get('scheduledTime')?.markAsDirty();
  }

  getSlotKey(slot: MerchantCapacitySlotOccupancy): string {
    return `${slot.startTime}-${slot.endTime}`;
  }

  formatSlotTime(time: string): string {
    return time ? time.slice(0, 5) : '';
  }

  private syncDefaultSlotFromOccupancy(occ: MerchantStoreCapacityOccupancy | null): void {
    if (!occ || occ.isClosed || !occ.slots || occ.slots.length === 0) {
      this.selectedSlotKey.set(null);
      this.orderForm.patchValue({ serviceStartTime: '', serviceEndTime: '' });
      return;
    }
    const currentKey = this.selectedSlotKey();
    const stillValid = occ.slots.find(
      (s) => this.getSlotKey(s) === currentKey && s.availableCapacity > 0,
    );
    if (stillValid) return;

    const firstAvailable = occ.slots.find((s) => s.availableCapacity > 0);
    if (firstAvailable) {
      this.selectCapacitySlot(firstAvailable);
    } else {
      this.selectedSlotKey.set(null);
      this.orderForm.patchValue({ serviceStartTime: '', serviceEndTime: '' });
    }
  }

  createItemFormGroup(name = '', quantity = 1, unitPrice = 0, variantId = ''): FormGroup {
    return this.fb.group({
      variantId: [variantId],
      name: [name, [Validators.required, Validators.minLength(2)]],
      quantity: [quantity, [Validators.required, Validators.min(1)]],
      unitPrice: [unitPrice, [Validators.required, Validators.min(0)]],
    });
  }

  getDefaultScheduledTime(): string {
    const d = new Date(Date.now() + 30 * 60 * 1000);
    const hours = d.getHours().toString().padStart(2, '0');
    const minutes = d.getMinutes().toString().padStart(2, '0');
    return `${hours}:${minutes}`;
  }

  setQuickTime(minutesFromNow: number): void {
    const d = new Date(Date.now() + minutesFromNow * 60 * 1000);
    const hours = d.getHours().toString().padStart(2, '0');
    const minutes = d.getMinutes().toString().padStart(2, '0');
    this.selectedSlotKey.set(null);
    this.orderForm.patchValue({
      scheduledTime: `${hours}:${minutes}`,
      serviceStartTime: '',
      serviceEndTime: '',
    });
    this.orderForm.get('scheduledTime')?.markAsDirty();
  }

  adjustScheduledTime(deltaMinutes: number): void {
    const current = this.orderForm.get('scheduledTime')?.value || this.getDefaultScheduledTime();
    let [h, m] = current.split(':').map(Number);
    if (isNaN(h) || isNaN(m)) {
      const d = new Date();
      h = d.getHours();
      m = d.getMinutes();
    }
    const totalMinutes = h * 60 + m + deltaMinutes;
    const normalizedMinutes = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
    const newH = Math.floor(normalizedMinutes / 60)
      .toString()
      .padStart(2, '0');
    const newM = (normalizedMinutes % 60).toString().padStart(2, '0');
    this.selectedSlotKey.set(null);
    this.orderForm.patchValue({
      scheduledTime: `${newH}:${newM}`,
      serviceStartTime: '',
      serviceEndTime: '',
    });
    this.orderForm.get('scheduledTime')?.markAsDirty();
  }

  onSearchFocus(): void {
    this.isSearchDropdownOpen.set(true);
  }

  onSearchBlur(): void {
    this.isSearchDropdownOpen.set(false);
  }

  onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.productSearchQuery.set(value);
    this.isSearchDropdownOpen.set(true);
  }

  selectProductFromSearch(product: CatalogProductItem, event?: Event): void {
    event?.preventDefault();
    const controls = this.itemsFormArray.controls;

    const existingIndex = controls.findIndex(
      (ctrl) =>
        (ctrl.get('variantId')?.value && ctrl.get('variantId')?.value === product.variantId) ||
        ctrl.get('name')?.value?.trim().toLowerCase() === product.name.trim().toLowerCase(),
    );

    if (existingIndex >= 0) {
      this.incrementQuantity(existingIndex);
    } else {
      this.itemsFormArray.push(
        this.createItemFormGroup(product.name, 1, product.price, product.variantId),
      );
    }

    this.triggerAddedFeedback(product.variantId);
    this.productSearchQuery.set('');
    this.isSearchDropdownOpen.set(false);
  }

  private triggerAddedFeedback(variantId: string): void {
    if (this.recentAddTimer) clearTimeout(this.recentAddTimer);
    this.recentlyAddedVariantId.set(variantId);
    this.recentAddTimer = setTimeout(() => {
      this.recentlyAddedVariantId.set(null);
    }, 900);
  }

  addCustomItem(): void {
    const catalog = this.catalogProducts();
    if (catalog.length === 0) {
      this.toastService.warning('Tu tienda no tiene productos activos en el catálogo');
      return;
    }

    const query = this.productSearchQuery().trim().toLowerCase();
    if (!query) {
      const available =
        catalog.find(
          (p) =>
            !this.itemsFormArray.controls.some(
              (ctrl) => ctrl.get('variantId')?.value === p.variantId,
            ),
        ) || catalog[0];

      if (available) {
        this.selectProductFromSearch(available);
      }
      return;
    }

    const matchedProduct = catalog.find(
      (p) =>
        p.name.toLowerCase().includes(query) ||
        p.category.toLowerCase().includes(query) ||
        p.sku.toLowerCase().includes(query),
    );

    if (matchedProduct) {
      this.selectProductFromSearch(matchedProduct);
    } else {
      this.toastService.warning('El producto no pertenece al catálogo de tu tienda');
    }
  }

  removeItem(index: number): void {
    if (this.itemsFormArray.length > 0) {
      this.itemsFormArray.removeAt(index);
    }
  }

  incrementQuantity(index: number): void {
    const control = this.itemsFormArray.at(index).get('quantity');
    if (control) {
      const curr = Number(control.value) || 1;
      control.setValue(curr + 1);
    }
  }

  decrementQuantity(index: number): void {
    const control = this.itemsFormArray.at(index).get('quantity');
    if (control) {
      const curr = Number(control.value) || 1;
      if (curr > 1) {
        control.setValue(curr - 1);
      }
    }
  }

  // Métodos helper conservados para compatibilidad con callers/tests
  calculateTotalUnits(): number {
    return this.totalUnits();
  }

  calculateItemsSubtotal(): number {
    return this.itemsSubtotal();
  }

  calculateGrandTotal(): number {
    return this.grandTotal();
  }

  onDeliveryModeChange(mode: DeliveryMode): void {
    this.orderForm.patchValue({ deliveryMode: mode });
    const addressControl = this.orderForm.get('deliveryAddress');
    const feeControl = this.orderForm.get('deliveryFee');

    if (mode === 'DELIVERY') {
      addressControl?.setValidators([Validators.required]);
      feeControl?.setValidators([Validators.min(0)]);
      if (!feeControl?.value && feeControl?.value !== 0) {
        this.orderForm.patchValue({ deliveryFee: 5.0 });
      }
    } else {
      addressControl?.clearValidators();
      this.showMapPicker.set(false);
      this.orderForm.patchValue({
        deliveryFee: 0,
        deliveryLatitude: null,
        deliveryLongitude: null,
      });
    }
    addressControl?.updateValueAndValidity();
    feeControl?.updateValueAndValidity();
  }

  toggleMapPicker(): void {
    this.showMapPicker.update((prev) => !prev);
  }

  onMapCoordinatesChange(coords: { lat: number; lng: number }): void {
    this.orderForm.patchValue({
      deliveryLatitude: Number(coords.lat.toFixed(6)),
      deliveryLongitude: Number(coords.lng.toFixed(6)),
    });
  }

  onMapAddressSelected(result: GeocodingResult): void {
    if (result?.displayName && !this.orderForm.get('deliveryAddress')?.value?.trim()) {
      this.orderForm.patchValue({ deliveryAddress: result.displayName });
    }
  }

  setPaymentMethod(paymentMethod: PaymentMethod): void {
    this.orderForm.patchValue({ paymentMethod });
  }

  shouldShowError(controlName: string): boolean {
    const ctrl = this.orderForm.get(controlName);
    if (!ctrl) return false;
    return ctrl.invalid && (ctrl.touched || this.submitAttempted());
  }

  getFieldServerError(controlName: string): string | null {
    const err = this.submitError();
    if (!err?.fieldErrors) return null;
    return err.fieldErrors[controlName] ?? null;
  }

  handleClose(): void {
    if (this.isClosing() || this.isSubmitting()) return;
    this.isClosing.set(true);
    this.closeTimer = setTimeout(() => {
      this.isClosing.set(false);
      this.onClose();
    }, 180);
  }

  onClose(): void {
    this.submitError.set(null);
    this.submitAttempted.set(false);
    this.closeModal.emit();
  }

  onSubmit(): void {
    this.submitAttempted.set(true);
    this.submitError.set(null);

    if (this.isDateClosed()) {
      this.submitError.set({
        status: 422,
        code: 'STORE_CLOSED_DATE',
        message: 'La tienda figura cerrada por excepción para la fecha seleccionada. Elige otra fecha de servicio.',
        fieldErrors: {},
        timestamp: new Date(),
      });
      return;
    }

    if (this.orderForm.invalid || this.itemsFormArray.length === 0 || this.isSubmitting()) {
      this.orderForm.markAllAsTouched();
      return;
    }

    const store = this.storeService.currentStore();
    if (!store?.id) {
      this.submitError.set({
        status: 400,
        code: 'STORE_NOT_FOUND',
        message: 'No se ha detectado una tienda activa para registrar el pedido.',
        fieldErrors: {},
        timestamp: new Date(),
      });
      return;
    }

    const rawItems = this.itemsFormArray.value as Array<{
      variantId?: string;
      name: string;
      quantity: number;
      unitPrice: number;
    }>;

    const catalog = this.catalogProducts();
    const orderItems: CreateMerchantOrderItemRequest[] = [];

    for (const item of rawItems) {
      let vId = item.variantId;
      if (!vId) {
        const found = catalog.find((c) => c.name.toLowerCase() === item.name.trim().toLowerCase());
        vId = found?.variantId || found?.id;
      }
      if (!vId) {
        this.toastService.error(
          `El producto "${item.name}" no está vinculado a una variante activa del catálogo`,
        );
        return;
      }
      orderItems.push({
        variantId: vId,
        quantity: Number(item.quantity) || 1,
        unitPriceAmount: Number(item.unitPrice) || 0,
      });
    }

    const formVal = this.orderForm.value;
    let startTime: string | undefined = formVal.serviceStartTime || undefined;
    let endTime: string | undefined = formVal.serviceEndTime || undefined;

    if (!startTime || !endTime) {
      const timeStr = formVal.scheduledTime || this.getDefaultScheduledTime();
      if (timeStr && typeof timeStr === 'string' && timeStr.includes(':')) {
        const [h, m] = timeStr.split(':');
        startTime = `${h.padStart(2, '0')}:${m.padStart(2, '0')}:00`;
        const endTotal = (parseInt(h, 10) * 60 + parseInt(m, 10) + 30) % (24 * 60);
        const eh = Math.floor(endTotal / 60)
          .toString()
          .padStart(2, '0');
        const em = (endTotal % 60).toString().padStart(2, '0');
        endTime = `${eh}:${em}:00`;
      }
    }

    const emailTrimmed = formVal.customerEmail?.trim();
    const isDelivery = formVal.deliveryMode === 'DELIVERY';

    const request: CreateMerchantOrderRequest = {
      deliveryMode: formVal.deliveryMode,
      customerName: formVal.customerName.trim(),
      customerPhone: formVal.customerPhone.trim(),
      customerEmail: emailTrimmed ? emailTrimmed : undefined,
      deliveryAddress: isDelivery ? formVal.deliveryAddress?.trim() : undefined,
      deliveryReference:
        isDelivery && formVal.deliveryReference?.trim()
          ? formVal.deliveryReference.trim()
          : undefined,
      deliveryLatitude:
        isDelivery && formVal.deliveryLatitude != null ? Number(formVal.deliveryLatitude) : undefined,
      deliveryLongitude:
        isDelivery && formVal.deliveryLongitude != null
          ? Number(formVal.deliveryLongitude)
          : undefined,
      deliveryFeeAmount: isDelivery ? Math.max(0, Number(formVal.deliveryFee) || 0) : 0,
      paymentMethod: formVal.paymentMethod,
      serviceDate: formVal.serviceDate || getOperatingDateLima(),
      serviceStartTime: startTime,
      serviceEndTime: endTime,
      notes: formVal.notes?.trim() ? formVal.notes.trim() : undefined,
      items: orderItems,
    };

    this.isSubmitting.set(true);
    this.orderService
      .createMerchantOrder(store.id, request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (createdDetail) => {
          this.isSubmitting.set(false);
          const mappedOrder = mapDetailToMerchantOrder(createdDetail);
          this.orderCreated.emit(mappedOrder);
          this.resetForm();
          this.closeModal.emit();
        },
        error: (err) => {
          this.isSubmitting.set(false);
          const normalized = this.errorHandler.normalize(err);
          this.submitError.set(normalized);
        },
      });
  }

  resetForm(): void {
    this.orderForm.reset({
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      deliveryMode: 'DELIVERY',
      deliveryAddress: '',
      deliveryReference: '',
      deliveryLatitude: null,
      deliveryLongitude: null,
      deliveryFee: 5.0,
      serviceDate: getOperatingDateLima(),
      scheduledTime: this.getDefaultScheduledTime(),
      serviceStartTime: '',
      serviceEndTime: '',
      paymentMethod: 'YAPE',
      notes: '',
    });
    this.itemsFormArray.clear();
    this.selectedSlotKey.set(null);
    this.showMapPicker.set(false);
    this.activeMobileTab.set('DATA');
    this.submitAttempted.set(false);
    this.submitError.set(null);
  }
}
