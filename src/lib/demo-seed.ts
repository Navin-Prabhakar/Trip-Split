import type { ExpenseCategory, TravelMode } from '@/types/trip';

export const DEMO_MEMBERS_SEED = [
  { name: 'Aman', role: 'admin', joined_at: '2026-12-01T08:00:00.000Z' },
  { name: 'Riya', role: 'member', joined_at: '2026-12-01T08:00:00.000Z' },
  { name: 'Karan', role: 'member', joined_at: '2026-12-01T08:00:00.000Z' },
  { name: 'Neha', role: 'member', joined_at: '2026-12-04T09:00:00.000Z' },
] as const;

export const DEMO_STOPS_SEED: Array<{
  name: string;
  order_index: number;
  arrival_at?: string;
  departure_at?: string;
  duration_minutes?: number;
  travel_mode_from_prev: TravelMode | null;
  notes: string;
}> = [
  {
    name: 'Delhi',
    order_index: 0,
    departure_at: '2026-12-01T06:00:00.000Z',
    travel_mode_from_prev: null,
    notes: 'Board Shatabdi Express from New Delhi Railway Station',
  },
  {
    name: 'Jaipur',
    order_index: 1,
    arrival_at: '2026-12-01T10:30:00.000Z',
    departure_at: '2026-12-03T09:00:00.000Z',
    duration_minutes: 2790,
    travel_mode_from_prev: 'train',
    notes: 'Amber Fort, Hawa Mahal & Chokhi Dhani dinner',
  },
  {
    name: 'Ajmer',
    order_index: 2,
    arrival_at: '2026-12-03T11:30:00.000Z',
    departure_at: '2026-12-03T16:00:00.000Z',
    duration_minutes: 270,
    travel_mode_from_prev: 'car',
    notes: 'Mid-route stop added on Day 3: Dargah Sharif & Ana Sagar Lake',
  },
  {
    name: 'Pushkar',
    order_index: 3,
    arrival_at: '2026-12-03T16:45:00.000Z',
    departure_at: '2026-12-04T18:00:00.000Z',
    duration_minutes: 1515,
    travel_mode_from_prev: 'car',
    notes: 'Neha joins on Day 4 morning; evening ghat walk & scooter ride',
  },
  {
    name: 'Udaipur',
    order_index: 4,
    arrival_at: '2026-12-05T06:30:00.000Z',
    departure_at: '2026-12-06T19:00:00.000Z',
    duration_minutes: 2190,
    travel_mode_from_prev: 'bus',
    notes: 'Lake Pichola boat ride & City Palace before trip close',
  },
];

export const DEMO_EXPENSES_SEED: Array<{
  title: string;
  amount_minor: number;
  category: ExpenseCategory;
  expense_date: string;
  payerName: string;
  is_fixed_advance: boolean;
  isAdminAction: boolean;
}> = [
  {
    title: 'Jaipur Hotel Booking (3 nights)',
    amount_minor: 900000,
    category: 'stay',
    expense_date: '2026-12-01T12:00:00.000Z',
    payerName: 'Aman',
    is_fixed_advance: true,
    isAdminAction: true,
  },
  {
    title: 'Jaipur Dinner',
    amount_minor: 240000,
    category: 'food',
    expense_date: '2026-12-02T20:00:00.000Z',
    payerName: 'Riya',
    is_fixed_advance: false,
    isAdminAction: false,
  },
  {
    title: 'Pushkar Scooter Rental',
    amount_minor: 120000,
    category: 'transport',
    expense_date: '2026-12-04T11:00:00.000Z',
    payerName: 'Karan',
    is_fixed_advance: false,
    isAdminAction: false,
  },
];
