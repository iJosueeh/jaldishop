import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { StorePromoStrip } from './StorePromoStrip';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
  }),
}));

describe('StorePromoStrip', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
  });

  it('renders nothing when promos array is empty', () => {
    const { container } = render(
      <StorePromoStrip storeId="store-1" storeSlug="cafe-lima" promos={[]} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders promo details, copies code with aria-live feedback, and navigates to checkout', async () => {
    render(
      <StorePromoStrip
        storeId="store-1"
        storeSlug="cafe-lima"
        promos={[
          {
            code: 'CAFE15',
            discountType: 'PERCENTAGE',
            discountValue: 15,
            minOrderAmount: 25,
            maxDiscountAmount: 10,
            endsAt: '2026-12-31T23:59:59Z',
          },
        ]}
      />
    );

    expect(screen.getByText('CAFE15')).toBeInTheDocument();
    expect(screen.getByText(/15% DCTO/i)).toBeInTheDocument();
    expect(screen.getByText(/Mín\. S\/ 25\.00/i)).toBeInTheDocument();

    const copyBtn = screen.getByRole('button', { name: /Copiar código CAFE15/i });
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('CAFE15');
    });
    expect(screen.getByRole('status')).toHaveTextContent(/CAFE15 copiado/i);

    const applyBtn = screen.getByRole('button', { name: /Usar CAFE15 en checkout/i });
    fireEvent.click(applyBtn);

    expect(sessionStorage.getItem('jaldishop_pending_promo_store-1')).toBe('CAFE15');
    expect(pushMock).toHaveBeenCalledWith('/checkout?store=cafe-lima&promo=CAFE15');
  });
});
