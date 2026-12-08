import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import {
  fetchTripBundle,
  fetchTripByIdOrCode,
  sanitizeMember,
} from '@/lib/trip-server';
import { jsonError, parseJsonBody } from '@/lib/api-helpers';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const trip = await fetchTripByIdOrCode(id);
    if (!trip) {
      return jsonError('No trip found with that code or link.', 404);
    }

    const body = await parseJsonBody<{
      name?: string;
      joined_at?: string;
    }>(request);
    if (!body) {
      return jsonError('Invalid JSON request body.', 400);
    }

    const name = body.name?.trim();
    if (!name) {
      return NextResponse.json(
        { error: 'Please enter your name to join the trip.' },
        { status: 400 }
      );
    }

    let joinedAt = new Date().toISOString();
    if (body.joined_at) {
      const parsed = new Date(body.joined_at);
      if (Number.isNaN(parsed.getTime())) {
        return NextResponse.json(
          { error: 'Invalid join date/time provided.' },
          { status: 400 }
        );
      }
      joinedAt = parsed.toISOString();
    }

    const supabase = getSupabaseServerClient();

    // Prevent duplicate member name confusion (case-insensitive check)
    const { data: existing } = await supabase
      .from('members')
      .select('id, name')
      .eq('trip_id', trip.id)
      .ilike('name', name);

    if (existing && existing.length > 0) {
      return NextResponse.json(
        {
          error: `A member named "${existing[0].name}" is already in this trip. Use a distinct name (e.g. "${name} S.") so splits stay unambiguous.`,
        },
        { status: 409 }
      );
    }

    const { data: inserted, error: insertError } = await supabase
      .from('members')
      .insert({
        trip_id: trip.id,
        name,
        role: 'member',
        status: 'active',
        joined_at: joinedAt,
      })
      .select('id, trip_id, name, role, status, joined_at, left_at, created_at, session_token')
      .single();

    if (insertError || !inserted) {
      return NextResponse.json(
        { error: insertError?.message || 'Failed to join trip.' },
        { status: 500 }
      );
    }

    await supabase
      .from('trips')
      .update({ version: trip.version + 1 })
      .eq('id', trip.id);

    const bundle = await fetchTripBundle(trip.id);

    return NextResponse.json(
      {
        member: sanitizeMember(inserted),
        sessionToken: String(inserted.session_token),
        bundle,
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
