'use client';

import {
  ArrowDown,
  ArrowUp,
  Clock,
  Pencil,
  Plus,
  Sparkles,
  StickyNote,
  Trash2,
  Utensils,
} from 'lucide-react';
import type { Stop, TravelMode } from '@/types/trip';
import { TRAVEL_MODES } from '@/lib/constants';
import { formatDateTimeShort, formatDuration } from '@/lib/date-utils';
import {
  estimateLegTravel,
  getGenericStopTips,
  lookupCitySuggestion,
} from '@/lib/suggestions';

interface StopCardProps {
  stop: Stop;
  prevStop: Stop | null;
  index: number;
  totalStops: number;
  canEdit: boolean;
  isBusy: boolean;
  isReordering: boolean;
  onModeChange: (stop: Stop, mode: TravelMode) => void;
  onInsertBefore: (index: number) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onEdit: (stop: Stop) => void;
  onDelete: (stop: Stop) => void;
}

export function StopCard({
  stop,
  prevStop,
  index,
  totalStops,
  canEdit,
  isBusy,
  isReordering,
  onModeChange,
  onInsertBefore,
  onMove,
  onEdit,
  onDelete,
}: StopCardProps) {
  const isOrigin = index === 0;
  const isDestination = index === totalStops - 1;
  const currentMode = stop.travel_mode_from_prev ?? 'car';
  const durLabel = formatDuration(stop.duration_minutes);
  const arrLabel = stop.arrival_at ? formatDateTimeShort(stop.arrival_at) : '';
  const depLabel = stop.departure_at ? formatDateTimeShort(stop.departure_at) : '';

  const legEstimate = prevStop
    ? estimateLegTravel(
        lookupCitySuggestion(prevStop.name),
        lookupCitySuggestion(stop.name),
        currentMode
      )
    : null;

  const tips = getGenericStopTips(stop.name);

  return (
    <div>
      {index > 0 && prevStop && (
        <div className="relative my-2 ml-4 border-l-2 border-dashed border-indigo-200 py-2 pl-5 sm:ml-6 sm:pl-6">
          <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/90 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold text-slate-700">
                  {prevStop.name} → {stop.name}
                </p>
                {legEstimate && (
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                    ~{legEstimate.distanceKm} km · {legEstimate.durationLabel}
                  </span>
                )}
              </div>
              <div
                role="group"
                aria-label={`Travel mode from ${prevStop.name} to ${stop.name}`}
                className="flex flex-wrap gap-1.5"
              >
                {TRAVEL_MODES.map((m) => {
                  const Icon = m.icon;
                  const selected = currentMode === m.value;
                  return (
                    <button
                      key={m.value}
                      type="button"
                      aria-pressed={selected}
                      disabled={!canEdit || isBusy}
                      onClick={() => onModeChange(stop, m.value)}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                        selected
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-60'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {canEdit && (
              <button
                type="button"
                onClick={() => onInsertBefore(index)}
                className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1 self-start rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 sm:self-center"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Insert Stop Here
              </button>
            )}
          </div>
        </div>
      )}

      <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div
              aria-hidden="true"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                isOrigin
                  ? 'bg-emerald-100 text-emerald-800'
                  : isDestination
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700'
              }`}
            >
              {index + 1}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  {stop.name}
                </h3>
                {isOrigin && (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    Origin
                  </span>
                )}
                {isDestination && (
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                    Destination
                  </span>
                )}
                {!isOrigin && !isDestination && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    Stop
                  </span>
                )}
                {durLabel && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {durLabel}
                  </span>
                )}
              </div>

              {(arrLabel || depLabel) && (
                <p className="mt-1.5 text-xs text-slate-600">
                  {arrLabel && <span>Arrival: {arrLabel}</span>}
                  {arrLabel && depLabel && <span> · </span>}
                  {depLabel && <span>Departure: {depLabel}</span>}
                </p>
              )}

              {stop.notes && (
                <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  <StickyNote
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500"
                    aria-hidden="true"
                  />
                  <span>{stop.notes}</span>
                </p>
              )}

              <details className="mt-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-1.5 text-xs">
                <summary className="cursor-pointer select-none font-medium text-indigo-700">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Explore places &amp; local food in {stop.name}
                  </span>
                </summary>
                <div className="mt-2 grid gap-2 pb-1 sm:grid-cols-2">
                  <div>
                    <p className="font-semibold text-slate-700">
                      Places to visit
                    </p>
                    <p className="text-slate-600">{tips.places.join(' · ')}</p>
                  </div>
                  <div>
                    <p className="flex items-center gap-1 font-semibold text-slate-700">
                      <Utensils
                        className="h-3 w-3 text-amber-600"
                        aria-hidden="true"
                      />
                      Local food
                    </p>
                    <p className="text-slate-600">{tips.localFood.join(' · ')}</p>
                  </div>
                </div>
              </details>
            </div>
          </div>

          {canEdit && (
            <div className="flex shrink-0 items-center gap-1.5 pl-12 sm:pl-0">
              <button
                type="button"
                aria-label={`Move ${stop.name} earlier`}
                disabled={index === 0 || isReordering}
                onClick={() => onMove(index, -1)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:opacity-35"
              >
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Move ${stop.name} later`}
                disabled={index === totalStops - 1 || isReordering}
                onClick={() => onMove(index, 1)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:opacity-35"
              >
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Edit ${stop.name}`}
                onClick={() => onEdit(stop)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
              {totalStops > 2 && (
                <button
                  type="button"
                  aria-label={`Delete ${stop.name}`}
                  disabled={isBusy}
                  onClick={() => onDelete(stop)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-200 text-rose-600 transition hover:bg-rose-50 disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
