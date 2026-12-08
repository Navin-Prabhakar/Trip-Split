import { describe, expect, it } from 'vitest';
import {
  buildExpenseSplits,
  computeEqualSplit,
  computeLiveBalances,
  computeTripAnalytics,
  formatMinorCurrency,
  fromMinorUnits,
  getCurrencyExponent,
  getEligibleMembersForExpense,
  isMemberEligibleAtDate,
  simplifyDebts,
  toMinorUnits,
  validateExactSplit,
} from './finance';
import type { Expense, Member, Trip } from '@/types/trip';

const makeMember = (overrides: Partial<Member>): Member => ({
  id: 'm-1',
  trip_id: 'trip-1',
  name: 'Member',
  role: 'member',
  status: 'active',
  joined_at: '2026-12-01T00:00:00.000Z',
  left_at: null,
  created_at: '2026-12-01T00:00:00.000Z',
  ...overrides,
});

describe('Deterministic Financial Engine', () => {
  it('converts major units to integer minor units and formats currency cleanly', () => {
    expect(toMinorUnits(19.99, 'INR')).toBe(1999);
    expect(toMinorUnits(9000, 'INR')).toBe(900000);
    expect(toMinorUnits(500, 'JPY')).toBe(500);
    expect(formatMinorCurrency(240000, 'INR')).toContain('2,400.00');
  });

  it('Edge Case: uneven rounding always sums strictly to the expense total', () => {
    const shares = computeEqualSplit(10000, ['a', 'b', 'c'], 'a');
    expect(shares).toHaveLength(3);
    const total = shares.reduce((sum, s) => sum + s.shareMinor, 0);
    expect(total).toBe(10000);
    // Non-payers sorted first get the +1 minor unit remainder
    expect(shares.find((s) => s.memberId === 'b')?.shareMinor).toBe(3334);
    expect(shares.find((s) => s.memberId === 'c')?.shareMinor).toBe(3333);
    expect(shares.find((s) => s.memberId === 'a')?.shareMinor).toBe(3333);
  });

  it('Edge Case: exact split validates sum strictly', () => {
    expect(() =>
      validateExactSplit(1000, [
        { memberId: 'a', shareMinor: 400 },
        { memberId: 'b', shareMinor: 500 },
      ])
    ).toThrow(/does not match/);

    const valid = validateExactSplit(1000, [
      { memberId: 'a', shareMinor: 400 },
      { memberId: 'b', shareMinor: 600 },
    ]);
    expect(valid.reduce((s, x) => s + x.shareMinor, 0)).toBe(1000);
  });

  it('Edge Case: late joiner & early leaver default eligibility + Admin explicit override', () => {
    const aman = makeMember({ id: 'aman', name: 'Aman', role: 'admin', joined_at: '2026-12-01T08:00:00Z' });
    const riya = makeMember({ id: 'riya', name: 'Riya', joined_at: '2026-12-01T08:00:00Z', left_at: '2026-12-03T18:00:00Z' });
    const neha = makeMember({ id: 'neha', name: 'Neha', joined_at: '2026-12-04T09:00:00Z', status: 'active' });

    // Day 2 expense: Neha has not joined yet
    const day2Eligibility = getEligibleMembersForExpense(
      [aman, riya, neha],
      '2026-12-02T20:00:00Z'
    );
    expect(day2Eligibility.eligibleIds).toEqual(['aman', 'riya']);
    expect(day2Eligibility.excludedIds).toEqual(['neha']);

    // Day 5 expense: Riya has left on Day 3
    const day5Eligibility = getEligibleMembersForExpense(
      [aman, riya, neha],
      '2026-12-05T12:00:00Z'
    );
    expect(day5Eligibility.eligibleIds).toEqual(['aman', 'neha']);
    expect(day5Eligibility.excludedIds).toEqual(['riya']);

    // Non-admin cannot force Neha into Day 2 expense
    expect(() =>
      buildExpenseSplits({
        members: [aman, riya, neha],
        amountMinor: 3000,
        expenseDate: '2026-12-02T20:00:00Z',
        paidByMemberId: 'aman',
        splitType: 'equal',
        selectedParticipantIds: ['aman', 'riya', 'neha'],
        adminOverrideIds: ['neha'],
        isAdmin: false,
      })
    ).toThrow(/Only a Trip Admin/);

    // Admin can explicitly override Neha into Day 2 expense
    const adminSplits = buildExpenseSplits({
      members: [aman, riya, neha],
      amountMinor: 3000,
      expenseDate: '2026-12-02T20:00:00Z',
      paidByMemberId: 'aman',
      splitType: 'equal',
      selectedParticipantIds: ['aman', 'riya', 'neha'],
      adminOverrideIds: ['neha'],
      isAdmin: true,
    });
    expect(adminSplits).toHaveLength(3);
    expect(adminSplits.find((s) => s.memberId === 'neha')?.isAdminOverride).toBe(true);
  });

  it('Edge Case: same person pays and is part of split (self-share not owed to self)', () => {
    const aman = makeMember({ id: 'aman', name: 'Aman', role: 'admin' });
    const riya = makeMember({ id: 'riya', name: 'Riya' });
    const karan = makeMember({ id: 'karan', name: 'Karan' });

    const expense: Expense = {
      id: 'e-1',
      trip_id: 'trip-1',
      title: 'Dinner',
      amount_minor: 240000, // ₹2400
      category: 'food',
      expense_date: '2026-12-02T20:00:00Z',
      paid_by_member_id: 'riya',
      split_type: 'equal',
      is_fixed_advance: false,
      created_by_member_id: 'riya',
      version: 1,
      created_at: '2026-12-02T20:00:00Z',
      splits: computeEqualSplit(240000, ['aman', 'riya', 'karan'], 'riya').map((s, idx) => ({
        id: `sp-${idx}`,
        expense_id: 'e-1',
        member_id: s.memberId,
        share_minor: s.shareMinor,
        is_admin_override: false,
      })),
    };

    const balances = computeLiveBalances([aman, riya, karan], [expense]);
    const riyaBal = balances.find((b) => b.memberId === 'riya')!;
    expect(riyaBal.paidMinor).toBe(240000);
    expect(riyaBal.consumedMinor).toBe(80000);
    expect(riyaBal.netMinor).toBe(160000); // Owed ₹1600, NOT ₹2400

    const settlements = simplifyDebts(balances);
    expect(settlements).toEqual([
      {
        fromMemberId: 'aman',
        fromName: 'Aman',
        toMemberId: 'riya',
        toName: 'Riya',
        amountMinor: 80000,
      },
      {
        fromMemberId: 'karan',
        fromName: 'Karan',
        toMemberId: 'riya',
        toName: 'Riya',
        amountMinor: 80000,
      },
    ]);
  });

  it('Edge Case: circular debts (A -> B -> C -> A) cancel out and simplify minimally', () => {
    const a = makeMember({ id: 'a', name: 'A' });
    const b = makeMember({ id: 'b', name: 'B' });
    const c = makeMember({ id: 'c', name: 'C' });

    // A pays 1000 for B, B pays 1000 for C, C pays 1000 for A -> everyone net 0!
    const expenses: Expense[] = [
      {
        id: 'e1',
        trip_id: 't1',
        title: 'AB',
        amount_minor: 1000,
        category: 'food',
        expense_date: '2026-12-01T10:00:00Z',
        paid_by_member_id: 'a',
        split_type: 'exact',
        is_fixed_advance: false,
        created_by_member_id: 'a',
        version: 1,
        created_at: '2026-12-01T10:00:00Z',
        splits: [{ id: 's1', expense_id: 'e1', member_id: 'b', share_minor: 1000, is_admin_override: false }],
      },
      {
        id: 'e2',
        trip_id: 't1',
        title: 'BC',
        amount_minor: 1000,
        category: 'food',
        expense_date: '2026-12-01T11:00:00Z',
        paid_by_member_id: 'b',
        split_type: 'exact',
        is_fixed_advance: false,
        created_by_member_id: 'b',
        version: 1,
        created_at: '2026-12-01T11:00:00Z',
        splits: [{ id: 's2', expense_id: 'e2', member_id: 'c', share_minor: 1000, is_admin_override: false }],
      },
      {
        id: 'e3',
        trip_id: 't1',
        title: 'CA',
        amount_minor: 1000,
        category: 'food',
        expense_date: '2026-12-01T12:00:00Z',
        paid_by_member_id: 'c',
        split_type: 'exact',
        is_fixed_advance: false,
        created_by_member_id: 'c',
        version: 1,
        created_at: '2026-12-01T12:00:00Z',
        splits: [{ id: 's3', expense_id: 'e3', member_id: 'a', share_minor: 1000, is_admin_override: false }],
      },
    ];

    const balances = computeLiveBalances([a, b, c], expenses);
    expect(balances.every((x) => x.netMinor === 0)).toBe(true);
    expect(simplifyDebts(balances)).toEqual([]);
  });

  it('Edge Case: expense split among only a subset of members affects only them', () => {
    const a = makeMember({ id: 'a', name: 'A' });
    const b = makeMember({ id: 'b', name: 'B' });
    const c = makeMember({ id: 'c', name: 'C' });

    const exp: Expense = {
      id: 'e1',
      trip_id: 't1',
      title: 'Snacks for A & B',
      amount_minor: 1000,
      category: 'food',
      expense_date: '2026-12-01T10:00:00Z',
      paid_by_member_id: 'a',
      split_type: 'equal',
      is_fixed_advance: false,
      created_by_member_id: 'a',
      version: 1,
      created_at: '2026-12-01T10:00:00Z',
      splits: computeEqualSplit(1000, ['a', 'b'], 'a').map((s, idx) => ({
        id: `sp-${idx}`,
        expense_id: 'e1',
        member_id: s.memberId,
        share_minor: s.shareMinor,
        is_admin_override: false,
      })),
    };

    const balances = computeLiveBalances([a, b, c], [exp]);
    expect(balances.find((x) => x.memberId === 'c')?.netMinor).toBe(0);
    expect(balances.find((x) => x.memberId === 'c')?.consumedMinor).toBe(0);
    expect(balances.find((x) => x.memberId === 'b')?.netMinor).toBe(-500);
    expect(balances.find((x) => x.memberId === 'a')?.netMinor).toBe(500);
  });

  it('Section 9 Scenario: Rajasthan Trip end-to-end math & analytics', () => {
    const trip: Pick<Trip, 'start_date' | 'end_date'> = {
      start_date: '2026-12-01',
      end_date: '2026-12-06',
    };

    const aman = makeMember({ id: 'aman', name: 'Aman', role: 'admin', joined_at: '2026-12-01T08:00:00Z' });
    const riya = makeMember({ id: 'riya', name: 'Riya', joined_at: '2026-12-01T08:00:00Z' });
    const karan = makeMember({ id: 'karan', name: 'Karan', joined_at: '2026-12-01T08:00:00Z' });
    const neha = makeMember({ id: 'neha', name: 'Neha', joined_at: '2026-12-04T09:00:00Z' });
    const members = [aman, riya, karan, neha];

    // 1. Aman pays ₹9,000 Jaipur hotel booking upfront (Day 1, split among Aman, Riya, Karan)
    const hotelSplits = buildExpenseSplits({
      members,
      amountMinor: 900000,
      expenseDate: '2026-12-01T12:00:00Z',
      paidByMemberId: 'aman',
      splitType: 'equal',
      isAdmin: true,
    });

    // 2. Riya pays ₹2,400 dinner on Day 2 (split among Aman, Riya, Karan)
    const dinnerSplits = buildExpenseSplits({
      members,
      amountMinor: 240000,
      expenseDate: '2026-12-02T20:00:00Z',
      paidByMemberId: 'riya',
      splitType: 'equal',
      isAdmin: false,
    });

    // 3. Karan pays ₹1,200 scooter rental on Day 4 (split among all 4 including Neha)
    const scooterSplits = buildExpenseSplits({
      members,
      amountMinor: 120000,
      expenseDate: '2026-12-04T11:00:00Z',
      paidByMemberId: 'karan',
      splitType: 'equal',
      isAdmin: false,
    });

    const expenses: Expense[] = [
      {
        id: 'exp-hotel',
        trip_id: 'raj',
        title: 'Jaipur Hotel Booking',
        amount_minor: 900000,
        category: 'stay',
        expense_date: '2026-12-01T12:00:00Z',
        paid_by_member_id: 'aman',
        split_type: 'equal',
        is_fixed_advance: true,
        created_by_member_id: 'aman',
        version: 1,
        created_at: '2026-12-01T12:00:00Z',
        splits: hotelSplits.map((s, i) => ({
          id: `hs-${i}`,
          expense_id: 'exp-hotel',
          member_id: s.memberId,
          share_minor: s.shareMinor,
          is_admin_override: s.isAdminOverride,
        })),
      },
      {
        id: 'exp-dinner',
        trip_id: 'raj',
        title: 'Jaipur Dinner',
        amount_minor: 240000,
        category: 'food',
        expense_date: '2026-12-02T20:00:00Z',
        paid_by_member_id: 'riya',
        split_type: 'equal',
        is_fixed_advance: false,
        created_by_member_id: 'riya',
        version: 1,
        created_at: '2026-12-02T20:00:00Z',
        splits: dinnerSplits.map((s, i) => ({
          id: `ds-${i}`,
          expense_id: 'exp-dinner',
          member_id: s.memberId,
          share_minor: s.shareMinor,
          is_admin_override: s.isAdminOverride,
        })),
      },
      {
        id: 'exp-scooter',
        trip_id: 'raj',
        title: 'Scooter Rental',
        amount_minor: 120000,
        category: 'transport',
        expense_date: '2026-12-04T11:00:00Z',
        paid_by_member_id: 'karan',
        split_type: 'equal',
        is_fixed_advance: false,
        created_by_member_id: 'karan',
        version: 1,
        created_at: '2026-12-04T11:00:00Z',
        splits: scooterSplits.map((s, i) => ({
          id: `ss-${i}`,
          expense_id: 'exp-scooter',
          member_id: s.memberId,
          share_minor: s.shareMinor,
          is_admin_override: s.isAdminOverride,
        })),
      },
    ];

    const analytics = computeTripAnalytics(trip, members, expenses);

    // Total = 9000 + 2400 + 1200 = ₹12,600 (1,260,000 paise)
    expect(analytics.totalSpendMinor).toBe(1260000);
    expect(analytics.dayWiseSpend).toHaveLength(6);

    // Consumed:
    // Aman: 3000 + 800 + 300 = 4100; Paid: 9000 -> Net = +4900
    // Riya: 3000 + 800 + 300 = 4100; Paid: 2400 -> Net = -1700
    // Karan: 3000 + 800 + 300 = 4100; Paid: 1200 -> Net = -2900
    // Neha: 0 + 0 + 300 = 300; Paid: 0 -> Net = -300
    const byId = new Map(analytics.balances.map((b) => [b.memberId, b]));
    expect(byId.get('aman')?.netMinor).toBe(490000);
    expect(byId.get('riya')?.netMinor).toBe(-170000);
    expect(byId.get('karan')?.netMinor).toBe(-290000);
    expect(byId.get('neha')?.netMinor).toBe(-30000);

    // Minimised settlement: 3 transactions all to Aman summing to ₹4,900
    expect(analytics.settlements).toEqual([
      { fromMemberId: 'karan', fromName: 'Karan', toMemberId: 'aman', toName: 'Aman', amountMinor: 290000 },
      { fromMemberId: 'riya', fromName: 'Riya', toMemberId: 'aman', toName: 'Aman', amountMinor: 170000 },
      { fromMemberId: 'neha', fromName: 'Neha', toMemberId: 'aman', toName: 'Aman', amountMinor: 30000 },
    ]);
  });

  it('handles currency exponents, negative rejection, and signed formatting', () => {
    expect(getCurrencyExponent('JPY')).toBe(0);
    expect(getCurrencyExponent('USD')).toBe(2);
    expect(fromMinorUnits(1234, 'USD')).toBe(12.34);
    expect(formatMinorCurrency(500, 'USD', { showSign: true })).toContain('+$5.00');
    expect(formatMinorCurrency(-500, 'USD')).toContain('-$5.00');
    expect(() => toMinorUnits(-10, 'INR')).toThrow();
  });

  it('treats exact join and leave boundary timestamps as inclusive and rejects bad dates', () => {
    const m = makeMember({
      id: 'm1',
      joined_at: '2026-12-03T10:00:00.000Z',
      left_at: '2026-12-05T18:00:00.000Z',
    });

    expect(isMemberEligibleAtDate(m, '2026-12-03T10:00:00.000Z')).toBe(true);
    expect(isMemberEligibleAtDate(m, '2026-12-05T18:00:00.000Z')).toBe(true);
    expect(isMemberEligibleAtDate(m, '2026-12-03T09:59:59.000Z')).toBe(false);
    expect(isMemberEligibleAtDate(m, '2026-12-05T18:00:01.000Z')).toBe(false);
    expect(() => isMemberEligibleAtDate(m, 'not-a-date')).toThrow();
  });

  it('handles micro-amounts smaller than participant count and deduplicates participants', () => {
    const shares = computeEqualSplit(2, ['a', 'b', 'c', 'a'], 'a');
    expect(shares).toHaveLength(3);
    expect(shares.reduce((sum, s) => sum + s.shareMinor, 0)).toBe(2);
    expect(() => computeEqualSplit(0, ['a'], 'a')).toThrow();
    expect(() => computeEqualSplit(100, [], 'a')).toThrow();
  });

  it('simplifies complex 5-member multi-creditor debts in at most M-1 transactions', () => {
    const settlements = simplifyDebts([
      { memberId: '1', name: 'M1', role: 'admin', status: 'active', paidMinor: 5000, consumedMinor: 1000, netMinor: 4000 },
      { memberId: '2', name: 'M2', role: 'member', status: 'active', paidMinor: 3000, consumedMinor: 1000, netMinor: 2000 },
      { memberId: '3', name: 'M3', role: 'member', status: 'active', paidMinor: 0, consumedMinor: 2500, netMinor: -2500 },
      { memberId: '4', name: 'M4', role: 'member', status: 'active', paidMinor: 0, consumedMinor: 2000, netMinor: -2000 },
      { memberId: '5', name: 'M5', role: 'member', status: 'active', paidMinor: 0, consumedMinor: 1500, netMinor: -1500 },
    ]);

    expect(settlements.length).toBeLessThanOrEqual(4);
    const totalSettled = settlements.reduce((sum, tx) => sum + tx.amountMinor, 0);
    expect(totalSettled).toBe(6000);
  });
});
