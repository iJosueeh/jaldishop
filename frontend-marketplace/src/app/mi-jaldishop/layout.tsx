import React from 'react';
import type { Metadata } from 'next';
import { CustomerShell } from '@/features/customer/components/CustomerShell';

export const metadata: Metadata = {
  title: 'Mi JaldiShop | Área Personal del Comprador',
  description: 'Gestiona tus pedidos programados, estadísticas, notificaciones y datos de contacto en JaldiShop.',
};

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <CustomerShell>{children}</CustomerShell>;
}
