import { Service, signal } from '@angular/core';

export interface GeoCoordinates {
  latitude: number;
  longitude: number;
  accuracy?: number;
}

const HIGH_ACCURACY_TARGET_METERS = 35;
const REFINE_WINDOW_MS = 3500;
const INITIAL_TIMEOUT_MS = 10000;

@Service()
export class GeolocationService {
  readonly isLocating = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly lastAccuracy = signal<number | null>(null);

  private activeWatchId: number | null = null;
  private activeRefineTimer: ReturnType<typeof setTimeout> | null = null;
  private activeHardTimer: ReturnType<typeof setTimeout> | null = null;
  private activeReject: ((err: Error) => void) | null = null;
  private requestSeq = 0;

  cancel(): void {
    this.requestSeq++;
    this.cleanupTimersAndWatch();
    if (this.activeReject) {
      const reject = this.activeReject;
      this.activeReject = null;
      this.isLocating.set(false);
      reject(new Error('Ubicación GPS cancelada.'));
    } else {
      this.isLocating.set(false);
    }
  }

  async getCurrentPosition(): Promise<GeoCoordinates> {
    this.cancelSilently();
    const seq = ++this.requestSeq;

    this.isLocating.set(true);
    this.errorMessage.set(null);
    this.lastAccuracy.set(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const msg = 'La geolocalización no es compatible con este navegador.';
      this.errorMessage.set(msg);
      this.isLocating.set(false);
      throw new Error(msg);
    }

    const geo = navigator.geolocation;

    // Fallback directo si watchPosition no está disponible (p.ej. mocks simples)
    if (typeof geo.watchPosition !== 'function') {
      return new Promise((resolve, reject) => {
        this.activeReject = reject;
        geo.getCurrentPosition(
          (position) => {
            if (seq !== this.requestSeq) return;
            this.activeReject = null;
            this.isLocating.set(false);
            const normalized = this.toCoordinates(position);
            this.lastAccuracy.set(normalized.accuracy ?? null);
            resolve(normalized);
          },
          (error) => {
            if (seq !== this.requestSeq) return;
            this.activeReject = null;
            this.isLocating.set(false);
            const msg = this.mapGeoError(error);
            this.errorMessage.set(msg);
            reject(new Error(msg));
          },
          { enableHighAccuracy: true, timeout: INITIAL_TIMEOUT_MS, maximumAge: 0 },
        );
      });
    }

    return new Promise((resolve, reject) => {
      this.activeReject = reject;
      let bestSample: GeoCoordinates | null = null;
      let settled = false;

      const finishWithBest = () => {
        if (settled || seq !== this.requestSeq || !bestSample) return;
        settled = true;
        this.cleanupTimersAndWatch();
        this.activeReject = null;
        this.isLocating.set(false);
        this.lastAccuracy.set(bestSample.accuracy ?? null);
        resolve(bestSample);
      };

      const failWith = (msg: string) => {
        if (settled || seq !== this.requestSeq) return;
        settled = true;
        this.cleanupTimersAndWatch();
        this.activeReject = null;
        this.isLocating.set(false);
        this.errorMessage.set(msg);
        reject(new Error(msg));
      };

      this.activeHardTimer = setTimeout(() => {
        if (bestSample) {
          finishWithBest();
        } else {
          failWith('El tiempo de espera para obtener la ubicación se ha agotado.');
        }
      }, INITIAL_TIMEOUT_MS);

      const watchId = geo.watchPosition(
        (position) => {
          if (settled || seq !== this.requestSeq) return;
          const candidate = this.toCoordinates(position);
          const candidateAcc = candidate.accuracy ?? Number.POSITIVE_INFINITY;
          const bestAcc = bestSample?.accuracy ?? Number.POSITIVE_INFINITY;

          if (!bestSample || candidateAcc < bestAcc) {
            bestSample = candidate;
          }

          if (candidateAcc <= HIGH_ACCURACY_TARGET_METERS) {
            finishWithBest();
            return;
          }

          if (!this.activeRefineTimer) {
            this.activeRefineTimer = setTimeout(() => {
              finishWithBest();
            }, REFINE_WINDOW_MS);
          }
        },
        (error) => {
          if (settled || seq !== this.requestSeq) return;
          if (bestSample) {
            finishWithBest();
          } else {
            failWith(this.mapGeoError(error));
          }
        },
        { enableHighAccuracy: true, timeout: INITIAL_TIMEOUT_MS, maximumAge: 0 },
      );
      if (settled) {
        if (typeof geo.clearWatch === 'function') {
          geo.clearWatch(watchId);
        }
      } else {
        this.activeWatchId = watchId;
      }
    });
  }

  private cancelSilently(): void {
    this.requestSeq++;
    this.cleanupTimersAndWatch();
    this.activeReject = null;
  }

  private cleanupTimersAndWatch(): void {
    if (this.activeRefineTimer) {
      clearTimeout(this.activeRefineTimer);
      this.activeRefineTimer = null;
    }
    if (this.activeHardTimer) {
      clearTimeout(this.activeHardTimer);
      this.activeHardTimer = null;
    }
    if (
      this.activeWatchId !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation &&
      typeof navigator.geolocation.clearWatch === 'function'
    ) {
      navigator.geolocation.clearWatch(this.activeWatchId);
    }
    this.activeWatchId = null;
  }

  private toCoordinates(position: GeolocationPosition): GeoCoordinates {
    const rawAcc = position.coords.accuracy;
    const validAccuracy =
      typeof rawAcc === 'number' && Number.isFinite(rawAcc) && rawAcc > 0
        ? Math.round(rawAcc)
        : undefined;
    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: validAccuracy,
    };
  }

  private mapGeoError(error: GeolocationPositionError): string {
    if (error.code === error.PERMISSION_DENIED) {
      return 'Permiso de ubicación denegado por el navegador.';
    }
    if (error.code === error.POSITION_UNAVAILABLE) {
      return 'Información de ubicación no disponible en tu dispositivo.';
    }
    if (error.code === error.TIMEOUT) {
      return 'El tiempo de espera para obtener la ubicación se ha agotado.';
    }
    return 'No se pudo obtener la ubicación actual.';
  }
}
