'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Sparkles } from 'lucide-react';
import type { TripBundle } from '@/types/trip';
import { apiRequest } from '@/lib/api-client';
import {
  persistTripSession,
  type DemoMemberSession,
} from '@/lib/client-session';

export function DemoTripBanner() {
  const router = useRouter();
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLaunchDemo = async () => {
    setError(null);
    setLaunching(true);

    const res = await apiRequest<{
      bundle?: TripBundle;
      currentMember?: { id: string; name: string };
      sessionToken?: string;
      demoSessions?: DemoMemberSession[];
      error?: string;
    }>('/api/demo', {
      method: 'POST',
      fallbackError: 'Could not create demo trip.',
    });

    setLaunching(false);

    if (!res.ok || !res.data.bundle || !res.data.currentMember || !res.data.sessionToken) {
      setError(res.ok ? 'Could not create demo trip.' : res.error);
      return;
    }

    persistTripSession({
      trip: res.data.bundle.trip,
      member: res.data.currentMember,
      sessionToken: res.data.sessionToken,
      demoSessions: res.data.demoSessions,
    });
    router.push(`/trip/${res.data.bundle.trip.id}`);
  };

  return (
    <section className="mt-8 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-600 to-indigo-700 p-5 text-white shadow-sm sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Pre-Filled Evaluator Demo
          </span>
          <h2 className="mt-2 text-lg font-bold">
            Try the Rajasthan Trip Walkthrough (Delhi → Jaipur → Ajmer → Pushkar → Udaipur)
          </h2>
          <p className="mt-1 text-xs text-indigo-100 sm:text-sm">
            Pre-loads 5 stops, mixed travel modes, fixed hotel cost, and Neha joining late on Day 4—ready to inspect &amp; close.
          </p>
          {error && (
            <p role="alert" className="mt-2 text-xs font-semibold text-rose-200">
              {error}
            </p>
          )}
        </div>
        <button
          type="button"
          disabled={launching}
          onClick={handleLaunchDemo}
          className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-indigo-700 shadow-xs transition hover:bg-indigo-50 disabled:opacity-60"
        >
          {launching ? 'Launching Demo...' : 'Launch Demo Trip'}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
