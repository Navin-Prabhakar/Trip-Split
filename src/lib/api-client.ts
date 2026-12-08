'use client';

import { authHeadersForTrip } from '@/lib/client-session';

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  tripId?: string;
  cache?: RequestCache;
  fallbackError?: string;
}

export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: string; data?: T };

/**
 * Typed client-side fetch helper that attaches per-trip session headers,
 * parses JSON safely, and returns normalized success/error results.
 */
export async function apiRequest<T extends { error?: string }>(
  url: string,
  options: ApiRequestOptions = {}
): Promise<ApiResult<T>> {
  const {
    method = 'GET',
    body,
    tripId,
    cache,
    fallbackError = 'Request failed. Please try again.',
  } = options;

  const headers: Record<string, string> = {};
  if (tripId) {
    Object.assign(headers, authHeadersForTrip(tripId));
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const response = await fetch(url, {
      method,
      headers,
      cache,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    let parsed: T | undefined;
    try {
      parsed = (await response.json()) as T;
    } catch {
      parsed = undefined;
    }

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: parsed?.error || fallbackError,
        data: parsed,
      };
    }

    return {
      ok: true,
      status: response.status,
      data: (parsed ?? {}) as T,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Network error. Please check your connection and try again.',
    };
  }
}
