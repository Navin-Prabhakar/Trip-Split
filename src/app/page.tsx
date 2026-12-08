'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowRight, Compass, MapPin, Receipt, Scale, Users } from 'lucide-react';
import { getRecentTrips, type RecentTripEntry } from '@/lib/client-session';
import { CreateTripCard } from '@/components/CreateTripCard';
import { DemoTripBanner } from '@/components/DemoTripBanner';
import { JoinTripCard } from '@/components/JoinTripCard';

const FEATURE_PILLARS = [
  { icon: MapPin, step: '01 Plan', detail: 'Multi-stop routes & modes' },
  { icon: Users, step: '02 Collaborate', detail: 'Join or leave mid-trip' },
  { icon: Receipt, step: '03 Track', detail: 'Equal, exact & fixed costs' },
  { icon: Scale, step: '04 Settle', detail: 'Minimal transactions' },
];

export default function HomePage() {
  const recentTripsSnapshot = useSyncExternalStore(
    (callback) => {
      window.addEventListener('storage', callback);
      return () => window.removeEventListener('storage', callback);
    },
    () => JSON.stringify(getRecentTrips()),
    () => '[]'
  );
  const recentTrips: RecentTripEntry[] = JSON.parse(recentTripsSnapshot);

  return (
    <div className="min-h-[100dvh] bg-slate-50">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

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
        <section className="mx-auto max-w-3xl text-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Plan Multi-Stop Trips.{' '}
            <span className="text-indigo-600">Settle Every Rupee Fairly.</span>
          </h1>
          <p className="mt-3 text-sm text-slate-600 sm:text-base">
            Collaborate on shared itineraries with per-leg travel modes, track late joiners and early leavers automatically, and close your trip with minimised settlements.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 text-left sm:grid-cols-4">
            {FEATURE_PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-xl border border-slate-200 bg-white p-3"
                >
                  <Icon className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <p className="mt-1.5 text-xs font-semibold text-slate-900">
                    {item.step}
                  </p>
                  <p className="text-[11px] text-slate-600">{item.detail}</p>
                </div>
              );
            })}
          </div>
        </section>

        <DemoTripBanner />

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <CreateTripCard />

          <div className="flex flex-col gap-6">
            <JoinTripCard />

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
