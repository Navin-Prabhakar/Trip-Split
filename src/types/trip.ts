export type MemberRole = 'admin' | 'member';
export type MemberStatus = 'active' | 'left';
export type TripStatus = 'active' | 'closed';

export type TravelMode =
  | 'car'
  | 'bus'
  | 'train'
  | 'flight'
  | 'bike'
  | 'walking';

export type ExpenseCategory =
  | 'stay'
  | 'food'
  | 'transport'
  | 'activities'
  | 'shopping'
  | 'other';

export type SplitType = 'equal' | 'exact';

export interface Trip {
  id: string;
  join_code: string;
  name: string;
  origin: string;
  destination: string;
  start_date: string; // YYYY-MM-DD or ISO
  end_date: string;   // YYYY-MM-DD or ISO
  base_currency: string;
  status: TripStatus;
  version: number;
  created_at: string;
}

export interface Member {
  id: string;
  trip_id: string;
  name: string;
  role: MemberRole;
  status: MemberStatus;
  joined_at: string;       // ISO timestamp
  left_at: string | null;  // ISO timestamp when marked inactive/left
  created_at: string;
}

export interface Stop {
  id: string;
  trip_id: string;
  name: string;
  order_index: number;
  arrival_at: string | null;
  departure_at: string | null;
  duration_minutes: number | null;
  notes: string | null;
  travel_mode_from_prev: TravelMode | null;
  latitude: number | null;
  longitude: number | null;
  version: number;
  created_at: string;
}

export interface ExpenseSplit {
  id: string;
  expense_id: string;
  member_id: string;
  share_minor: number;
  is_admin_override: boolean;
}

export interface Expense {
  id: string;
  trip_id: string;
  title: string;
  amount_minor: number;
  category: ExpenseCategory;
  expense_date: string; // ISO timestamp
  paid_by_member_id: string;
  split_type: SplitType;
  is_fixed_advance: boolean;
  created_by_member_id: string | null;
  version: number;
  created_at: string;
  splits: ExpenseSplit[];
}

export interface TripBundle {
  trip: Trip;
  members: Member[];
  stops: Stop[];
  expenses: Expense[];
}

export interface MemberBalance {
  memberId: string;
  name: string;
  role: MemberRole;
  status: MemberStatus;
  paidMinor: number;
  consumedMinor: number;
  netMinor: number; // > 0 means owed money; < 0 means owes money
}

export interface SettlementTransaction {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amountMinor: number;
}

export interface CategoryBreakdownItem {
  category: ExpenseCategory;
  amountMinor: number;
  percentage: number;
  count: number;
}

export interface DayWiseSpendItem {
  date: string; // YYYY-MM-DD
  label: string;
  amountMinor: number;
  cumulativeMinor: number;
}

export interface TripAnalytics {
  totalSpendMinor: number;
  perPersonAverageMinor: number;
  expenseCount: number;
  memberCount: number;
  categoryBreakdown: CategoryBreakdownItem[];
  dayWiseSpend: DayWiseSpendItem[];
  balances: MemberBalance[];
  settlements: SettlementTransaction[];
  rawDirectDebtCount: number;
}
