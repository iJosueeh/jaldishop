import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import ParaComerciosPage from './page';

class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

beforeEach(() => {
  window.IntersectionObserver = MockIntersectionObserver as unknown as typeof IntersectionObserver;
});

describe('ParaComerciosPage (/para-comercios)', () => {
  it('renders main commercial heading and register CTA pointing to merchant portal', () => {
    render(<ParaComerciosPage />);

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /Organiza tus pedidos sin saturar tu cocina ni tu WhatsApp/i,
      })
    ).toBeInTheDocument();

    const registerLinks = screen.getAllByRole('link', {
      name: /Crear mi Tienda Gratis/i,
    });
    expect(registerLinks.length).toBeGreaterThanOrEqual(1);
    registerLinks.forEach((link) => {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(link.getAttribute('href')).toContain('/register');
    });
  });

  it('renders business sectors, store capabilities, and comparison table without landing duplication', () => {
    render(<ParaComerciosPage />);

    expect(
      screen.getByRole('heading', { level: 2, name: /Pensado para negocios que trabajan bajo pedido/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /Qué incluye tu tienda en JaldiShop/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /Venta por chat tradicional vs\. Tienda en JaldiShop/i })
    ).toBeInTheDocument();

    expect(screen.getByRole('table')).toBeInTheDocument();

    // Ensure landing-only components are not duplicated
    expect(
      screen.queryByText(/Más orden para tu negocio, de principio a fin/i)
    ).not.toBeInTheDocument();
  });

  it('provides contextual links to /tiendas and /como-funciona', () => {
    render(<ParaComerciosPage />);

    const hrefs = screen
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));

    expect(hrefs).toContain('/tiendas');
    expect(hrefs).toContain('/como-funciona');
  });
});
