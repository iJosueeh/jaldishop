'use client';

import { useState, useCallback } from 'react';

export interface GeoPosition {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
}

export function useGeolocation() {
  const [isLocating, setIsLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getCurrentPosition = useCallback((): Promise<GeoPosition> => {
    setIsLocating(true);
    setError(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const msg = 'La geolocalización no es compatible con este navegador.';
      setError(msg);
      setIsLocating(false);
      return Promise.reject(new Error(msg));
    }

    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setIsLocating(false);
          resolve({
            latitude: Number(position.coords.latitude.toFixed(6)),
            longitude: Number(position.coords.longitude.toFixed(6)),
            accuracyMeters: Number.isFinite(position.coords.accuracy)
              ? Math.round(position.coords.accuracy)
              : null,
          });
        },
        (geoErr) => {
          setIsLocating(false);
          let msg = 'No pudimos obtener tu ubicación actual.';
          if (geoErr.code === geoErr.PERMISSION_DENIED) {
            msg = 'Permiso de ubicación denegado. Habilítalo en tu navegador o mueve el pin en el mapa.';
          } else if (geoErr.code === geoErr.POSITION_UNAVAILABLE) {
            msg = 'Ubicación no disponible en tu dispositivo. Puedes buscar tu calle o mover el pin.';
          } else if (geoErr.code === geoErr.TIMEOUT) {
            msg = 'Tiempo de espera agotado al obtener tu ubicación. Intenta de nuevo o mueve el pin.';
          }
          setError(msg);
          reject(new Error(msg));
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return { isLocating, error, getCurrentPosition, clearError };
}
