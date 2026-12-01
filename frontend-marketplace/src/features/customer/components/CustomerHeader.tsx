'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, LogOut, Menu, Store, ShieldCheck } from 'lucide-react';
import { useUnreadNotificationsCount } from '../hooks/useCustomerNotifications';
import { useCustomerProfile } from '../hooks/useCustomerProfile';
import { useCustomerSession } from '../hooks/useCustomerSession';

interface CustomerHeaderProps {
  isMobileOpen: boolean;
  onToggleSidebar: () => void;
  menuButtonRef?: React.RefObject<HTMLButtonElement | null>;
}

const ROUTE_TITLES: Array<{ prefix: string; title: string; exact?: boolean }> = [
  { prefix: '/mi-jaldishop', title: 'Inicio', exact: true },
  { prefix: '/mi-jaldishop/pedidos', title: 'Mis Pedidos' },
  { prefix: '/mi-jaldishop/pagos', title: 'Mis Pagos' },
  { prefix: '/mi-jaldishop/estadisticas', title: 'Mis Estadísticas' },
  { prefix: '/mi-jaldishop/favoritos', title: 'Mis Favoritos' },
  { prefix: '/mi-jaldishop/resenas', title: 'Mis Reseñas' },
  { prefix: '/mi-jaldishop/notificaciones', title: 'Notificaciones' },
  { prefix: '/mi-jaldishop/direcciones', title: 'Mis Direcciones' },
  { prefix: '/mi-jaldishop/perfil', title: 'Mi Cuenta y Seguridad' },
];

export function CustomerHeader({
  isMobileOpen,
  onToggleSidebar,
  menuButtonRef,
}: CustomerHeaderProps) {
  const pathname = usePathname() || '/mi-jaldishop';
  const { unreadCount } = useUnreadNotificationsCount(true);
  const { data: profile } = useCustomerProfile();
  const { logout } = useCustomerSession();

  const currentSection =
    ROUTE_TITLES.find((item) =>
      item.exact ? pathname === item.prefix : pathname.startsWith(item.prefix)
    )?.title ?? 'Mi JaldiShop';

  const userInitial = profile?.firstName ? profile.firstName.charAt(0).toUpperCase() : 'C';

  return (
    <header className="fixed top-0 left-0 lg:left-60 right-0 h-16 bg-retail-surface/90 backdrop-blur-md shadow-[0_1px_4px_rgba(0,0,0,0.03)] z-30 flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 border-b border-retail-border font-sans transition-all">
      {/* Izquierda: Botón hamburguesa móvil + Sección actual */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          ref={menuButtonRef}
          type="button"
          onClick={onToggleSidebar}
          aria-expanded={isMobileOpen}
          aria-controls="customer-sidebar"
          aria-label="Abrir menú de navegación"
          className="lg:hidden min-h-[44px] min-w-[44px] p-2 rounded-xl text-retail-ink-muted hover:text-retail-ink hover:bg-retail-card transition-colors cursor-pointer flex items-center justify-center shrink-0 border border-transparent hover:border-retail-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-retail-primary"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-retail-ink-muted hidden sm:inline">
            Mi JaldiShop
          </span>
          <span className="text-retail-border hidden sm:inline" aria-hidden="true">
            /
          </span>
          <span className="text-sm font-bold text-retail-ink truncate">
            {currentSection}
          </span>
        </div>
      </div>

      {/* Derecha: Confianza + Explorar comercios + Notificaciones + Perfil */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-retail-card text-retail-ink border border-retail-border text-xs font-semibold shrink-0">
          <ShieldCheck className="w-4 h-4 text-retail-primary shrink-0" aria-hidden="true" />
          <span>Capacidad garantizada</span>
        </div>

        <Link
          href="/"
          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-retail-primary hover:bg-retail-primary-hover text-white text-xs font-bold transition-colors shadow-xs shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-retail-primary"
        >
          <Store className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Explorar comercios</span>
          <span className="sm:hidden">Tienda</span>
        </Link>

        <Link
          href="/mi-jaldishop/notificaciones"
          aria-label={
            unreadCount > 0
              ? `Notificaciones (${unreadCount} sin leer)`
              : 'Notificaciones'
          }
          className="relative min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-retail-card border border-retail-border text-retail-ink-muted hover:text-retail-ink hover:bg-retail-muted transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-retail-primary"
        >
          <Bell className="w-4 h-4" aria-hidden="true" />
          {unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-retail-accent text-white text-[10px] font-bold tabular-nums flex items-center justify-center"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </Link>

        <Link
          href="/mi-jaldishop/perfil"
          title="Mi Perfil"
          aria-label="Ir a Mi Cuenta y Seguridad"
          className="w-9 h-9 rounded-full bg-retail-primary flex items-center justify-center text-white text-xs font-bold shadow-xs shrink-0 ring-2 ring-retail-primary/20 hover:ring-retail-primary/50 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-retail-primary"
        >
          {userInitial}
        </Link>

        <button
          type="button"
          onClick={() => logout()}
          title="Cerrar sesión"
          aria-label="Cerrar sesión"
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-retail-card border border-retail-border text-retail-ink-muted hover:text-rose-700 hover:bg-rose-50 hover:border-rose-200 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-retail-primary"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
