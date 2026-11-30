import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { ErrorHandlerService } from '../services/error-handler.service';
import { ToastService } from '../services/toast.service';
import { TokenService } from '../services/token-service';
import { InvalidationBusService } from '../services/invalidation-bus.service';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const errorHandler = inject(ErrorHandlerService);
  const toastService = inject(ToastService);
  const tokenService = inject(TokenService);
  const invalidationBus = inject(InvalidationBusService, { optional: true });
  const router = inject(Router);

  return next(req).pipe(
    catchError((error: unknown) => {
      const normalizedError = errorHandler.normalize(error);

      if (normalizedError.status === 401 && !req.url.includes('/auth/login')) {
        tokenService.removeToken();
        invalidationBus?.dispatchSessionCleared?.();
        toastService.warning('Tu sesión ha expirado. Ingresa nuevamente.', 'Sesión expirada');
        router.navigate(['/login'], { queryParams: { expired: 'true' } });
      } else if (normalizedError.status === 403 && !req.url.includes('/auth/login')) {
        toastService.error(
          normalizedError.message || 'No tienes permisos suficientes para realizar esta acción.',
          'Acceso denegado',
        );
      } else if (normalizedError.status === 0) {
        toastService.error('No hay conexión con el servidor. Revisa tu red.', 'Sin conexión');
      } else if (normalizedError.status === 500) {
        toastService.error(
          normalizedError.message || 'Ocurrió un error inesperado en el servidor.',
          'Error interno',
        );
      }

      return throwError(() => normalizedError);
    }),
  );
};
