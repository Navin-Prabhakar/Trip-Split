'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Calendar, MapPin, Users } from 'lucide-react';
import type { TripBundle } from '@/types/trip';
import {
  getStoredSession,
  recordRecentTrip,
  saveStoredSession,
  type StoredTripSession,
} from '@/lib/client-session';

function toLocalDatetimeInput(date: Date): string {
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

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
  const [existingSession, setExistingSession] = useState<StoredTripSession | null>(
    null
  );

  const [name, setName] = useState('');
  const [joinedAt, setJoinedAt] = useState(() =>
    toLocalDatetimeInput(new Date())
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch(`/api/trips/${encodeURIComponent(code)}`, {
          cache: 'no-store',
        });
        const json = (await res.json()) as { bundle?: TripBundle; error?: string };
        if (!active) return;
        if (!res.ok || !json.bundle) {
          setError(json.error || 'No trip found for this invite link.');
          return;
        }
        setBundle(json.bundle);
        setExistingSession(getStoredSession(json.bundle.trip.id));
      } catch {
        if (active) setError('Could not load trip details.');
      } finally {
        if (active) setLoading(false);
      }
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
    try {
      const res = await fetch(`/api/trips/${bundle.trip.id}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          joined_at: joinedAt ? new Date(joinedAt).toISOString() : undefined,
        }),
      });
      const json = (await res.json()) as {
        member?: { id: string; name: string };
        sessionToken?: string;
        error?: string;
      };
      if (!res.ok || !json.member || !json.sessionToken) {
        setError(json.error || 'Failed to join trip.');
        return;
      }

      saveStoredSession({
        tripId: bundle.trip.id,
        memberId: json.member.id,
        sessionToken: json.sessionToken,
        memberName: json.member.name,
      });
      recordRecentTrip({
        id: bundle.trip.id,
        join_code: bundle.trip.join_code,
        name: bundle.trip.name,
        origin: bundle.trip.origin,
        destination: bundle.trip.destination,
      });

      router.push(`/trip/${bundle.trip.id}`);
    } catch {
      setError('Network error while joining trip.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-indigo-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to TripSplit
        </Link>

        {loading ? (
          <div className="mt-6 space-y-3">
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
                <MapPin className="h-4 w-4 text-indigo-600" />
                {bundle.trip.origin} → {bundle.trip.destination} ({bundle.stops.length} stops)
              </p>
              <p className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-slate-400" />
                {bundle.trip.start_date} to {bundle.trip.end_date} · {bundle.trip.base_currency}
              </p>
              <p className="flex items-center gap-2">
                <Users className="h-4 w-4 text-slate-400" />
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

            {error && (
              <div
                role="alert"
                aria-live="polite"
                className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
              >
                {error}
              </div>
            )}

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
                <p className="mb-1.5 text-xs text-slate-500">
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
    </div>
  );
}
