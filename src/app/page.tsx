'use client';

import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Compass,
  MapPin,
  PlusCircle,
  Receipt,
  Scale,
  Sparkles,
  Users,
} from 'lucide-react';
import { CURRENCIES } from '@/lib/constants';
import { extractJoinCode, plusDaysIso, todayIso } from '@/lib/date-utils';
import {
  getRecentTrips,
  recordRecentTrip,
  saveDemoSessions,
  saveStoredSession,
  type DemoMemberSession,
  type RecentTripEntry,
} from '@/lib/client-session';
import type { TripBundle } from '@/types/trip';

export default function HomePage() {
  const router = useRouter();

  // Create Trip Form
  const [tripName, setTripName] = useState('');
  const [creatorName, setCreatorName] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(() => plusDaysIso(4));
  const [baseCurrency, setBaseCurrency] = useState('INR');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Join Trip Form
  const [joinInput, setJoinInput] = useState('');
  const [joinName, setJoinName] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [launchingDemo, setLaunchingDemo] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  const recentTripsSnapshot = useSyncExternalStore(
    (callback) => {
      window.addEventListener('storage', callback);
      return () => window.removeEventListener('storage', callback);
    },
    () => JSON.stringify(getRecentTrips()),
    () => '[]'
  );
  const recentTrips: RecentTripEntry[] = JSON.parse(recentTripsSnapshot);

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const res = await fetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: tripName,
          creator_name: creatorName,
          origin,
          destination,
          start_date: startDate,
          end_date: endDate,
          base_currency: baseCurrency,
        }),
      });
      const json = (await res.json()) as {
        bundle?: TripBundle;
        currentMember?: { id: string; name: string };
        sessionToken?: string;
        error?: string;
      };
      if (!res.ok || !json.bundle || !json.currentMember || !json.sessionToken) {
        setCreateError(json.error || 'Could not create trip.');
        return;
      }

      const trip = json.bundle.trip;
      saveStoredSession({
        tripId: trip.id,
        memberId: json.currentMember.id,
        sessionToken: json.sessionToken,
        memberName: json.currentMember.name,
      });
      recordRecentTrip({
        id: trip.id,
        join_code: trip.join_code,
        name: trip.name,
        origin: trip.origin,
        destination: trip.destination,
      });

      router.push(`/trip/${trip.id}`);
    } catch {
      setCreateError('Network error while creating trip.');
    } finally {
      setCreating(false);
    }
  };

  const handleLaunchDemo = async () => {
    setDemoError(null);
    setLaunchingDemo(true);
    try {
      const res = await fetch('/api/demo', { method: 'POST' });
      const json = (await res.json()) as {
        bundle?: TripBundle;
        currentMember?: { id: string; name: string };
        sessionToken?: string;
        demoSessions?: DemoMemberSession[];
        error?: string;
      };
      if (!res.ok || !json.bundle || !json.currentMember || !json.sessionToken) {
        setDemoError(json.error || 'Could not create demo trip.');
        return;
      }

      const trip = json.bundle.trip;
      saveStoredSession({
        tripId: trip.id,
        memberId: json.currentMember.id,
        sessionToken: json.sessionToken,
        memberName: json.currentMember.name,
      });
      if (json.demoSessions) {
        saveDemoSessions(trip.id, json.demoSessions);
      }
      recordRecentTrip({
        id: trip.id,
        join_code: trip.join_code,
        name: trip.name,
        origin: trip.origin,
        destination: trip.destination,
      });

      router.push(`/trip/${trip.id}`);
    } catch {
      setDemoError('Network error while launching demo.');
    } finally {
      setLaunchingDemo(false);
    }
  };

  const handleJoinTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    const code = extractJoinCode(joinInput);
    if (!code || !joinName.trim()) {
      setJoinError('Enter both a trip join code/link and your name.');
      return;
    }

    setJoining(true);
    try {
      const res = await fetch(`/api/trips/${encodeURIComponent(code)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: joinName.trim() }),
      });
      const json = (await res.json()) as {
        bundle?: TripBundle;
        member?: { id: string; name: string };
        sessionToken?: string;
        error?: string;
      };
      if (!res.ok || !json.bundle || !json.member || !json.sessionToken) {
        setJoinError(json.error || 'Could not join trip.');
        return;
      }

      const trip = json.bundle.trip;
      saveStoredSession({
        tripId: trip.id,
        memberId: json.member.id,
        sessionToken: json.sessionToken,
        memberName: json.member.name,
      });
      recordRecentTrip({
        id: trip.id,
        join_code: trip.join_code,
        name: trip.name,
        origin: trip.origin,
        destination: trip.destination,
      });

      router.push(`/trip/${trip.id}`);
    } catch {
      setJoinError('Network error while joining trip.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-slate-50">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>
      {/* Top Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div
              aria-hidden="true"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs"
            >
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">
                TripSplit
              </span>
              <p className="text-xs text-slate-600">
                Multi-Stop Planner &amp; Smart Settlement
              </p>
            </div>
          </div>
          <span className="hidden rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 sm:inline-flex">
            Real-Time Collaborative
          </span>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12"
      >
        {/* Hero */}
        <section className="mx-auto max-w-3xl text-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Plan Multi-Stop Trips.{' '}
            <span className="text-indigo-600">Settle Every Rupee Fairly.</span>
          </h1>
          <p className="mt-3 text-sm text-slate-600 sm:text-base">
            Collaborate on shared itineraries with per-leg travel modes, track late joiners and early leavers automatically, and close your trip with minimised settlements.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 text-left sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <MapPin className="h-4 w-4 text-indigo-600" />
              <p className="mt-1.5 text-xs font-semibold text-slate-900">01 Plan</p>
              <p className="text-[11px] text-slate-500">Multi-stop routes & modes</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <Users className="h-4 w-4 text-indigo-600" />
              <p className="mt-1.5 text-xs font-semibold text-slate-900">02 Collaborate</p>
              <p className="text-[11px] text-slate-500">Join or leave mid-trip</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <Receipt className="h-4 w-4 text-indigo-600" />
              <p className="mt-1.5 text-xs font-semibold text-slate-900">03 Track</p>
              <p className="text-[11px] text-slate-500">Equal, exact & fixed costs</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <Scale className="h-4 w-4 text-indigo-600" />
              <p className="mt-1.5 text-xs font-semibold text-slate-900">04 Settle</p>
              <p className="text-[11px] text-slate-500">Minimal transactions</p>
            </div>
          </div>
        </section>

        {/* 1-Click Pre-Filled Demo Banner */}
        <section className="mt-8 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-600 to-indigo-700 p-5 text-white shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold">
                <Sparkles className="h-3.5 w-3.5" />
                Pre-Filled Evaluator Demo
              </span>
              <h2 className="mt-2 text-lg font-bold">
                Try the Rajasthan Trip Walkthrough (Delhi → Jaipur → Ajmer → Pushkar → Udaipur)
              </h2>
              <p className="mt-1 text-xs text-indigo-100 sm:text-sm">
                Pre-loads 5 stops, mixed travel modes, fixed hotel cost, and Neha joining late on Day 4—ready to inspect &amp; close.
              </p>
              {demoError && (
                <p className="mt-2 text-xs font-semibold text-rose-200">
                  {demoError}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={launchingDemo}
              onClick={handleLaunchDemo}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-indigo-700 shadow-xs transition hover:bg-indigo-50 disabled:opacity-60"
            >
              {launchingDemo ? 'Launching Demo...' : 'Launch Demo Trip'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* Create & Join Forms */}
        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          {/* Create Trip Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <PlusCircle className="h-5 w-5 text-indigo-600" />
              Create a New Trip
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              You&apos;ll start as the Trip Admin and get a shareable invite link & code.
            </p>

            {createError && (
              <div
                role="alert"
                aria-live="polite"
                className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
              >
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateTrip} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="trip-name"
                    className="mb-1 block text-sm font-medium text-slate-700"
                  >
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
                  <label
                    htmlFor="creator-name"
                    className="mb-1 block text-sm font-medium text-slate-700"
                  >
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
                  <label
                    htmlFor="trip-origin"
                    className="mb-1 block text-sm font-medium text-slate-700"
                  >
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
                  <label
                    htmlFor="trip-destination"
                    className="mb-1 block text-sm font-medium text-slate-700"
                  >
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
                  <label
                    htmlFor="start-date"
                    className="mb-1 block text-sm font-medium text-slate-700"
                  >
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
                  <label
                    htmlFor="end-date"
                    className="mb-1 block text-sm font-medium text-slate-700"
                  >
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
                  <label
                    htmlFor="base-currency"
                    className="mb-1 block text-sm font-medium text-slate-700"
                  >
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
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>

          {/* Join Trip & Recent Trips Card */}
          <div className="flex flex-col gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <Users className="h-5 w-5 text-indigo-600" />
                Join an Ongoing Trip
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Paste a trip invite link or join code. Your join timestamp is saved so past costs stay protected.
              </p>

              {joinError && (
                <div
                  role="alert"
                  aria-live="polite"
                  className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
                >
                  {joinError}
                </div>
              )}

              <form onSubmit={handleJoinTrip} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="join-code"
                    className="mb-1 block text-sm font-medium text-slate-700"
                  >
                    Join Code or Invite Link
                  </label>
                  <input
                    id="join-code"
                    name="join_code"
                    type="text"
                    required
                    value={joinInput}
                    onChange={(e) => setJoinInput(e.target.value)}
                    placeholder="e.g. RAJA-7K4M or https://.../join/RAJA-7K4M"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="join-name"
                    className="mb-1 block text-sm font-medium text-slate-700"
                  >
                    Your Name
                  </label>
                  <input
                    id="join-name"
                    name="join_name"
                    type="text"
                    required
                    value={joinName}
                    onChange={(e) => setJoinName(e.target.value)}
                    placeholder="e.g. Neha"
                    className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={joining}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
                >
                  {joining ? 'Joining...' : 'Join Trip'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>

            {/* Recent Trips */}
            <div className="flex-1 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">
                Recent Trips on This Device
              </h2>
              {recentTrips.length === 0 ? (
                <p className="mt-3 text-sm text-slate-600">
                  Trips you create or join will appear here for 1-tap access.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {recentTrips.map((t) => (
                    <li key={t.id} className="py-2.5 first:pt-0 last:pb-0">
                      <Link
                        href={`/trip/${t.id}`}
                        className="flex items-center justify-between gap-3 rounded-xl p-2 transition hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {t.name}
                          </p>
                          <p className="truncate text-xs text-slate-600">
                            {t.origin} → {t.destination} ·{' '}
                            <span className="font-mono">{t.join_code}</span>
                          </p>
                        </div>
                        <ArrowRight
                          className="h-4 w-4 shrink-0 text-slate-500"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
