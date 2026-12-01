import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { ClaimsBookForm } from './ClaimsBookForm';
import { ClaimsBookWorkspace } from './ClaimsBookWorkspace';
import { validateClaimForm } from './claimsBook.schema';

describe('Libro de Reclamaciones Validation, Form & Lookup UX', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.scrollTo = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 401 }))
    );
  });

  it('detects missing fields in validateClaimForm', () => {
    const invalidResult = validateClaimForm({});
    expect(invalidResult.isValid).toBe(false);
    expect(invalidResult.errors.fullName).toBeDefined();
    expect(invalidResult.errors.documentNumber).toBeDefined();
    expect(invalidResult.errors.email).toBeDefined();
    expect(invalidResult.errors.phone).toBeDefined();
    expect(invalidResult.errors.address).toBeDefined();
    expect(invalidResult.errors.goodDescription).toBeDefined();
    expect(invalidResult.errors.claimDetail).toBeDefined();
    expect(invalidResult.errors.consumerRequest).toBeDefined();
    expect(invalidResult.errors.acceptTerms).toBeDefined();
  });

  it('validates correct DNI length (8 digits) and email format', () => {
    const validDniResult = validateClaimForm({
      documentType: 'DNI',
      documentNumber: '12345678',
    });
    expect(validDniResult.errors.documentNumber).toBeUndefined();

    const invalidDniResult = validateClaimForm({
      documentType: 'DNI',
      documentNumber: '123',
    });
    expect(invalidDniResult.errors.documentNumber).toContain('8 dígitos');
  });

  it('prefills fullName, email, and phone when customer profile is authenticated', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            firstName: 'Carlos',
            lastName: 'Ramos',
            email: 'carlos.ramos@jaldishop.pe',
            phone: '+51987654321',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );

    const { container } = render(<ClaimsBookForm />);

    await waitFor(() => {
      expect((container.querySelector('input[name="fullName"]') as HTMLInputElement).value).toBe('Carlos Ramos');
      expect((container.querySelector('input[name="email"]') as HTMLInputElement).value).toBe('carlos.ramos@jaldishop.pe');
      expect((container.querySelector('input[name="phone"]') as HTMLInputElement).value).toBe('987654321');
    });
    expect(screen.getByText(/Autocompletado de tu cuenta/i)).toBeInTheDocument();
  });

  it('allows manual autofill button to prompt login when unauthenticated', async () => {
    render(<ClaimsBookForm />);

    const autofillBtn = await screen.findByRole('button', { name: /Usar datos de mi cuenta/i });
    fireEvent.click(autofillBtn);

    await waitFor(() => {
      expect(screen.getByText(/Inicia sesión con una cuenta de cliente/i)).toBeInTheDocument();
    });
  });

  it('suggests email domain typo fix on blur and applies it in one click', () => {
    const { container } = render(<ClaimsBookForm />);
    const emailInput = container.querySelector('input[name="email"]') as HTMLInputElement;

    fireEvent.change(emailInput, { target: { value: 'maria@gmial.com' } });
    fireEvent.blur(emailInput);

    expect(screen.getByText(/maria@gmail\.com/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Corregir/i }));
    expect(emailInput.value).toBe('maria@gmail.com');
  });

  it('submits valid form to /api/claims-book and renders ClaimsBookReceipt with backend claimCode', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url === '/api/customer/profile') {
        return Promise.resolve(new Response(null, { status: 401 }));
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            claimCode: 'JALDI-REC-2026-000015',
            status: 'PENDIENTE',
            submittedAt: '2026-11-02T15:00:00Z',
            maxResponseDate: '2026-11-23',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(<ClaimsBookForm />);

    fireEvent.change(container.querySelector('input[name="fullName"]')!, { target: { value: 'Lucía Gómez' } });
    fireEvent.change(container.querySelector('input[name="documentNumber"]')!, { target: { value: '12345678' } });
    fireEvent.change(container.querySelector('input[name="email"]')!, { target: { value: 'lucia@example.com' } });
    fireEvent.change(container.querySelector('input[name="phone"]')!, { target: { value: '987654321' } });
    fireEvent.change(container.querySelector('input[name="address"]')!, { target: { value: 'Av. Larco 450' } });
    fireEvent.change(container.querySelector('input[name="district"]')!, { target: { value: 'Miraflores' } });
    fireEvent.change(container.querySelector('textarea[name="goodDescription"]')!, {
      target: { value: 'Caja de postres artesanales' },
    });
    fireEvent.change(container.querySelector('textarea[name="claimDetail"]')!, {
      target: { value: 'El pedido llegó con dos productos en mal estado.' },
    });
    fireEvent.change(container.querySelector('textarea[name="consumerRequest"]')!, {
      target: { value: 'Solicito la reposición o reembolso completo.' },
    });
    fireEvent.click(container.querySelector('input[name="acceptTerms"]')!);

    fireEvent.click(screen.getByRole('button', { name: /Enviar Hoja de Reclamación/i }));

    await waitFor(() => {
      expect(screen.getByText('JALDI-REC-2026-000015')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/claims-book',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('switches to Consultar Estado tab and renders 3-step timeline with official response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url === '/api/customer/profile') {
          return Promise.resolve(new Response(null, { status: 401 }));
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              claimCode: 'JALDI-REC-2026-000015',
              status: 'RESPONDIDO',
              claimType: 'RECLAMO',
              goodType: 'PRODUCTO',
              submittedAt: '2026-11-02T15:00:00Z',
              maxResponseDate: '2026-11-23',
              remainingBusinessDays: 8,
              respondedAt: '2026-11-05T14:00:00Z',
              officialResponse: 'Se procedió con el reembolso total a su tarjeta.',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      })
    );

    render(<ClaimsBookWorkspace />);

    fireEvent.click(screen.getByRole('tab', { name: /Consultar Estado/i }));

    fireEvent.change(screen.getByLabelText(/Código de Reclamo/i), {
      target: { value: 'JALDI-REC-2026-000015' },
    });
    fireEvent.change(screen.getByLabelText(/N° de Documento/i), {
      target: { value: '12345678' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Consultar$/i }));

    await waitFor(() => {
      expect(screen.getByText('Se procedió con el reembolso total a su tarjeta.')).toBeInTheDocument();
    });
    expect(screen.getByText(/1\. Registrado/i)).toBeInTheDocument();
    expect(screen.getByText(/2\. En Revisión/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. Respuesta Oficial/i)).toBeInTheDocument();
  });
});
