'use client';

import { useState } from 'react';
import { Settings } from 'lucide-react';
import type { Trip } from '@/types/trip';
import { CURRENCIES } from '@/lib/constants';
import { authHeadersForTrip } from '@/lib/client-session';

interface TripSettingsCardProps {
  trip: Trip;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
}

export function TripSettingsCard({
  trip,
  onRefresh,
  onError,
}: TripSettingsCardProps) {
  const [tripName, setTripName] = useState(trip.name);
  const [origin, setOrigin] = useState(trip.origin);
  const [destination, setDestination] = useState(trip.destination);
  const [startDate, setStartDate] = useState(trip.start_date.slice(0, 10));
  const [endDate, setEndDate] = useState(trip.end_date.slice(0, 10));
  const [baseCurrency, setBaseCurrency] = useState(trip.base_currency);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const handleSaveTripSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsSaved(false);
    setSavingSettings(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...authHeadersForTrip(trip.id),
        },
        body: JSON.stringify({
          name: tripName,
          origin,
          destination,
          start_date: startDate,
          end_date: endDate,
          base_currency: baseCurrency,
          expectedVersion: trip.version,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        onError(json.error || 'Failed to update trip settings.');
        await onRefresh();
        return;
      }
      setSettingsSaved(true);
      await onRefresh();
      setTimeout(() => setSettingsSaved(false), 2500);
    } catch {
      onError('Network error while saving settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
        <Settings className="h-4 w-4 text-indigo-600" aria-hidden="true" />
        Trip Settings (Admin)
      </h3>
      <form onSubmit={handleSaveTripSettings} className="mt-4 space-y-3">
        <div>
          <label
            htmlFor="settings-trip-name"
            className="mb-1 block text-xs font-medium text-slate-700"
          >
            Trip Name
          </label>
          <input
            id="settings-trip-name"
            type="text"
            required
            value={tripName}
            onChange={(e) => setTripName(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="settings-origin"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Origin
            </label>
            <input
              id="settings-origin"
              type="text"
              required
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="settings-destination"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Destination
            </label>
            <input
              id="settings-destination"
              type="text"
              required
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label
              htmlFor="settings-start"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Start Date
            </label>
            <input
              id="settings-start"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="settings-end"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              End Date
            </label>
            <input
              id="settings-end"
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="settings-currency"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Currency
            </label>
            <select
              id="settings-currency"
              value={baseCurrency}
              onChange={(e) => setBaseCurrency(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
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
          disabled={savingSettings}
          className="min-h-11 w-full rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
        >
          {savingSettings
            ? 'Saving...'
            : settingsSaved
              ? 'Settings Saved!'
              : 'Save Trip Settings'}
        </button>
      </form>
    </section>
  );
}
