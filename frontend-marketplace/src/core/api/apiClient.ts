import { env } from '../config/env';
import { ApiErrorResponse } from '../types/api.types';

export class ApiException extends Error {
  constructor(
    public readonly status: number,
    public readonly statusText: string,
    public readonly errorData?: ApiErrorResponse,
    message?: string
  ) {
    super(message || errorData?.message || `HTTP ${status}: ${statusText}`);
    this.name = 'ApiException';
  }
}

export function getMaintenanceNotice(error: unknown): string | null {
  if (
    error instanceof ApiException &&
    error.status === 503 &&
    error.errorData?.code === 'MAINTENANCE_MODE_ACTIVE'
  ) {
    return error.errorData.message || 'La plataforma se encuentra en mantenimiento programado. Volveremos pronto.';
  }
  return null;
}

interface FetchOptions extends RequestInit {
  baseUrl?: string;
  params?: Record<string, string | number | boolean | undefined>;
  timeoutMs?: number;
  revalidate?: number | false;
  tags?: string[];
}

/**
 * Robust, typed HTTP client wrapper with unified error handling
 */
export async function apiClient<T>(
  endpoint: string,
  options: FetchOptions = {}
): Promise<T> {
  const { params, timeoutMs = 10000, headers, baseUrl = env.apiUrl, revalidate, tags, ...customConfig } = options;

  let url = endpoint.startsWith('http') ? endpoint : `${baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += (url.includes('?') ? '&' : '?') + queryString;
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const defaultHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  const fetchConfig: RequestInit & { next?: { revalidate?: number | false; tags?: string[] } } = {
    ...customConfig,
    headers: {
      ...defaultHeaders,
      ...headers,
    },
    signal: controller.signal,
  };

  if (revalidate !== undefined || (tags && tags.length > 0)) {
    fetchConfig.next = {
      ...(revalidate !== undefined ? { revalidate } : {}),
      ...(tags && tags.length > 0 ? { tags } : {}),
    };
  }

  try {
    const response = await fetch(url, fetchConfig);

    if (!response.ok) {
      let errorData: ApiErrorResponse | undefined;
      try {
        errorData = await response.json();
      } catch {
        // Fallback when response is not JSON
      }
      throw new ApiException(response.status, response.statusText, errorData);
    }

    if (response.status === 204) {
      return {} as T;
    }

    return (await response.json()) as T;
  } catch (error: unknown) {
    if (error instanceof ApiException) {
      throw error;
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiException(408, 'Request Timeout', undefined, 'La solicitud al servidor excedió el tiempo límite.');
    }
    throw new ApiException(
      500,
      'Network Error',
      undefined,
      error instanceof Error ? error.message : 'Error inesperado de conexión con el servidor.'
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
