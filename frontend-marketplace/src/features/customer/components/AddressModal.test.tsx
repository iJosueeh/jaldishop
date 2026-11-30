import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AddressModal } from './AddressModal';
import { ApiException } from '@/core/api/apiClient';

vi.mock('@/shared/components/map/AddressMapPicker', () => ({
  AddressMapPicker: () => <div data-testid="mock-map-picker">Mapa</div>,
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('AddressModal Component', () => {
  const mockOnClose = vi.fn();
  const mockOnSubmit = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('closes on Escape key when not saving', () => {
    render(
      <AddressModal
        isOpen={true}
        onClose={mockOnClose}
        onSubmit={mockOnSubmit}
        isSaving={false}
      />
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('shows inline role="alert" validation errors on blur', async () => {
    render(
      <AddressModal
        isOpen={true}
        onClose={mockOnClose}
        onSubmit={mockOnSubmit}
        isSaving={false}
      />
    );

    const aliasInput = screen.getByLabelText(/Alias de la dirección/i);
    fireEvent.blur(aliasInput);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Ingresa un alias/i);
    });
  });

  it('keeps modal open and preserves entered data on 400/409 server error', async () => {
    mockOnSubmit.mockRejectedValueOnce(
      new ApiException(409, 'Conflict', {
        status: 409,
        code: 'ADDRESS_LIMIT_OR_CONFLICT',
        message: 'Ya existe una dirección con ese alias.',
      })
    );

    render(
      <AddressModal
        isOpen={true}
        onClose={mockOnClose}
        onSubmit={mockOnSubmit}
        isSaving={false}
      />
    );

    fireEvent.change(screen.getByLabelText(/Alias de la dirección/i), {
      target: { value: 'Casa Miraflores' },
    });
    fireEvent.change(screen.getByLabelText(/Teléfono de contacto/i), {
      target: { value: '987654321' },
    });
    fireEvent.change(screen.getByLabelText(/Nombre de quien recibe/i), {
      target: { value: 'Carlos Pérez' },
    });
    fireEvent.change(screen.getByLabelText(/Departamento/i), {
      target: { value: 'LIMA' },
    });
    fireEvent.change(screen.getByLabelText(/Provincia/i), {
      target: { value: 'LIMA' },
    });
    fireEvent.change(screen.getByLabelText(/Distrito/i), {
      target: { value: 'MIRAFLORES' },
    });
    fireEvent.change(screen.getByLabelText(/Dirección exacta/i), {
      target: { value: 'Av. Larco 450, Dpto 201' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Registrar dirección/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Ya existe una dirección con ese alias.');
    });

    expect(mockOnClose).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('Casa Miraflores')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Av. Larco 450, Dpto 201')).toBeInTheDocument();
  });
});
