import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { CustomerNav } from './CustomerNav';
import { CustomerShell } from './CustomerShell';

let mockPathname = '/mi-jaldishop';

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}));

vi.mock('../hooks/useCustomerNotifications', () => ({
  useUnreadNotificationsCount: () => ({ unreadCount: 4, isLoading: false, reload: vi.fn() }),
}));

vi.mock('../hooks/useCustomerOrdersPaged', () => ({
  useCustomerOrdersPaged: () => ({
    items: [],
    totalElements: 2,
    totalPages: 1,
    page: 0,
    size: 1,
    isLoading: false,
    isFetching: false,
    error: null,
    reload: vi.fn(),
  }),
}));

const logoutMock = vi.fn();

vi.mock('../hooks/useCustomerSession', () => ({
  useCustomerSession: () => ({ isAuthenticated: true, user: null, logout: logoutMock }),
}));

vi.mock('../hooks/useCustomerOrderRealtime', () => ({
  useCustomerOrderRealtime: vi.fn(),
}));

vi.mock('../hooks/useCustomerProfile', () => ({
  useCustomerProfile: () => ({
    data: {
      id: 'u-1',
      email: 'ana@jaldishop.pe',
      firstName: 'Ana',
      lastName: 'Torres',
      phone: null,
      status: 'ACTIVE',
      roles: ['CUSTOMER'],
      createdAt: '2026-01-01T00:00:00Z',
    },
  }),
}));

beforeEach(() => {
  mockPathname = '/mi-jaldishop';
  logoutMock.mockClear();
});

describe('CustomerNav & CustomerShell', () => {
  it('renders all 9 required marketplace sidebar items, active indicator and badges', () => {
    mockPathname = '/mi-jaldishop/pedidos';
    render(<CustomerNav />);

    const expectedLinks = [
      { name: 'Inicio', href: '/mi-jaldishop' },
      { name: /Mis Pedidos/i, href: '/mi-jaldishop/pedidos' },
      { name: 'Mis Pagos', href: '/mi-jaldishop/pagos' },
      { name: 'Mis Estadísticas', href: '/mi-jaldishop/estadisticas' },
      { name: 'Mis Favoritos', href: '/mi-jaldishop/favoritos' },
      { name: 'Mis Reseñas', href: '/mi-jaldishop/resenas' },
      { name: /Notificaciones/i, href: '/mi-jaldishop/notificaciones' },
      { name: 'Mis Direcciones', href: '/mi-jaldishop/direcciones' },
      { name: 'Mi Cuenta / Seguridad', href: '/mi-jaldishop/perfil' },
    ];

    for (const item of expectedLinks) {
      const link = screen.getByRole('link', { name: item.name });
      expect(link).toHaveAttribute('href', item.href);
    }

    expect(screen.getByText('Resumen & Compras')).toBeInTheDocument();
    expect(screen.getByText('Finanzas & Gasto')).toBeInTheDocument();
    expect(screen.getByText('Preferencias & Comunidad')).toBeInTheDocument();
    expect(screen.getByText('Cuenta & Entregas')).toBeInTheDocument();

    const activeLink = screen.getByRole('link', { name: /Mis Pedidos/i });
    expect(activeLink).toHaveAttribute('aria-current', 'page');

    expect(screen.getAllByText('4').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('2').length).toBeGreaterThanOrEqual(1);
  });

  it('toggles collapsible sidebar groups and auto-expands active route group', () => {
    mockPathname = '/mi-jaldishop';
    render(<CustomerNav />);

    const financeToggle = screen.getByRole('button', { name: /Finanzas & Gasto/i });
    expect(financeToggle).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(financeToggle);
    expect(financeToggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(financeToggle);
    expect(financeToggle).toHaveAttribute('aria-expanded', 'true');
  });

  it('opens and closes accessible mobile drawer via header button and Escape key', () => {
    render(
      <CustomerShell>
        <div>Contenido de prueba</div>
      </CustomerShell>
    );

    const trigger = screen.getByRole('button', { name: /Abrir menú de navegación/i });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: /Barra lateral de Mi JaldiShop/i });
    expect(dialog).toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('calls logout when clicking Cerrar sesión in sidebar and header', () => {
    render(
      <CustomerShell>
        <div>Contenido</div>
      </CustomerShell>
    );

    const logoutButtons = screen.getAllByRole('button', { name: /Cerrar sesión/i });
    expect(logoutButtons.length).toBeGreaterThanOrEqual(2);

    fireEvent.click(logoutButtons[0]);
    fireEvent.click(logoutButtons[1]);
    expect(logoutMock).toHaveBeenCalledTimes(2);
  });
});
