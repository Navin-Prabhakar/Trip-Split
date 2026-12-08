'use client';

import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, CheckCircle2, Lock, Unlock } from 'lucide-react';
import type { Expense, Member, Trip, TripBundle } from '@/types/trip';
import { CATEGORY_META } from '@/lib/constants';
import {
  computeTripAnalytics,
  formatMinorCurrency,
  fromMinorUnits,
} from '@/lib/finance';
import { authHeadersForTrip } from '@/lib/client-session';
import { AccessibleDialog } from '@/components/AccessibleDialog';
import { SettlementPlan } from '@/components/SettlementPlan';

interface TripAnalyticsProps {
  trip: Trip;
  members: Member[];
  expenses: Expense[];
  currentMember: Member | null;
  onBundleUpdate: (bundle: TripBundle) => void;
}

const CATEGORY_COLOR_MAP = Object.fromEntries(
  CATEGORY_META.map((c) => [c.value, c.chartColor])
);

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

  const categoryChartData = useMemo(
    () =>
      analytics.categoryBreakdown.map((item) => ({
        name: item.category.charAt(0).toUpperCase() + item.category.slice(1),
        category: item.category,
        value: fromMinorUnits(item.amountMinor, trip.base_currency),
        amountMinor: item.amountMinor,
        percentage: item.percentage,
        count: item.count,
      })),
    [analytics.categoryBreakdown, trip.base_currency]
  );

  const dayChartData = useMemo(
    () =>
      analytics.dayWiseSpend.map((d) => ({
        label: d.label,
        date: d.date,
        amountMinor: d.amountMinor,
        daily: fromMinorUnits(d.amountMinor, trip.base_currency),
        cumulative: fromMinorUnits(d.cumulativeMinor, trip.base_currency),
      })),
    [analytics.dayWiseSpend, trip.base_currency]
  );

  const paidVsConsumedData = useMemo(
    () =>
      analytics.balances.map((b) => ({
        name: b.name,
        Paid: fromMinorUnits(b.paidMinor, trip.base_currency),
        Consumed: fromMinorUnits(b.consumedMinor, trip.base_currency),
      })),
    [analytics.balances, trip.base_currency]
  );

  const handleToggleTripStatus = async (nextStatus: 'closed' | 'active') => {
    setError(null);
    setTogglingStatus(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...authHeadersForTrip(trip.id),
        },
        body: JSON.stringify({
          status: nextStatus,
          expectedVersion: trip.version,
        }),
      });
      const json = (await res.json()) as {
        bundle?: TripBundle;
        error?: string;
      };
      if (json.bundle) onBundleUpdate(json.bundle);
      if (!res.ok) {
        setError(json.error || 'Could not update trip status.');
        return;
      }
      setCloseModalOpen(false);
    } catch {
      setError('Network error while updating trip status.');
    } finally {
      setTogglingStatus(false);
    }
  };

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

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-600">Total Trip Cost</p>
          <p className="tabular-nums mt-1 text-xl font-extrabold text-slate-900">
            {formatMinorCurrency(analytics.totalSpendMinor, trip.base_currency)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-600">Avg Per-Person Spend</p>
          <p className="tabular-nums mt-1 text-xl font-extrabold text-slate-900">
            {formatMinorCurrency(
              analytics.perPersonAverageMinor,
              trip.base_currency
            )}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-600">Recorded Expenses</p>
          <p className="tabular-nums mt-1 text-xl font-extrabold text-slate-900">
            {analytics.expenseCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-600">Settlement Payments</p>
          <p className="tabular-nums mt-1 text-xl font-extrabold text-indigo-700">
            {analytics.settlements.length}
          </p>
        </div>
      </div>

      <SettlementPlan trip={trip} analytics={analytics} />

      {expenses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm text-slate-600">
            Add at least one expense to see category charts, day-wise spending trends, and paid-vs-consumed analytics.
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-base font-bold text-slate-900">
                Category-Wise Breakdown
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Share of total trip cost by expense category.
              </p>

              <div
                role="img"
                aria-label="Category breakdown donut chart"
                className="mt-4 h-60 w-full"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={86}
                      paddingAngle={3}
                    >
                      {categoryChartData.map((entry) => (
                        <Cell
                          key={entry.category}
                          fill={CATEGORY_COLOR_MAP[entry.category] ?? '#64748b'}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) =>
                        new Intl.NumberFormat('en-IN', {
                          style: 'currency',
                          currency: trip.base_currency,
                        }).format(Number(val ?? 0))
                      }
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <ul className="mt-3 space-y-2">
                {categoryChartData.map((item) => (
                  <li
                    key={item.category}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-700">
                      <span
                        aria-hidden="true"
                        className="h-3 w-3 rounded-full"
                        style={{
                          backgroundColor:
                            CATEGORY_COLOR_MAP[item.category] ?? '#64748b',
                        }}
                      />
                      {item.name} ({item.count})
                    </span>
                    <span className="tabular-nums font-semibold text-slate-900">
                      {formatMinorCurrency(item.amountMinor, trip.base_currency)}{' '}
                      <span className="text-slate-600">({item.percentage}%)</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-base font-bold text-slate-900">
                Day-Wise Spending Trend
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Daily spend across the trip timeline.
              </p>

              <div
                role="img"
                aria-label="Day-wise spending trend area chart"
                className="mt-4 h-72 w-full"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={dayChartData}
                    margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="dailySpendFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.3} />
                        <stop
                          offset="95%"
                          stopColor="#4f46e5"
                          stopOpacity={0.02}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#475569' }}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#475569' }}
                      width={56}
                    />
                    <Tooltip
                      formatter={(val) =>
                        new Intl.NumberFormat('en-IN', {
                          style: 'currency',
                          currency: trip.base_currency,
                        }).format(Number(val ?? 0))
                      }
                    />
                    <Area
                      type="monotone"
                      dataKey="daily"
                      name="Daily Spend"
                      stroke="#4f46e5"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#dailySpendFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Screen-reader data table matching Day-Wise chart */}
              <table className="sr-only">
                <caption>Day-Wise Spending Breakdown</caption>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Daily Spend</th>
                  </tr>
                </thead>
                <tbody>
                  {dayChartData.map((d) => (
                    <tr key={d.date}>
                      <td>{d.label}</td>
                      <td>
                        {formatMinorCurrency(d.amountMinor, trip.base_currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-base font-bold text-slate-900">
              Who Paid vs. Actually Consumed
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Compares upfront payments made by each person against their true share of consumed expenses.
            </p>

            <div
              role="img"
              aria-label="Paid versus consumed grouped bar chart"
              className="mt-4 h-64 w-full"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={paidVsConsumedData}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#334155' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} width={56} />
                  <Tooltip
                    formatter={(val) =>
                      new Intl.NumberFormat('en-IN', {
                        style: 'currency',
                        currency: trip.base_currency,
                      }).format(Number(val ?? 0))
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Paid" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Consumed" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <caption className="sr-only">
                  Member paid, consumed, and net balance comparison
                </caption>
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th scope="col" className="py-2 pr-3 font-semibold">
                      Member
                    </th>
                    <th scope="col" className="py-2 px-3 text-right font-semibold">
                      Paid
                    </th>
                    <th scope="col" className="py-2 px-3 text-right font-semibold">
                      Consumed
                    </th>
                    <th scope="col" className="py-2 pl-3 text-right font-semibold">
                      Net Balance
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.balances.map((b) => (
                    <tr key={b.memberId}>
                      <th
                        scope="row"
                        className="py-2.5 pr-3 font-semibold text-slate-900"
                      >
                        {b.name}
                      </th>
                      <td className="tabular-nums py-2.5 px-3 text-right text-slate-700">
                        {formatMinorCurrency(b.paidMinor, trip.base_currency)}
                      </td>
                      <td className="tabular-nums py-2.5 px-3 text-right text-slate-700">
                        {formatMinorCurrency(b.consumedMinor, trip.base_currency)}
                      </td>
                      <td
                        className={`tabular-nums py-2.5 pl-3 text-right font-bold ${
                          b.netMinor > 0
                            ? 'text-emerald-700'
                            : b.netMinor < 0
                              ? 'text-rose-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {formatMinorCurrency(b.netMinor, trip.base_currency, {
                          showSign: true,
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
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
