'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Calendar, MapPin, Users } from 'lucide-react';
import type { TripBundle } from '@/types/trip';
import { apiRequest } from '@/lib/api-client';
import {
  getStoredSession,
  persistTripSession,
  type StoredTripSession,
} from '@/lib/client-session';
import { toLocalDatetimeInput } from '@/lib/date-utils';
import { StatusAlert } from '@/components/StatusAlert';

export default function JoinTripPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const router = useRouter();

  const [bundle, setBundle] = useState<TripBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [existingSession, setExistingSession] =
    useState<StoredTripSession | null>(null);

  const [name, setName] = useState('');
  const [joinedAt, setJoinedAt] = useState(() => toLocalDatetimeInput());
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      const res = await apiRequest<{ bundle?: TripBundle; error?: string }>(
        `/api/trips/${encodeURIComponent(code)}`,
        {
          cache: 'no-store',
          fallbackError: 'No trip found for this invite link.',
        }
      );
      if (!active) return;

      if (!res.ok || !res.data.bundle) {
        setError(res.ok ? 'No trip found for this invite link.' : res.error);
      } else {
        setBundle(res.data.bundle);
        setExistingSession(getStoredSession(res.data.bundle.trip.id));
      }
      setLoading(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, [code]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bundle || !name.trim()) return;
    setError(null);
    setSubmitting(true);

    const res = await apiRequest<{
      member?: { id: string; name: string };
      sessionToken?: string;
      error?: string;
    }>(`/api/trips/${bundle.trip.id}/join`, {
      method: 'POST',
      body: {
        name: name.trim(),
        joined_at: joinedAt ? new Date(joinedAt).toISOString() : undefined,
      },
      fallbackError: 'Failed to join trip.',
    });
    setSubmitting(false);

    if (!res.ok || !res.data.member || !res.data.sessionToken) {
      setError(res.ok ? 'Failed to join trip.' : res.error);
      return;
    }

    persistTripSession({
      trip: bundle.trip,
      member: res.data.member,
      sessionToken: res.data.sessionToken,
    });
    router.push(`/trip/${bundle.trip.id}`);
  };

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-indigo-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to TripSplit
        </Link>

        {loading ? (
          <div className="mt-6 space-y-3" aria-busy="true" aria-label="Loading trip">
            <div className="h-7 w-2/3 animate-pulse rounded-lg bg-slate-200" />
            <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-12 animate-pulse rounded-xl bg-slate-200" />
          </div>
        ) : !bundle ? (
          <div className="mt-6 text-center">
            <h1 className="text-lg font-bold text-slate-900">Invite Not Found</h1>
            <p className="mt-2 text-sm text-slate-600">{error}</p>
            <Link
              href="/"
              className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white"
            >
              Go Home
            </Link>
          </div>
        ) : (
          <div className="mt-5">
            <span className="rounded-full bg-indigo-50 px-2.5 py-1 font-mono text-xs font-semibold text-indigo-700">
              {bundle.trip.join_code}
            </span>
            <h1 className="mt-3 text-xl font-bold text-slate-900">
              Join {bundle.trip.name}
            </h1>

            <div className="mt-3 space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
              <p className="flex items-center gap-2 font-medium text-slate-800">
                <MapPin className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                {bundle.trip.origin} → {bundle.trip.destination} ({bundle.stops.length} stops)
              </p>
              <p className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-slate-500" aria-hidden="true" />
                {bundle.trip.start_date} to {bundle.trip.end_date} · {bundle.trip.base_currency}
              </p>
              <p className="flex items-center gap-2">
                <Users className="h-4 w-4 text-slate-500" aria-hidden="true" />
                {bundle.members.length} members currently in trip
              </p>
            </div>

            {existingSession && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                <p className="text-xs text-emerald-800">
                  You already joined this trip as{' '}
                  <strong>{existingSession.memberName}</strong>.
                </p>
                <Link
                  href={`/trip/${bundle.trip.id}`}
                  className="mt-2 inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Open Trip as {existingSession.memberName}
                </Link>
              </div>
            )}

            <StatusAlert message={error} className="mt-4" />

            <form onSubmit={handleJoin} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="join-member-name"
                  className="mb-1 block text-sm font-medium text-slate-700"
                >
                  Your Name
                </label>
                <input
                  id="join-member-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Neha"
                  enterKeyHint="next"
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="join-timestamp"
                  className="mb-1 block text-sm font-medium text-slate-700"
                >
                  Join Date & Time
                </label>
                <p className="mb-1.5 text-xs text-slate-600">
                  Defaults to now. Expenses before this time won&apos;t be charged to you unless Admin includes you.
                </p>
                <input
                  id="join-timestamp"
                  type="datetime-local"
                  value={joinedAt}
                  onChange={(e) => setJoinedAt(e.target.value)}
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-12 w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                {submitting ? 'Joining Trip...' : 'Join Trip & Collaborate'}
              </button>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}
