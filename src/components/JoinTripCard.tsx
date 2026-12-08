'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Users } from 'lucide-react';
import type { TripBundle } from '@/types/trip';
import { apiRequest } from '@/lib/api-client';
import { persistTripSession } from '@/lib/client-session';
import { extractJoinCode } from '@/lib/date-utils';
import { StatusAlert } from '@/components/StatusAlert';

export function JoinTripCard() {
  const router = useRouter();
  const [joinInput, setJoinInput] = useState('');
  const [joinName, setJoinName] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const code = extractJoinCode(joinInput);
    if (!code || !joinName.trim()) {
      setError('Enter both a trip join code/link and your name.');
      return;
    }

    setJoining(true);
    const res = await apiRequest<{
      bundle?: TripBundle;
      member?: { id: string; name: string };
      sessionToken?: string;
      error?: string;
    }>(`/api/trips/${encodeURIComponent(code)}/join`, {
      method: 'POST',
      body: { name: joinName.trim() },
      fallbackError: 'Could not join trip.',
    });
    setJoining(false);

    if (!res.ok || !res.data.bundle || !res.data.member || !res.data.sessionToken) {
      setError(res.ok ? 'Could not join trip.' : res.error);
      return;
    }

    persistTripSession({
      trip: res.data.bundle.trip,
      member: res.data.member,
      sessionToken: res.data.sessionToken,
    });
    router.push(`/trip/${res.data.bundle.trip.id}`);
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
        <Users className="h-5 w-5 text-indigo-600" aria-hidden="true" />
        Join an Ongoing Trip
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Paste a trip invite link or join code. Your join timestamp is saved so past costs stay protected.
      </p>

      <StatusAlert message={error} className="mt-4" />

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="join-code" className="mb-1 block text-sm font-medium text-slate-700">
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
          <label htmlFor="join-name" className="mb-1 block text-sm font-medium text-slate-700">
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
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
