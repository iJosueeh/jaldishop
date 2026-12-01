import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CheckoutPageClient } from './CheckoutPageClient';
import { StorefrontCartProvider } from '@/features/storefront/cart/StorefrontCartProvider';
import { cartService } from '@/features/storefront/cart/services/cartService';
import { customerSessionService } from '@/features/storefront/cart/services/customerSessionService';
import { storeService } from '@/features/storefront/services/storeService';
import { capacityService } from '@/features/storefront/services/capacityService';
import { customerAddressService } from '@/features/customer/services/customerAddressService';
import { useCustomerProfile } from '@/features/customer/hooks/useCustomerProfile';
import { checkoutService } from '../services/checkoutService';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('store=toddy'),
  useRouter: () => ({ push: pushMock }),
}));

vi.mock('@/features/storefront/cart/services/cartService', () => ({
  cartService: { get: vi.fn(), add: vi.fn(), update: vi.fn(), remove: vi.fn(), clear: vi.fn() },
}));

vi.mock('@/features/storefront/cart/services/customerSessionService', () => ({
  customerSessionService: { get: vi.fn(), login: vi.fn(), logout: vi.fn() },
}));

vi.mock('@/features/storefront/services/storeService', () => ({
  storeService: { getStoreBySlugClient: vi.fn(), getPublicStoreSettingsClient: vi.fn() },
}));

vi.mock('@/features/storefront/services/capacityService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/storefront/services/capacityService')>();
  return {
    ...actual,
    capacityService: { getCapacitySlots: vi.fn() },
  };
});

vi.mock('@/features/customer/services/customerAddressService', () => ({
  customerAddressService: {
    getAddresses: vi.fn(),
    createAddress: vi.fn(),
    setDefaultAddress: vi.fn(),
  },
}));

vi.mock('@/features/customer/hooks/useCustomerProfile', () => ({
  useCustomerProfile: vi.fn(() => ({
    data: {
      id: 'user-1',
      email: 'juan.perez@example.com',
      firstName: 'Juan',
      lastName: 'Pérez',
      phone: '987654321',
      status: 'ACTIVE',
      roles: ['CUSTOMER'],
      createdAt: '2026-01-01T00:00:00Z',
    },
  })),
}));

vi.mock('../services/checkoutService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/checkoutService')>();
  return {
    ...actual,
    checkoutService: {
      ...actual.checkoutService,
      initiateCheckout: vi.fn(),
      createPaymentPreference: vi.fn(),
    },
  };
});

const mockStore = {
  id: 'store-1',
  name: 'Toddy',
  slug: 'toddy',
  status: 'ACTIVE' as const,
  deliveryEnabled: true,
  pickupEnabled: true,
  deliveryFeeAmount: 5,
};

const mockSettings = {
  cancellationPolicy: 'Flexible',
  refundPolicy: 'Completa',
  requireCustomerDni: true,
  allowOrderNotes: true,
  onlinePaymentsEnabled: true,
  cashOnDeliveryEnabled: false,
  acceptsPosOnDelivery: false,
  minDeliveryAmount: 20,
  estimatedPrepTimeMinutes: 30,
};

const mockCart = {
  id: 'cart-1',
  storeId: 'store-1',
  items: [
    {
      variantId: 'var-1',
      productId: 'prod-1',
      productName: 'Tacos',
      presentationName: 'Combo',
      quantity: 2,
      unitPriceAmount: 15,
      unitPriceCurrency: 'PEN',
      subtotalAmount: 30,
      available: true,
    },
  ],
  totalItems: 2,
  totalAmount: 30,
  currency: 'PEN',
};

const mockAddress = {
  id: 'addr-1',
  alias: 'Casa',
  recipientName: 'Juan Pérez',
  recipientPhone: '987654321',
  department: 'LIMA',
  province: 'LIMA',
  district: 'MIRAFLORES',
  ubigeoCode: '150122',
  streetAddress: 'Av. Larco 123',
  addressLine: 'Av. Larco 123',
  reference: 'Frente al parque',
  isDefault: true,
  latitude: -12.12,
  longitude: -77.03,
};

