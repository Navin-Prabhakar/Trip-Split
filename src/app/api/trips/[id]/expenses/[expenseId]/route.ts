import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import {
  buildExpenseSplits,
  EXPENSE_CATEGORIES,
  toMinorUnits,
} from '@/lib/finance';
import {
  fetchTripBundle,
  fetchTripByIdOrCode,
  isUuid,
  sanitizeMember,
  verifyTripMemberFromHeaders,
} from '@/lib/trip-server';
import type { ExpenseCategory, Member, SplitType } from '@/types/trip';

type RouteContext = { params: Promise<{ id: string; expenseId: string }> };

const CATEGORY_SET = new Set<ExpenseCategory>(EXPENSE_CATEGORIES);

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id, expenseId } = await context.params;
    if (!isUuid(expenseId)) {
      return NextResponse.json({ error: 'Invalid expense ID.' }, { status: 400 });
    }

    const trip = await fetchTripByIdOrCode(id);
    if (!trip) {
      return NextResponse.json({ error: 'Trip not found.' }, { status: 404 });
    }
    if (trip.status === 'closed') {
      return NextResponse.json(
        { error: 'This trip is closed. Reopen it to edit expenses.' },
        { status: 400 }
      );
    }

    const actor = await verifyTripMemberFromHeaders(trip.id, request.headers);
    if (!actor || actor.status !== 'active') {
      return NextResponse.json(
        { error: 'Only active trip members can edit expenses.' },
        { status: 403 }
      );
    }

    const supabase = getSupabaseServerClient();
    const { data: existing, error: fetchErr } = await supabase
      .from('expenses')
      .select('*')
      .eq('id', expenseId)
      .eq('trip_id', trip.id)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ error: 'Expense not found.' }, { status: 404 });
    }

    const body = (await request.json()) as {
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
    };

    const title = body.title?.trim() || String(existing.title);
    const amountMinor =
      typeof body.amountMajor === 'number' && Number.isFinite(body.amountMajor)
        ? toMinorUnits(body.amountMajor, trip.base_currency)
        : Number(existing.amount_minor);

    if (amountMinor <= 0) {
      return NextResponse.json(
        { error: 'Amount must be greater than zero.' },
        { status: 400 }
      );
    }

    const category: ExpenseCategory =
      body.category && CATEGORY_SET.has(body.category)
        ? body.category
        : (existing.category as ExpenseCategory);

    const expenseDateIso = body.expense_date
      ? new Date(body.expense_date).toISOString()
      : String(existing.expense_date);

    const paidByMemberId =
      body.paid_by_member_id ?? String(existing.paid_by_member_id);
    const splitType: SplitType =
      body.split_type === 'exact' || body.split_type === 'equal'
        ? body.split_type
        : (existing.split_type as SplitType);

    const { data: memberRows, error: membersErr } = await supabase
      .from('members')
      .select('id, trip_id, name, role, status, joined_at, left_at, created_at')
      .eq('trip_id', trip.id);

    if (membersErr || !memberRows) {
      return NextResponse.json(
        { error: membersErr?.message || 'Failed to load members.' },
        { status: 500 }
      );
    }
    const members: Member[] = memberRows.map((row) => sanitizeMember(row));

    const exactSharesMinor =
      splitType === 'exact'
        ? (body.exactSharesMajor ?? []).map((item) => ({
            memberId: item.memberId,
            shareMinor: toMinorUnits(item.amountMajor, trip.base_currency),
          }))
        : undefined;

    let computedSplits;
    try {
      computedSplits = buildExpenseSplits({
        members,
        amountMinor,
        expenseDate: expenseDateIso,
        paidByMemberId,
        splitType,
        selectedParticipantIds: body.selectedParticipantIds,
        exactShares: exactSharesMinor,
        adminOverrideIds: body.adminOverrideIds,
        isAdmin: actor.role === 'admin',
      });
    } catch (validationErr) {
      const msg =
        validationErr instanceof Error
          ? validationErr.message
          : 'Invalid split configuration.';
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const expectedVersion =
      typeof body.expectedVersion === 'number'
        ? body.expectedVersion
        : Number(existing.version);

    const { data: updated, error: updateErr } = await supabase
      .from('expenses')
      .update({
        title,
        amount_minor: amountMinor,
        category,
        expense_date: expenseDateIso,
        paid_by_member_id: paidByMemberId,
        split_type: splitType,
        is_fixed_advance:
          body.is_fixed_advance !== undefined
            ? Boolean(body.is_fixed_advance)
            : Boolean(existing.is_fixed_advance),
        version: expectedVersion + 1,
      })
      .eq('id', expenseId)
      .eq('trip_id', trip.id)
      .eq('version', expectedVersion)
      .select('id')
      .maybeSingle();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }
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
        computedSplits.map((s) => ({
          expense_id: expenseId,
          member_id: s.memberId,
          share_minor: s.shareMinor,
          is_admin_override: s.isAdminOverride,
        }))
      );

    if (insertSplitsErr) {
      return NextResponse.json(
        { error: insertSplitsErr.message },
        { status: 500 }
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
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { id, expenseId } = await context.params;
    if (!isUuid(expenseId)) {
      return NextResponse.json({ error: 'Invalid expense ID.' }, { status: 400 });
    }

    const trip = await fetchTripByIdOrCode(id);
    if (!trip) {
      return NextResponse.json({ error: 'Trip not found.' }, { status: 404 });
    }
    if (trip.status === 'closed') {
      return NextResponse.json(
        { error: 'This trip is closed. Reopen it to delete expenses.' },
        { status: 400 }
      );
    }

    const actor = await verifyTripMemberFromHeaders(trip.id, request.headers);
    if (!actor || actor.status !== 'active') {
      return NextResponse.json(
        { error: 'Only active trip members can delete expenses.' },
        { status: 403 }
      );
    }

    const supabase = getSupabaseServerClient();
    const { error } = await supabase
      .from('expenses')
      .delete()
      .eq('id', expenseId)
      .eq('trip_id', trip.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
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
