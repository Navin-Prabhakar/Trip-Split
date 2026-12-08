import {
  BedDouble,
  Bike,
  Bus,
  Car,
  Compass,
  Footprints,
  Package,
  Plane,
  ShoppingBag,
  TrainFront,
  Utensils,
} from 'lucide-react';
import type { ExpenseCategory, TravelMode } from '@/types/trip';

export const CURRENCIES = [
  'INR',
  'USD',
  'EUR',
  'GBP',
  'SGD',
  'AED',
  'THB',
  'JPY',
] as const;

export const TRAVEL_MODES: Array<{
  value: TravelMode;
  label: string;
  icon: typeof Car;
  color: string;
}> = [
  { value: 'car', label: 'Car / Cab', icon: Car, color: '#4f46e5' },
  { value: 'bus', label: 'Bus', icon: Bus, color: '#0ea5e9' },
  { value: 'train', label: 'Train', icon: TrainFront, color: '#059669' },
  { value: 'flight', label: 'Flight', icon: Plane, color: '#9333ea' },
  { value: 'bike', label: 'Bike', icon: Bike, color: '#f59e0b' },
  { value: 'walking', label: 'Walking', icon: Footprints, color: '#64748b' },
];

export const MODE_COLOR_MAP: Record<TravelMode, string> = {
  car: '#4f46e5',
  bus: '#0ea5e9',
  train: '#059669',
  flight: '#9333ea',
  bike: '#f59e0b',
  walking: '#64748b',
};

export const CATEGORY_META: Array<{
  value: ExpenseCategory;
  label: string;
  icon: typeof BedDouble;
  badgeClass: string;
  chartColor: string;
}> = [
  {
    value: 'stay',
    label: 'Stay',
    icon: BedDouble,
    badgeClass: 'bg-indigo-50 text-indigo-700',
    chartColor: '#4f46e5',
  },
  {
    value: 'food',
    label: 'Food',
    icon: Utensils,
    badgeClass: 'bg-amber-50 text-amber-800',
    chartColor: '#f59e0b',
  },
  {
    value: 'transport',
    label: 'Transport',
    icon: Car,
    badgeClass: 'bg-sky-50 text-sky-700',
    chartColor: '#0ea5e9',
  },
  {
    value: 'activities',
    label: 'Activities',
    icon: Compass,
    badgeClass: 'bg-emerald-50 text-emerald-700',
    chartColor: '#10b981',
  },
  {
    value: 'shopping',
    label: 'Shopping',
    icon: ShoppingBag,
    badgeClass: 'bg-pink-50 text-pink-700',
    chartColor: '#ec4899',
  },
  {
    value: 'other',
    label: 'Other',
    icon: Package,
    badgeClass: 'bg-slate-100 text-slate-700',
    chartColor: '#64748b',
  },
];
