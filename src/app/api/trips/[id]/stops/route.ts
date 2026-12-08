import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import {
  fetchTripBundle,
  fetchTripByIdOrCode,
  isUuid,
  verifyTripMemberFromHeaders,
} from '@/lib/trip-server';
import type { TravelMode } from '@/types/trip';

type RouteContext = { params: Promise<{ id: string }> };

const VALID_MODES = new Set<TravelMode>([
  'car',
  'bus',
  'train',
  'flight',
  'bike',
  'walking',
]);

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const trip = await fetchTripByIdOrCode(id);
    if (!trip) {
      return NextResponse.json({ error: 'Trip not found.' }, { status: 404 });
    }
    if (trip.status === 'closed') {
      return NextResponse.json(
        { error: 'This trip is closed. Reopen it to edit the route.' },
        { status: 400 }
      );
    }

    const actor = await verifyTripMemberFromHeaders(trip.id, request.headers);
    if (!actor || actor.status !== 'active') {
      return NextResponse.json(
        { error: 'Only active trip members can modify the route.' },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      name?: string;
      insertIndex?: number;
      travel_mode_from_prev?: TravelMode | null;
      arrival_at?: string | null;
      departure_at?: string | null;
      duration_minutes?: number | null;
      notes?: string | null;
      latitude?: number | null;
      longitude?: number | null;
    };

    const name = body.name?.trim();
    if (!name) {
      return NextResponse.json(
        { error: 'Stop name is required.' },
        { status: 400 }
      );
    }

    const mode =
      body.travel_mode_from_prev && VALID_MODES.has(body.travel_mode_from_prev)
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
      return NextResponse.json(
        { error: 'Duration must be a non-negative number of minutes.' },
        { status: 400 }
      );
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

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const bundle = await fetchTripBundle(trip.id);
    return NextResponse.json({ bundle }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const trip = await fetchTripByIdOrCode(id);
    if (!trip) {
      return NextResponse.json({ error: 'Trip not found.' }, { status: 404 });
    }
    if (trip.status === 'closed') {
      return NextResponse.json(
        { error: 'This trip is closed. Reopen it to reorder stops.' },
        { status: 400 }
      );
    }

    const actor = await verifyTripMemberFromHeaders(trip.id, request.headers);
    if (!actor || actor.status !== 'active') {
      return NextResponse.json(
        { error: 'Only active trip members can reorder stops.' },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      stopIds?: string[];
      expectedTripVersion?: number;
    };

    if (
      !Array.isArray(body.stopIds) ||
      body.stopIds.length === 0 ||
      body.stopIds.some((sid) => !isUuid(sid))
    ) {
      return NextResponse.json(
        { error: 'Valid stopIds array is required.' },
        { status: 400 }
      );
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
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const bundle = await fetchTripBundle(trip.id);
    return NextResponse.json({ bundle });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
