import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import { buildExpenseSplits } from '@/lib/finance';
import { fetchTripBundle, generateJoinCode, sanitizeMember } from '@/lib/trip-server';
import type { Member } from '@/types/trip';

export async function POST() {
  try {
    const supabase = getSupabaseServerClient();
    const joinCode = generateJoinCode('DEMO');

    // Create Section 9 Rajasthan Trip (Days 1-6)
    const { data: tripRow, error: tripErr } = await supabase
      .from('trips')
      .insert({
        join_code: joinCode,
        name: 'Rajasthan Trip (Demo)',
        origin: 'Delhi',
        destination: 'Udaipur',
        start_date: '2026-12-01',
        end_date: '2026-12-06',
        base_currency: 'INR',
        status: 'active',
      })
      .select('*')
      .single();

    if (tripErr || !tripRow) {
      return NextResponse.json(
        { error: tripErr?.message || 'Could not create demo trip.' },
        { status: 500 }
      );
    }

    const tripId = String(tripRow.id);

    // Members: Aman (Admin, Day 1), Riya (Day 1), Karan (Day 1), Neha (Late joiner Day 4!)
    const { data: memberRows, error: membersErr } = await supabase
      .from('members')
      .insert([
        {
          trip_id: tripId,
          name: 'Aman',
          role: 'admin',
          status: 'active',
          joined_at: '2026-12-01T08:00:00.000Z',
        },
        {
          trip_id: tripId,
          name: 'Riya',
          role: 'member',
          status: 'active',
          joined_at: '2026-12-01T08:00:00.000Z',
        },
        {
          trip_id: tripId,
          name: 'Karan',
          role: 'member',
          status: 'active',
          joined_at: '2026-12-01T08:00:00.000Z',
        },
        {
          trip_id: tripId,
          name: 'Neha',
          role: 'member',
          status: 'active',
          joined_at: '2026-12-04T09:00:00.000Z',
        },
      ])
      .select('id, trip_id, name, role, status, joined_at, left_at, created_at, session_token');

    if (membersErr || !memberRows || memberRows.length < 4) {
      await supabase.from('trips').delete().eq('id', tripId);
      return NextResponse.json(
        { error: membersErr?.message || 'Failed to seed demo members.' },
        { status: 500 }
      );
    }

    const members: Member[] = memberRows.map((m) => sanitizeMember(m));
    const byName = new Map(memberRows.map((m) => [String(m.name), m]));
    const aman = byName.get('Aman')!;
    const riya = byName.get('Riya')!;
    const karan = byName.get('Karan')!;

    // Multi-stop route: Delhi -> Jaipur -> Ajmer (added Day 3) -> Pushkar -> Udaipur
    const { error: stopsErr } = await supabase.from('stops').insert([
      {
        trip_id: tripId,
        name: 'Delhi',
        order_index: 0,
        departure_at: '2026-12-01T06:00:00.000Z',
        travel_mode_from_prev: null,
        notes: 'Board Shatabdi Express from New Delhi Railway Station',
      },
      {
        trip_id: tripId,
        name: 'Jaipur',
        order_index: 1,
        arrival_at: '2026-12-01T10:30:00.000Z',
        departure_at: '2026-12-03T09:00:00.000Z',
        duration_minutes: 2790,
        travel_mode_from_prev: 'train',
        notes: 'Amber Fort, Hawa Mahal & Chokhi Dhani dinner',
      },
      {
        trip_id: tripId,
        name: 'Ajmer',
        order_index: 2,
        arrival_at: '2026-12-03T11:30:00.000Z',
        departure_at: '2026-12-03T16:00:00.000Z',
        duration_minutes: 270,
        travel_mode_from_prev: 'car',
        notes: 'Mid-route stop added on Day 3: Dargah Sharif & Ana Sagar Lake',
      },
      {
        trip_id: tripId,
        name: 'Pushkar',
        order_index: 3,
        arrival_at: '2026-12-03T16:45:00.000Z',
        departure_at: '2026-12-04T18:00:00.000Z',
        duration_minutes: 1515,
        travel_mode_from_prev: 'car',
        notes: 'Neha joins on Day 4 morning; evening ghat walk & scooter ride',
      },
      {
        trip_id: tripId,
        name: 'Udaipur',
        order_index: 4,
        arrival_at: '2026-12-05T06:30:00.000Z',
        departure_at: '2026-12-06T19:00:00.000Z',
        duration_minutes: 2190,
        travel_mode_from_prev: 'bus',
        notes: 'Lake Pichola boat ride & City Palace before trip close',
      },
    ]);

    if (stopsErr) {
      await supabase.from('trips').delete().eq('id', tripId);
      return NextResponse.json({ error: stopsErr.message }, { status: 500 });
    }

    // Seed Section 9 expenses deterministically
    const hotelSplits = buildExpenseSplits({
      members,
      amountMinor: 900000,
      expenseDate: '2026-12-01T12:00:00.000Z',
      paidByMemberId: String(aman.id),
      splitType: 'equal',
      isAdmin: true,
    });

    const dinnerSplits = buildExpenseSplits({
      members,
      amountMinor: 240000,
      expenseDate: '2026-12-02T20:00:00.000Z',
      paidByMemberId: String(riya.id),
      splitType: 'equal',
      isAdmin: false,
    });

    const scooterSplits = buildExpenseSplits({
      members,
      amountMinor: 120000,
      expenseDate: '2026-12-04T11:00:00.000Z',
      paidByMemberId: String(karan.id),
      splitType: 'equal',
      isAdmin: false,
    });

    const seedExpenses = [
      {
        title: 'Jaipur Hotel Booking (3 nights)',
        amount_minor: 900000,
        category: 'stay',
        expense_date: '2026-12-01T12:00:00.000Z',
        paid_by_member_id: String(aman.id),
        split_type: 'equal',
        is_fixed_advance: true,
        created_by_member_id: String(aman.id),
        splits: hotelSplits,
      },
      {
        title: 'Jaipur Dinner',
        amount_minor: 240000,
        category: 'food',
        expense_date: '2026-12-02T20:00:00.000Z',
        paid_by_member_id: String(riya.id),
        split_type: 'equal',
        is_fixed_advance: false,
        created_by_member_id: String(riya.id),
        splits: dinnerSplits,
      },
      {
        title: 'Pushkar Scooter Rental',
        amount_minor: 120000,
        category: 'transport',
        expense_date: '2026-12-04T11:00:00.000Z',
        paid_by_member_id: String(karan.id),
        split_type: 'equal',
        is_fixed_advance: false,
        created_by_member_id: String(karan.id),
        splits: scooterSplits,
      },
    ];

    for (const item of seedExpenses) {
      const { data: expRow, error: expErr } = await supabase
        .from('expenses')
        .insert({
          trip_id: tripId,
          title: item.title,
          amount_minor: item.amount_minor,
          category: item.category,
          expense_date: item.expense_date,
          paid_by_member_id: item.paid_by_member_id,
          split_type: item.split_type,
          is_fixed_advance: item.is_fixed_advance,
          created_by_member_id: item.created_by_member_id,
        })
        .select('id')
        .single();

      if (expErr || !expRow) {
        await supabase.from('trips').delete().eq('id', tripId);
        return NextResponse.json(
          { error: expErr?.message || 'Failed to seed demo expenses.' },
          { status: 500 }
        );
      }

      const { error: spErr } = await supabase.from('expense_splits').insert(
        item.splits.map((s) => ({
          expense_id: expRow.id,
          member_id: s.memberId,
          share_minor: s.shareMinor,
          is_admin_override: s.isAdminOverride,
        }))
      );

      if (spErr) {
        await supabase.from('trips').delete().eq('id', tripId);
        return NextResponse.json({ error: spErr.message }, { status: 500 });
      }
    }

    const bundle = await fetchTripBundle(tripId);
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
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
