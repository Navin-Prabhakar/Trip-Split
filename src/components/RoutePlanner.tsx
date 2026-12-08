'use client';

import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bike,
  Bus,
  Car,
  Clock,
  Footprints,
  MapPin,
  Pencil,
  Plane,
  Plus,
  Sparkles,
  StickyNote,
  TrainFront,
  Trash2,
  Utensils,
} from 'lucide-react';
import type { Member, Stop, TravelMode, Trip, TripBundle } from '@/types/trip';
import { authHeadersForTrip } from '@/lib/client-session';
import {
  estimateLegTravel,
  getGenericStopTips,
  lookupCitySuggestion,
} from '@/lib/suggestions';
import { RouteMap } from '@/components/RouteMap';

interface RoutePlannerProps {
  trip: Trip;
  stops: Stop[];
  currentMember: Member | null;
  onBundleUpdate: (bundle: TripBundle) => void;
  onRefresh: () => Promise<void>;
}

const TRAVEL_MODES: Array<{
  value: TravelMode;
  label: string;
  icon: typeof Car;
}> = [
  { value: 'car', label: 'Car / Cab', icon: Car },
  { value: 'bus', label: 'Bus', icon: Bus },
  { value: 'train', label: 'Train', icon: TrainFront },
  { value: 'flight', label: 'Flight', icon: Plane },
  { value: 'bike', label: 'Bike', icon: Bike },
  { value: 'walking', label: 'Walking', icon: Footprints },
];

function formatDateTimeShort(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toLocalDatetimeInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

function formatDuration(minutes: number | null): string {
  if (minutes === null || minutes === undefined || minutes <= 0) return '';
  const days = Math.floor(minutes / (60 * 24));
  const hours = Math.floor((minutes % (60 * 24)) / 60);
  const mins = minutes % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0) parts.push(`${mins}m`);
  return parts.join(' ');
}

