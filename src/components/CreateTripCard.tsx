'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, PlusCircle } from 'lucide-react';
import type { TripBundle } from '@/types/trip';
import { apiRequest } from '@/lib/api-client';
import { persistTripSession } from '@/lib/client-session';
import { CURRENCIES } from '@/lib/constants';
import { plusDaysIso, todayIso } from '@/lib/date-utils';
import { StatusAlert } from '@/components/StatusAlert';

export function CreateTripCard() {
  const router = useRouter();
  const [tripName, setTripName] = useState('');
  const [creatorName, setCreatorName] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(() => plusDaysIso(4));
  const [baseCurrency, setBaseCurrency] = useState('INR');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);

    const res = await apiRequest<{
      bundle?: TripBundle;
      currentMember?: { id: string; name: string };
      sessionToken?: string;
      error?: string;
    }>('/api/trips', {
      method: 'POST',
      body: {
        name: tripName,
        creator_name: creatorName,
        origin,
        destination,
        start_date: startDate,
        end_date: endDate,
        base_currency: baseCurrency,
      },
      fallbackError: 'Could not create trip.',
    });

    setCreating(false);

    if (!res.ok || !res.data.bundle || !res.data.currentMember || !res.data.sessionToken) {
      setError(res.ok ? 'Could not create trip.' : res.error);
      return;
    }

    persistTripSession({
      trip: res.data.bundle.trip,
      member: res.data.currentMember,
      sessionToken: res.data.sessionToken,
    });
    router.push(`/trip/${res.data.bundle.trip.id}`);
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
        <PlusCircle className="h-5 w-5 text-indigo-600" aria-hidden="true" />
        Create a New Trip
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        You&apos;ll start as the Trip Admin and get a shareable invite link &amp; code.
      </p>

      <StatusAlert message={error} className="mt-4" />

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="trip-name" className="mb-1 block text-sm font-medium text-slate-700">
              Trip Name
            </label>
            <input
              id="trip-name"
              name="trip_name"
              type="text"
              required
              value={tripName}
              onChange={(e) => setTripName(e.target.value)}
              placeholder="e.g. Rajasthan Trip"
              className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="creator-name" className="mb-1 block text-sm font-medium text-slate-700">
              Your Name (Admin)
            </label>
            <input
              id="creator-name"
              name="creator_name"
              type="text"
              required
              value={creatorName}
              onChange={(e) => setCreatorName(e.target.value)}
              placeholder="e.g. Aman"
              className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="trip-origin" className="mb-1 block text-sm font-medium text-slate-700">
              Origin
            </label>
            <input
              id="trip-origin"
              name="origin"
              type="text"
              required
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              placeholder="e.g. Delhi"
              className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="trip-destination" className="mb-1 block text-sm font-medium text-slate-700">
              Destination
            </label>
            <input
              id="trip-destination"
              name="destination"
              type="text"
              required
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g. Udaipur"
              className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="start-date" className="mb-1 block text-sm font-medium text-slate-700">
              Start Date
            </label>
            <input
              id="start-date"
              name="start_date"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="end-date" className="mb-1 block text-sm font-medium text-slate-700">
              End Date
            </label>
            <input
              id="end-date"
              name="end_date"
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="base-currency" className="mb-1 block text-sm font-medium text-slate-700">
              Currency
            </label>
            <select
              id="base-currency"
              name="base_currency"
              value={baseCurrency}
              onChange={(e) => setBaseCurrency(e.target.value)}
              className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {CURRENCIES.map((cur) => (
                <option key={cur} value={cur}>
                  {cur}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={creating}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
        >
          {creating ? 'Creating Trip...' : 'Create Trip & Get Invite Link'}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
