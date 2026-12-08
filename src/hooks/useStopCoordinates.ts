'use client';

import { useEffect, useState } from 'react';
import type { Stop } from '@/types/trip';
import { lookupCitySuggestion } from '@/lib/suggestions';

export interface LatLng {
  lat: number;
  lng: number;
}

const GEO_CACHE_KEY = 'tripsplit:geocache:v1';

function readGeoCache(): Record<string, LatLng> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(GEO_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, LatLng>) : {};
  } catch {
    return {};
  }
}

function writeGeoCache(cache: Record<string, LatLng>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GEO_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Resolves geographic coordinates for trip stops using stored lat/lng,
 * built-in city metadata, localStorage cache, and a rate-limited Nominatim fallback.
 */
export function useStopCoordinates(stops: Stop[]): Record<string, LatLng> {
  const [geoCoords, setGeoCoords] = useState<Record<string, LatLng>>({});

  useEffect(() => {
    let active = true;
    const cache = readGeoCache();
    const missing: Stop[] = [];
    const initial: Record<string, LatLng> = {};

    for (const stop of stops) {
      if (typeof stop.latitude === 'number' && typeof stop.longitude === 'number') {
        initial[stop.id] = { lat: stop.latitude, lng: stop.longitude };
        continue;
      }
      const known = lookupCitySuggestion(stop.name);
      if (known) {
        initial[stop.id] = { lat: known.lat, lng: known.lng };
        continue;
      }
      const cacheKey = stop.name.trim().toLowerCase();
      if (cache[cacheKey]) {
        initial[stop.id] = cache[cacheKey];
        continue;
      }
      missing.push(stop);
    }

    async function fetchMissing() {
      const resolved = { ...initial };
      if (active) setGeoCoords(resolved);

      for (const stop of missing.slice(0, 6)) {
        if (!active) break;
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 3500);
          const res = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(stop.name)}`,
            {
              signal: controller.signal,
              headers: { Accept: 'application/json' },
            }
          );
          clearTimeout(timer);
          if (!res.ok) continue;

          const items = (await res.json()) as Array<{ lat: string; lon: string }>;
          if (!items[0]) continue;

          const point = {
            lat: Number(items[0].lat),
            lng: Number(items[0].lon),
          };
          if (Number.isFinite(point.lat) && Number.isFinite(point.lng)) {
            resolved[stop.id] = point;
            cache[stop.name.trim().toLowerCase()] = point;
            writeGeoCache(cache);
            if (active) setGeoCoords({ ...resolved });
          }
        } catch {
          // Graceful degradation when Nominatim fails or times out
        }
      }
    }

    void fetchMissing();
    return () => {
      active = false;
    };
  }, [stops]);

  return geoCoords;
}
