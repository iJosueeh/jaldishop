import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ConfirmEmailChangeView } from '@/features/auth/components/ConfirmEmailChangeView';

export const metadata: Metadata = {
  title: 'Confirmar cambio de correo | JaldiShop',
  description: 'Confirma la actualización de tu correo electrónico en JaldiShop.',
  robots: {
    index: false,
    follow: false,
  },
  referrer: 'no-referrer',
};

export default function ConfirmEmailChangePage() {
  return (
    <Suspense fallback={<div className="w-full min-h-screen bg-[#faf7f2]" />}>
      <ConfirmEmailChangeView />
    </Suspense>
  );
}
