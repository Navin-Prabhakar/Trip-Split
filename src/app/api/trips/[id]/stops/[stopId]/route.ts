import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import { fetchTripBundle, isUuid } from '@/lib/trip-server';
import {
  jsonError,
  parseJsonBody,
  requireTripAndActor,
  VALID_TRAVEL_MODES,
} from '@/lib/api-helpers';
import type { TravelMode } from '@/types/trip';

type RouteContext = { params: Promise<{ id: string; stopId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id, stopId } = await context.params;
    if (!isUuid(stopId)) return jsonError('Invalid stop ID.', 400);

    const guard = await requireTripAndActor(id, request.headers, {
      requireActiveTrip: true,
      requireActiveMember: true,
      closedMessage: 'This trip is closed. Reopen it to edit stops.',
      forbiddenMessage: 'Only active trip members can edit stops.',
    });
    if (!guard.ok) return guard.response;
    const { trip } = guard;

    const supabase = getSupabaseServerClient();
    const { data: existing, error: fetchError } = await supabase
      .from('stops')
      .select('*')
      .eq('id', stopId)
      .eq('trip_id', trip.id)
      .maybeSingle();

    if (fetchError || !existing) return jsonError('Stop not found.', 404);

    const body = await parseJsonBody<{
      name?: string;
      arrival_at?: string | null;
      departure_at?: string | null;
      duration_minutes?: number | null;
      notes?: string | null;
      travel_mode_from_prev?: TravelMode | null;
      expectedVersion?: number;
    }>(request);

    if (!body) return jsonError('Invalid JSON request body.', 400);

    const nextMode =
      existing.order_index === 0
        ? null
        : body.travel_mode_from_prev !== undefined
          ? body.travel_mode_from_prev &&
            VALID_TRAVEL_MODES.has(body.travel_mode_from_prev)
            ? body.travel_mode_from_prev
            : existing.travel_mode_from_prev
          : existing.travel_mode_from_prev;

    const nextArrival =
      body.arrival_at !== undefined
        ? body.arrival_at
          ? new Date(body.arrival_at).toISOString()
          : null
        : existing.arrival_at;

    const nextDeparture =
      body.departure_at !== undefined
        ? body.departure_at
          ? new Date(body.departure_at).toISOString()
          : null
        : existing.departure_at;

    const nextDuration =
      body.duration_minutes !== undefined
        ? body.duration_minutes !== null && Number.isFinite(body.duration_minutes)
          ? Math.max(0, Math.round(body.duration_minutes))
          : null
        : existing.duration_minutes;

    const expectedVersion =
      typeof body.expectedVersion === 'number'
        ? body.expectedVersion
        : Number(existing.version);

    const { data: updated, error: updateError } = await supabase
      .from('stops')
      .update({
        name: body.name?.trim() || existing.name,
        arrival_at: nextArrival,
        departure_at: nextDeparture,
        duration_minutes: nextDuration,
        notes:
          body.notes !== undefined ? body.notes?.trim() || null : existing.notes,
        travel_mode_from_prev: nextMode,
        version: expectedVersion + 1,
      })
      .eq('id', stopId)
      .eq('trip_id', trip.id)
      .eq('version', expectedVersion)
      .select('id')
      .maybeSingle();

    if (updateError) return jsonError(updateError.message, 500);

    if (!updated) {
      const bundle = await fetchTripBundle(trip.id);
      return NextResponse.json(
        {
          error:
            'This stop was modified by another collaborator just now. Latest changes have been loaded.',
          bundle,
        },
        { status: 409 }
      );
    }

    await supabase
      .from('trips')
      .update({ version: trip.version + 1 })
      .eq('id', trip.id);

    const bundle = await fetchTripBundle(trip.id);
    return NextResponse.json({ bundle });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return jsonError(message, 500);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { id, stopId } = await context.params;
    if (!isUuid(stopId)) return jsonError('Invalid stop ID.', 400);

    const guard = await requireTripAndActor(id, request.headers, {
      requireActiveTrip: true,
      requireActiveMember: true,
      closedMessage: 'This trip is closed. Reopen it to remove stops.',
      forbiddenMessage: 'Only active trip members can remove stops.',
    });
    if (!guard.ok) return guard.response;
    const { trip } = guard;

    const supabase = getSupabaseServerClient();
    const { count } = await supabase
      .from('stops')
      .select('id', { count: 'exact', head: true })
      .eq('trip_id', trip.id);

    if ((count ?? 0) <= 2) {
      return jsonError(
        'A route requires at least an origin and a destination (2 stops).',
        400
      );
    }

    const { error } = await supabase.rpc('delete_stop_and_reindex', {
      p_trip_id: trip.id,
      p_stop_id: stopId,
    });

    if (error) return jsonError(error.message, 500);

    const bundle = await fetchTripBundle(trip.id);
    return NextResponse.json({ bundle });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return jsonError(message, 500);
  }
}
