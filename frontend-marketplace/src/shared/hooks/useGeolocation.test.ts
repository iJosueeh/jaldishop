import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useGeolocation } from './useGeolocation';

describe('useGeolocation', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('elige la lectura más precisa cuando watchPosition emite varias muestras', async () => {
    vi.useFakeTimers();
    const clearWatch = vi.fn();
    const watchPosition = vi.fn((success) => {
      success({
        coords: { latitude: -12.1701, longitude: -76.9351, accuracy: 920 },
      });
      setTimeout(() => {
        success({
          coords: { latitude: -12.16421, longitude: -76.94312, accuracy: 85 },
        });
      }, 400);
      return 9;
    });

    vi.stubGlobal('navigator', {
      geolocation: { watchPosition, clearWatch },
    });

    const { result } = renderHook(() => useGeolocation());

    let promise: Promise<unknown>;
    act(() => {
      promise = result.current.getCurrentPosition();
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3600);
    });

    const pos = await promise!;
    expect(pos).toEqual({
      latitude: -12.16421,
      longitude: -76.94312,
      accuracyMeters: 85,
    });
    expect(clearWatch).toHaveBeenCalledWith(9);
  });

  it('resuelve de inmediato cuando la precisión es <= 35 m', async () => {
    const clearWatch = vi.fn();
    const watchPosition = vi.fn((success) => {
      success({
        coords: { latitude: -12.16421, longitude: -76.94312, accuracy: 16 },
      });
      return 3;
    });

    vi.stubGlobal('navigator', {
      geolocation: { watchPosition, clearWatch },
    });

    const { result } = renderHook(() => useGeolocation());
    let pos: unknown;
    await act(async () => {
      pos = await result.current.getCurrentPosition();
    });

    expect(pos).toEqual({
      latitude: -12.16421,
      longitude: -76.94312,
      accuracyMeters: 16,
    });
    expect(clearWatch).toHaveBeenCalledWith(3);
  });
});