export function RoutePlanner({
  trip,
  stops,
  currentMember,
  onBundleUpdate,
  onRefresh,
}: RoutePlannerProps) {
  const canEdit =
    trip.status === 'active' &&
    currentMember !== null &&
    currentMember.status === 'active';

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyStopId, setBusyStopId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);

  // Stop Modal State
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [editingStop, setEditingStop] = useState<Stop | null>(null);
  const [insertIndex, setInsertIndex] = useState<number>(1);
  const [name, setName] = useState('');
  const [travelMode, setTravelMode] = useState<TravelMode>('car');
  const [arrivalAt, setArrivalAt] = useState('');
  const [departureAt, setDepartureAt] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('');
  const [notes, setNotes] = useState('');
  const [savingModal, setSavingModal] = useState(false);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2500);
  };

  const openAddStopModal = (targetInsertIndex: number) => {
    setEditingStop(null);
    setInsertIndex(targetInsertIndex);
    setName('');
    setTravelMode('car');
    setArrivalAt('');
    setDepartureAt('');
    setDurationMinutes('');
    setNotes('');
    setError(null);
    dialogRef.current?.showModal();
  };

  const openEditStopModal = (stop: Stop) => {
    setEditingStop(stop);
    setInsertIndex(stop.order_index);
    setName(stop.name);
    setTravelMode(stop.travel_mode_from_prev ?? 'car');
    setArrivalAt(toLocalDatetimeInput(stop.arrival_at));
    setDepartureAt(toLocalDatetimeInput(stop.departure_at));
    setDurationMinutes(
      stop.duration_minutes !== null && stop.duration_minutes !== undefined
        ? String(stop.duration_minutes)
        : ''
    );
    setNotes(stop.notes ?? '');
    setError(null);
    dialogRef.current?.showModal();
  };

  const closeModal = () => {
    dialogRef.current?.close();
    setEditingStop(null);
  };

  const maybeSuggestDuration = (nextArrival: string, nextDeparture: string) => {
    if (!nextArrival || !nextDeparture || durationMinutes !== '') return;
    const startMs = new Date(nextArrival).getTime();
    const endMs = new Date(nextDeparture).getTime();
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs) {
      setDurationMinutes(String(Math.round((endMs - startMs) / 60_000)));
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setSavingModal(true);

    try {
      const parsedDuration =
        durationMinutes.trim() !== '' ? Number(durationMinutes) : null;

      if (editingStop) {
        const res = await fetch(
          `/api/trips/${trip.id}/stops/${editingStop.id}`,
          {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              ...authHeadersForTrip(trip.id),
            },
            body: JSON.stringify({
              name: name.trim(),
              arrival_at: arrivalAt ? new Date(arrivalAt).toISOString() : null,
              departure_at: departureAt
                ? new Date(departureAt).toISOString()
                : null,
              duration_minutes: parsedDuration,
              notes: notes.trim() || null,
              travel_mode_from_prev:
                editingStop.order_index === 0 ? null : travelMode,
              expectedVersion: editingStop.version,
            }),
          }
        );
        const json = (await res.json()) as {
          bundle?: TripBundle;
          error?: string;
        };
        if (json.bundle) onBundleUpdate(json.bundle);
        if (!res.ok) {
          setError(json.error || 'Could not update stop.');
          if (res.status === 409) closeModal();
          return;
        }
        closeModal();
        showNotice('Stop updated');
      } else {
        const res = await fetch(`/api/trips/${trip.id}/stops`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...authHeadersForTrip(trip.id),
          },
          body: JSON.stringify({
            name: name.trim(),
            insertIndex,
            travel_mode_from_prev: insertIndex === 0 ? null : travelMode,
            arrival_at: arrivalAt ? new Date(arrivalAt).toISOString() : null,
            departure_at: departureAt
              ? new Date(departureAt).toISOString()
              : null,
            duration_minutes: parsedDuration,
            notes: notes.trim() || null,
          }),
        });
        const json = (await res.json()) as {
          bundle?: TripBundle;
          error?: string;
        };
        if (!res.ok) {
          setError(json.error || 'Could not add stop.');
          return;
        }
        if (json.bundle) onBundleUpdate(json.bundle);
        closeModal();
        showNotice(`Added ${name.trim()} to route`);
      }
    } catch {
      setError('Network error while saving stop.');
    } finally {
      setSavingModal(false);
    }
  };

  const handleModeChange = async (stop: Stop, nextMode: TravelMode) => {
    if (!canEdit || stop.travel_mode_from_prev === nextMode) return;
    setError(null);
    setBusyStopId(stop.id);
    try {
      const res = await fetch(`/api/trips/${trip.id}/stops/${stop.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...authHeadersForTrip(trip.id),
        },
        body: JSON.stringify({
          travel_mode_from_prev: nextMode,
          expectedVersion: stop.version,
        }),
      });
      const json = (await res.json()) as {
        bundle?: TripBundle;
        error?: string;
      };
      if (json.bundle) onBundleUpdate(json.bundle);
      if (!res.ok) {
        setError(json.error || 'Failed to save travel mode.');
        return;
      }
      showNotice('Travel mode updated');
    } catch {
      setError('Network error while updating travel mode.');
    } finally {
      setBusyStopId(null);
    }
  };

  const handleMoveStop = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (!canEdit || targetIdx < 0 || targetIdx >= stops.length) return;
    setError(null);
    setReordering(true);

    const nextOrder = [...stops];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIdx, 0, moved);

    try {
      const res = await fetch(`/api/trips/${trip.id}/stops`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeadersForTrip(trip.id),
        },
        body: JSON.stringify({
          stopIds: nextOrder.map((s) => s.id),
          expectedTripVersion: trip.version,
        }),
      });
      const json = (await res.json()) as {
        bundle?: TripBundle;
        error?: string;
      };
      if (json.bundle) {
        onBundleUpdate(json.bundle);
      } else {
        await onRefresh();
      }
      if (!res.ok) {
        setError(json.error || 'Could not reorder stops.');
        return;
      }
      showNotice('Route order updated');
    } catch {
      setError('Network error while reordering stops.');
    } finally {
      setReordering(false);
    }
  };

  const handleDeleteStop = async (stop: Stop) => {
    if (!canEdit || stops.length <= 2) return;
    setError(null);
    setBusyStopId(stop.id);
    try {
      const res = await fetch(`/api/trips/${trip.id}/stops/${stop.id}`, {
        method: 'DELETE',
        headers: authHeadersForTrip(trip.id),
      });
      const json = (await res.json()) as {
        bundle?: TripBundle;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || 'Could not remove stop.');
        return;
      }
      if (json.bundle) onBundleUpdate(json.bundle);
      showNotice(`Removed ${stop.name}`);
    } catch {
      setError('Network error while removing stop.');
    } finally {
      setBusyStopId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Strip */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <MapPin className="h-5 w-5 text-indigo-600" />
            Multi-Stop Route Planner
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            {stops.length} stops · Insert intermediate stops anywhere or switch travel modes between legs.
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => openAddStopModal(Math.max(1, stops.length - 1))}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Add Intermediate Stop
          </button>
        )}
      </div>

      {trip.status === 'closed' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          This trip is closed. Route editing is locked unless an Admin reopens the trip.
        </div>
      )}

      {currentMember?.status === 'left' && (
        <div className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm text-slate-700">
          You are marked as Left/Inactive on this trip (read-only route access).
        </div>
      )}

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800"
        >
          {notice}
        </div>
      )}

      {/* Interactive Route Map */}
      <RouteMap stops={stops} />

      {/* Route Timeline */}
      {stops.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm text-slate-600">No stops added yet.</p>
          {canEdit && (
            <button
              type="button"
              onClick={() => openAddStopModal(0)}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Add First Stop
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-1">
          {stops.map((stop, index) => {
            const isOrigin = index === 0;
            const isDestination = index === stops.length - 1;
            const currentMode = stop.travel_mode_from_prev ?? 'car';
            const prevStop = index > 0 ? stops[index - 1] : null;
            const durLabel = formatDuration(stop.duration_minutes);
            const arrLabel = formatDateTimeShort(stop.arrival_at);
            const depLabel = formatDateTimeShort(stop.departure_at);

            return (
              <div key={stop.id}>
                {/* Leg Connector + Travel Mode Selector + Insert-Between Button */}
                {index > 0 && prevStop && (
                  <div className="relative my-2 ml-4 border-l-2 border-dashed border-indigo-200 py-2 pl-5 sm:ml-6 sm:pl-6">
                    <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/90 p-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-semibold text-slate-600">
                            {prevStop.name} → {stop.name}
                          </p>
                          {(() => {
                            const est = estimateLegTravel(
                              lookupCitySuggestion(prevStop.name),
                              lookupCitySuggestion(stop.name),
                              currentMode
                            );
                            if (!est) return null;
                            return (
                              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                                ~{est.distanceKm} km · {est.durationLabel}
                              </span>
                            );
                          })()}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {TRAVEL_MODES.map((m) => {
                            const Icon = m.icon;
                            const selected = currentMode === m.value;
                            return (
                              <button
                                key={m.value}
                                type="button"
                                disabled={!canEdit || busyStopId === stop.id}
                                onClick={() => handleModeChange(stop, m.value)}
                                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                                  selected
                                    ? 'bg-indigo-600 text-white shadow-xs'
                                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-60'
                                }`}
                              >
                                <Icon className="h-3.5 w-3.5" />
                                <span>{m.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openAddStopModal(index)}
                          className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1 self-start rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 sm:self-center"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Insert Stop Here
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Stop Card */}
                <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <div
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
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                              Origin
                            </span>
                          )}
                          {isDestination && (
                            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                              Destination
                            </span>
                          )}
                          {!isOrigin && !isDestination && (
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                              Stop
                            </span>
                          )}
                          {durLabel && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                              <Clock className="h-3 w-3" />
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
                            <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>{stop.notes}</span>
                          </p>
                        )}

                        {(() => {
                          const tips = getGenericStopTips(stop.name);
                          return (
                            <details className="mt-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-1.5 text-xs">
                              <summary className="cursor-pointer select-none font-medium text-indigo-700">
                                <span className="inline-flex items-center gap-1">
                                  <Sparkles className="h-3 w-3" />
                                  Explore places &amp; local food in {stop.name}
                                </span>
                              </summary>
                              <div className="mt-2 grid gap-2 pb-1 sm:grid-cols-2">
                                <div>
                                  <p className="font-semibold text-slate-700">
                                    Places to visit
                                  </p>
                                  <p className="text-slate-600">
                                    {tips.places.join(' · ')}
                                  </p>
                                </div>
                                <div>
                                  <p className="flex items-center gap-1 font-semibold text-slate-700">
                                    <Utensils className="h-3 w-3 text-amber-600" />
                                    Local food
                                  </p>
                                  <p className="text-slate-600">
                                    {tips.localFood.join(' · ')}
                                  </p>
                                </div>
                              </div>
                            </details>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Action Controls */}
                    {canEdit && (
                      <div className="flex shrink-0 items-center gap-1.5 pl-12 sm:pl-0">
                        <button
                          type="button"
                          aria-label={`Move ${stop.name} earlier`}
                          disabled={index === 0 || reordering}
                          onClick={() => handleMoveStop(index, -1)}
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:opacity-35"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${stop.name} later`}
                          disabled={index === stops.length - 1 || reordering}
                          onClick={() => handleMoveStop(index, 1)}
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:opacity-35"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit ${stop.name}`}
                          onClick={() => openEditStopModal(stop)}
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        {stops.length > 2 && (
                          <button
                            type="button"
                            aria-label={`Delete ${stop.name}`}
                            disabled={busyStopId === stop.id}
                            onClick={() => handleDeleteStop(stop)}
                            className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-200 text-rose-600 transition hover:bg-rose-50 disabled:opacity-40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              </div>
            );
          })}

          {/* Append after final destination option */}
          {canEdit && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => openAddStopModal(stops.length)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Extend Route (Add Stop at End)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Stop Native Dialog */}
      <dialog
        ref={dialogRef}
        closedby="any"
        aria-labelledby="stop-modal-title"
        onClick={(e) => {
          if (e.target === dialogRef.current) {
            const rect = dialogRef.current.getBoundingClientRect();
            const inside =
              rect.top <= e.clientY &&
              e.clientY <= rect.bottom &&
              rect.left <= e.clientX &&
              e.clientX <= rect.right;
            if (!inside) closeModal();
          }
        }}
        className="m-auto w-[min(94vw,32rem)] rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <h1 id="stop-modal-title" className="text-lg font-bold text-slate-900">
          {editingStop ? `Edit Stop: ${editingStop.name}` : 'Add Route Stop'}
        </h1>
        {!editingStop && insertIndex > 0 && insertIndex < stops.length && (
          <p className="mt-1 text-xs font-medium text-indigo-700">
            Inserting between {stops[insertIndex - 1]?.name} and{' '}
            {stops[insertIndex]?.name}
          </p>
        )}

        <form onSubmit={handleSaveModal} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="stop-name"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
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

          {((editingStop && editingStop.order_index > 0) ||
            (!editingStop && insertIndex > 0)) && (
            <div>
              <span className="mb-1.5 block text-sm font-medium text-slate-700">
                Travel Mode to Reach This Stop
              </span>
              <div className="grid grid-cols-3 gap-2">
                {TRAVEL_MODES.map((m) => {
                  const Icon = m.icon;
                  const active = travelMode === m.value;
                  return (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => setTravelMode(m.value)}
                      className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                        active
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="stop-arrival"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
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
              <label
                htmlFor="stop-departure"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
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
            <label
              htmlFor="stop-duration"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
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
            <label
              htmlFor="stop-notes"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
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
              onClick={closeModal}
              className="min-h-11 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingModal}
              className="min-h-11 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {savingModal
                ? 'Saving...'
                : editingStop
                  ? 'Save Stop'
                  : 'Add Stop'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
