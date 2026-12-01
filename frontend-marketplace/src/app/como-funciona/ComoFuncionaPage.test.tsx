import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import React from 'react';
import ComoFuncionaPage from './page';

class MockIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

beforeEach(() => {
  window.IntersectionObserver = MockIntersectionObserver as unknown as typeof IntersectionObserver;
  window.location.hash = '';
});

describe('ComoFuncionaPage (/como-funciona)', () => {
  it('renders documentation header, search input, audience tabs, and buyer sections by default', () => {
    render(<ComoFuncionaPage />);

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /Guía de uso de JaldiShop/i,
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole('searchbox', { name: /Buscar en la guía y preguntas frecuentes/i })
    ).toBeInTheDocument();

    const buyersTab = screen.getByRole('tab', { name: /Para Compradores/i });
    const merchantsTab = screen.getByRole('tab', { name: /Para Comercios/i });
    expect(buyersTab).toHaveAttribute('aria-selected', 'true');
    expect(merchantsTab).toHaveAttribute('aria-selected', 'false');

    // Main buyer guide sections
    expect(screen.getByRole('heading', { level: 2, name: /Franjas horarias reales/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Pagos, tarifa de servicio y exoneración/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Cupones y descuentos/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Seguimiento, entregas y comprobantes/i })).toBeInTheDocument();
  });

  it('switches between Para Compradores and Para Comercios tabs via click and keyboard', () => {
    render(<ComoFuncionaPage />);

    const buyersTab = screen.getByRole('tab', { name: /Para Compradores/i });
    const merchantsTab = screen.getByRole('tab', { name: /Para Comercios/i });

    fireEvent.click(merchantsTab);

    expect(merchantsTab).toHaveAttribute('aria-selected', 'true');
    expect(buyersTab).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('heading', { level: 2, name: /Registro y activación de tienda/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Capacidad por franjas horarias/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: /Cupones y descuentos/i })).not.toBeInTheDocument();

    // Keyboard ArrowLeft switches back to Para Compradores
    merchantsTab.focus();
    fireEvent.keyDown(merchantsTab, { key: 'ArrowLeft' });

    expect(buyersTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { level: 2, name: /Franjas horarias reales/i })).toBeInTheDocument();
  });

  it('filters guide sections and FAQ items in real time and shows useful empty state', () => {
    render(<ComoFuncionaPage />);

    const searchInput = screen.getByRole('searchbox', {
      name: /Buscar en la guía y preguntas frecuentes/i,
    });

    fireEvent.change(searchInput, { target: { value: 'exoneración' } });

    expect(screen.getByRole('heading', { level: 2, name: /Pagos, tarifa de servicio y exoneración/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: /Cupones y descuentos/i })).not.toBeInTheDocument();

    // Empty state on unmatched query
    fireEvent.change(searchInput, { target: { value: 'xyznonexistent123' } });

    expect(screen.getByText(/No encontramos resultados para/i)).toBeInTheDocument();
    const clearButton = screen.getByRole('button', { name: /Limpiar búsqueda/i });
    fireEvent.click(clearButton);

    expect(searchInput).toHaveValue('');
    expect(screen.getByRole('heading', { level: 2, name: /Franjas horarias reales/i })).toBeInTheDocument();
  });

  it('toggles FAQ accordion items accessibly with aria-expanded and aria-controls', () => {
    render(<ComoFuncionaPage />);

    const faqSection = screen.getByRole('region', { name: /Preguntas frecuentes/i });
    const firstQuestionBtn = within(faqSection).getAllByRole('button', { expanded: false })[0];
    const controlsId = firstQuestionBtn.getAttribute('aria-controls');

    expect(firstQuestionBtn).toHaveAttribute('aria-expanded', 'false');
    expect(controlsId).toBeTruthy();

    const controlledPanel = document.getElementById(controlsId!);
    expect(controlledPanel).toBeInTheDocument();
    expect(controlledPanel).not.toBeVisible();

    fireEvent.click(firstQuestionBtn);
    expect(firstQuestionBtn).toHaveAttribute('aria-expanded', 'true');
    expect(controlledPanel).toBeVisible();

    fireEvent.click(firstQuestionBtn);
    expect(firstQuestionBtn).toHaveAttribute('aria-expanded', 'false');
    expect(controlledPanel).not.toBeVisible();
  });

  it('includes valid contextual CTA links without dead routes', () => {
    render(<ComoFuncionaPage />);

    const hrefs = screen
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));

    expect(hrefs).toContain('/tiendas');
    expect(hrefs).toContain('/productos');
    expect(hrefs).toContain('/mis-pedidos');
    expect(hrefs).toContain('/mi-jaldishop/direcciones');
  });
});
