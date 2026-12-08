import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import {
  fetchTripBundle,
  fetchTripByIdOrCode,
  verifyTripMemberFromHeaders,
} from '@/lib/trip-server';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const bundle = await fetchTripBundle(id);
    if (!bundle) {
      return NextResponse.json({ error: 'Trip not found.' }, { status: 404 });
    }
    return NextResponse.json({ bundle });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const trip = await fetchTripByIdOrCode(id);
    if (!trip) {
      return NextResponse.json({ error: 'Trip not found.' }, { status: 404 });
    }

    const actor = await verifyTripMemberFromHeaders(trip.id, request.headers);
    if (!actor || actor.role !== 'admin') {
      return NextResponse.json(
        { error: 'Only a Trip Admin can update trip settings or close the trip.' },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      name?: string;
      origin?: string;
      destination?: string;
      start_date?: string;
      end_date?: string;
      base_currency?: string;
      status?: 'active' | 'closed';
      expectedVersion?: number;
    };

    const nextStart = body.start_date?.trim() ?? trip.start_date;
    const nextEnd = body.end_date?.trim() ?? trip.end_date;
    if (nextStart > nextEnd) {
      return NextResponse.json(
        { error: 'End date must be on or after the start date.' },
        { status: 400 }
      );
    }

    const expectedVersion =
      typeof body.expectedVersion === 'number' ? body.expectedVersion : trip.version;

    const supabase = getSupabaseServerClient();
    const { data: updated, error } = await supabase
      .from('trips')
      .update({
        name: body.name?.trim() || trip.name,
        origin: body.origin?.trim() || trip.origin,
        destination: body.destination?.trim() || trip.destination,
        start_date: nextStart,
        end_date: nextEnd,
        base_currency: (body.base_currency?.trim() || trip.base_currency).toUpperCase(),
        status:
          body.status === 'closed' || body.status === 'active'
            ? body.status
            : trip.status,
        version: expectedVersion + 1,
      })
      .eq('id', trip.id)
      .eq('version', expectedVersion)
      .select('id')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!updated) {
      return NextResponse.json(
        {
          error:
            'Trip was updated by another member just now. Syncing latest changes—please try again.',
        },
        { status: 409 }
      );
    }

    const bundle = await fetchTripBundle(trip.id);
    return NextResponse.json({ bundle });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
