import type {
  CategoryBreakdownItem,
  DayWiseSpendItem,
  Expense,
  ExpenseCategory,
  Member,
  MemberBalance,
  SettlementTransaction,
  Trip,
  TripAnalytics,
} from '@/types/trip';

const ZERO_DECIMAL_CURRENCIES = new Set(['JPY', 'KRW', 'VND', 'IDR']);

export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'stay',
  'food',
  'transport',
  'activities',
  'shopping',
  'other',
] as const;

export function getCurrencyExponent(currency: string): number {
  return ZERO_DECIMAL_CURRENCIES.has(currency.toUpperCase()) ? 0 : 2;
}

/**
 * Converts a major-unit currency amount (e.g. 123.45 INR) to exact integer minor units (12345 paise).
 */
export function toMinorUnits(amountMajor: number, currency = 'INR'): number {
  if (!Number.isFinite(amountMajor) || amountMajor < 0) {
    throw new Error('Amount must be a finite non-negative number.');
  }
  const factor = 10 ** getCurrencyExponent(currency);
  return Math.round((amountMajor + Number.EPSILON) * factor);
}

/**
 * Converts integer minor units back to a numeric major-unit value.
 */
export function fromMinorUnits(amountMinor: number, currency = 'INR'): number {
  const factor = 10 ** getCurrencyExponent(currency);
  return amountMinor / factor;
}

/**
 * Formats integer minor units with currency symbol and proper decimal precision.
 */
export function formatMinorCurrency(
  amountMinor: number,
  currency = 'INR',
  options?: { showSign?: boolean }
): string {
  const exponent = getCurrencyExponent(currency);
  const major = fromMinorUnits(amountMinor, currency);
  const absFormatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: exponent,
    maximumFractionDigits: exponent,
  }).format(Math.abs(major));

  if (amountMinor < 0) {
    return `-${absFormatted}`;
  }
  if (options?.showSign && amountMinor > 0) {
    return `+${absFormatted}`;
  }
  return absFormatted;
}

/**
 * Checks whether a member was active at the given expense timestamp:
 * joined_at <= expenseDate AND (left_at === null || left_at >= expenseDate).
 */
export function isMemberEligibleAtDate(
  member: Pick<Member, 'joined_at' | 'left_at'>,
  expenseDate: string
): boolean {
  const expMs = new Date(expenseDate).getTime();
  const joinedMs = new Date(member.joined_at).getTime();
  if (Number.isNaN(expMs) || Number.isNaN(joinedMs)) {
    throw new Error('Invalid date provided for member eligibility check.');
  }
  if (joinedMs > expMs) {
    return false;
  }
  if (member.left_at) {
    const leftMs = new Date(member.left_at).getTime();
    if (Number.isNaN(leftMs)) {
      throw new Error('Invalid left_at timestamp on member.');
    }
    if (leftMs < expMs) {
      return false;
    }
  }
  return true;
}

/**
 * Returns members eligible by default at `expenseDate`, plus any explicitly overridden IDs
 * if allowed by Admin.
 */
export function getEligibleMembersForExpense(
  members: Member[],
  expenseDate: string,
  options?: {
    adminOverrideIds?: string[];
    isAdmin?: boolean;
  }
): {
  eligibleIds: string[];
  excludedIds: string[];
  overrideAppliedIds: string[];
} {
  const overrideSet = new Set(
    options?.isAdmin ? (options.adminOverrideIds ?? []) : []
  );

  const eligibleIds: string[] = [];
  const excludedIds: string[] = [];
  const overrideAppliedIds: string[] = [];

  for (const member of members) {
    const naturallyEligible = isMemberEligibleAtDate(member, expenseDate);
    if (naturallyEligible) {
      eligibleIds.push(member.id);
    } else if (overrideSet.has(member.id)) {
      eligibleIds.push(member.id);
      overrideAppliedIds.push(member.id);
    } else {
      excludedIds.push(member.id);
    }
  }

  return { eligibleIds, excludedIds, overrideAppliedIds };
}

export interface ComputedSplitShare {
  memberId: string;
  shareMinor: number;
  isAdminOverride: boolean;
}

/**
 * Deterministically splits `amountMinor` equally among unique `participantIds`.
 * Remainder minor units (+1) are distributed deterministically (non-payers first, sorted by ID)
 * so that sum(shareMinor) === amountMinor ALWAYS.
 */
export function computeEqualSplit(
  amountMinor: number,
  participantIds: string[],
  paidByMemberId: string,
  overrideMemberIds: ReadonlySet<string> = new Set()
): ComputedSplitShare[] {
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
    throw new Error('Expense amount must be a positive integer in minor units.');
  }

  const uniqueIds = Array.from(new Set(participantIds));
  if (uniqueIds.length === 0) {
    throw new Error('At least one participant is required for an expense split.');
  }

  // Deterministic ordering: non-payers sorted by ID first, payer last
  const ordered = [...uniqueIds].sort((a, b) => {
    if (a === paidByMemberId && b !== paidByMemberId) return 1;
    if (b === paidByMemberId && a !== paidByMemberId) return -1;
    return a.localeCompare(b);
  });

  const n = ordered.length;
  const baseShare = Math.floor(amountMinor / n);
  const remainder = amountMinor % n;

  return ordered.map((memberId, index) => ({
    memberId,
    shareMinor: baseShare + (index < remainder ? 1 : 0),
    isAdminOverride: overrideMemberIds.has(memberId),
  }));
}

