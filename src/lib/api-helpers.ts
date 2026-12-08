import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import {
  buildExpenseSplits,
  EXPENSE_CATEGORIES,
  toMinorUnits,
  type ComputedSplitShare,
} from '@/lib/finance';
import {
  fetchTripByIdOrCode,
  isUuid,
  sanitizeMember,
  verifyTripMemberFromHeaders,
} from '@/lib/trip-server';
import type {
  ExpenseCategory,
  Member,
  SplitType,
  TravelMode,
  Trip,
} from '@/types/trip';

export const VALID_TRAVEL_MODES = new Set<TravelMode>([
  'car',
  'bus',
  'train',
  'flight',
  'bike',
  'walking',
]);

export const VALID_CATEGORIES = new Set<ExpenseCategory>(EXPENSE_CATEGORIES);

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function parseJsonBody<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

export async function requireTripAndActor(
  idOrCode: string,
  headers: Headers,
  options?: {
    requireActiveTrip?: boolean;
    requireAdmin?: boolean;
    requireActiveMember?: boolean;
    closedMessage?: string;
    forbiddenMessage?: string;
  }
): Promise<
  | { ok: true; trip: Trip; actor: Member }
  | { ok: false; response: NextResponse }
> {
  const trip = await fetchTripByIdOrCode(idOrCode);
  if (!trip) {
    return { ok: false, response: jsonError('Trip not found.', 404) };
  }

  if (options?.requireActiveTrip && trip.status === 'closed') {
    return {
      ok: false,
      response: jsonError(
        options.closedMessage ?? 'This trip is closed. Reopen it to make changes.',
        400
      ),
    };
  }

  const actor = await verifyTripMemberFromHeaders(trip.id, headers);
  if (!actor) {
    return {
      ok: false,
      response: jsonError(
        options?.forbiddenMessage ?? 'Trip member authentication required.',
        403
      ),
    };
  }

  if (options?.requireAdmin && actor.role !== 'admin') {
    return {
      ok: false,
      response: jsonError(
        options.forbiddenMessage ?? 'Only a Trip Admin can perform this action.',
        403
      ),
    };
  }

  if (options?.requireActiveMember && actor.status !== 'active') {
    return {
      ok: false,
      response: jsonError(
        options.forbiddenMessage ?? 'Only active trip members can perform this action.',
        403
      ),
    };
  }

  return { ok: true, trip, actor };
}

export interface ParsedExpensePayload {
  title: string;
  amountMinor: number;
  category: ExpenseCategory;
  expenseDateIso: string;
  paidByMemberId: string;
  splitType: SplitType;
  isFixedAdvance: boolean;
  computedSplits: ComputedSplitShare[];
}

export async function validateAndComputeExpense(params: {
  trip: Trip;
  actor: Member;
  body: {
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
  defaults?: {
    title?: string;
    amountMinor?: number;
    category?: ExpenseCategory;
    expenseDateIso?: string;
    paidByMemberId?: string;
    splitType?: SplitType;
    isFixedAdvance?: boolean;
  };
}): Promise<
  | { ok: true; data: ParsedExpensePayload }
  | { ok: false; response: NextResponse }
> {
  const { trip, actor, body, defaults } = params;

  const title = (body.title ?? defaults?.title ?? '').trim();
  if (!title || title.length > 160) {
    return {
      ok: false,
      response: jsonError('Expense title is required (max 160 characters).', 400),
    };
  }

  let amountMinor = defaults?.amountMinor ?? 0;
  if (body.amountMajor !== undefined) {
    if (
      typeof body.amountMajor !== 'number' ||
      !Number.isFinite(body.amountMajor) ||
      body.amountMajor <= 0 ||
      body.amountMajor > 100_000_000
    ) {
      return {
        ok: false,
        response: jsonError('Amount must be a valid positive number.', 400),
      };
    }
    amountMinor = toMinorUnits(body.amountMajor, trip.base_currency);
  }

  if (amountMinor <= 0) {
    return {
      ok: false,
      response: jsonError('Amount is too small for this currency.', 400),
    };
  }

  const category: ExpenseCategory =
    body.category && VALID_CATEGORIES.has(body.category)
      ? body.category
      : (defaults?.category ?? 'other');

  let expenseDateIso = defaults?.expenseDateIso ?? new Date().toISOString();
  if (body.expense_date) {
    const parsed = new Date(body.expense_date);
    if (Number.isNaN(parsed.getTime())) {
      return { ok: false, response: jsonError('Invalid expense date.', 400) };
    }
    expenseDateIso = parsed.toISOString();
  }

  const paidByMemberId =
    body.paid_by_member_id ?? defaults?.paidByMemberId ?? actor.id;
  if (!isUuid(paidByMemberId)) {
    return {
      ok: false,
      response: jsonError('Valid payer member is required.', 400),
    };
  }

  const splitType: SplitType =
    body.split_type === 'exact' || body.split_type === 'equal'
      ? body.split_type
      : (defaults?.splitType ?? 'equal');

  const supabase = getSupabaseServerClient();
  const { data: memberRows, error: membersErr } = await supabase
    .from('members')
    .select('id, trip_id, name, role, status, joined_at, left_at, created_at')
    .eq('trip_id', trip.id);

  if (membersErr || !memberRows) {
    return {
      ok: false,
      response: jsonError(membersErr?.message || 'Failed to load members.', 500),
    };
  }

  const members: Member[] = memberRows.map((row) => sanitizeMember(row));

  let exactSharesMinor: Array<{ memberId: string; shareMinor: number }> | undefined;
  if (splitType === 'exact') {
    try {
      exactSharesMinor = (body.exactSharesMajor ?? []).map((item) => ({
        memberId: item.memberId,
        shareMinor: toMinorUnits(item.amountMajor, trip.base_currency),
      }));
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Invalid exact split amount.';
      return { ok: false, response: jsonError(msg, 400) };
    }
  }

  try {
    const computedSplits = buildExpenseSplits({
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

    return {
      ok: true,
      data: {
        title,
        amountMinor,
        category,
        expenseDateIso,
        paidByMemberId,
        splitType,
        isFixedAdvance:
          body.is_fixed_advance !== undefined
            ? Boolean(body.is_fixed_advance)
            : Boolean(defaults?.isFixedAdvance),
        computedSplits,
      },
    };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Invalid split configuration.';
    return { ok: false, response: jsonError(msg, 400) };
  }
}
