import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { OrderStatus } from '../models/order.models';
import type { InventoryResponse } from '../models/inventory.models';

export interface OrderCreatedBusEvent {
  storeId: string;
  orderId?: string;
  orderNumber?: string;
  origin?: string;
  source: 'WEBSOCKET' | 'LOCAL_MERCHANT';
}

export interface OrderMutatedBusEvent {
  storeId: string;
  orderId: string;
  status: OrderStatus;
  previousStatus?: OrderStatus;
  source: 'WEBSOCKET' | 'LOCAL_MERCHANT' | 'OPTIMISTIC';
}

export interface InventoryChangedBusEvent {
  storeId: string;
  variantId?: string;
  productId?: string;
  reason?: string;
  item?: InventoryResponse;
  items?: InventoryResponse[];
  source: 'WEBSOCKET' | 'LOCAL_MUTATION' | 'API_SYNC';
}

export interface CapacityUpdatedBusEvent {
  storeId: string;
  date?: string;
  reason?: string;
  source: 'WEBSOCKET' | 'ORDER_MUTATION' | 'LOCAL_MUTATION';
}

export interface ReconnectedBusEvent {
  storeId: string;
}

export interface SettlementRequestedBusEvent {
  storeId: string;
  batchId: string;
  amount: number;
}

export interface StoreProfileMutatedBusEvent {
  storeId: string;
}

export interface ProductCatalogMutatedBusEvent {
  storeId: string;
  productId?: string;
  variantId?: string;
  categoryId?: string;
  action: 'CREATED' | 'UPDATED' | 'STATUS_CHANGED' | 'DELETED' | 'CATEGORY_UPDATED';
}

export interface PromoCodesMutatedBusEvent {
  storeId: string;
  scope: 'GLOBAL' | 'STORE';
  promoId?: string;
  action: 'CREATED' | 'UPDATED' | 'STATUS_CHANGED' | 'DELETED';
}

export interface UserProfileMutatedBusEvent {
  userId?: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
  phone?: string | null;
}

export interface AdminEntityMutatedBusEvent {
  entity: 'USER' | 'STORE' | 'MERCHANT' | 'INVITATION' | 'RECONCILIATION' | 'PROMO' | 'SETTINGS';
  entityId?: string;
  action: 'CREATED' | 'UPDATED' | 'STATUS_CHANGED' | 'DELETED';
}

export type CacheModule =
  | 'ORDERS'
  | 'INVENTORY'
  | 'CAPACITY'
  | 'ANALYTICS'
  | 'BILLING'
  | 'STORE'
  | 'SETTINGS'
  | 'AUDIT'
  | 'PRODUCTS'
  | 'CUSTOMERS'
  | 'PROMO_CODES'
  | 'PROFILE'
  | 'ADMIN_USERS'
  | 'ADMIN_STORES'
  | 'ADMIN_MERCHANTS'
  | 'ADMIN_RECONCILIATION'
  | 'ADMIN_PROMOS'
  | 'ALL';

export interface CacheInvalidatedBusEvent {
  storeId: string;
  module: CacheModule;
  origin?: 'MERCHANT' | 'ADMIN';
}

/**
 * Bus de eventos e invalidación reactiva singleton para sincronizar
 * módulos Merchant y Admin sin dependencias circulares.
 */
@Injectable({
  providedIn: 'root',
})
export class InvalidationBusService {
  private readonly orderCreatedSubject = new Subject<OrderCreatedBusEvent>();
  readonly orderCreated$ = this.orderCreatedSubject.asObservable();

  private readonly orderMutatedSubject = new Subject<OrderMutatedBusEvent>();
  readonly orderMutated$ = this.orderMutatedSubject.asObservable();

  private readonly inventoryChangedSubject = new Subject<InventoryChangedBusEvent>();
  readonly inventoryChanged$ = this.inventoryChangedSubject.asObservable();

  private readonly capacityUpdatedSubject = new Subject<CapacityUpdatedBusEvent>();
  readonly capacityUpdated$ = this.capacityUpdatedSubject.asObservable();

  private readonly reconnectedSubject = new Subject<ReconnectedBusEvent>();
  readonly reconnected$ = this.reconnectedSubject.asObservable();

  private readonly settlementRequestedSubject = new Subject<SettlementRequestedBusEvent>();
  readonly settlementRequested$ = this.settlementRequestedSubject.asObservable();

  private readonly storeProfileMutatedSubject = new Subject<StoreProfileMutatedBusEvent>();
  readonly storeProfileMutated$ = this.storeProfileMutatedSubject.asObservable();

  private readonly productCatalogMutatedSubject = new Subject<ProductCatalogMutatedBusEvent>();
  readonly productCatalogMutated$ = this.productCatalogMutatedSubject.asObservable();

  private readonly promoCodesMutatedSubject = new Subject<PromoCodesMutatedBusEvent>();
  readonly promoCodesMutated$ = this.promoCodesMutatedSubject.asObservable();

  private readonly userProfileMutatedSubject = new Subject<UserProfileMutatedBusEvent>();
  readonly userProfileMutated$ = this.userProfileMutatedSubject.asObservable();

  private readonly adminEntityMutatedSubject = new Subject<AdminEntityMutatedBusEvent>();
  readonly adminEntityMutated$ = this.adminEntityMutatedSubject.asObservable();

  private readonly cacheInvalidatedSubject = new Subject<CacheInvalidatedBusEvent>();
  readonly cacheInvalidated$ = this.cacheInvalidatedSubject.asObservable();

  private readonly sessionClearedSubject = new Subject<void>();
  readonly sessionCleared$ = this.sessionClearedSubject.asObservable();

  dispatchOrderCreated(event: OrderCreatedBusEvent): void {
    this.orderCreatedSubject.next(event);
  }

  dispatchOrderMutated(event: OrderMutatedBusEvent): void {
    this.orderMutatedSubject.next(event);
  }

  dispatchInventoryChanged(event: InventoryChangedBusEvent): void {
    this.inventoryChangedSubject.next(event);
  }

  dispatchCapacityUpdated(event: CapacityUpdatedBusEvent): void {
    this.capacityUpdatedSubject.next(event);
  }

  dispatchReconnected(storeId: string): void {
    this.reconnectedSubject.next({ storeId });
  }

  dispatchSettlementRequested(event: SettlementRequestedBusEvent): void {
    this.settlementRequestedSubject.next(event);
  }

  dispatchStoreProfileMutated(event: StoreProfileMutatedBusEvent): void {
    this.storeProfileMutatedSubject.next(event);
  }

  dispatchProductCatalogMutated(event: ProductCatalogMutatedBusEvent): void {
    this.productCatalogMutatedSubject.next(event);
  }

  dispatchPromoCodesMutated(event: PromoCodesMutatedBusEvent): void {
    this.promoCodesMutatedSubject.next(event);
  }

  dispatchUserProfileMutated(event: UserProfileMutatedBusEvent): void {
    this.userProfileMutatedSubject.next(event);
  }

  dispatchAdminEntityMutated(event: AdminEntityMutatedBusEvent): void {
    this.adminEntityMutatedSubject.next(event);
  }

  dispatchCacheInvalidated(event: CacheInvalidatedBusEvent): void {
    this.cacheInvalidatedSubject.next(event);
  }

  dispatchSessionCleared(): void {
    this.sessionClearedSubject.next();
  }

  invalidateAll(storeId: string, origin?: 'MERCHANT' | 'ADMIN'): void {
    this.cacheInvalidatedSubject.next({
      storeId,
      module: 'ALL',
      origin,
    });
  }
}
