'use client';

import { useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, Lock, Unlock } from 'lucide-react';
import type { Expense, Member, Trip, TripBundle } from '@/types/trip';
import { apiRequest } from '@/lib/api-client';
import { computeTripAnalytics, formatMinorCurrency } from '@/lib/finance';
import { AccessibleDialog } from '@/components/AccessibleDialog';
import { AnalyticsCharts } from '@/components/AnalyticsCharts';
import { SettlementPlan } from '@/components/SettlementPlan';
import { StatusAlert } from '@/components/StatusAlert';

interface TripAnalyticsProps {
  trip: Trip;
  members: Member[];
  expenses: Expense[];
  currentMember: Member | null;
  onBundleUpdate: (bundle: TripBundle) => void;
}

export function TripAnalytics({
  trip,
  members,
  expenses,
  currentMember,
  onBundleUpdate,
}: TripAnalyticsProps) {
  const isAdmin = currentMember?.role === 'admin';
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const analytics = useMemo(
    () => computeTripAnalytics(trip, members, expenses),
    [trip, members, expenses]
  );

  const handleToggleTripStatus = async (nextStatus: 'closed' | 'active') => {
    setError(null);
    setTogglingStatus(true);

    const res = await apiRequest<{ bundle?: TripBundle; error?: string }>(
      `/api/trips/${trip.id}`,
      {
        method: 'PATCH',
        tripId: trip.id,
        body: { status: nextStatus, expectedVersion: trip.version },
        fallbackError: 'Could not update trip status.',
      }
    );
    setTogglingStatus(false);

    if (res.ok && res.data.bundle) {
      onBundleUpdate(res.data.bundle);
      setCloseModalOpen(false);
      return;
    }
    if (!res.ok && res.data?.bundle) {
      onBundleUpdate(res.data.bundle);
    }
    setError(res.ok ? 'Could not update trip status.' : res.error);
  };

  const kpiCards = [
    {
      label: 'Total Trip Cost',
      value: formatMinorCurrency(analytics.totalSpendMinor, trip.base_currency),
      valueClass: 'text-slate-900',
    },
    {
      label: 'Avg Per-Person Spend',
      value: formatMinorCurrency(analytics.perPersonAverageMinor, trip.base_currency),
      valueClass: 'text-slate-900',
    },
    {
      label: 'Recorded Expenses',
      value: String(analytics.expenseCount),
      valueClass: 'text-slate-900',
    },
    {
      label: 'Settlement Payments',
      value: String(analytics.settlements.length),
      valueClass: 'text-indigo-700',
    },
  ];

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <BarChart3 className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              End-of-Trip Analysis &amp; Settlement
            </h2>
            {trip.status === 'closed' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Trip Closed (Final Report)
              </span>
            ) : (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                Trip Active (Live Preview)
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {trip.status === 'closed'
              ? 'This trip is closed and locked. Share the final breakdown and settlement plan below.'
              : 'Admin can close the trip when everyone returns to lock expenses and finalize the settlement.'}
          </p>
        </div>

        {isAdmin &&
          (trip.status === 'active' ? (
            <button
              type="button"
              onClick={() => setCloseModalOpen(true)}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              Close Trip &amp; Finalize
            </button>
          ) : (
            <button
              type="button"
              disabled={togglingStatus}
              onClick={() => handleToggleTripStatus('active')}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
            >
              <Unlock className="h-4 w-4" aria-hidden="true" />
              {togglingStatus ? 'Reopening...' : 'Reopen Trip'}
            </button>
          ))}
      </section>

      <StatusAlert message={error} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <p className="text-xs font-medium text-slate-600">{kpi.label}</p>
            <p className={`tabular-nums mt-1 text-xl font-extrabold ${kpi.valueClass}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      <SettlementPlan trip={trip} analytics={analytics} />

      {expenses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm text-slate-600">
            Add at least one expense to see category charts, day-wise spending trends, and paid-vs-consumed analytics.
          </p>
        </div>
      ) : (
        <AnalyticsCharts currency={trip.base_currency} analytics={analytics} />
      )}

      <AccessibleDialog
        open={closeModalOpen}
        titleId="close-trip-title"
        title={`Close "${trip.name}"?`}
        maxWidthClass="w-[min(92vw,28rem)]"
        onClose={() => setCloseModalOpen(false)}
      >
        <p className="text-sm text-slate-600">
          Closing the trip locks route and expense edits so everyone can rely on the final settlement plan. (An Admin can still reopen it later if needed.)
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setCloseModalOpen(false)}
            className="min-h-11 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Keep Active
          </button>
          <button
            type="button"
            disabled={togglingStatus}
            onClick={() => handleToggleTripStatus('closed')}
            className="min-h-11 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {togglingStatus ? 'Closing...' : 'Confirm Close Trip'}
          </button>
        </div>
      </AccessibleDialog>
    </div>
  );
}
