import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  HostListener,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../../../core/services/auth-service';
import { StoreService } from '../../../../core/services/store.service';
import { ProfileService } from '../../../../core/services/profile.service';
import { CapacityService } from '../../../../core/services/capacity.service';
import { OrderService } from '../../../../core/services/order.service';
import { InventoryService } from '../../../../core/services/inventory.service';
import { isValidImageUrl } from '../../../../core/utils/image.utils';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matStorefrontOutline,
  matCloseOutline,
  matHomeOutline,
  matStoreOutline,
  matReceiptLongOutline,
  matViewWeekOutline,
  matInventory2Outline,
  matWarehouseOutline,
  matGroupOutline,
  matTuneOutline,
  matLogoutOutline,
  matPaymentsOutline,
  matAnalyticsOutline,
  matSellOutline,
  matChevronRightOutline,
} from '@ng-icons/material-symbols/outline';

export interface MerchantSidebarSections {
  operation: boolean;
  catalog: boolean;
  commercial: boolean;
  storeSettings: boolean;
}

const SIDEBAR_SECTIONS_STORAGE_KEY = 'jaldishop_merchant_sidebar_sections';

const DEFAULT_SECTIONS: MerchantSidebarSections = {
  operation: true,
  catalog: true,
  commercial: true,
  storeSettings: true,
};

