'use client';

import React, { useState, useRef, useCallback } from 'react';
import { CustomerNav } from './CustomerNav';
import { CustomerHeader } from './CustomerHeader';
import { useCustomerSession } from '../hooks/useCustomerSession';
import { useCustomerOrderRealtime } from '../hooks/useCustomerOrderRealtime';

export function CustomerShell({ children }: { children: React.ReactNode }) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);

  const { isAuthenticated } = useCustomerSession();
  useCustomerOrderRealtime(isAuthenticated);

  const openMobileMenu = useCallback(() => {
    setIsMobileMenuOpen(true);
  }, []);

  const closeMobileMenu = useCallback(() => {
    setIsMobileMenuOpen(false);
    requestAnimationFrame(() => {
      menuButtonRef.current?.focus();
    });
  }, []);

  return (
    <div className="mi-jaldishop-shell min-h-screen bg-retail-surface font-sans text-retail-ink antialiased overflow-x-clip selection:bg-retail-primary/15 selection:text-retail-primary">
      {/* Overlay oscuro en móvil cuando el menú está abierto */}
      {isMobileMenuOpen && (
        <div
          onClick={closeMobileMenu}
          aria-hidden="true"
          className="fixed inset-0 bg-black/40 backdrop-blur-xs z-40 lg:hidden transition-opacity duration-200"
        />
      )}

      {/* Barra lateral Midnight Studio (Desktop fija, Mobile drawer) */}
      <CustomerNav isOpen={isMobileMenuOpen} onClose={closeMobileMenu} />

      {/* Contenedor Principal: en Desktop compensa los 240px (w-60) del sidebar */}
      <div className="lg:pl-60 flex flex-col min-h-screen min-w-0">
        <CustomerHeader
          isMobileOpen={isMobileMenuOpen}
          onToggleSidebar={openMobileMenu}
          menuButtonRef={menuButtonRef}
        />

        <main className="relative pt-20 sm:pt-22 bg-retail-surface w-full px-4 sm:px-6 lg:px-8 pb-8 flex-1 flex flex-col min-w-0">
          <div className="w-full flex-1 min-w-0">{children}</div>
        </main>
      </div>
    </div>
  );
}
