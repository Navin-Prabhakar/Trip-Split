import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import { jsonError } from '@/lib/api-helpers';
import {
  DEMO_EXPENSES_SEED,
  DEMO_MEMBERS_SEED,
  DEMO_STOPS_SEED,
} from '@/lib/demo-seed';
import { buildExpenseSplits } from '@/lib/finance';
import {
  fetchTripBundle,
  generateJoinCode,
  sanitizeMember,
} from '@/lib/trip-server';
import type { Member } from '@/types/trip';

export async function POST() {
  const supabase = getSupabaseServerClient();

  try {
    const { data: tripRow, error: tripErr } = await supabase
      .from('trips')
      .insert({
        join_code: generateJoinCode('DEMO'),
        name: 'Rajasthan Trip (Demo)',
        origin: 'Delhi',
        destination: 'Udaipur',
        start_date: '2026-12-01',
        end_date: '2026-12-06',
        base_currency: 'INR',
        status: 'active',
      })
      .select('id')
      .single();

    if (tripErr || !tripRow) {
      return jsonError(tripErr?.message || 'Could not create demo trip.', 500);
    }

    const tripId = String(tripRow.id);

    const rollbackAndFail = async (message: string) => {
      await supabase.from('trips').delete().eq('id', tripId);
      return jsonError(message, 500);
    };

    const { data: memberRows, error: membersErr } = await supabase
      .from('members')
      .insert(
        DEMO_MEMBERS_SEED.map((m) => ({
          trip_id: tripId,
          name: m.name,
          role: m.role,
          status: 'active',
          joined_at: m.joined_at,
        }))
      )
      .select(
        'id, trip_id, name, role, status, joined_at, left_at, created_at, session_token'
      );

    if (membersErr || !memberRows || memberRows.length < DEMO_MEMBERS_SEED.length) {
      return rollbackAndFail(membersErr?.message || 'Failed to seed demo members.');
    }

    const { error: stopsErr } = await supabase.from('stops').insert(
      DEMO_STOPS_SEED.map((s) => ({
        trip_id: tripId,
        ...s,
      }))
    );

    if (stopsErr) {
      return rollbackAndFail(stopsErr.message);
    }

    const members: Member[] = memberRows.map((m) => sanitizeMember(m));
    const byName = new Map(memberRows.map((m) => [String(m.name), m]));

    for (const item of DEMO_EXPENSES_SEED) {
      const payer = byName.get(item.payerName)!;
      const splits = buildExpenseSplits({
        members,
        amountMinor: item.amount_minor,
        expenseDate: item.expense_date,
        paidByMemberId: String(payer.id),
        splitType: 'equal',
        isAdmin: item.isAdminAction,
      });

      const { data: expRow, error: expErr } = await supabase
        .from('expenses')
        .insert({
          trip_id: tripId,
          title: item.title,
          amount_minor: item.amount_minor,
          category: item.category,
          expense_date: item.expense_date,
          paid_by_member_id: String(payer.id),
          split_type: 'equal',
          is_fixed_advance: item.is_fixed_advance,
          created_by_member_id: String(payer.id),
        })
        .select('id')
        .single();

      if (expErr || !expRow) {
        return rollbackAndFail(expErr?.message || 'Failed to seed demo expenses.');
      }

      const { error: spErr } = await supabase.from('expense_splits').insert(
        splits.map((s) => ({
          expense_id: expRow.id,
          member_id: s.memberId,
          share_minor: s.shareMinor,
          is_admin_override: s.isAdminOverride,
        }))
      );

      if (spErr) {
        return rollbackAndFail(spErr.message);
      }
    }

    const bundle = await fetchTripBundle(tripId);
    const aman = byName.get('Aman')!;
    const demoSessions = memberRows.map((m) => ({
      tripId,
      memberId: String(m.id),
      sessionToken: String(m.session_token),
      memberName: String(m.name),
      role: m.role === 'admin' ? 'admin' : 'member',
    }));

    return NextResponse.json(
      {
        bundle,
        currentMember: sanitizeMember(aman),
        sessionToken: String(aman.session_token),
        demoSessions,
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return jsonError(message, 500);
  }
}
