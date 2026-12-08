import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import { fetchTripBundle } from '@/lib/trip-server';
import {
  jsonError,
  parseJsonBody,
  requireTripAndActor,
  validateAndComputeExpense,
} from '@/lib/api-helpers';
import type { ExpenseCategory, SplitType } from '@/types/trip';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const guard = await requireTripAndActor(id, request.headers, {
      requireActiveTrip: true,
      requireActiveMember: true,
      closedMessage: 'This trip is closed. Reopen it to add expenses.',
      forbiddenMessage: 'Only active trip members can add expenses.',
    });
    if (!guard.ok) return guard.response;
    const { trip, actor } = guard;

    const body = await parseJsonBody<{
      title?: string;
      amountMajor?: number;
      category?: ExpenseCategory;
      expense_date?: string;
      paid_by_member_id?: string;
      split_type?: SplitType;
      is_fixed_advance?: boolean;
      selectedParticipantIds?: string[];
      exactSharesMajor?: Array<{ memberId: string; amountMajor: number }>;
      adminOverrideIds?: string[];
    }>(request);

    if (!body) return jsonError('Invalid JSON request body.', 400);

    const validated = await validateAndComputeExpense({ trip, actor, body });
    if (!validated.ok) return validated.response;
    const parsed = validated.data;

    const supabase = getSupabaseServerClient();
    const { data: insertedExpense, error: insertExpErr } = await supabase
      .from('expenses')
      .insert({
        trip_id: trip.id,
        title: parsed.title,
        amount_minor: parsed.amountMinor,
        category: parsed.category,
        expense_date: parsed.expenseDateIso,
        paid_by_member_id: parsed.paidByMemberId,
        split_type: parsed.splitType,
        is_fixed_advance: parsed.isFixedAdvance,
        created_by_member_id: actor.id,
      })
      .select('id')
      .single();

    if (insertExpErr || !insertedExpense) {
      return jsonError(insertExpErr?.message || 'Failed to save expense.', 500);
    }

    const { error: splitsErr } = await supabase.from('expense_splits').insert(
      parsed.computedSplits.map((s) => ({
        expense_id: insertedExpense.id,
        member_id: s.memberId,
        share_minor: s.shareMinor,
        is_admin_override: s.isAdminOverride,
      }))
    );

    if (splitsErr) {
      await supabase.from('expenses').delete().eq('id', insertedExpense.id);
      return jsonError(splitsErr.message, 500);
    }

    await supabase
      .from('trips')
      .update({ version: trip.version + 1 })
      .eq('id', trip.id);

    const bundle = await fetchTripBundle(trip.id);
    return NextResponse.json({ bundle }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return jsonError(message, 500);
  }
}
