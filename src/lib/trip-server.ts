import crypto from 'node:crypto';
import { getSupabaseServerClient } from '@/lib/supabase';
import type { Expense, ExpenseSplit, Member, Stop, Trip, TripBundle } from '@/types/trip';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateJoinCode(prefix = 'TRIP'): string {
  const cleanPrefix = prefix
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4) || 'TRIP';
  let suffix = '';
  const bytes = crypto.randomBytes(4);
  for (let i = 0; i < 4; i++) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `${cleanPrefix}-${suffix}`;
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );
}

export function sanitizeMember(row: Record<string, unknown>): Member {
  return {
    id: String(row.id),
    trip_id: String(row.trip_id),
    name: String(row.name),
    role: row.role === 'admin' ? 'admin' : 'member',
    status: row.status === 'left' ? 'left' : 'active',
    joined_at: String(row.joined_at),
    left_at: row.left_at ? String(row.left_at) : null,
    created_at: String(row.created_at),
  };
}

export async function fetchTripByIdOrCode(
  idOrCode: string
): Promise<Trip | null> {
  const supabase = getSupabaseServerClient();
  const normalized = idOrCode.trim();
  const query = isUuid(normalized)
    ? supabase.from('trips').select('*').eq('id', normalized).maybeSingle()
    : supabase
        .from('trips')
        .select('*')
        .eq('join_code', normalized.toUpperCase())
        .maybeSingle();

  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to fetch trip: ${error.message}`);
  }
  return (data as Trip | null) ?? null;
}

export async function fetchTripBundle(idOrCode: string): Promise<TripBundle | null> {
  const trip = await fetchTripByIdOrCode(idOrCode);
  if (!trip) return null;

  const supabase = getSupabaseServerClient();

  const [membersRes, stopsRes, expensesRes] = await Promise.all([
    supabase
      .from('members')
      .select('id, trip_id, name, role, status, joined_at, left_at, created_at')
      .eq('trip_id', trip.id)
      .order('joined_at', { ascending: true }),
    supabase
      .from('stops')
      .select('*')
      .eq('trip_id', trip.id)
      .order('order_index', { ascending: true }),
    supabase
      .from('expenses')
      .select('*, expense_splits(*)')
      .eq('trip_id', trip.id)
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false }),
  ]);

  if (membersRes.error) throw new Error(membersRes.error.message);
  if (stopsRes.error) throw new Error(stopsRes.error.message);
  if (expensesRes.error) throw new Error(expensesRes.error.message);

  const expenses: Expense[] = (expensesRes.data ?? []).map((row) => {
    const rawSplits = Array.isArray(row.expense_splits)
      ? (row.expense_splits as Array<Record<string, unknown>>)
      : [];
    const splits: ExpenseSplit[] = rawSplits.map((sp) => ({
      id: String(sp.id),
      expense_id: String(sp.expense_id),
      member_id: String(sp.member_id),
      share_minor: Number(sp.share_minor),
      is_admin_override: Boolean(sp.is_admin_override),
    }));

    return {
      id: String(row.id),
      trip_id: String(row.trip_id),
      title: String(row.title),
      amount_minor: Number(row.amount_minor),
      category: row.category as Expense['category'],
      expense_date: String(row.expense_date),
      paid_by_member_id: String(row.paid_by_member_id),
      split_type: row.split_type === 'exact' ? 'exact' : 'equal',
      is_fixed_advance: Boolean(row.is_fixed_advance),
      created_by_member_id: row.created_by_member_id
        ? String(row.created_by_member_id)
        : null,
      version: Number(row.version),
      created_at: String(row.created_at),
      splits,
    };
  });

  return {
    trip,
    members: (membersRes.data ?? []).map((m) => sanitizeMember(m)),
    stops: (stopsRes.data ?? []) as Stop[],
    expenses,
  };
}

export async function verifyTripMemberFromHeaders(
  tripId: string,
  headers: Headers
): Promise<Member | null> {
  const memberId = headers.get('x-member-id');
  const sessionToken = headers.get('x-member-token');
  if (!memberId || !sessionToken || !isUuid(memberId)) {
    return null;
  }

  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from('members')
    .select('id, trip_id, name, role, status, joined_at, left_at, created_at, session_token')
    .eq('id', memberId)
    .eq('trip_id', tripId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const expectedBuf = Buffer.from(String(data.session_token), 'utf8');
  const providedBuf = Buffer.from(sessionToken, 'utf8');
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return null;
  }

  return sanitizeMember(data);
}
