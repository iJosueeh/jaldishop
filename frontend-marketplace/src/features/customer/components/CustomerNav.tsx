'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Package,
  CreditCard,
  BarChart3,
  Heart,
  MessageSquareQuote,
  Bell,
  MapPin,
  ShieldCheck,
  ArrowLeft,
  ChevronRight,
  LogOut,
  X,
} from 'lucide-react';
import { cn } from '@/shared/utils/cn';
import { useUnreadNotificationsCount } from '../hooks/useCustomerNotifications';
import { useCustomerProfile } from '../hooks/useCustomerProfile';
import { useCustomerOrdersPaged } from '../hooks/useCustomerOrdersPaged';
import { useCustomerSession } from '../hooks/useCustomerSession';

type SectionId = 'summary' | 'finance' | 'community' | 'account';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
  badgeCount?: number;
}

interface NavGroup {
  id: SectionId;
  title: string;
  items: NavItem[];
}

interface CustomerNavProps {
  isOpen?: boolean;
  onClose?: () => void;
}

const ACTIVE_ORDERS_COUNT_PARAMS = {
  page: 0,
  size: 1,
  tab: 'ACTIVE',
} as const;

export function CustomerNav({ isOpen = false, onClose }: CustomerNavProps) {
  const pathname = usePathname() || '/mi-jaldishop';
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [openSections, setOpenSections] = useState<Record<SectionId, boolean>>({
    summary: true,
    finance: true,
    community: true,
    account: true,
  });

  const { unreadCount } = useUnreadNotificationsCount(true);
  const { data: profile } = useCustomerProfile();
  const { totalElements: activeOrdersCount } = useCustomerOrdersPaged(ACTIVE_ORDERS_COUNT_PARAMS);
  const { logout } = useCustomerSession();

  const groups: NavGroup[] = [
    {
      id: 'summary',
      title: 'Resumen & Compras',
      items: [
        { href: '/mi-jaldishop', label: 'Inicio', icon: LayoutDashboard, exact: true },
        {
          href: '/mi-jaldishop/pedidos',
          label: 'Mis Pedidos',
          icon: Package,
          badgeCount: activeOrdersCount,
        },
        {
          href: '/mi-jaldishop/notificaciones',
          label: 'Notificaciones',
          icon: Bell,
          badgeCount: unreadCount,
        },
      ],
    },
    {
      id: 'finance',
      title: 'Finanzas & Gasto',
      items: [
        { href: '/mi-jaldishop/pagos', label: 'Mis Pagos', icon: CreditCard },
        { href: '/mi-jaldishop/estadisticas', label: 'Mis Estadísticas', icon: BarChart3 },
      ],
    },
    {
      id: 'community',
      title: 'Preferencias & Comunidad',
      items: [
        { href: '/mi-jaldishop/favoritos', label: 'Mis Favoritos', icon: Heart },
        { href: '/mi-jaldishop/resenas', label: 'Mis Reseñas', icon: MessageSquareQuote },
      ],
    },
    {
      id: 'account',
      title: 'Cuenta & Entregas',
      items: [
        { href: '/mi-jaldishop/direcciones', label: 'Mis Direcciones', icon: MapPin },
        { href: '/mi-jaldishop/perfil', label: 'Mi Cuenta / Seguridad', icon: ShieldCheck },
      ],
    },
  ];

  // Auto-expandir el grupo que contiene la ruta activa y cerrar drawer móvil al navegar
  useEffect(() => {
    const activeGroup = groups.find((group) =>
      group.items.some((item) =>
        item.exact ? pathname === item.href : pathname.startsWith(item.href)
      )
    );
    if (activeGroup) {
      setOpenSections((prev) => (prev[activeGroup.id] ? prev : { ...prev, [activeGroup.id]: true }));
    }
    if (isOpen) {
      onClose?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Manejo de foco, scroll lock y Escape en drawer móvil
  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose?.();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const toggleSection = (id: SectionId) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const userInitial = profile?.firstName ? profile.firstName.charAt(0).toUpperCase() : 'C';
  const userFullName = profile
    ? `${profile.firstName} ${profile.lastName || ''}`.trim()
    : 'Mi Cuenta';

  return (
    <aside
      id="customer-sidebar"
      aria-label="Barra lateral de Mi JaldiShop"
      role={isOpen ? 'dialog' : undefined}
      aria-modal={isOpen ? true : undefined}
      className={cn(
        'fixed top-0 bottom-0 left-0 w-60 bg-sidebar border-r border-sidebar-border text-sidebar-foreground shadow-2xl lg:shadow-[1px_0_24px_rgba(0,0,0,0.35)] z-50 flex flex-col justify-between transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] font-sans',
        isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
      )}
    >
      {/* Sección Superior: Marca, Ficha compacta & Navegación */}
      <div className="flex flex-col flex-1 overflow-y-auto">
        {/* Header del Sidebar */}
        <div className="p-4 flex items-center justify-between border-b border-sidebar-border">
          <Link
            href="/mi-jaldishop"
            onClick={() => isOpen && onClose?.()}
            className="flex items-center gap-2.5 min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white rounded-lg"
          >
            <div className="w-8 h-8 rounded-xl bg-retail-primary text-white flex items-center justify-center font-black text-sm shadow-xs shrink-0 ring-1 ring-white/15">
              J
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-extrabold text-sm tracking-tight text-white truncate leading-tight">
                Mi JaldiShop
              </span>
              <span className="text-[10px] font-bold text-retail-primary-fixed-dim tracking-wider uppercase truncate">
                Cuenta de Comprador
              </span>
            </div>
          </Link>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => onClose?.()}
            className="lg:hidden min-w-[44px] min-h-[44px] p-1.5 rounded-lg text-sidebar-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            aria-label="Cerrar barra lateral"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Bloque Compacto de Identidad */}
        <div className="px-3 pt-3">
          <div className="p-2.5 rounded-xl bg-sidebar-surface border border-sidebar-border flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-full bg-retail-primary text-white font-bold text-xs flex items-center justify-center shrink-0 ring-1 ring-white/15"
              aria-hidden="true"
            >
              {userInitial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-white truncate leading-tight">{userFullName}</p>
              <p className="text-[11px] text-sidebar-muted truncate">
                {profile?.email || 'Comprador JaldiShop'}
              </p>
            </div>
          </div>
        </div>

        {/* Navegación Principal en 4 Grupos Colapsables */}
        <nav aria-label="Navegación principal" className="p-3 flex flex-col gap-2 text-xs font-semibold">
          {groups.map((group) => {
            const isSectionOpen = openSections[group.id];
            const sectionDomId = `customer-sidebar-section-${group.id}`;

            return (
              <div key={group.id} className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => toggleSection(group.id)}
                  aria-expanded={isSectionOpen}
                  aria-controls={sectionDomId}
                  className="flex items-center justify-between px-3 pt-1.5 pb-1 min-h-7 text-[10px] font-bold text-sidebar-muted/70 uppercase tracking-wider hover:text-white transition-colors cursor-pointer w-full text-left rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <span>{group.title}</span>
                  <ChevronRight
                    className={cn(
                      'w-3.5 h-3.5 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
                      isSectionOpen && 'rotate-90'
                    )}
                    aria-hidden="true"
                  />
                </button>

                <div
                  id={sectionDomId}
                  className={cn(
                    'grid transition-[grid-template-rows] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
                    isSectionOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                  )}
                  inert={!isSectionOpen ? true : undefined}
                >
                  <ul role="list" className="overflow-hidden flex flex-col gap-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = item.exact
                        ? pathname === item.href
                        : pathname.startsWith(item.href);
                      const showBadge = typeof item.badgeCount === 'number' && item.badgeCount > 0;

                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            onClick={() => isOpen && onClose?.()}
                            aria-current={isActive ? 'page' : undefined}
                            className={cn(
                              'flex items-center justify-between gap-2 px-3 py-2 min-h-[44px] lg:min-h-9 rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
                              isActive
                                ? 'bg-white/10 text-white font-bold border-l-[3px] border-retail-primary'
                                : 'text-sidebar-muted hover:text-white hover:bg-white/10'
                            )}
                          >
                            <span className="flex items-center gap-3 min-w-0">
                              <Icon
                                className={cn(
                                  'w-[18px] h-[18px] shrink-0',
                                  isActive ? 'text-retail-primary-fixed-dim' : 'text-sidebar-muted'
                                )}
                                aria-hidden="true"
                              />
                              <span className="truncate">{item.label}</span>
                            </span>

                            {showBadge && (
                              <span className="px-1.5 py-0.5 rounded-md bg-sidebar-surface border border-sidebar-border text-[10px] font-bold text-sidebar-muted font-mono tabular-nums shrink-0">
                                {item.badgeCount! > 99 ? '99+' : item.badgeCount}
                              </span>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            );
          })}
        </nav>
      </div>

      {/* Pie del Sidebar: Retorno al Marketplace + Cerrar sesión */}
      <div className="p-3 border-t border-sidebar-border space-y-1">
        <Link
          href="/"
          onClick={() => isOpen && onClose?.()}
          className="min-h-[44px] lg:min-h-9 flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-sidebar-muted hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Explorar comercios locales</span>
        </Link>
        <button
          type="button"
          onClick={() => {
            if (isOpen) onClose?.();
            logout();
          }}
          className="w-full min-h-[44px] lg:min-h-9 flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-300 hover:text-white hover:bg-rose-500/20 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Cerrar sesión</span>
        </button>
      </div>
    </aside>
  );
}
