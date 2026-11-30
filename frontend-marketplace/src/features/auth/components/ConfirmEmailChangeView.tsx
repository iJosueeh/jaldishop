'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { extractMarketplaceError } from '@/core/api/apiClient';

export function ConfirmEmailChangeView() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token')?.trim() || '';
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Confirmando el cambio de correo...');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('El enlace de confirmación no incluye un token válido.');
      return;
    }

    let cancelled = false;
    fetch('/api/customer/confirm-email-change', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          setStatus('success');
          setMessage('Tu correo electrónico fue actualizado. Inicia sesión con tu nuevo correo.');
          return;
        }
        const payload = await res.json().catch(() => ({}));
        setStatus('error');
        setMessage(payload?.message || 'El enlace no es válido o ha vencido.');
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus('error');
        setMessage(extractMarketplaceError(err, 'No pudimos confirmar el cambio de correo.').message);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <main className="min-h-screen bg-[#faf7f2] flex items-center justify-center px-4 py-12">
      <section className="max-w-md w-full rounded-2xl border border-[#e7e0d6] bg-white p-7 sm:p-8 shadow-sm text-center space-y-5">
        {status === 'loading' && (
          <Loader2 className="w-10 h-10 text-[#005141] animate-spin mx-auto" aria-hidden="true" />
        )}
        {status === 'success' && (
          <CheckCircle2 className="w-10 h-10 text-[#005141] mx-auto" aria-hidden="true" />
        )}
        {status === 'error' && (
          <AlertTriangle className="w-10 h-10 text-rose-700 mx-auto" aria-hidden="true" />
        )}

        <div className="space-y-2">
          <h1 className="font-display text-xl font-bold text-[#1c1917]">
            {status === 'success'
              ? 'Correo actualizado'
              : status === 'error'
                ? 'No pudimos confirmar el cambio'
                : 'Verificando solicitud'}
          </h1>
          <p className="text-sm text-[#57534e]" role={status === 'error' ? 'alert' : 'status'}>
            {message}
          </p>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/login"
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-full bg-[#005141] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#003d31] transition-colors"
          >
            Ir a iniciar sesión
          </Link>
          <Link
            href="/perfil"
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-full border border-[#d6cfc4] px-6 py-2.5 text-sm font-semibold text-[#1c1917] hover:bg-[#faf7f2] transition-colors"
          >
            Volver a mi perfil
          </Link>
        </div>
      </section>
    </main>
  );
}
