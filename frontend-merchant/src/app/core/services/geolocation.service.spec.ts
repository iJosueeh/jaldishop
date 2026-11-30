import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { GeolocationService } from './geolocation.service';

describe('GeolocationService', () => {
  let service: GeolocationService;

  beforeEach(() => {
    service = new GeolocationService();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('debe inicializarse con isLocating en false y errorMessage en null', () => {
    expect(service.isLocating()).toBe(false);
    expect(service.errorMessage()).toBeNull();
    expect(service.lastAccuracy()).toBeNull();
  });

  it('debe obtener las coordenadas exitosamente cuando navigator.geolocation responde', async () => {
    const mockCoords = {
      latitude: -12.046374,
      longitude: -77.042793,
      accuracy: 15,
    };

    const mockGeolocation = {
      getCurrentPosition: vi.fn((successCallback) => {
        successCallback({
          coords: mockCoords,
        });
      }),
    };

    vi.stubGlobal('navigator', {
      geolocation: mockGeolocation,
    });

    const pos = await service.getCurrentPosition();

    expect(pos.latitude).toBe(-12.046374);
    expect(pos.longitude).toBe(-77.042793);
    expect(pos.accuracy).toBe(15);
    expect(service.lastAccuracy()).toBe(15);
    expect(service.isLocating()).toBe(false);
    expect(service.errorMessage()).toBeNull();
  });

  it('debe elegir la lectura con mejor accuracy cuando watchPosition emite varias muestras', async () => {
    vi.useFakeTimers();
    const clearWatch = vi.fn();
    const watchPosition = vi.fn((successCallback) => {
      // Primera muestra gruesa (Wi-Fi/IP: 850m)
      successCallback({
        coords: { latitude: -12.1701, longitude: -76.9351, accuracy: 850 },
      });
      // Segunda muestra más precisa (120m) antes de vencer la ventana
      setTimeout(() => {
        successCallback({
          coords: { latitude: -12.1642, longitude: -76.9431, accuracy: 120 },
        });
      }, 500);
      return 7;
    });

    vi.stubGlobal('navigator', {
      geolocation: { watchPosition, clearWatch },
    });

    const promise = service.getCurrentPosition();
    await vi.advanceTimersByTimeAsync(3600);
    const pos = await promise;

    expect(pos.latitude).toBe(-12.1642);
    expect(pos.longitude).toBe(-76.9431);
    expect(pos.accuracy).toBe(120);
    expect(clearWatch).toHaveBeenCalledWith(7);
  });

  it('debe resolver inmediatamente cuando watchPosition logra precisión <= 35 m', async () => {
    const clearWatch = vi.fn();
    const watchPosition = vi.fn((successCallback) => {
      successCallback({
        coords: { latitude: -12.16421, longitude: -76.94312, accuracy: 18 },
      });
      return 42;
    });

    vi.stubGlobal('navigator', {
      geolocation: { watchPosition, clearWatch },
    });

    const pos = await service.getCurrentPosition();

    expect(pos.accuracy).toBe(18);
    expect(clearWatch).toHaveBeenCalledWith(42);
    expect(service.isLocating()).toBe(false);
  });

  it('debe manejar error cuando el usuario deniega los permisos de geolocalización', async () => {
    const mockGeolocation = {
      getCurrentPosition: vi.fn((_, errorCallback) => {
        errorCallback({
          code: 1,
          PERMISSION_DENIED: 1,
        });
      }),
    };

    vi.stubGlobal('navigator', {
      geolocation: mockGeolocation,
    });

    await expect(service.getCurrentPosition()).rejects.toThrow('Permiso de ubicación denegado por el navegador.');
    expect(service.isLocating()).toBe(false);
    expect(service.errorMessage()).toBe('Permiso de ubicación denegado por el navegador.');
  });

  it('debe manejar error cuando ocurre un timeout al solicitar la ubicación', async () => {
    const mockGeolocation = {
      getCurrentPosition: vi.fn((_, errorCallback) => {
        errorCallback({
          code: 3,
          TIMEOUT: 3,
        });
      }),
    };

    vi.stubGlobal('navigator', {
      geolocation: mockGeolocation,
    });

    await expect(service.getCurrentPosition()).rejects.toThrow('El tiempo de espera para obtener la ubicación se ha agotado.');
    expect(service.isLocating()).toBe(false);
    expect(service.errorMessage()).toBe('El tiempo de espera para obtener la ubicación se ha agotado.');
  });
});
