import { HttpErrorResponse } from '@angular/common/http';
import { extractApiErrorMessage } from './error.utils';
import { NormalizedApiError } from '../models/api-error.models';

describe('extractApiErrorMessage', () => {
  it('debe extraer summary, fieldErrors, code y metadata desde NormalizedApiError', () => {
    const normalized: NormalizedApiError = {
      status: 409,
      code: 'USER_HAS_OPERATIONAL_HISTORY',
      message: 'Este usuario tiene historial operativo.',
      fieldErrors: { email: 'Ya registrado' },
      metadata: { suggestedAction: 'SUSPEND', currentStatus: 'ACTIVE' },
      timestamp: new Date(),
    };

    const result = extractApiErrorMessage(normalized);

    expect(result.summary).toBe('Este usuario tiene historial operativo.');
    expect(result.fieldErrors).toEqual({ email: 'Ya registrado' });
    expect(result.code).toBe('USER_HAS_OPERATIONAL_HISTORY');
    expect(result.status).toBe(409);
    expect(result.metadata?.suggestedAction).toBe('SUSPEND');
  });

  it('debe extraer summary y fieldErrors desde HttpErrorResponse crudo', () => {
    const httpErr = new HttpErrorResponse({
      status: 400,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Revisa los campos.',
        errors: { price: 'Debe ser mayor a 0' },
      },
    });

    const result = extractApiErrorMessage(httpErr);

    expect(result.summary).toBe('Revisa los campos.');
    expect(result.fieldErrors).toEqual({ price: 'Debe ser mayor a 0' });
    expect(result.code).toBe('VALIDATION_ERROR');
    expect(result.status).toBe(400);
  });

  it('debe usar fallback cuando el error es nulo o sin mensaje', () => {
    expect(extractApiErrorMessage(null, 'Fallback custom').summary).toBe('Fallback custom');
  });
});
