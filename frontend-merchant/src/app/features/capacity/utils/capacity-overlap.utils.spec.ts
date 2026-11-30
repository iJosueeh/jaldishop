import { describe, expect, it } from 'vitest';
import {
  findOverlappingException,
  findOverlappingSlot,
  formatTimeRange,
  intervalsOverlap,
} from './capacity-overlap.utils';
import { CapacityConfiguration, CapacityException } from '../../../core/models/capacity.models';

describe('capacity-overlap.utils', () => {
  it('permite intervalos contiguos [09:00, 12:00) y [12:00, 15:00)', () => {
    expect(intervalsOverlap('09:00', '12:00', '12:00', '15:00')).toBe(false);
    expect(intervalsOverlap('12:00', '15:00', '09:00', '12:00')).toBe(false);
  });

  it('detecta solapamiento parcial, contenido e idéntico', () => {
    expect(intervalsOverlap('09:00', '12:00', '11:00', '13:00')).toBe(true);
    expect(intervalsOverlap('09:00', '14:00', '10:00', '12:00')).toBe(true);
    expect(intervalsOverlap('09:00', '12:00', '09:00', '12:00')).toBe(true);
  });

  it('detecta solapamiento con día completo (null/null)', () => {
    expect(intervalsOverlap(null, null, '09:00', '12:00')).toBe(true);
    expect(intervalsOverlap('09:00', '12:00', null, null)).toBe(true);
  });

  it('findOverlappingSlot ignora franjas INACTIVE y excluye el propio ID', () => {
    const slots: CapacityConfiguration[] = [
      {
        id: 'slot-inactive',
        storeId: 'store-1',
        dayOfWeek: 1,
        startTime: '09:00:00',
        endTime: '12:00:00',
        maxCapacity: 10,
        status: 'INACTIVE',
      } as CapacityConfiguration,
      {
        id: 'slot-active',
        storeId: 'store-1',
        dayOfWeek: 1,
        startTime: '12:00:00',
        endTime: '15:00:00',
        maxCapacity: 10,
        status: 'ACTIVE',
      } as CapacityConfiguration,
    ];

    expect(findOverlappingSlot({ dayOfWeek: 1, startTime: '09:00', endTime: '12:00' }, slots)).toBeNull();
    expect(
      findOverlappingSlot({ dayOfWeek: 1, startTime: '11:00', endTime: '13:00' }, slots)?.id,
    ).toBe('slot-active');
    expect(
      findOverlappingSlot({ dayOfWeek: 1, startTime: '12:00', endTime: '15:00' }, slots, 'slot-active'),
    ).toBeNull();
  });

  it('findOverlappingException detecta cruce con cierre todo el día en la misma fecha', () => {
    const exceptions: CapacityException[] = [
      {
        id: 'exc-1',
        storeId: 'store-1',
        serviceDate: '2026-12-25',
        startTime: null,
        endTime: null,
        exceptionCapacity: 0,
        reason: 'Navidad',
        status: 'ACTIVE',
      } as CapacityException,
    ];

    expect(
      findOverlappingException(
        { serviceDate: '2026-12-25', startTime: '10:00', endTime: '12:00' },
        exceptions,
      )?.id,
    ).toBe('exc-1');
    expect(
      findOverlappingException(
        { serviceDate: '2026-12-26', startTime: '10:00', endTime: '12:00' },
        exceptions,
      ),
    ).toBeNull();
    expect(formatTimeRange('09:00:00', '12:00:00')).toBe('09:00 - 12:00');
    expect(formatTimeRange(null, null)).toBe('Todo el día');
  });
});
