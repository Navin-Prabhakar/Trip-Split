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

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const guard = await requireTripAndActor(id, request.headers, {
      requireActiveTrip: true,
      requireActiveMember: true,
      closedMessage: 'This trip is closed. Reopen it to edit the route.',
      forbiddenMessage: 'Only active trip members can modify the route.',
    });
    if (!guard.ok) return guard.response;
    const { trip } = guard;

    const body = await parseJsonBody<{
      name?: string;
      insertIndex?: number;
      travel_mode_from_prev?: TravelMode | null;
      arrival_at?: string | null;
      departure_at?: string | null;
      duration_minutes?: number | null;
      notes?: string | null;
      latitude?: number | null;
      longitude?: number | null;
    }>(request);

    if (!body) return jsonError('Invalid JSON request body.', 400);

    const name = body.name?.trim();
    if (!name || name.length > 140) {
      return jsonError('Stop name is required (max 140 characters).', 400);
    }

    const mode =
      body.travel_mode_from_prev && VALID_TRAVEL_MODES.has(body.travel_mode_from_prev)
        ? body.travel_mode_from_prev
        : 'car';

    const arrivalAt = body.arrival_at ? new Date(body.arrival_at).toISOString() : null;
    const departureAt = body.departure_at
      ? new Date(body.departure_at).toISOString()
      : null;

    if (
      body.duration_minutes !== null &&
      body.duration_minutes !== undefined &&
      (!Number.isFinite(body.duration_minutes) || body.duration_minutes < 0)
    ) {
      return jsonError('Duration must be a non-negative number of minutes.', 400);
    }

    const supabase = getSupabaseServerClient();
    const { error } = await supabase.rpc('insert_stop_at', {
      p_trip_id: trip.id,
      p_name: name,
      p_insert_index:
        typeof body.insertIndex === 'number' ? body.insertIndex : null,
      p_travel_mode: mode,
      p_arrival_at: arrivalAt,
      p_departure_at: departureAt,
      p_duration_minutes:
        typeof body.duration_minutes === 'number'
          ? Math.round(body.duration_minutes)
          : null,
      p_notes: body.notes?.trim() || null,
      p_latitude: typeof body.latitude === 'number' ? body.latitude : null,
      p_longitude: typeof body.longitude === 'number' ? body.longitude : null,
    });

    if (error) return jsonError(error.message, 500);

    const bundle = await fetchTripBundle(trip.id);
    return NextResponse.json({ bundle }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return jsonError(message, 500);
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const guard = await requireTripAndActor(id, request.headers, {
      requireActiveTrip: true,
      requireActiveMember: true,
      closedMessage: 'This trip is closed. Reopen it to reorder stops.',
      forbiddenMessage: 'Only active trip members can reorder stops.',
    });
    if (!guard.ok) return guard.response;
    const { trip } = guard;

    const body = await parseJsonBody<{
      stopIds?: string[];
      expectedTripVersion?: number;
    }>(request);

    if (
      !body ||
      !Array.isArray(body.stopIds) ||
      body.stopIds.length === 0 ||
      body.stopIds.some((sid) => !isUuid(sid))
    ) {
      return jsonError('Valid stopIds array is required.', 400);
    }

    const expectedVersion =
      typeof body.expectedTripVersion === 'number'
        ? body.expectedTripVersion
        : trip.version;

    const supabase = getSupabaseServerClient();
    const { error } = await supabase.rpc('reorder_stops', {
      p_trip_id: trip.id,
      p_stop_ids: body.stopIds,
      p_expected_trip_version: expectedVersion,
    });

    if (error) {
      if (
        error.message.includes('VERSION_CONFLICT') ||
        error.message.includes('STOP_LIST_MISMATCH')
      ) {
        const bundle = await fetchTripBundle(trip.id);
        return NextResponse.json(
          {
            error:
              'Route was updated by another collaborator. Synced the latest route order—please review and retry.',
            bundle,
          },
          { status: 409 }
        );
      }
      return jsonError(error.message, 500);
    }

    const bundle = await fetchTripBundle(trip.id);
    return NextResponse.json({ bundle });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return jsonError(message, 500);
  }
}
