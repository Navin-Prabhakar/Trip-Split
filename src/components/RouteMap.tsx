'use client';

import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Map as MapIcon, Navigation } from 'lucide-react';
import type { Stop } from '@/types/trip';
import { MODE_COLOR_MAP } from '@/lib/constants';
import { formatDateTimeShort } from '@/lib/date-utils';
import { estimateLegTravel, lookupCitySuggestion } from '@/lib/suggestions';

interface RouteMapProps {
  stops: Stop[];
}

interface CoordPoint {
  stop: Stop;
  lat: number;
  lng: number;
}

const GEO_CACHE_KEY = 'tripsplit:geocache:v1';

function readGeoCache(): Record<string, { lat: number; lng: number }> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(GEO_CACHE_KEY);
    return raw
      ? (JSON.parse(raw) as Record<string, { lat: number; lng: number }>)
      : {};
  } catch {
    return {};
  }
}

function writeGeoCache(cache: Record<string, { lat: number; lng: number }>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GEO_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

export function RouteMap({ stops }: RouteMapProps) {
  const [geoCoords, setGeoCoords] = useState<
    Record<string, { lat: number; lng: number }>
  >({});
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const cache = readGeoCache();
    const missing: Stop[] = [];

    const initial: Record<string, { lat: number; lng: number }> = {};
    for (const s of stops) {
      if (typeof s.latitude === 'number' && typeof s.longitude === 'number') {
        initial[s.id] = { lat: s.latitude, lng: s.longitude };
        continue;
      }
      const known = lookupCitySuggestion(s.name);
      if (known) {
        initial[s.id] = { lat: known.lat, lng: known.lng };
        continue;
      }
      const cacheKey = s.name.trim().toLowerCase();
      if (cache[cacheKey]) {
        initial[s.id] = cache[cacheKey];
        continue;
      }
      missing.push(s);
    }

    async function fetchMissing() {
      const resolved = { ...initial };
      if (active) setGeoCoords(resolved);

      for (const s of missing.slice(0, 6)) {
        if (!active) break;
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 3500);
          const res = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(s.name)}`,
            {
              signal: controller.signal,
              headers: { Accept: 'application/json' },
            }
          );
          clearTimeout(timer);
          if (!res.ok) continue;
          const items = (await res.json()) as Array<{ lat: string; lon: string }>;
          if (items[0]) {
            const point = {
              lat: Number(items[0].lat),
              lng: Number(items[0].lon),
            };
            if (Number.isFinite(point.lat) && Number.isFinite(point.lng)) {
              resolved[s.id] = point;
              cache[s.name.trim().toLowerCase()] = point;
              writeGeoCache(cache);
              if (active) setGeoCoords({ ...resolved });
            }
          }
        } catch {
          // Graceful degradation when external API fails or is rate-limited
        }
      }
    }

    void fetchMissing();
    return () => {
      active = false;
    };
  }, [stops]);

  const points: CoordPoint[] = useMemo(() => {
    const out: CoordPoint[] = [];
    for (const s of stops) {
      const c = geoCoords[s.id];
      if (c) out.push({ stop: s, lat: c.lat, lng: c.lng });
    }
    return out;
  }, [stops, geoCoords]);

  const projected = useMemo(() => {
    if (points.length === 0) return [];
    const lats = points.map((p) => p.lat);
    const lngs = points.map((p) => p.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);

    const spanLat = Math.max(0.4, maxLat - minLat);
    const spanLng = Math.max(0.4, maxLng - minLng);

    const width = 640;
    const height = 260;
    const padX = 64;
    const padY = 44;

    return points.map((p) => {
      const x =
        points.length === 1
          ? width / 2
          : padX + ((p.lng - minLng) / spanLng) * (width - padX * 2);
      const y =
        points.length === 1
          ? height / 2
          : height - padY - ((p.lat - minLat) / spanLat) * (height - padY * 2);
      return { ...p, x, y };
    });
  }, [points]);

  const googleMapsUrl = useMemo(() => {
    if (stops.length < 2) return null;
    const origin = encodeURIComponent(stops[0].name);
    const dest = encodeURIComponent(stops[stops.length - 1].name);
    const waypoints = stops
      .slice(1, -1)
      .map((s) => encodeURIComponent(s.name))
      .join('|');
    return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${dest}${waypoints ? `&waypoints=${waypoints}` : ''}`;
  }, [stops]);

  const totalEstimatedKm = useMemo(() => {
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      const est = estimateLegTravel(
        points[i - 1],
        points[i],
        points[i].stop.travel_mode_from_prev ?? 'car'
      );
      if (est) total += est.distanceKm;
    }
    return total;
  }, [points]);

  const selectedStop = useMemo(
    () => stops.find((s) => s.id === selectedStopId) ?? null,
    [stops, selectedStopId]
  );

  if (stops.length === 0) return null;

  return (
    <section
      aria-label="Interactive Route Map"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <MapIcon className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            Interactive Route Map
          </h3>
          <p className="text-xs text-slate-600">
            {points.length} of {stops.length} stops plotted
            {totalEstimatedKm > 0 &&
              ` · ~${totalEstimatedKm.toLocaleString()} km estimated`}
          </p>
        </div>

        {googleMapsUrl && (
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            <Navigation className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
            Open in Maps
            <ExternalLink className="h-3 w-3 text-slate-500" aria-hidden="true" />
          </a>
        )}
      </div>

      {projected.length >= 2 ? (
        <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-gradient-to-br from-slate-50 via-indigo-50/30 to-emerald-50/30">
          <svg
            viewBox="0 0 640 260"
            role="img"
            aria-label={`Multi-stop route map showing ${projected.map((p) => p.stop.name).join(' to ')}`}
            className="h-56 w-full sm:h-64"
          >
            <defs>
              <pattern id="routeGrid" width="32" height="32" patternUnits="userSpaceOnUse">
                <path
                  d="M 32 0 L 0 0 0 32"
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="0.75"
                />
              </pattern>
            </defs>
            <rect width="640" height="260" fill="url(#routeGrid)" />

            {projected.map((pt, i) => {
              if (i === 0) return null;
              const prev = projected[i - 1];
              const mode = pt.stop.travel_mode_from_prev ?? 'car';
              const stroke = MODE_COLOR_MAP[mode] ?? '#4f46e5';
              const est = estimateLegTravel(prev, pt, mode);
              const midX = (prev.x + pt.x) / 2;
              const midY = (prev.y + pt.y) / 2;
              return (
                <g key={`leg-${pt.stop.id}`}>
                  <line
                    x1={prev.x}
                    y1={prev.y}
                    x2={pt.x}
                    y2={pt.y}
                    stroke={stroke}
                    strokeWidth="3"
                    strokeDasharray={mode === 'flight' ? '6 5' : undefined}
                    strokeLinecap="round"
                  />
                  {est && (
                    <g transform={`translate(${midX}, ${midY})`}>
                      <rect
                        x="-30"
                        y="-10"
                        width="60"
                        height="18"
                        rx="9"
                        fill="#ffffff"
                        stroke="#cbd5e1"
                        strokeWidth="1"
                      />
                      <text
                        textAnchor="middle"
                        y="3"
                        fontSize="9"
                        fontWeight="600"
                        fill="#334155"
                      >
                        {mode} · {est.durationLabel}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {projected.map((pt, i) => {
              const isOrigin = i === 0;
              const isDest = i === projected.length - 1;
              const isSelected = selectedStopId === pt.stop.id;
              const fill = isOrigin
                ? '#059669'
                : isDest
                  ? '#4f46e5'
                  : '#0f172a';
              const togglePin = () =>
                setSelectedStopId(isSelected ? null : pt.stop.id);

              return (
                <g
                  key={pt.stop.id}
                  tabIndex={0}
                  role="button"
                  aria-pressed={isSelected}
                  aria-label={`Stop ${i + 1}: ${pt.stop.name}`}
                  onClick={togglePin}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      togglePin();
                    }
                  }}
                  className="cursor-pointer focus:outline-none"
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isSelected ? 15 : 12}
                    fill={fill}
                    stroke="#ffffff"
                    strokeWidth="2.5"
                  />
                  <text
                    x={pt.x}
                    y={pt.y + 4}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="#ffffff"
                  >
                    {i + 1}
                  </text>
                  <text
                    x={pt.x}
                    y={pt.y - 18}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="#0f172a"
                  >
                    {pt.stop.name}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      ) : (
        <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-600">
          Add recognizable city names to plot legs automatically, or click Open in Maps above.
        </div>
      )}

      {selectedStop && (
        <div
          role="status"
          aria-live="polite"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs text-indigo-950"
        >
          <span>
            <strong>{selectedStop.name}</strong>
            {selectedStop.arrival_at &&
              ` · Arrival ${formatDateTimeShort(selectedStop.arrival_at)}`}
            {selectedStop.notes && ` · ${selectedStop.notes}`}
          </span>
          <button
            type="button"
            onClick={() => setSelectedStopId(null)}
            className="font-semibold text-indigo-700 underline"
          >
            Dismiss
          </button>
        </div>
      )}
    </section>
  );
}
