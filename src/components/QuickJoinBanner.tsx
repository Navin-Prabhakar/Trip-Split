'use client';

import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import type { Trip, TripBundle } from '@/types/trip';
import { apiRequest } from '@/lib/api-client';
import { persistTripSession, type StoredTripSession } from '@/lib/client-session';

interface QuickJoinBannerProps {
  trip: Trip;
  onJoined: (session: StoredTripSession, bundle?: TripBundle) => void;
}

export function QuickJoinBanner({ trip, onJoined }: QuickJoinBannerProps) {
  const [name, setName] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleQuickJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setJoining(true);
    setError(null);

    const res = await apiRequest<{
      member?: { id: string; name: string };
      sessionToken?: string;
      bundle?: TripBundle;
      error?: string;
    }>(`/api/trips/${trip.id}/join`, {
      method: 'POST',
      body: { name: name.trim() },
      fallbackError: 'Could not join trip.',
    });
    setJoining(false);

    if (!res.ok || !res.data.member || !res.data.sessionToken) {
      setError(res.ok ? 'Could not join trip.' : res.error);
      return;
    }

    const nextSession = persistTripSession({
      trip,
      member: res.data.member,
      sessionToken: res.data.sessionToken,
    });
    setName('');
    onJoined(nextSession, res.data.bundle);
  };

  return (
    <section className="mb-6 rounded-2xl border border-indigo-200 bg-indigo-50 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-indigo-950">
            <UserPlus className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            Join &ldquo;{trip.name}&rdquo; to collaborate
          </h2>
          <p className="text-xs text-indigo-900">
            Enter your name to join the trip (your join timestamp will be recorded automatically).
          </p>
        </div>
        <form onSubmit={handleQuickJoin} className="flex gap-2">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            aria-label="Your name"
            className="min-h-11 rounded-xl border border-indigo-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={joining}
            className="min-h-11 shrink-0 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {joining ? 'Joining...' : 'Join Trip'}
          </button>
        </form>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}
    </section>
  );
}
