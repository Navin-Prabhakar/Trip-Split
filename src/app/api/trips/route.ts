import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import { fetchTripBundle, generateJoinCode, sanitizeMember } from '@/lib/trip-server';
import { jsonError, parseJsonBody } from '@/lib/api-helpers';

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody<{
      name?: string;
      origin?: string;
      destination?: string;
      start_date?: string;
      end_date?: string;
      base_currency?: string;
      creator_name?: string;
    }>(request);

    if (!body) {
      return jsonError('Invalid JSON request body.', 400);
    }

    const name = body.name?.trim();
    const origin = body.origin?.trim();
    const destination = body.destination?.trim();
    const startDate = body.start_date?.trim();
    const endDate = body.end_date?.trim();
    const baseCurrency = (body.base_currency?.trim() || 'INR').toUpperCase();
    const creatorName = body.creator_name?.trim();

    if (!name || !origin || !destination || !startDate || !endDate || !creatorName) {
      return NextResponse.json(
        { error: 'Please fill in trip name, your name, origin, destination, and dates.' },
        { status: 400 }
      );
    }

    if (startDate > endDate) {
      return NextResponse.json(
        { error: 'End date must be on or after the start date.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServerClient();

    // Generate a unique join code (retry up to 5 times if collision)
    let tripRow: Record<string, unknown> | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const joinCode = generateJoinCode(name);
      const { data, error } = await supabase
        .from('trips')
        .insert({
          join_code: joinCode,
          name,
          origin,
          destination,
          start_date: startDate,
          end_date: endDate,
          base_currency: baseCurrency,
          status: 'active',
        })
        .select('*')
        .single();

      if (!error && data) {
        tripRow = data as Record<string, unknown>;
        break;
      }
      if (error && !error.message.toLowerCase().includes('unique')) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    }

    if (!tripRow) {
      return NextResponse.json(
        { error: 'Could not allocate a unique join code. Please try again.' },
        { status: 500 }
      );
    }

    const tripId = String(tripRow.id);

    // Creator joins at trip start (00:00:00Z) as Admin so they are eligible from Day 1
    const creatorJoinedAt = `${startDate}T00:00:00.000Z`;
    const { data: memberData, error: memberError } = await supabase
      .from('members')
      .insert({
        trip_id: tripId,
        name: creatorName,
        role: 'admin',
        status: 'active',
        joined_at: creatorJoinedAt,
      })
      .select('id, trip_id, name, role, status, joined_at, left_at, created_at, session_token')
      .single();

    if (memberError || !memberData) {
      await supabase.from('trips').delete().eq('id', tripId);
      return NextResponse.json(
        { error: memberError?.message || 'Failed to create trip admin.' },
        { status: 500 }
      );
    }

    // Seed initial A -> B route stops
    const { error: stopsError } = await supabase.from('stops').insert([
      {
        trip_id: tripId,
        name: origin,
        order_index: 0,
        arrival_at: `${startDate}T09:00:00.000Z`,
        travel_mode_from_prev: null,
        notes: 'Trip origin',
      },
      {
        trip_id: tripId,
        name: destination,
        order_index: 1,
        arrival_at: `${endDate}T18:00:00.000Z`,
        travel_mode_from_prev: 'car',
        notes: 'Final destination',
      },
    ]);

    if (stopsError) {
      await supabase.from('trips').delete().eq('id', tripId);
      return NextResponse.json({ error: stopsError.message }, { status: 500 });
    }

    const bundle = await fetchTripBundle(tripId);
    return NextResponse.json(
      {
        bundle,
        currentMember: sanitizeMember(memberData),
        sessionToken: String(memberData.session_token),
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
