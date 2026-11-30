import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentRef } from '@angular/core';
import { of, throwError } from 'rxjs';
import { CreateOrderModal } from './create-order-modal';
import { StoreService } from '../../../core/services/store.service';
import { OrderService } from '../../../core/services/order.service';
import { ProductService } from '../../../core/services/product.service';
import { CapacityService } from '../../../core/services/capacity.service';
import { Product } from '../../../core/models/product.models';
import { MerchantOrderDetailResponse } from '../../../core/models/order.models';
import { MerchantStoreCapacityOccupancy } from '../../../core/models/capacity.models';

describe('CreateOrderModal', () => {
  let component: CreateOrderModal;
  let fixture: ComponentFixture<CreateOrderModal>;
  let componentRef: ComponentRef<CreateOrderModal>;
  let productService: ProductService;
  let capacityService: CapacityService;
  let storeService: StoreService;

  const mockCatalogProducts: Product[] = [
    {
      id: 'prod-1',
      name: 'Camisa Lino Premium',
      categoryName: 'Ropa',
      status: 'ACTIVE',
      minPrice: 78.0,
      maxPrice: 78.0,
      variants: [
        {
          id: 'v-p1',
          productId: 'prod-1',
          sku: 'CAM-LINO-M',
          presentationName: 'Talla M',
          priceAmount: 78.0,
          status: 'ACTIVE',
          stock: 10,
        } as any,
      ],
    } as any,
    {
      id: 'prod-2',
      name: 'Pantalón Chino',
      categoryName: 'Ropa',
      status: 'ACTIVE',
      minPrice: 95.0,
      maxPrice: 95.0,
      variants: [
        {
          id: 'v-p2',
          productId: 'prod-2',
          sku: 'PAN-CHINO-32',
          presentationName: 'Talla 32',
          priceAmount: 95.0,
          status: 'ACTIVE',
          stock: 8,
        } as any,
      ],
    } as any,
  ];

  const mockOccupancy: MerchantStoreCapacityOccupancy = {
    storeId: 'store-100',
    date: '2026-11-30',
    isClosed: false,
    effectiveCapacity: 10,
    occupiedCapacity: 3,
    availableCapacity: 7,
    reservedCapacity: 1,
    committedCapacity: 2,
    occupancyPercentage: 30,
    slots: [
      {
        startTime: '14:00:00',
        endTime: '14:30:00',
        effectiveCapacity: 5,
        occupiedCapacity: 5,
        availableCapacity: 0,
        reservedCapacity: 0,
        committedCapacity: 5,
        occupancyPercentage: 100,
      },
      {
        startTime: '15:00:00',
        endTime: '15:30:00',
        effectiveCapacity: 5,
        occupiedCapacity: 2,
        availableCapacity: 3,
        reservedCapacity: 1,
        committedCapacity: 1,
        occupancyPercentage: 40,
      },
    ],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CreateOrderModal],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(CreateOrderModal);
    component = fixture.componentInstance;
    componentRef = fixture.componentRef;
    productService = TestBed.inject(ProductService);
    capacityService = TestBed.inject(CapacityService);
    storeService = TestBed.inject(StoreService);

    productService.products.set(mockCatalogProducts);
    storeService.currentStore.set({
      id: 'store-100',
      name: 'Mi Tienda',
      slug: 'mi-tienda',
      status: 'ACTIVE',
    } as any);

    vi.spyOn(capacityService, 'getStoreCapacityOccupancy').mockReturnValue(of(mockOccupancy));
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('debe validar deliveryMode de forma condicional (DELIVERY vs PICKUP)', () => {
    component.onDeliveryModeChange('DELIVERY');
    component.orderForm.patchValue({ deliveryAddress: '' });
    expect(component.orderForm.get('deliveryAddress')?.hasError('required')).toBe(true);

    component.onDeliveryModeChange('PICKUP');
    expect(component.orderForm.get('deliveryMode')?.value).toBe('PICKUP');
    expect(component.orderForm.get('deliveryAddress')?.valid).toBe(true);
    expect(component.orderForm.get('deliveryFee')?.value).toBe(0);
  });

  it('debe validar customerPhone según contrato backend (^\\+?[0-9]{9,15}$) y customerEmail opcional', () => {
    const phoneCtrl = component.orderForm.get('customerPhone')!;
    phoneCtrl.setValue('+51987654321');
    expect(phoneCtrl.valid).toBe(true);

    phoneCtrl.setValue('12345');
    expect(phoneCtrl.hasError('pattern')).toBe(true);

    const emailCtrl = component.orderForm.get('customerEmail')!;
    emailCtrl.setValue('');
    expect(emailCtrl.valid).toBe(true);

    emailCtrl.setValue('correo-invalido');
    expect(emailCtrl.hasError('email')).toBe(true);

    emailCtrl.setValue('cliente@jaldishop.pe');
    expect(emailCtrl.valid).toBe(true);
  });

  it('debe validar deliveryFee >= 0 y customerName maxLength 200', () => {
    const feeCtrl = component.orderForm.get('deliveryFee')!;
    feeCtrl.setValue(-5);
    expect(feeCtrl.hasError('min')).toBe(true);

    const nameCtrl = component.orderForm.get('customerName')!;
    nameCtrl.setValue('a'.repeat(201));
    expect(nameCtrl.hasError('maxlength')).toBe(true);
  });

  it('debe cargar franjas horarias desde CapacityService y seleccionar la primera con cupo', () => {
    componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    expect(capacityService.getStoreCapacityOccupancy).toHaveBeenCalledWith(
      'store-100',
      expect.any(String),
    );
    expect(component.orderForm.get('serviceStartTime')?.value).toBe('15:00:00');
    expect(component.orderForm.get('serviceEndTime')?.value).toBe('15:30:00');
  });

  it('debe mostrar alerta y bloquear envío cuando la fecha está cerrada por excepción', () => {
    vi.spyOn(capacityService, 'getStoreCapacityOccupancy').mockReturnValue(
      of({ ...mockOccupancy, isClosed: true, slots: [] }),
    );
    componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    expect(component.isDateClosed()).toBe(true);
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('[role="alert"]')?.textContent).toContain('cerrada por excepción');

    component.itemsFormArray.push(component.createItemFormGroup('Camisa', 1, 78, 'v-p1'));
    component.orderForm.patchValue({
      customerName: 'Lucía Méndez',
      customerPhone: '987654321',
      deliveryAddress: 'Av. Brasil 123',
    });
    component.onSubmit();
    expect(component.submitError()?.code).toBe('STORE_CLOSED_DATE');
  });

  it('debe calcular subtotal, unidades totales y total general con deliveryFeeAmount', () => {
    component.itemsFormArray.push(component.createItemFormGroup('Producto A', 2, 20, 'v-1'));
    component.itemsFormArray.push(component.createItemFormGroup('Producto B', 3, 15, 'v-2'));
    component.orderForm.patchValue({ deliveryMode: 'DELIVERY', deliveryFee: 7.5 });

    expect(component.totalUnits()).toBe(5);
    expect(component.itemsSubtotal()).toBe(85);
    expect(component.grandTotal()).toBe(92.5);
  });

  it('debe manejar incremento y decremento de cantidades mediante steppers', () => {
    component.itemsFormArray.push(component.createItemFormGroup('Producto A', 1, 15, 'v-1'));
    component.incrementQuantity(0);
    expect(component.itemsFormArray.at(0).get('quantity')?.value).toBe(2);

    component.decrementQuantity(0);
    expect(component.itemsFormArray.at(0).get('quantity')?.value).toBe(1);

    component.decrementQuantity(0);
    expect(component.itemsFormArray.at(0).get('quantity')?.value).toBe(1);
  });

  it('debe alternar pestañas en vista móvil y reflejar badge de ítems', () => {
    componentRef.setInput('isOpen', true);
    component.itemsFormArray.push(component.createItemFormGroup('Camisa', 1, 78, 'v-p1'));
    fixture.detectChanges();

    expect(component.activeMobileTab()).toBe('DATA');
    component.setMobileTab('ITEMS');
    fixture.detectChanges();

    expect(component.activeMobileTab()).toBe('ITEMS');
    const tabButtons = (fixture.nativeElement as HTMLElement).querySelectorAll('[role="tab"]');
    expect(tabButtons[1].textContent).toContain('1');
  });

  it('debe filtrar catálogo por nombre o SKU y agregar/incrementar ítem seleccionado', () => {
    component.productSearchQuery.set('PAN-CHINO');
    const filtered = component.filteredCatalogProducts();
    expect(filtered.length).toBe(1);
    expect(filtered[0].variantId).toBe('v-p2');

    component.selectProductFromSearch(filtered[0]);
    expect(component.itemsFormArray.length).toBe(1);
    component.selectProductFromSearch(filtered[0]);
    expect(component.itemsFormArray.length).toBe(1);
    expect(component.itemsFormArray.at(0).get('quantity')?.value).toBe(2);
  });

  it('debe manejar errores 400/409 del backend con ErrorHandlerService sin cerrar modal ni perder datos', () => {
    componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    const closeSpy = vi.fn();
    component.closeModal.subscribe(closeSpy);

    const orderService = TestBed.inject(OrderService);
    const httpErr = new HttpErrorResponse({
      status: 409,
      error: {
        code: 'INSUFFICIENT_STOCK',
        message: 'Stock insuficiente para Camisa Lino Premium',
        errors: { items: 'Quedan 0 unidades disponibles' },
      },
    });
    vi.spyOn(orderService, 'createMerchantOrder').mockReturnValue(throwError(() => httpErr));

    component.itemsFormArray.push(
      component.createItemFormGroup('Camisa Lino Premium', 1, 78.0, 'v-p1'),
    );
    component.orderForm.patchValue({
      customerName: 'Valeria Ramos',
      customerPhone: '+51987654321',
      customerEmail: 'valeria@correo.com',
      deliveryMode: 'DELIVERY',
      deliveryAddress: 'Av. Pardo 450',
    });

    component.onSubmit();
    fixture.detectChanges();

    expect(component.isSubmitting()).toBe(false);
    expect(component.submitError()?.status).toBe(409);
    expect(component.submitError()?.message).toContain('Stock insuficiente');
    expect(closeSpy).not.toHaveBeenCalled();
    // Datos preservados
    expect(component.orderForm.get('customerName')?.value).toBe('Valeria Ramos');
    expect(component.itemsFormArray.length).toBe(1);

    const alertEl = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
    expect(alertEl?.textContent).toContain('Stock insuficiente para Camisa Lino Premium');
  });

  it('debe emitir orderCreated con payload completo alineado al backend', () => {
    componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    const orderSpy = vi.fn();
    component.orderCreated.subscribe(orderSpy);

    const orderService = TestBed.inject(OrderService);
    const mockDetailResponse: MerchantOrderDetailResponse = {
      id: 'ord-new-1',
      orderNumber: '#ORD-00000001',
      storeId: 'store-100',
      customerUserId: 'usr-1',
      paymentId: '',
      capacityReservationId: '',
      status: 'CONFIRMED',
      deliveryMode: 'DELIVERY',
      serviceDate: '2026-11-30',
      serviceStartTime: '15:00:00',
      serviceEndTime: '15:30:00',
      customerName: 'Lucía Méndez',
      customerPhone: '+51987654321',
      customerEmail: 'lucia@correo.com',
      deliveryAddress: 'Av. Brasil 123',
      deliveryReference: 'Frente a Metro',
      deliveryLatitude: -12.08,
      deliveryLongitude: -77.05,
      currency: 'PEN',
      productsSubtotalAmount: 78.0,
      discountAmount: 0,
      discountCode: null,
      deliveryFeeAmount: 6.5,
      includedTaxAmount: 0,
      totalAmount: 84.5,
      confirmedAt: '2026-11-30T15:00:00Z',
      updatedAt: '2026-11-30T15:00:00Z',
      items: [
        {
          id: 'item-1',
          variantId: 'v-p1',
          productName: 'Camisa Lino Premium',
          variantName: 'Talla M',
          quantity: 1,
          unitPriceAmount: 78.0,
          subtotalAmount: 78.0,
        },
      ],
      statusHistory: [],
    };

    const createSpy = vi
      .spyOn(orderService, 'createMerchantOrder')
      .mockReturnValue(of(mockDetailResponse));

    component.itemsFormArray.push(
      component.createItemFormGroup('Camisa Lino Premium', 1, 78.0, 'v-p1'),
    );

    component.orderForm.patchValue({
      customerName: 'Lucía Méndez',
      customerPhone: '+51987654321',
      customerEmail: 'lucia@correo.com',
      deliveryMode: 'DELIVERY',
      deliveryAddress: 'Av. Brasil 123',
      deliveryReference: 'Frente a Metro',
      deliveryFee: 6.5,
      serviceDate: '2026-11-30',
      paymentMethod: 'YAPE',
    });
    fixture.detectChanges();

    component.onSubmit();
    expect(createSpy).toHaveBeenCalledWith(
      'store-100',
      expect.objectContaining({
        customerName: 'Lucía Méndez',
        customerPhone: '+51987654321',
        customerEmail: 'lucia@correo.com',
        deliveryMode: 'DELIVERY',
        deliveryFeeAmount: 6.5,
        serviceDate: '2026-11-30',
        serviceStartTime: '15:00:00',
        serviceEndTime: '15:30:00',
        paymentMethod: 'YAPE',
      }),
    );
    expect(orderSpy).toHaveBeenCalled();
  });

  it('debe cerrar con tecla Escape cuando el modal está abierto y no enviando', () => {
    vi.useFakeTimers();
    componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    const closeSpy = vi.fn();
    component.closeModal.subscribe(closeSpy);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    vi.advanceTimersByTime(200);
    expect(closeSpy).toHaveBeenCalled();
    vi.useRealTimers();
  });
});
