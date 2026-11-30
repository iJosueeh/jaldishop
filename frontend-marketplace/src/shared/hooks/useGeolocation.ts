'use client';

import { useState, useCallback, useRef, useEffect } from 'react';

export interface GeoPosition {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
}

const HIGH_ACCURACY_TARGET_METERS = 35;
const REFINE_WINDOW_MS = 3500;
const INITIAL_TIMEOUT_MS = 10000;

function toValidAccuracy(rawAccuracy: number): number | null {
  return typeof rawAccuracy === 'number' && Number.isFinite(rawAccuracy) && rawAccuracy > 0
    ? Math.round(rawAccuracy)
    : null;
}

function mapGeoErrorMessage(geoErr: GeolocationPositionError): string {
  if (geoErr.code === geoErr.PERMISSION_DENIED) {
    return 'Permiso de ubicación denegado. Habilítalo en tu navegador o mueve el pin en el mapa.';
  }
  if (geoErr.code === geoErr.POSITION_UNAVAILABLE) {
    return 'Ubicación no disponible en tu dispositivo. Puedes buscar tu calle o mover el pin.';
  }
  if (geoErr.code === geoErr.TIMEOUT) {
    return 'Tiempo de espera agotado al obtener tu ubicación. Intenta de nuevo o mueve el pin.';
  }
  return 'No pudimos obtener tu ubicación actual.';
}

export function useGeolocation() {
  const [isLocating, setIsLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const refineTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seqRef = useRef(0);

  const cleanupWatch = useCallback(() => {
    if (refineTimerRef.current) {
      clearTimeout(refineTimerRef.current);
      refineTimerRef.current = null;
    }
    if (hardTimerRef.current) {
      clearTimeout(hardTimerRef.current);
      hardTimerRef.current = null;
    }
    if (
      watchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation &&
      typeof navigator.geolocation.clearWatch === 'function'
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }
    watchIdRef.current = null;
  }, []);

  const cancelLocation = useCallback(() => {
    seqRef.current += 1;
    cleanupWatch();
    setIsLocating(false);
  }, [cleanupWatch]);

  useEffect(() => {
    return () => {
      seqRef.current += 1;
      cleanupWatch();
    };
  }, [cleanupWatch]);

  const getCurrentPosition = useCallback((): Promise<GeoPosition> => {
    cleanupWatch();
    const seq = ++seqRef.current;

    setIsLocating(true);
    setError(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const msg = 'La geolocalización no es compatible con este navegador.';
      setError(msg);
      setIsLocating(false);
      return Promise.reject(new Error(msg));
    }

    const geo = navigator.geolocation;

    if (typeof geo.watchPosition !== 'function') {
      return new Promise((resolve, reject) => {
        geo.getCurrentPosition(
          (position) => {
            if (seq !== seqRef.current) return;
            setIsLocating(false);
            resolve({
              latitude: Number(position.coords.latitude.toFixed(6)),
              longitude: Number(position.coords.longitude.toFixed(6)),
              accuracyMeters: toValidAccuracy(position.coords.accuracy),
            });
          },
          (geoErr) => {
            if (seq !== seqRef.current) return;
            setIsLocating(false);
            const msg = mapGeoErrorMessage(geoErr);
            setError(msg);
            reject(new Error(msg));
          },
          { enableHighAccuracy: true, timeout: INITIAL_TIMEOUT_MS, maximumAge: 0 }
        );
      });
    }

    return new Promise((resolve, reject) => {
      let bestSample: GeoPosition | null = null;
      let settled = false;

      const finishWithBest = () => {
        if (settled || seq !== seqRef.current || !bestSample) return;
        settled = true;
        cleanupWatch();
        setIsLocating(false);
        resolve(bestSample);
      };

      const failWith = (msg: string) => {
        if (settled || seq !== seqRef.current) return;
        settled = true;
        cleanupWatch();
        setIsLocating(false);
        setError(msg);
        reject(new Error(msg));
      };

      hardTimerRef.current = setTimeout(() => {
        if (bestSample) {
          finishWithBest();
        } else {
          failWith('Tiempo de espera agotado al obtener tu ubicación. Intenta de nuevo o mueve el pin.');
        }
      }, INITIAL_TIMEOUT_MS);

      const watchId = geo.watchPosition(
        (position) => {
          if (settled || seq !== seqRef.current) return;
          const candidate: GeoPosition = {
            latitude: Number(position.coords.latitude.toFixed(6)),
            longitude: Number(position.coords.longitude.toFixed(6)),
            accuracyMeters: toValidAccuracy(position.coords.accuracy),
          };
          const candidateAcc = candidate.accuracyMeters ?? Number.POSITIVE_INFINITY;
          const bestAcc = bestSample?.accuracyMeters ?? Number.POSITIVE_INFINITY;

          if (!bestSample || candidateAcc < bestAcc) {
            bestSample = candidate;
          }

          if (candidateAcc <= HIGH_ACCURACY_TARGET_METERS) {
            finishWithBest();
            return;
          }

          if (!refineTimerRef.current) {
            refineTimerRef.current = setTimeout(() => {
              finishWithBest();
            }, REFINE_WINDOW_MS);
          }
        },
        (geoErr) => {
          if (settled || seq !== seqRef.current) return;
          if (bestSample) {
            finishWithBest();
          } else {
            failWith(mapGeoErrorMessage(geoErr));
          }
        },
        { enableHighAccuracy: true, timeout: INITIAL_TIMEOUT_MS, maximumAge: 0 }
      );
      if (settled) {
        if (typeof geo.clearWatch === 'function') {
          geo.clearWatch(watchId);
        }
      } else {
        watchIdRef.current = watchId;
      }
    });
  }, [cleanupWatch]);

  const clearError = useCallback(() => setError(null), []);

  return { isLocating, error, getCurrentPosition, cancelLocation, clearError };
}
