'use client';

import { useState } from 'react';
import type { Stop, TravelMode, Trip, TripBundle } from '@/types/trip';
import { apiRequest } from '@/lib/api-client';
import { TRAVEL_MODES } from '@/lib/constants';
import { toLocalDatetimeInput } from '@/lib/date-utils';
import { AccessibleDialog } from '@/components/AccessibleDialog';
import { StatusAlert } from '@/components/StatusAlert';

interface StopModalProps {
  trip: Trip;
  stops: Stop[];
  editingStop: Stop | null;
  insertIndex: number;
  onClose: () => void;
  onBundleUpdate: (bundle: TripBundle) => void;
  onSuccessNotice: (msg: string) => void;
}

export function StopModal({
  trip,
  stops,
  editingStop,
  insertIndex,
  onClose,
  onBundleUpdate,
  onSuccessNotice,
}: StopModalProps) {
  const [name, setName] = useState(editingStop?.name ?? '');
  const [travelMode, setTravelMode] = useState<TravelMode>(
    editingStop?.travel_mode_from_prev ?? 'car'
  );
  const [arrivalAt, setArrivalAt] = useState(
    toLocalDatetimeInput(editingStop?.arrival_at ?? null)
  );
  const [departureAt, setDepartureAt] = useState(
    toLocalDatetimeInput(editingStop?.departure_at ?? null)
  );
  const [durationMinutes, setDurationMinutes] = useState(
    editingStop?.duration_minutes !== null &&
      editingStop?.duration_minutes !== undefined
      ? String(editingStop.duration_minutes)
      : ''
  );
  const [notes, setNotes] = useState(editingStop?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showModeSelector =
    (editingStop && editingStop.order_index > 0) ||
    (!editingStop && insertIndex > 0);

  const subtitle =
    !editingStop && insertIndex > 0 && insertIndex < stops.length
      ? `Inserting between ${stops[insertIndex - 1]?.name} and ${stops[insertIndex]?.name}`
      : undefined;

  const maybeSuggestDuration = (nextArrival: string, nextDeparture: string) => {
    if (!nextArrival || !nextDeparture || durationMinutes !== '') return;
    const startMs = new Date(nextArrival).getTime();
    const endMs = new Date(nextDeparture).getTime();
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs) {
      setDurationMinutes(String(Math.round((endMs - startMs) / 60_000)));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setSaving(true);

    const parsedDuration =
      durationMinutes.trim() !== '' ? Number(durationMinutes) : null;
    const arrivalIso = arrivalAt ? new Date(arrivalAt).toISOString() : null;
    const departureIso = departureAt ? new Date(departureAt).toISOString() : null;

    const url = editingStop
      ? `/api/trips/${trip.id}/stops/${editingStop.id}`
      : `/api/trips/${trip.id}/stops`;

    const payload = editingStop
      ? {
          name: name.trim(),
          arrival_at: arrivalIso,
          departure_at: departureIso,
          duration_minutes: parsedDuration,
          notes: notes.trim() || null,
          travel_mode_from_prev: editingStop.order_index === 0 ? null : travelMode,
          expectedVersion: editingStop.version,
        }
      : {
          name: name.trim(),
          insertIndex,
          travel_mode_from_prev: insertIndex === 0 ? null : travelMode,
          arrival_at: arrivalIso,
          departure_at: departureIso,
          duration_minutes: parsedDuration,
          notes: notes.trim() || null,
        };

    const res = await apiRequest<{ bundle?: TripBundle; error?: string }>(url, {
      method: editingStop ? 'PATCH' : 'POST',
      tripId: trip.id,
      body: payload,
      fallbackError: editingStop ? 'Could not update stop.' : 'Could not add stop.',
    });
    setSaving(false);

    if (res.ok && res.data.bundle) {
      onBundleUpdate(res.data.bundle);
      onClose();
      onSuccessNotice(editingStop ? 'Stop updated' : `Added ${name.trim()} to route`);
      return;
    }
    if (!res.ok && res.data?.bundle) onBundleUpdate(res.data.bundle);
    setError(res.ok ? 'Could not save stop.' : res.error);
  };

  return (
    <AccessibleDialog
      open
      titleId="stop-modal-title"
      title={editingStop ? `Edit Stop: ${editingStop.name}` : 'Add Route Stop'}
      subtitle={subtitle}
      maxWidthClass="w-[min(94vw,32rem)]"
      onClose={onClose}
    >
      <StatusAlert message={error} className="mb-4" />

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="stop-name" className="mb-1 block text-sm font-medium text-slate-700">
            Stop Name
          </label>
          <input
            id="stop-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Ajmer"
            className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        {showModeSelector && (
          <fieldset>
            <legend className="mb-1.5 block text-sm font-medium text-slate-700">
              Travel Mode to Reach This Stop
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {TRAVEL_MODES.map((m) => {
                const Icon = m.icon;
                const active = travelMode === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTravelMode(m.value)}
                    className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {m.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="stop-arrival" className="mb-1 block text-xs font-medium text-slate-700">
              Planned Arrival
            </label>
            <input
              id="stop-arrival"
              type="datetime-local"
              value={arrivalAt}
              onChange={(e) => {
                setArrivalAt(e.target.value);
                maybeSuggestDuration(e.target.value, departureAt);
              }}
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="stop-departure" className="mb-1 block text-xs font-medium text-slate-700">
              Planned Departure
            </label>
            <input
              id="stop-departure"
              type="datetime-local"
              value={departureAt}
              onChange={(e) => {
                setDepartureAt(e.target.value);
                maybeSuggestDuration(arrivalAt, e.target.value);
              }}
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="stop-duration" className="mb-1 block text-xs font-medium text-slate-700">
            Duration of Stay (minutes, optional)
          </label>
          <input
            id="stop-duration"
            type="number"
            min={0}
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(e.target.value)}
            placeholder="e.g. 1440 for 1 day"
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="stop-notes" className="mb-1 block text-xs font-medium text-slate-700">
            Notes (hotel, meeting point, spots to visit)
          </label>
          <textarea
            id="stop-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Visit Dargah Sharif & Ana Sagar Lake on the way to Pushkar"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? 'Saving...' : editingStop ? 'Save Stop' : 'Add Stop'}
          </button>
        </div>
      </form>
    </AccessibleDialog>
  );
}
