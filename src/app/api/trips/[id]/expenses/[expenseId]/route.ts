import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import { fetchTripBundle, isUuid } from '@/lib/trip-server';
import {
  jsonError,
  parseJsonBody,
  requireTripAndActor,
  validateAndComputeExpense,
} from '@/lib/api-helpers';
import type { ExpenseCategory, SplitType } from '@/types/trip';

type RouteContext = { params: Promise<{ id: string; expenseId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id, expenseId } = await context.params;
    if (!isUuid(expenseId)) return jsonError('Invalid expense ID.', 400);

    const guard = await requireTripAndActor(id, request.headers, {
      requireActiveTrip: true,
      requireActiveMember: true,
      closedMessage: 'This trip is closed. Reopen it to edit expenses.',
      forbiddenMessage: 'Only active trip members can edit expenses.',
    });
    if (!guard.ok) return guard.response;
    const { trip, actor } = guard;

    const supabase = getSupabaseServerClient();
    const { data: existing, error: fetchErr } = await supabase
      .from('expenses')
      .select('*')
      .eq('id', expenseId)
      .eq('trip_id', trip.id)
      .maybeSingle();

    if (fetchErr || !existing) return jsonError('Expense not found.', 404);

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
      expectedVersion?: number;
    }>(request);

    if (!body) return jsonError('Invalid JSON request body.', 400);

    const validated = await validateAndComputeExpense({
      trip,
      actor,
      body,
      defaults: {
        title: String(existing.title),
        amountMinor: Number(existing.amount_minor),
        category: existing.category as ExpenseCategory,
        expenseDateIso: String(existing.expense_date),
        paidByMemberId: String(existing.paid_by_member_id),
        splitType: existing.split_type === 'exact' ? 'exact' : 'equal',
        isFixedAdvance: Boolean(existing.is_fixed_advance),
      },
    });
    if (!validated.ok) return validated.response;
    const parsed = validated.data;

    const expectedVersion =
      typeof body.expectedVersion === 'number'
        ? body.expectedVersion
        : Number(existing.version);

    const { data: updated, error: updateErr } = await supabase
      .from('expenses')
      .update({
        title: parsed.title,
        amount_minor: parsed.amountMinor,
        category: parsed.category,
        expense_date: parsed.expenseDateIso,
        paid_by_member_id: parsed.paidByMemberId,
        split_type: parsed.splitType,
        is_fixed_advance: parsed.isFixedAdvance,
        version: expectedVersion + 1,
      })
      .eq('id', expenseId)
      .eq('trip_id', trip.id)
      .eq('version', expectedVersion)
      .select('id')
      .maybeSingle();

    if (updateErr) return jsonError(updateErr.message, 500);

    if (!updated) {
      const bundle = await fetchTripBundle(trip.id);
      return NextResponse.json(
        {
          error:
            'This expense was edited by another member just now. Syncing latest version.',
          bundle,
        },
        { status: 409 }
      );
    }

    await supabase.from('expense_splits').delete().eq('expense_id', expenseId);
    const { error: insertSplitsErr } = await supabase
      .from('expense_splits')
      .insert(
        parsed.computedSplits.map((s) => ({
          expense_id: expenseId,
          member_id: s.memberId,
          share_minor: s.shareMinor,
          is_admin_override: s.isAdminOverride,
        }))
      );

    if (insertSplitsErr) return jsonError(insertSplitsErr.message, 500);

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
    const { id, expenseId } = await context.params;
    if (!isUuid(expenseId)) return jsonError('Invalid expense ID.', 400);

    const guard = await requireTripAndActor(id, request.headers, {
      requireActiveTrip: true,
      requireActiveMember: true,
      closedMessage: 'This trip is closed. Reopen it to delete expenses.',
      forbiddenMessage: 'Only active trip members can delete expenses.',
    });
    if (!guard.ok) return guard.response;
    const { trip } = guard;

    const supabase = getSupabaseServerClient();
    const { error } = await supabase
      .from('expenses')
      .delete()
      .eq('id', expenseId)
      .eq('trip_id', trip.id);

    if (error) return jsonError(error.message, 500);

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
