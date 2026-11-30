import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProfileForm } from './ProfileForm';
import * as hooks from '../hooks/useCustomerProfile';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('ProfileForm Component', () => {
  const mockMutateAsync = vi.fn();
  const mockRequestEmailChange = vi.fn();
  const mockResendEmailChange = vi.fn();
  const mockCancelEmailChange = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(hooks, 'useUpdateCustomerProfile').mockReturnValue({
      mutateAsync: mockMutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useUpdateCustomerProfile>);
    vi.spyOn(hooks, 'useRequestEmailChange').mockReturnValue({
      mutateAsync: mockRequestEmailChange,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useRequestEmailChange>);
    vi.spyOn(hooks, 'useResendEmailChange').mockReturnValue({
      mutateAsync: mockResendEmailChange,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useResendEmailChange>);
    vi.spyOn(hooks, 'useCancelEmailChange').mockReturnValue({
      mutateAsync: mockCancelEmailChange,
      isPending: false,
    } as unknown as ReturnType<typeof hooks.useCancelEmailChange>);
  });

  it('renders loading skeleton while fetching profile', () => {
    vi.spyOn(hooks, 'useCustomerProfile').mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof hooks.useCustomerProfile>);

    render(<ProfileForm />);
    expect(screen.queryByLabelText(/Nombres/i)).not.toBeInTheDocument();
  });

  it('renders customer profile information correctly', () => {
    vi.spyOn(hooks, 'useCustomerProfile').mockReturnValue({
      data: {
        id: '123',
        email: 'cliente@ejemplo.com',
        firstName: 'María',
        lastName: 'Rojas',
        phone: '+51987654321',
        status: 'ACTIVE',
        roles: ['CUSTOMER'],
        createdAt: '2026-01-15T00:00:00Z',
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof hooks.useCustomerProfile>);

    render(<ProfileForm />);
    expect(screen.getByDisplayValue('María')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Rojas')).toBeInTheDocument();
    expect(screen.getByText('+51')).toBeInTheDocument();
    expect(screen.getByDisplayValue('987654321')).toBeInTheDocument();
    expect(screen.getByText('cliente@ejemplo.com')).toBeInTheDocument();
  });

  it('validates required fields and shows inline errors without submitting', async () => {
    vi.spyOn(hooks, 'useCustomerProfile').mockReturnValue({
      data: {
        id: '123',
        email: 'cliente@ejemplo.com',
        firstName: 'María',
        lastName: 'Rojas',
        phone: '',
        status: 'ACTIVE',
        roles: ['CUSTOMER'],
        createdAt: '2026-01-15T00:00:00Z',
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof hooks.useCustomerProfile>);

    render(<ProfileForm />);

    const firstNameInput = screen.getByLabelText(/Nombres/i);
    fireEvent.change(firstNameInput, { target: { value: '' } });

    const submitBtn = screen.getByRole('button', { name: /Guardar cambios/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/Ingresa tus nombres/i)).toBeInTheDocument();
    });
    expect(mockMutateAsync).not.toHaveBeenCalled();
  });

  it('submits valid profile updates and calls mutation with normalized phone', async () => {
    vi.spyOn(hooks, 'useCustomerProfile').mockReturnValue({
      data: {
        id: '123',
        email: 'cliente@ejemplo.com',
        firstName: 'María',
        lastName: 'Rojas',
        phone: '',
        status: 'ACTIVE',
        roles: ['CUSTOMER'],
        createdAt: '2026-01-15T00:00:00Z',
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof hooks.useCustomerProfile>);

    mockMutateAsync.mockResolvedValue({
      id: '123',
      email: 'cliente@ejemplo.com',
      firstName: 'María',
      lastName: 'Rojas',
      phone: '987654321',
      status: 'ACTIVE',
      roles: ['CUSTOMER'],
      createdAt: '2026-01-15T00:00:00Z',
    });

    render(<ProfileForm />);

    const phoneInput = screen.getByLabelText(/Teléfono celular/i);
    fireEvent.change(phoneInput, { target: { value: '987 654 321' } });

    const submitBtn = screen.getByRole('button', { name: /Guardar cambios/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith({
        firstName: 'María',
        lastName: 'Rojas',
        phone: '987654321',
      });
    });
  });

  it('validates on blur and preserves entered values on 400/409 server error', async () => {
    vi.spyOn(hooks, 'useCustomerProfile').mockReturnValue({
      data: {
        id: '123',
        email: 'cliente@ejemplo.com',
        firstName: 'María',
        lastName: 'Rojas',
        phone: '',
        status: 'ACTIVE',
        roles: ['CUSTOMER'],
        createdAt: '2026-01-15T00:00:00Z',
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof hooks.useCustomerProfile>);

    mockMutateAsync.mockRejectedValueOnce(new Error('El teléfono ya está registrado.'));

    render(<ProfileForm />);

    const firstNameInput = screen.getByLabelText(/Nombres/i);
    fireEvent.change(firstNameInput, { target: { value: 'A' } });
    fireEvent.blur(firstNameInput);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/al menos 2 caracteres/i);
    });

    fireEvent.change(firstNameInput, { target: { value: 'Lucía' } });
    fireEvent.blur(firstNameInput);

    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('El teléfono ya está registrado.');
    });
    expect(screen.getByDisplayValue('Lucía')).toBeInTheDocument();
  });

  it('opens email change panel, validates inline, and submits request', async () => {
    vi.spyOn(hooks, 'useCustomerProfile').mockReturnValue({
      data: {
        id: '123',
        email: 'cliente@ejemplo.com',
        firstName: 'María',
        lastName: 'Rojas',
        phone: '',
        status: 'ACTIVE',
        roles: ['CUSTOMER'],
        createdAt: '2026-01-15T00:00:00Z',
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof hooks.useCustomerProfile>);
    mockRequestEmailChange.mockResolvedValueOnce({ pendingEmail: 'nuevo@ejemplo.com' });

    render(<ProfileForm />);

    fireEvent.click(screen.getByRole('button', { name: /Cambiar correo/i }));
    fireEvent.change(screen.getByLabelText(/Nuevo correo electrónico/i), {
      target: { value: 'nuevo@ejemplo.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Enviar confirmación/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/contraseña actual/i);

    fireEvent.change(screen.getByLabelText(/Contraseña actual/i), {
      target: { value: 'Secret123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Enviar confirmación/i }));

    await waitFor(() => {
      expect(mockRequestEmailChange).toHaveBeenCalledWith({
        newEmail: 'nuevo@ejemplo.com',
        currentPassword: 'Secret123',
      });
    });
  });

  it('shows pending email banner with resend and cancel actions', async () => {
    vi.spyOn(hooks, 'useCustomerProfile').mockReturnValue({
      data: {
        id: '123',
        email: 'cliente@ejemplo.com',
        pendingEmail: 'pendiente@ejemplo.com',
        firstName: 'María',
        lastName: 'Rojas',
        phone: '',
        status: 'ACTIVE',
        roles: ['CUSTOMER'],
        createdAt: '2026-01-15T00:00:00Z',
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof hooks.useCustomerProfile>);

    render(<ProfileForm />);

    expect(screen.getByText('pendiente@ejemplo.com')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Reenviar enlace/i }));
    await waitFor(() => {
      expect(mockResendEmailChange).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByRole('button', { name: /Cancelar cambio/i }));
    await waitFor(() => {
      expect(mockCancelEmailChange).toHaveBeenCalled();
    });
  });
});