/**
 * Validates and normalizes an exact-amount split. Throws if shares are invalid or do not
 * sum strictly to `amountMinor`.
 */
export function validateExactSplit(
  amountMinor: number,
  shares: Array<{ memberId: string; shareMinor: number }>,
  overrideMemberIds: ReadonlySet<string> = new Set()
): ComputedSplitShare[] {
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
    throw new Error('Expense amount must be a positive integer in minor units.');
  }
  if (shares.length === 0) {
    throw new Error('At least one participant share is required.');
  }

  const seen = new Set<string>();
  let total = 0;

  const result: ComputedSplitShare[] = shares.map((item) => {
    if (seen.has(item.memberId)) {
      throw new Error(`Duplicate participant in exact split: ${item.memberId}`);
    }
    seen.add(item.memberId);

    if (!Number.isInteger(item.shareMinor) || item.shareMinor < 0) {
      throw new Error('Exact split shares must be non-negative integers in minor units.');
    }
    total += item.shareMinor;

    return {
      memberId: item.memberId,
      shareMinor: item.shareMinor,
      isAdminOverride: overrideMemberIds.has(item.memberId),
    };
  });

  if (total !== amountMinor) {
    throw new Error(
      `Exact split total (${total}) does not match expense total (${amountMinor}).`
    );
  }

  return result;
}

/**
 * Validates participant eligibility against late-joiner/early-leaver rules and computes
 * final splits for either equal or exact split mode.
 */
export function buildExpenseSplits(params: {
  members: Member[];
  amountMinor: number;
  expenseDate: string;
  paidByMemberId: string;
  splitType: 'equal' | 'exact';
  selectedParticipantIds?: string[];
  exactShares?: Array<{ memberId: string; shareMinor: number }>;
  adminOverrideIds?: string[];
  isAdmin: boolean;
}): ComputedSplitShare[] {
  const {
    members,
    amountMinor,
    expenseDate,
    paidByMemberId,
    splitType,
    selectedParticipantIds,
    exactShares,
    adminOverrideIds = [],
    isAdmin,
  } = params;

  const memberMap = new Map(members.map((m) => [m.id, m]));
  if (!memberMap.has(paidByMemberId)) {
    throw new Error('Payer must be a member of the trip.');
  }

  const overrideSet = new Set(adminOverrideIds);

  const requestedIds =
    splitType === 'exact'
      ? (exactShares ?? []).map((s) => s.memberId)
      : selectedParticipantIds && selectedParticipantIds.length > 0
        ? selectedParticipantIds
        : getEligibleMembersForExpense(members, expenseDate).eligibleIds;

  const validatedOverrides = new Set<string>();

  for (const id of requestedIds) {
    const member = memberMap.get(id);
    if (!member) {
      throw new Error(`Unknown participant ID: ${id}`);
    }
    const eligible = isMemberEligibleAtDate(member, expenseDate);
    if (!eligible) {
      if (!isAdmin || !overrideSet.has(id)) {
        throw new Error(
          `${member.name} was not active in the trip on ${expenseDate.slice(0, 10)}. Only a Trip Admin can explicitly include them.`
        );
      }
      validatedOverrides.add(id);
    }
  }

  if (splitType === 'equal') {
    return computeEqualSplit(
      amountMinor,
      requestedIds,
      paidByMemberId,
      validatedOverrides
    );
  }

  return validateExactSplit(amountMinor, exactShares ?? [], validatedOverrides);
}

/**
 * Computes running net balances for every member in the trip.
 * Self-payments are handled automatically because netMinor = paidMinor - consumedMinor.
 */
export function computeLiveBalances(
  members: Member[],
  expenses: Expense[]
): MemberBalance[] {
  const balanceMap = new Map<string, MemberBalance>();

  for (const m of members) {
    balanceMap.set(m.id, {
      memberId: m.id,
      name: m.name,
      role: m.role,
      status: m.status,
      paidMinor: 0,
      consumedMinor: 0,
      netMinor: 0,
    });
  }

  for (const expense of expenses) {
    const payer = balanceMap.get(expense.paid_by_member_id);
    if (payer) {
      payer.paidMinor += expense.amount_minor;
    }
    for (const split of expense.splits) {
      const participant = balanceMap.get(split.member_id);
      if (participant) {
        participant.consumedMinor += split.share_minor;
      }
    }
  }

  const result: MemberBalance[] = [];
  for (const entry of balanceMap.values()) {
    entry.netMinor = entry.paidMinor - entry.consumedMinor;
    result.push(entry);
  }

  return result.sort((a, b) => b.netMinor - a.netMinor || a.name.localeCompare(b.name));
}

