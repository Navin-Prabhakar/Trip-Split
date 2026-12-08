import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from './api-client';

describe('apiRequest Client Helper', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns typed parsed data on 2xx responses', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 201,
      json: async () => ({ id: 'trip-1' }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await apiRequest<{ id?: string; error?: string }>('/api/trips', {
      method: 'POST',
      body: { name: 'Goa' },
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.status).toBe(201);
      expect(res.data.id).toBe('trip-1');
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('extracts API error messages on 4xx/5xx and handles non-JSON failures gracefully', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 409,
        json: async () => ({ error: 'Version conflict' }),
      }))
    );

    const conflict = await apiRequest('/api/trips/1', { method: 'PATCH' });
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) {
      expect(conflict.status).toBe(409);
      expect(conflict.error).toBe('Version conflict');
    }

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 502,
        json: async () => {
          throw new Error('Bad Gateway HTML');
        },
      }))
    );

    const fallback = await apiRequest('/api/trips/1', {
      fallbackError: 'Custom fallback',
    });
    expect(fallback.ok).toBe(false);
    if (!fallback.ok) {
      expect(fallback.error).toBe('Custom fallback');
    }
  });

  it('handles network rejections without throwing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('ECONNREFUSED');
      })
    );

    const res = await apiRequest('/api/trips/1');
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(0);
      expect(res.error).toContain('Network error');
    }
  });
});
