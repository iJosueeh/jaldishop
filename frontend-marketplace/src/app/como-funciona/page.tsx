import React from 'react';
import type { Metadata } from 'next';
import { Footer } from '@/shared/components/layout/Footer';
import { ComoFuncionaDocsClient } from '@/features/docs/components/ComoFuncionaDocsClient';

export const metadata: Metadata = {
  title: 'Guía de Usuario y Centro de Ayuda | JaldiShop',
  description:
    'Documentación práctica de JaldiShop: cómo funcionan las franjas horarias reales, pagos, tarifa de servicio y exoneración, cupones, entregas y gestión para comercios.',
};

export default function ComoFuncionaPage() {
  return (
    <div className="min-h-screen bg-[#faf7f2] text-[#1c1917] flex flex-col">
      <div className="flex-1">
        <ComoFuncionaDocsClient />
      </div>
      <Footer />
    </div>
  );
}
