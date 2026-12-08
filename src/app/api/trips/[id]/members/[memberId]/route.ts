import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import {
  fetchTripBundle,
  fetchTripByIdOrCode,
  verifyTripMemberFromHeaders,
} from '@/lib/trip-server';

type RouteContext = { params: Promise<{ id: string; memberId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id, memberId } = await context.params;
    const trip = await fetchTripByIdOrCode(id);
    if (!trip) {
      return NextResponse.json({ error: 'Trip not found.' }, { status: 404 });
    }

    const actor = await verifyTripMemberFromHeaders(trip.id, request.headers);
    if (!actor || actor.role !== 'admin') {
      return NextResponse.json(
        { error: 'Only a Trip Admin can manage member roles, status, or join/leave dates.' },
        { status: 403 }
      );
    }

    const supabase = getSupabaseServerClient();
    const { data: target, error: fetchError } = await supabase
      .from('members')
      .select('*')
      .eq('id', memberId)
      .eq('trip_id', trip.id)
      .maybeSingle();

    if (fetchError || !target) {
      return NextResponse.json({ error: 'Member not found.' }, { status: 404 });
    }

    const body = (await request.json()) as {
      role?: 'admin' | 'member';
      status?: 'active' | 'left';
      joined_at?: string;
      left_at?: string | null;
    };

    const nextRole =
      body.role === 'admin' || body.role === 'member' ? body.role : target.role;

    // Protect against removing the last Trip Admin
    if (target.role === 'admin' && nextRole === 'member') {
      const { count } = await supabase
        .from('members')
        .select('id', { count: 'exact', head: true })
        .eq('trip_id', trip.id)
        .eq('role', 'admin');

      if ((count ?? 0) <= 1) {
        return NextResponse.json(
          { error: 'At least one Trip Admin is required.' },
          { status: 400 }
        );
      }
    }

    const nextStatus =
      body.status === 'left' || body.status === 'active'
        ? body.status
        : target.status;

    let nextJoinedAt = String(target.joined_at);
    if (body.joined_at) {
      const parsed = new Date(body.joined_at);
      if (Number.isNaN(parsed.getTime())) {
        return NextResponse.json({ error: 'Invalid joined_at date.' }, { status: 400 });
      }
      nextJoinedAt = parsed.toISOString();
    }

    let nextLeftAt: string | null = target.left_at ? String(target.left_at) : null;
    if (nextStatus === 'left') {
      if (body.left_at) {
        const parsed = new Date(body.left_at);
        if (Number.isNaN(parsed.getTime())) {
          return NextResponse.json({ error: 'Invalid left_at date.' }, { status: 400 });
        }
        nextLeftAt = parsed.toISOString();
      } else if (!nextLeftAt) {
        nextLeftAt = new Date().toISOString();
      }
    } else if (nextStatus === 'active' && body.status === 'active') {
      nextLeftAt = null;
    }

    const { error: updateError } = await supabase
      .from('members')
      .update({
        role: nextRole,
        status: nextStatus,
        joined_at: nextJoinedAt,
        left_at: nextLeftAt,
      })
      .eq('id', memberId)
      .eq('trip_id', trip.id);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    await supabase
      .from('trips')
      .update({ version: trip.version + 1 })
      .eq('id', trip.id);

    const bundle = await fetchTripBundle(trip.id);
    return NextResponse.json({ bundle });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