@Component({
  imports: [RouterLink, RouterLinkActive, NgIcon],
  providers: [
    provideIcons({
      matStorefrontOutline,
      matCloseOutline,
      matHomeOutline,
      matStoreOutline,
      matReceiptLongOutline,
      matViewWeekOutline,
      matInventory2Outline,
      matWarehouseOutline,
      matGroupOutline,
      matTuneOutline,
      matLogoutOutline,
      matPaymentsOutline,
      matAnalyticsOutline,
      matSellOutline,
      matChevronRightOutline,
    }),
  ],
  selector: 'app-siderbar',
  styleUrl: './siderbar.css',
  templateUrl: './siderbar.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Siderbar implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly storeService = inject(StoreService);
  private readonly profileService = inject(ProfileService);
  private readonly capacityService = inject(CapacityService);
  readonly orderService = inject(OrderService);
  readonly inventoryService = inject(InventoryService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    effect(() => {
      this.storeLogoUrl();
      this.logoLoadError.set(false);
    });
  }

  readonly openSections = signal<MerchantSidebarSections>(this.loadInitialSections());

  readonly lowStockAlertsCount = computed<number>(() => {
    return this.inventoryService.lowStock().length;
  });

  readonly activeOrdersCount = computed<number>(() => {
    return this.orderService.activeOrdersTodayCount();
  });
  readonly capacityOccupied = computed(() => this.capacityService.todayOccupied());
  readonly capacityTotal = computed(() => this.capacityService.todayEffectiveCapacityReal());
  readonly availableCapacity = computed(() => this.capacityService.todayAvailable());
  readonly isOverCapacity = computed(() => {
    const occupied = this.capacityOccupied();
    const total = this.capacityTotal();
    return occupied !== null && total > 0 && occupied > total;
  });

  readonly isOpen = input<boolean>(false);
  readonly closeSidebar = output<void>();

  readonly userName = computed(() =>
    this.profileService.currentProfile?.()
      ? this.profileService.fullName()
      : this.authService.currentUser()?.fullName || 'Mi cuenta',
  );
  readonly storeName = computed(() => this.storeService.storeName());
  readonly storeLogoUrl = computed(() => this.storeService.currentStore()?.logoUrl);
  readonly logoLoadError = signal<boolean>(false);
  readonly hasValidLogo = computed(() => {
    const url = this.storeLogoUrl();
    return isValidImageUrl(url) && !this.logoLoadError();
  });
  readonly userInitials = computed(() =>
    this.profileService.currentProfile?.()
      ? this.profileService.userInitials()
      : (this.authService.currentUser()?.fullName?.charAt(0).toUpperCase() || 'U'),
  );

  onLogoError(): void {
    this.logoLoadError.set(true);
  }

  toggleSection(sectionKey: keyof MerchantSidebarSections): void {
    this.openSections.update((prev) => {
      const next = {
        ...prev,
        [sectionKey]: !prev[sectionKey],
      };
      this.persistSections(next);
      return next;
    });
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isOpen()) {
      this.closeSidebar.emit();
    }
  }

  readonly capacityBlocks = computed(() => {
    const total = this.capacityTotal();
    const occupied = this.capacityOccupied();
    const percentage = occupied !== null && total > 0 ? (occupied / total) * 10 : 0;
    return Array.from({ length: 10 }, (_, i) => ({
      index: i,
      isFilled: occupied !== null && i < Math.min(10, Math.round(percentage)),
    }));
  });

  readonly storeOperationalStatus = computed<{
    label: string;
    dotClass: string;
    footerLabel: string;
    footerClass: string;
  }>(() => {
    const store = this.storeService.currentStore();
    if (!store || store.status !== 'ACTIVE') {
      return {
        label: 'Pausada',
        dotClass: 'bg-rose-500',
        footerLabel: 'Tienda en pausa',
        footerClass: 'text-rose-400 bg-rose-500/15 border-rose-500/25',
      };
    }

    if (
      this.capacityService.isTodayClosedReal() ||
      this.capacityService.todayEffectiveCapacityReal() === 0
    ) {
      return {
        label: 'Cerrado hoy',
        dotClass: 'bg-stone-400',
        footerLabel: 'Solo pedidos programados',
        footerClass: 'text-stone-400 bg-white/5 border-white/10',
      };
    }

    const occupied = this.capacityOccupied();
    const capacity = this.capacityTotal();

    if (occupied !== null && capacity > 0 && occupied >= capacity) {
      return {
        label: 'Lleno por hoy',
        dotClass: 'bg-amber-500',
        footerLabel: 'Cupos agotados hoy',
        footerClass: 'text-amber-400 bg-amber-500/15 border-amber-500/25',
      };
    }

    return {
      label: 'Abierto',
      dotClass: 'bg-emerald-400 animate-pulse',
      footerLabel: 'Recibiendo pedidos',
      footerClass: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/25',
    };
  });

  ngOnInit(): void {
    if (this.capacityService.configurations().length === 0) {
      this.capacityService.getConfigurations().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
    }
    this.capacityService.loadDailyOccupancy().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
    this.orderService.loadTodayOrderCounts().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
    if (!this.inventoryService.isLowStockLoaded?.()) {
      this.inventoryService.getLowStockInventory().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
    }

    this.autoExpandActiveSection(this.router.url);
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => {
        this.autoExpandActiveSection(event.urlAfterRedirects || event.url);
      });
  }

  private autoExpandActiveSection(url: string): void {
    const cleanUrl = url.split('?')[0].split('#')[0];
    let targetSection: keyof MerchantSidebarSections | null = null;

    if (
      cleanUrl.startsWith('/dashboard') ||
      cleanUrl.startsWith('/orders') ||
      cleanUrl.startsWith('/capacity')
    ) {
      targetSection = 'operation';
    } else if (cleanUrl.startsWith('/products') || cleanUrl.startsWith('/inventory')) {
      targetSection = 'catalog';
    } else if (
      cleanUrl.startsWith('/analytics') ||
      cleanUrl.startsWith('/settlements') ||
      cleanUrl.startsWith('/finances') ||
      cleanUrl.startsWith('/customers') ||
      cleanUrl.startsWith('/promo-codes')
    ) {
      targetSection = 'commercial';
    } else if (cleanUrl.startsWith('/store') || cleanUrl.startsWith('/settings')) {
      targetSection = 'storeSettings';
    }

    if (targetSection && !this.openSections()[targetSection]) {
      this.openSections.update((prev) => {
        const next = { ...prev, [targetSection]: true };
        this.persistSections(next);
        return next;
      });
    }
  }

  private loadInitialSections(): MerchantSidebarSections {
    try {
      const raw = typeof localStorage !== 'undefined'
        ? localStorage.getItem(SIDEBAR_SECTIONS_STORAGE_KEY)
        : null;
      if (!raw) return { ...DEFAULT_SECTIONS };
      const parsed = JSON.parse(raw) as Partial<MerchantSidebarSections>;
      return {
        operation: typeof parsed.operation === 'boolean' ? parsed.operation : DEFAULT_SECTIONS.operation,
        catalog: typeof parsed.catalog === 'boolean' ? parsed.catalog : DEFAULT_SECTIONS.catalog,
        commercial: typeof parsed.commercial === 'boolean' ? parsed.commercial : DEFAULT_SECTIONS.commercial,
        storeSettings:
          typeof parsed.storeSettings === 'boolean'
            ? parsed.storeSettings
            : DEFAULT_SECTIONS.storeSettings,
      };
    } catch {
      return { ...DEFAULT_SECTIONS };
    }
  }

  private persistSections(sections: MerchantSidebarSections): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SIDEBAR_SECTIONS_STORAGE_KEY, JSON.stringify(sections));
      }
    } catch {
      // Ignorar errores de almacenamiento (modo privado o cuota excedida)
    }
  }

  handleLogout(): void {
    this.authService.logout();
  }
}
