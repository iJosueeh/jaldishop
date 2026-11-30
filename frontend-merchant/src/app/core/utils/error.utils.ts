import { ApiErrorMetadata, NormalizedApiError } from '../models/api-error.models';

export interface ApiErrorResponse {
  code?: string;
  message?: string;
  errors?: Record<string, string>;
  metadata?: ApiErrorMetadata;
}

export interface ExtractedApiError {
  summary: string;
  fieldErrors: Record<string, string>;
  code?: string;
  status?: number;
  metadata?: ApiErrorMetadata;
}

/**
 * Extrae mensajes de error, código, metadatos y mapa de errores por campo desde NormalizedApiError o HttpErrorResponse.
 */
export function extractApiErrorMessage(err: any, fallback = 'Ocurrió un error inesperado al procesar la solicitud.'): ExtractedApiError {
  if (!err) {
    return { summary: fallback, fieldErrors: {} };
  }

  // NormalizedApiError emitido por errorInterceptor
  if (typeof err === 'object' && 'fieldErrors' in err && 'status' in err && 'code' in err) {
    const normalized = err as NormalizedApiError;
    return {
      summary: normalized.message || fallback,
      fieldErrors: normalized.fieldErrors || {},
      code: normalized.code,
      status: normalized.status,
      metadata: normalized.metadata,
    };
  }

  const errorObj = err.error as ApiErrorResponse | undefined;
  if (!errorObj || typeof errorObj !== 'object') {
    const rawMsg = err.message || fallback;
    return { summary: rawMsg, fieldErrors: {}, status: typeof err.status === 'number' ? err.status : undefined };
  }

  return {
    summary: errorObj.message || err.message || fallback,
    fieldErrors: errorObj.errors || {},
    code: errorObj.code,
    status: typeof err.status === 'number' ? err.status : undefined,
    metadata: errorObj.metadata,
  };
}
