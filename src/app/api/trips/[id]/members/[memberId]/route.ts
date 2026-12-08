import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import { fetchTripBundle, isUuid } from '@/lib/trip-server';
import {
  jsonError,
  parseJsonBody,
  requireTripAndActor,
} from '@/lib/api-helpers';

type RouteContext = { params: Promise<{ id: string; memberId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id, memberId } = await context.params;
    if (!isUuid(memberId)) {
      return jsonError('Invalid member ID.', 400);
    }

    const guard = await requireTripAndActor(id, request.headers, {
      requireAdmin: true,
      forbiddenMessage:
        'Only a Trip Admin can manage member roles, status, or join/leave dates.',
    });
    if (!guard.ok) return guard.response;
    const { trip } = guard;

    const supabase = getSupabaseServerClient();
    const { data: target, error: fetchError } = await supabase
      .from('members')
      .select('id, trip_id, name, role, status, joined_at, left_at')
      .eq('id', memberId)
      .eq('trip_id', trip.id)
      .maybeSingle();

    if (fetchError || !target) {
      return jsonError('Member not found.', 404);
    }

    const body = await parseJsonBody<{
      role?: 'admin' | 'member';
      status?: 'active' | 'left';
      joined_at?: string;
      left_at?: string | null;
    }>(request);

    if (!body) {
      return jsonError('Invalid JSON request body.', 400);
    }

    const nextRole =
      body.role === 'admin' || body.role === 'member' ? body.role : target.role;

    if (target.role === 'admin' && nextRole === 'member') {
      const { count } = await supabase
        .from('members')
        .select('id', { count: 'exact', head: true })
        .eq('trip_id', trip.id)
        .eq('role', 'admin');

      if ((count ?? 0) <= 1) {
        return jsonError('At least one Trip Admin is required.', 400);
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
        return jsonError('Invalid joined_at date.', 400);
      }
      nextJoinedAt = parsed.toISOString();
    }

    let nextLeftAt: string | null = target.left_at ? String(target.left_at) : null;
    if (nextStatus === 'left') {
      if (body.left_at) {
        const parsed = new Date(body.left_at);
        if (Number.isNaN(parsed.getTime())) {
          return jsonError('Invalid left_at date.', 400);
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

    if (updateError) return jsonError(updateError.message, 500);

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