/**
 * Minimises settlement transactions (debt simplification) via greedy matching
 * of largest creditor and largest debtor. Automatically cancels circular debts (A->B->C->A).
 */
export function simplifyDebts(balances: MemberBalance[]): SettlementTransaction[] {
  const creditors = balances
    .filter((b) => b.netMinor > 0)
    .map((b) => ({ memberId: b.memberId, name: b.name, remaining: b.netMinor }))
    .sort((a, b) => b.remaining - a.remaining || a.memberId.localeCompare(b.memberId));

  const debtors = balances
    .filter((b) => b.netMinor < 0)
    .map((b) => ({ memberId: b.memberId, name: b.name, remaining: -b.netMinor }))
    .sort((a, b) => b.remaining - a.remaining || a.memberId.localeCompare(b.memberId));

  const settlements: SettlementTransaction[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const transferMinor = Math.min(debtor.remaining, creditor.remaining);

    if (transferMinor > 0) {
      settlements.push({
        fromMemberId: debtor.memberId,
        fromName: debtor.name,
        toMemberId: creditor.memberId,
        toName: creditor.name,
        amountMinor: transferMinor,
      });
    }

    debtor.remaining -= transferMinor;
    creditor.remaining -= transferMinor;

    if (debtor.remaining === 0) i++;
    if (creditor.remaining === 0) j++;
  }

  return settlements;
}

function computeCategoryBreakdown(
  expenses: Expense[],
  totalSpendMinor: number
): CategoryBreakdownItem[] {
  const catTotals = new Map<ExpenseCategory, { amountMinor: number; count: number }>();
  for (const cat of EXPENSE_CATEGORIES) {
    catTotals.set(cat, { amountMinor: 0, count: 0 });
  }
  for (const exp of expenses) {
    const current = catTotals.get(exp.category) ?? { amountMinor: 0, count: 0 };
    current.amountMinor += exp.amount_minor;
    current.count += 1;
    catTotals.set(exp.category, current);
  }

  return Array.from(catTotals.entries())
    .map(([category, stats]) => ({
      category,
      amountMinor: stats.amountMinor,
      count: stats.count,
      percentage:
        totalSpendMinor > 0
          ? Number(((stats.amountMinor / totalSpendMinor) * 100).toFixed(1))
          : 0,
    }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.amountMinor - a.amountMinor);
}

function computeDayWiseSpend(
  trip: Pick<Trip, 'start_date' | 'end_date'>,
  expenses: Expense[]
): DayWiseSpendItem[] {
  const dayMap = new Map<string, number>();
  for (const exp of expenses) {
    const dateKey = exp.expense_date.slice(0, 10);
    dayMap.set(dateKey, (dayMap.get(dateKey) ?? 0) + exp.amount_minor);
  }

  const startDay = trip.start_date.slice(0, 10);
  const endDay = trip.end_date.slice(0, 10);
  if (startDay && endDay && startDay <= endDay) {
    const cursor = new Date(`${startDay}T00:00:00Z`);
    const end = new Date(`${endDay}T00:00:00Z`);
    for (let safety = 0; cursor <= end && safety < 90; safety++) {
      const key = cursor.toISOString().slice(0, 10);
      if (!dayMap.has(key)) dayMap.set(key, 0);
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }

  let runningTotal = 0;
  return Array.from(dayMap.keys())
    .sort()
    .map((date) => {
      const amountMinor = dayMap.get(date) ?? 0;
      runningTotal += amountMinor;
      const parsed = new Date(`${date}T00:00:00Z`);
      const label = Number.isNaN(parsed.getTime())
        ? date
        : parsed.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            timeZone: 'UTC',
          });
      return { date, label, amountMinor, cumulativeMinor: runningTotal };
    });
}

function countRawDirectDebts(expenses: Expense[]): number {
  const directPairs = new Set<string>();
  for (const exp of expenses) {
    for (const split of exp.splits) {
      if (split.member_id !== exp.paid_by_member_id && split.share_minor > 0) {
        directPairs.add(`${split.member_id}->${exp.paid_by_member_id}`);
      }
    }
  }
  return directPairs.size;
}

/**
 * Computes comprehensive end-of-trip analytics for charts and settlement display.
 */
export function computeTripAnalytics(
  trip: Pick<Trip, 'start_date' | 'end_date'>,
  members: Member[],
  expenses: Expense[]
): TripAnalytics {
  const totalSpendMinor = expenses.reduce((sum, e) => sum + e.amount_minor, 0);
  const memberCount = members.length;
  const perPersonAverageMinor =
    memberCount > 0 ? Math.round(totalSpendMinor / memberCount) : 0;

  const balances = computeLiveBalances(members, expenses);

  return {
    totalSpendMinor,
    perPersonAverageMinor,
    expenseCount: expenses.length,
    memberCount,
    categoryBreakdown: computeCategoryBreakdown(expenses, totalSpendMinor),
    dayWiseSpend: computeDayWiseSpend(trip, expenses),
    balances,
    settlements: simplifyDebts(balances),
    rawDirectDebtCount: countRawDirectDebts(expenses),
  };
}