function renderCheckout(existingClient?: QueryClient) {
  const client = existingClient ?? new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    client,
    ...render(
      <QueryClientProvider client={client}>
        <StorefrontCartProvider>
          <CheckoutPageClient />
        </StorefrontCartProvider>
      </QueryClientProvider>
    ),
  };
}

describe('CheckoutPageClient', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    vi.mocked(useCustomerProfile).mockReturnValue({
      data: {
        id: 'user-1',
        email: 'juan.perez@example.com',
        firstName: 'Juan',
        lastName: 'Pérez',
        phone: '987654321',
        status: 'ACTIVE',
        roles: ['CUSTOMER'],
        createdAt: '2026-01-01T00:00:00Z',
      },
    } as ReturnType<typeof useCustomerProfile>);
    vi.mocked(customerSessionService.get).mockResolvedValue({ authenticated: true });
    vi.mocked(storeService.getStoreBySlugClient).mockResolvedValue(mockStore);
    vi.mocked(storeService.getPublicStoreSettingsClient).mockResolvedValue(mockSettings);
    vi.mocked(cartService.get).mockResolvedValue(mockCart);
    vi.mocked(customerAddressService.getAddresses).mockResolvedValue({
      total: 1,
      maxAllowed: 5,
      addresses: [mockAddress],
    });
    vi.mocked(capacityService.getCapacitySlots).mockResolvedValue({
      storeId: 'store-1',
      serviceDate: '2099-12-31',
      slots: [
        {
          storeId: 'store-1',
          serviceDate: '2099-12-31',
          startTime: '14:00:00',
          endTime: '15:00:00',
          effectiveCapacity: 5,
          availableCapacity: 3,
          reservedCapacity: 2,
          committedCapacity: 0,
          occupiedCapacity: 2,
        },
      ],
    });
  });

  it('blocks Mercado Pago checkout when minDeliveryAmount is not met', async () => {
    vi.mocked(cartService.get).mockResolvedValue({
      ...mockCart,
      totalAmount: 10,
      items: [{ ...mockCart.items[0], quantity: 1, unitPriceAmount: 10, subtotalAmount: 10 }],
    });
    renderCheckout();
    expect(await screen.findByText(/monto mínimo para delivery/i)).toBeInTheDocument();
    const payBtn = screen.getByRole('button', { name: /Reservar y pagar con Mercado Pago/i });
    expect(payBtn).toBeDisabled();
  });

  it('requires valid DNI when requireCustomerDni is true and redirects to valid Mercado Pago initPoint', async () => {
    const openMock = vi.fn().mockReturnValue({});
    vi.stubGlobal('open', openMock);

    vi.mocked(checkoutService.initiateCheckout).mockResolvedValue({
      reservationId: 'res-123',
      reservationExpiresAt: new Date(Date.now() + 600000).toISOString(),
      storeId: 'store-1',
      storeName: 'Toddy',
      userId: 'user-1',
      fulfillmentType: 'DELIVERY',
      serviceDate: '2026-11-24',
      startTime: '14:00:00',
      endTime: '15:00:00',
      customerInfo: { customerName: 'Juan Pérez', customerPhone: '987654321', customerEmail: '' },
      pricing: {
        currency: 'PEN',
        productsSubtotalAmount: 30,
        discountAmount: 0,
        deliveryFeeAmount: 5,
        includedTaxAmount: 5.34,
        totalAmount: 35,
      },
      createdAt: new Date().toISOString(),
    });

    vi.mocked(checkoutService.createPaymentPreference).mockResolvedValue({
      paymentId: 'pay-123',
      preferenceId: 'pref-123',
      initPoint: 'https://www.mercadopago.com.pe/checkout/v1/redirect?pref_id=pref-123',
      status: 'PENDING',
    });

    renderCheckout();

    // Select capacity slot
    const slotBtn = await screen.findByRole('button', { name: /14:00 - 15:00/i });
    fireEvent.click(slotBtn);

    // Pay button should be disabled until DNI is valid
    const payBtn = screen.getByRole('button', { name: /Reservar y pagar con Mercado Pago/i });
    expect(payBtn).toBeDisabled();

    // Enter valid 8-digit DNI
    const dniInput = screen.getByLabelText(/DNI \/ RUC/i);
    fireEvent.change(dniInput, { target: { value: '73026305' } });
    expect(payBtn).toBeEnabled();

    fireEvent.click(payBtn);

    await waitFor(() => expect(checkoutService.initiateCheckout).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(checkoutService.createPaymentPreference).toHaveBeenCalledWith(
        expect.objectContaining({ capacityReservationId: 'res-123', fulfillmentType: 'DELIVERY' })
      )
    );
    await waitFor(() =>
      expect(openMock).toHaveBeenCalledWith(
        'https://www.mercadopago.com.pe/checkout/v1/redirect?pref_id=pref-123',
        '_blank',
        'noopener,noreferrer'
      )
    );
  });

  it('autofills customer email from account profile and shows indicator', async () => {
    renderCheckout();
    const emailInput = (await screen.findByLabelText(/Correo electrónico/i)) as HTMLInputElement;
    await waitFor(() => expect(emailInput.value).toBe('juan.perez@example.com'));
    expect(screen.getByText('Completado desde tu cuenta')).toBeInTheDocument();
  });

  it('blocks self-purchase when customer owns the store', async () => {
    vi.mocked(useCustomerProfile).mockReturnValue({
      data: {
        id: 'user-owner',
        email: 'owner@example.com',
        firstName: 'Dueño',
        lastName: 'Tienda',
        phone: '987654321',
        status: 'ACTIVE',
        roles: ['CUSTOMER', 'MERCHANT'],
        createdAt: '2026-01-01T00:00:00Z',
        ownedStoreId: 'store-1',
      },
    } as ReturnType<typeof useCustomerProfile>);

    renderCheckout();

    expect(await screen.findByText('No puedes comprar en tu propia tienda')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reservar y pagar con Mercado Pago/i })).not.toBeInTheDocument();
  });

  it('keeps form mounted and preserves typed values during window blur/focus and background cart refetch', async () => {
    const { client } = renderCheckout();

    const emailInput = (await screen.findByLabelText(/Correo electrónico/i)) as HTMLInputElement;
    const dniInput = screen.getByLabelText(/DNI \/ RUC/i) as HTMLInputElement;
    const notesInput = screen.getByLabelText(/Notas para el comercio/i) as HTMLTextAreaElement;
    fireEvent.click(screen.getByRole('button', { name: /¿Tienes un código de descuento\?/i }));
    const promoInput = screen.getByLabelText(/Código de descuento/i) as HTMLInputElement;

    fireEvent.change(emailInput, { target: { value: 'custom@correo.com' } });
    fireEvent.change(dniInput, { target: { value: '87654321' } });
    fireEvent.change(notesInput, { target: { value: 'Sin cebolla' } });
    fireEvent.change(promoInput, { target: { value: 'PROMO10' } });

    let resolveRefetch!: (val: typeof mockCart) => void;
    vi.mocked(cartService.get).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRefetch = resolve;
        })
    );

    fireEvent(window, new Event('blur'));
    fireEvent(window, new Event('focus'));
    void client.invalidateQueries({ queryKey: ['customer-cart', 'store-1'] });

    // Form must stay mounted while background refetch is in-flight
    expect(screen.queryByText('Preparando tu checkout...')).not.toBeInTheDocument();
    expect((screen.getByLabelText(/Correo electrónico/i) as HTMLInputElement).value).toBe('custom@correo.com');
    expect((screen.getByLabelText(/DNI \/ RUC/i) as HTMLInputElement).value).toBe('87654321');
    expect((screen.getByLabelText(/Notas para el comercio/i) as HTMLTextAreaElement).value).toBe('Sin cebolla');
    expect((screen.getByLabelText(/Código de descuento/i) as HTMLInputElement).value).toBe('PROMO10');

    resolveRefetch(mockCart);
    await waitFor(() => {
      expect((screen.getByLabelText(/Correo electrónico/i) as HTMLInputElement).value).toBe('custom@correo.com');
    });
  });

  it('restores full checkout draft across remount without profile autofill or default address overwriting', async () => {
    vi.mocked(storeService.getStoreBySlugClient).mockResolvedValue({
      ...mockStore,
      canIssueInvoices: true,
    });

    const first = renderCheckout();

    const emailInput = (await screen.findByLabelText(/Correo electrónico/i)) as HTMLInputElement;
    fireEvent.change(emailInput, { target: { value: 'mi@empresa.com' } });

    const facturaBtn = screen.getByRole('button', { name: /Factura Electrónica/i });
    fireEvent.click(facturaBtn);

    const rucInput = screen.getByLabelText(/RUC del receptor/i) as HTMLInputElement;
    const razonInput = screen.getByLabelText(/Razón Social/i) as HTMLInputElement;
    fireEvent.change(rucInput, { target: { value: '20100070970' } });
    fireEvent.change(razonInput, { target: { value: 'MI EMPRESA SAC' } });

    const notesInput = screen.getByLabelText(/Notas para el comercio/i) as HTMLTextAreaElement;
    fireEvent.change(notesInput, { target: { value: 'Dejar en portería' } });

    fireEvent.click(screen.getByRole('button', { name: /¿Tienes un código de descuento\?/i }));
    const promoInput = screen.getByLabelText(/Código de descuento/i) as HTMLInputElement;
    fireEvent.change(promoInput, { target: { value: 'VERANO20' } });

    const slotBtn = await screen.findByRole('button', { name: /14:00 - 15:00/i });
    fireEvent.click(slotBtn);

    const manualBtn = screen.getByRole('button', { name: /Usar otra dirección/i });
    fireEvent.click(manualBtn);
    const addressInput = (await screen.findByPlaceholderText(/Huancavelica/i)) as HTMLInputElement;
    fireEvent.change(addressInput, { target: { value: 'Calle Los Pinos 456' } });

    // Unmount flushes draft synchronously to sessionStorage
    first.unmount();

    // Remount with a brand new QueryClient (simulating page reload / back navigation)
    renderCheckout();

    expect(((await screen.findByLabelText(/Correo electrónico/i)) as HTMLInputElement).value).toBe('mi@empresa.com');
    expect((screen.getByLabelText(/RUC del receptor/i) as HTMLInputElement).value).toBe('20100070970');
    expect((screen.getByLabelText(/Razón Social/i) as HTMLInputElement).value).toBe('MI EMPRESA SAC');
    expect((screen.getByLabelText(/Notas para el comercio/i) as HTMLTextAreaElement).value).toBe('Dejar en portería');
    expect((screen.getByLabelText(/Código de descuento/i) as HTMLInputElement).value).toBe('VERANO20');
    expect(((await screen.findByPlaceholderText(/Huancavelica/i)) as HTMLInputElement).value).toBe('Calle Los Pinos 456');
  });

  it('clears checkout draft when explicitly switching to another store', async () => {
    const store2 = { id: 'store-2', name: 'La Miga', slug: 'la-miga' };
    localStorage.setItem('jaldishop-active-cart-store', JSON.stringify({ id: 'store-1', name: 'Toddy', slug: 'toddy' }));
    localStorage.setItem(
      'jaldishop-recent-cart-stores',
      JSON.stringify([
        { id: 'store-1', name: 'Toddy', slug: 'toddy' },
        store2,
      ])
    );

    renderCheckout();

    const notesInput = (await screen.findByLabelText(/Notas para el comercio/i)) as HTMLTextAreaElement;
    fireEvent.change(notesInput, { target: { value: 'Nota temporal' } });

    const switchBtn = await screen.findByRole('button', { name: 'La Miga' });
    fireEvent.click(switchBtn);

    expect(sessionStorage.getItem('jaldishop-checkout-draft:store-1')).toBeNull();
    expect(pushMock).toHaveBeenCalledWith('/checkout?store=la-miga');
  });
});
