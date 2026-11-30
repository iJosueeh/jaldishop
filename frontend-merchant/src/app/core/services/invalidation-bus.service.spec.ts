import { describe, it, expect, beforeEach } from 'vitest';
import {
  InvalidationBusService,
  OrderCreatedBusEvent,
  OrderMutatedBusEvent,
  InventoryChangedBusEvent,
  CapacityUpdatedBusEvent,
  CacheInvalidatedBusEvent,
} from './invalidation-bus.service';

describe('InvalidationBusService', () => {
  let service: InvalidationBusService;

  beforeEach(() => {
    service = new InvalidationBusService();
  });

  it('debe crearse correctamente como servicio singleton', () => {
    expect(service).toBeTruthy();
  });

  it('debe emitir y recibir eventos de creación de pedido (orderCreated$)', () => {
    const emitted: OrderCreatedBusEvent[] = [];
    const sub = service.orderCreated$.subscribe((event) => emitted.push(event));

    const payload: OrderCreatedBusEvent = {
      storeId: 'store-123',
      orderId: 'ord-001',
      orderNumber: 'ORD-2026-0001',
      source: 'LOCAL_MERCHANT',
    };

    service.dispatchOrderCreated(payload);

    expect(emitted.length).toBe(1);
    expect(emitted[0]).toEqual(payload);
    sub.unsubscribe();
  });

  it('debe emitir y recibir eventos de mutación de pedido (orderMutated$)', () => {
    const emitted: OrderMutatedBusEvent[] = [];
    const sub = service.orderMutated$.subscribe((event) => emitted.push(event));

    const payload: OrderMutatedBusEvent = {
      storeId: 'store-123',
      orderId: 'ord-001',
      status: 'IN_PREPARATION',
      previousStatus: 'CONFIRMED',
      source: 'OPTIMISTIC',
    };

    service.dispatchOrderMutated(payload);

    expect(emitted.length).toBe(1);
    expect(emitted[0]).toEqual(payload);
    sub.unsubscribe();
  });

  it('debe emitir y recibir eventos de inventario (inventoryChanged$)', () => {
    const emitted: InventoryChangedBusEvent[] = [];
    const sub = service.inventoryChanged$.subscribe((event) => emitted.push(event));

    const payload: InventoryChangedBusEvent = {
      storeId: 'store-123',
      variantId: 'var-999',
      reason: 'RESTOCK',
      source: 'LOCAL_MUTATION',
    };

    service.dispatchInventoryChanged(payload);

    expect(emitted.length).toBe(1);
    expect(emitted[0]).toEqual(payload);
    sub.unsubscribe();
  });

  it('debe emitir y recibir eventos de capacidad (capacityUpdated$)', () => {
    const emitted: CapacityUpdatedBusEvent[] = [];
    const sub = service.capacityUpdated$.subscribe((event) => emitted.push(event));

    const payload: CapacityUpdatedBusEvent = {
      storeId: 'store-123',
      date: '2026-11-20',
      reason: 'ORDER_ASSIGNED',
      source: 'ORDER_MUTATION',
    };

    service.dispatchCapacityUpdated(payload);

    expect(emitted.length).toBe(1);
    expect(emitted[0]).toEqual(payload);
    sub.unsubscribe();
  });

  it('debe emitir y recibir eventos de reconexión WebSocket (reconnected$)', () => {
    const emitted: string[] = [];
    const sub = service.reconnected$.subscribe((event) => emitted.push(event.storeId));

    service.dispatchReconnected('store-123');

    expect(emitted).toEqual(['store-123']);
    sub.unsubscribe();
  });

  it('debe emitir y recibir eventos de invalidación selectiva de módulo (cacheInvalidated$)', () => {
    const emitted: CacheInvalidatedBusEvent[] = [];
    const sub = service.cacheInvalidated$.subscribe((event) => emitted.push(event));

    const payload: CacheInvalidatedBusEvent = {
      storeId: 'store-123',
      module: 'ANALYTICS',
    };

    service.dispatchCacheInvalidated(payload);

    expect(emitted.length).toBe(1);
    expect(emitted[0]).toEqual(payload);
    sub.unsubscribe();
  });

  it('debe permitir invalidar todos los módulos de forma broadcast', () => {
    const emitted: CacheInvalidatedBusEvent[] = [];
    const sub = service.cacheInvalidated$.subscribe((event) => emitted.push(event));

    service.invalidateAll('store-123');

    expect(emitted.length).toBe(1);
    expect(emitted[0]).toEqual({
      storeId: 'store-123',
      module: 'ALL',
    });
    sub.unsubscribe();
  });

  it('debe emitir eventos transversales para productos, cupones, perfil, admin y limpieza de sesión', () => {
    const productEvents: string[] = [];
    const promoEvents: string[] = [];
    const profileEvents: string[] = [];
    const adminEvents: string[] = [];
    let sessionClearedCount = 0;

    const s1 = service.productCatalogMutated$.subscribe((e) => productEvents.push(`${e.productId}:${e.action}`));
    const s2 = service.promoCodesMutated$.subscribe((e) => promoEvents.push(`${e.scope}:${e.action}`));
    const s3 = service.userProfileMutated$.subscribe((e) => profileEvents.push(e.fullName ?? ''));
    const s4 = service.adminEntityMutated$.subscribe((e) => adminEvents.push(`${e.entity}:${e.action}`));
    const s5 = service.sessionCleared$.subscribe(() => {
      sessionClearedCount += 1;
    });

    service.dispatchProductCatalogMutated({ storeId: 's1', productId: 'p1', action: 'UPDATED' });
    service.dispatchPromoCodesMutated({ storeId: 's1', scope: 'STORE', promoId: 'c1', action: 'DELETED' });
    service.dispatchUserProfileMutated({ userId: 'u1', fullName: 'Ana Pérez' });
    service.dispatchAdminEntityMutated({ entity: 'STORE', entityId: 's1', action: 'STATUS_CHANGED' });
    service.dispatchSessionCleared();

    expect(productEvents).toEqual(['p1:UPDATED']);
    expect(promoEvents).toEqual(['STORE:DELETED']);
    expect(profileEvents).toEqual(['Ana Pérez']);
    expect(adminEvents).toEqual(['STORE:STATUS_CHANGED']);
    expect(sessionClearedCount).toBe(1);

    s1.unsubscribe();
    s2.unsubscribe();
    s3.unsubscribe();
    s4.unsubscribe();
    s5.unsubscribe();
  });
});
