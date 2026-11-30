import { describe, expect, it } from 'vitest';
import {
  ApiException,
  extractMarketplaceError,
  getMaintenanceNotice,
  throwApiExceptionFromResponse,
} from './apiClient';

describe('apiClient error utilities', () => {
  it('extracts code, message, fieldErrors and metadata from ApiException', () => {
    const err = new ApiException(409, 'Conflict', {
      code: 'CAPACITY_EXCEEDED',
      message: 'El horario seleccionado ya no tiene cupos disponibles.',
      errors: { slotId: 'Selecciona otra franja horaria.' },
      metadata: { suggestedAction: 'DEACTIVATE', currentStatus: 'ACTIVE' },
    });

    const extracted = extractMarketplaceError(err);

    expect(extracted.status).toBe(409);
    expect(extracted.code).toBe('CAPACITY_EXCEEDED');
    expect(extracted.message).toBe('El horario seleccionado ya no tiene cupos disponibles.');
    expect(extracted.fieldErrors).toEqual({ slotId: 'Selecciona otra franja horaria.' });
    expect(extracted.metadata?.suggestedAction).toBe('DEACTIVATE');
  });

  it('returns maintenance notice for 503 MAINTENANCE_MODE_ACTIVE', () => {
    const err = new ApiException(503, 'Service Unavailable', {
      code: 'MAINTENANCE_MODE_ACTIVE',
      message: 'Estamos realizando mantenimiento programado.',
    });

    expect(getMaintenanceNotice(err)).toBe('Estamos realizando mantenimiento programado.');
  });

  it('throws ApiException preserving structured payload from Response', async () => {
    const response = new Response(
      JSON.stringify({
        code: 'VALIDATION_ERROR',
        message: 'Revisa los campos.',
        errors: { streetAddress: 'Campo obligatorio' },
        metadata: { blockingReason: 'MISSING_FIELD' },
      }),
      { status: 400, statusText: 'Bad Request' }
    );

    await expect(throwApiExceptionFromResponse(response, 'Fallback')).rejects.toMatchObject({
      name: 'ApiException',
      status: 400,
      errorData: {
        code: 'VALIDATION_ERROR',
        message: 'Revisa los campos.',
        errors: { streetAddress: 'Campo obligatorio' },
        metadata: { blockingReason: 'MISSING_FIELD' },
      },
    });
  });
});
