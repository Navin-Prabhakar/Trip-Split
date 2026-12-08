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

type RouteContext = { params: Promise<{ id: string }> };

const CATEGORY_SET = new Set<ExpenseCategory>(EXPENSE_CATEGORIES);

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const trip = await fetchTripByIdOrCode(id);
    if (!trip) {
      return NextResponse.json({ error: 'Trip not found.' }, { status: 404 });
    }
    if (trip.status === 'closed') {
      return NextResponse.json(
        { error: 'This trip is closed. Reopen it to add expenses.' },
        { status: 400 }
      );
    }

    const actor = await verifyTripMemberFromHeaders(trip.id, request.headers);
    if (!actor || actor.status !== 'active') {
      return NextResponse.json(
        { error: 'Only active trip members can add expenses.' },
        { status: 403 }
      );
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
    };

    const title = body.title?.trim();
    if (!title) {
      return NextResponse.json(
        { error: 'Expense title is required.' },
        { status: 400 }
      );
    }

    if (
      typeof body.amountMajor !== 'number' ||
      !Number.isFinite(body.amountMajor) ||
      body.amountMajor <= 0
    ) {
      return NextResponse.json(
        { error: 'Amount must be greater than zero.' },
        { status: 400 }
      );
    }

    const amountMinor = toMinorUnits(body.amountMajor, trip.base_currency);
    if (amountMinor <= 0) {
      return NextResponse.json(
        { error: 'Amount is too small for this currency.' },
        { status: 400 }
      );
    }

    const category: ExpenseCategory =
      body.category && CATEGORY_SET.has(body.category) ? body.category : 'other';

    const expenseDateObj = body.expense_date
      ? new Date(body.expense_date)
      : new Date();
    if (Number.isNaN(expenseDateObj.getTime())) {
      return NextResponse.json(
        { error: 'Invalid expense date.' },
        { status: 400 }
      );
    }
    const expenseDateIso = expenseDateObj.toISOString();

    const paidByMemberId = body.paid_by_member_id ?? actor.id;
    if (!isUuid(paidByMemberId)) {
      return NextResponse.json(
        { error: 'Valid payer member is required.' },
        { status: 400 }
      );
    }

    const splitType: SplitType =
      body.split_type === 'exact' ? 'exact' : 'equal';

    const supabase = getSupabaseServerClient();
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

    const { data: insertedExpense, error: insertExpErr } = await supabase
      .from('expenses')
      .insert({
        trip_id: trip.id,
        title,
        amount_minor: amountMinor,
        category,
        expense_date: expenseDateIso,
        paid_by_member_id: paidByMemberId,
        split_type: splitType,
        is_fixed_advance: Boolean(body.is_fixed_advance),
        created_by_member_id: actor.id,
      })
      .select('id')
      .single();

    if (insertExpErr || !insertedExpense) {
      return NextResponse.json(
        { error: insertExpErr?.message || 'Failed to save expense.' },
        { status: 500 }
      );
    }

    const splitPayload = computedSplits.map((s) => ({
      expense_id: insertedExpense.id,
      member_id: s.memberId,
      share_minor: s.shareMinor,
      is_admin_override: s.isAdminOverride,
    }));

    const { error: splitsErr } = await supabase
      .from('expense_splits')
      .insert(splitPayload);

    if (splitsErr) {
      await supabase.from('expenses').delete().eq('id', insertedExpense.id);
      return NextResponse.json({ error: splitsErr.message }, { status: 500 });
    }

    await supabase
      .from('trips')
      .update({ version: trip.version + 1 })
      .eq('id', trip.id);

    const bundle = await fetchTripBundle(trip.id);
    return NextResponse.json({ bundle }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
