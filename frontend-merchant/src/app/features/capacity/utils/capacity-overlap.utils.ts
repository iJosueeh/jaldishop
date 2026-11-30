import { CapacityConfiguration, CapacityException } from '../../../core/models/capacity.models';

/**
 * Convierte una hora "HH:mm" o "HH:mm:ss" a minutos desde medianoche.
 */
export function toMinutes(time: string | null | undefined): number | null {
  if (!time) {
    return null;
  }
  const parts = time.split(':');
  if (parts.length < 2) {
    return null;
  }
  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) {
    return null;
  }
  return hours * 60 + minutes;
}

/**
 * Evalúa si dos intervalos semiabiertos [start, end) se solapan.
 * Los valores nulos representan día completo [0, 1440).
 */
export function intervalsOverlap(
  startA: string | null | undefined,
  endA: string | null | undefined,
  startB: string | null | undefined,
  endB: string | null | undefined,
): boolean {
  const aStart = toMinutes(startA);
  const aEnd = toMinutes(endA);
  const bStart = toMinutes(startB);
  const bEnd = toMinutes(endB);

  const effAStart = aStart !== null && aEnd !== null ? aStart : 0;
  const effAEnd = aStart !== null && aEnd !== null ? aEnd : 1440;
  const effBStart = bStart !== null && bEnd !== null ? bStart : 0;
  const effBEnd = bStart !== null && bEnd !== null ? bEnd : 1440;

  return effAStart < effBEnd && effAEnd > effBStart;
}

export function formatTimeRange(
  startTime: string | null | undefined,
  endTime: string | null | undefined,
): string {
  if (!startTime || !endTime) {
    return 'Todo el día';
  }
  return `${startTime.substring(0, 5)} - ${endTime.substring(0, 5)}`;
}

export function findOverlappingSlot(
  candidate: { dayOfWeek: number; startTime: string | null; endTime: string | null },
  slots: CapacityConfiguration[],
  excludeId?: string,
): CapacityConfiguration | null {
  if (
    candidate.startTime &&
    candidate.endTime &&
    candidate.startTime >= candidate.endTime
  ) {
    return null;
  }

  return (
    slots.find(
      (slot) =>
        slot.status === 'ACTIVE' &&
        slot.id !== excludeId &&
        slot.dayOfWeek === candidate.dayOfWeek &&
        intervalsOverlap(candidate.startTime, candidate.endTime, slot.startTime, slot.endTime),
    ) ?? null
  );
}

export function findOverlappingException(
  candidate: { serviceDate: string; startTime: string | null; endTime: string | null },
  exceptions: CapacityException[],
  excludeId?: string,
): CapacityException | null {
  if (!candidate.serviceDate) {
    return null;
  }
  if (
    candidate.startTime &&
    candidate.endTime &&
    candidate.startTime >= candidate.endTime
  ) {
    return null;
  }

  return (
    exceptions.find(
      (exc) =>
        exc.status === 'ACTIVE' &&
        exc.id !== excludeId &&
        exc.serviceDate === candidate.serviceDate &&
        intervalsOverlap(candidate.startTime, candidate.endTime, exc.startTime, exc.endTime),
    ) ?? null
  );
}
