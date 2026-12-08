'use client';

import { useState } from 'react';
import { MapPin, Plus } from 'lucide-react';
import type { Member, Stop, TravelMode, Trip, TripBundle } from '@/types/trip';
import { authHeadersForTrip } from '@/lib/client-session';
import { RouteMap } from '@/components/RouteMap';
import { StopCard } from '@/components/StopCard';
import { StopModal } from '@/components/StopModal';

interface RoutePlannerProps {
  trip: Trip;
  stops: Stop[];
  currentMember: Member | null;
  onBundleUpdate: (bundle: TripBundle) => void;
  onRefresh: () => Promise<void>;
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

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStop, setEditingStop] = useState<Stop | null>(null);
  const [insertIndex, setInsertIndex] = useState(1);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2500);
  };

  const openAddStopModal = (targetIndex: number) => {
    setEditingStop(null);
    setInsertIndex(targetIndex);
    setError(null);
    setModalOpen(true);
  };

  const openEditStopModal = (stop: Stop) => {
    setEditingStop(stop);
    setInsertIndex(stop.order_index);
    setError(null);
    setModalOpen(true);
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
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <MapPin className="h-5 w-5 text-indigo-600" aria-hidden="true" />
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
            <Plus className="h-4 w-4" aria-hidden="true" />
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

      <RouteMap stops={stops} />

      {stops.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm text-slate-600">No stops added yet.</p>
          {canEdit && (
            <button
              type="button"
              onClick={() => openAddStopModal(0)}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add First Stop
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-1">
          {stops.map((stop, index) => (
            <StopCard
              key={stop.id}
              stop={stop}
              prevStop={index > 0 ? stops[index - 1] : null}
              index={index}
              totalStops={stops.length}
              canEdit={canEdit}
              isBusy={busyStopId === stop.id}
              isReordering={reordering}
              onModeChange={handleModeChange}
              onInsertBefore={openAddStopModal}
              onMove={handleMoveStop}
              onEdit={openEditStopModal}
              onDelete={handleDeleteStop}
            />
          ))}

          {canEdit && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => openAddStopModal(stops.length)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Extend Route (Add Stop at End)
              </button>
            </div>
          )}
        </div>
      )}

      {modalOpen && (
        <StopModal
          key={editingStop?.id ?? `new-stop-${insertIndex}`}
          trip={trip}
          stops={stops}
          editingStop={editingStop}
          insertIndex={insertIndex}
          onClose={() => {
            setModalOpen(false);
            setEditingStop(null);
          }}
          onBundleUpdate={onBundleUpdate}
          onSuccessNotice={showNotice}
        />
      )}
    </div>
  );
}
