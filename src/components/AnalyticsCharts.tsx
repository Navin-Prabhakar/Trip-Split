'use client';

import { useMemo } from 'react';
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
import type { TripAnalytics } from '@/types/trip';
import { CATEGORY_META } from '@/lib/constants';
import { formatMinorCurrency, fromMinorUnits } from '@/lib/finance';

interface AnalyticsChartsProps {
  currency: string;
  analytics: TripAnalytics;
}

const CATEGORY_COLOR_MAP = Object.fromEntries(
  CATEGORY_META.map((c) => [c.value, c.chartColor])
);

export function AnalyticsCharts({ currency, analytics }: AnalyticsChartsProps) {
  const formatMajorTooltip = (val: unknown) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
    }).format(Number(val ?? 0));

  const categoryChartData = useMemo(
    () =>
      analytics.categoryBreakdown.map((item) => ({
        name: item.category.charAt(0).toUpperCase() + item.category.slice(1),
        category: item.category,
        value: fromMinorUnits(item.amountMinor, currency),
        amountMinor: item.amountMinor,
        percentage: item.percentage,
        count: item.count,
      })),
    [analytics.categoryBreakdown, currency]
  );

  const dayChartData = useMemo(
    () =>
      analytics.dayWiseSpend.map((d) => ({
        label: d.label,
        date: d.date,
        amountMinor: d.amountMinor,
        daily: fromMinorUnits(d.amountMinor, currency),
      })),
    [analytics.dayWiseSpend, currency]
  );

  const paidVsConsumedData = useMemo(
    () =>
      analytics.balances.map((b) => ({
        name: b.name,
        Paid: fromMinorUnits(b.paidMinor, currency),
        Consumed: fromMinorUnits(b.consumedMinor, currency),
      })),
    [analytics.balances, currency]
  );

  return (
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
                <Tooltip formatter={formatMajorTooltip} />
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
                  {formatMinorCurrency(item.amountMinor, currency)}{' '}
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
                  <linearGradient id="dailySpendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} width={56} />
                <Tooltip formatter={formatMajorTooltip} />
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
                  <td>{formatMinorCurrency(d.amountMinor, currency)}</td>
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
              <Tooltip formatter={formatMajorTooltip} />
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
                  <th scope="row" className="py-2.5 pr-3 font-semibold text-slate-900">
                    {b.name}
                  </th>
                  <td className="tabular-nums py-2.5 px-3 text-right text-slate-700">
                    {formatMinorCurrency(b.paidMinor, currency)}
                  </td>
                  <td className="tabular-nums py-2.5 px-3 text-right text-slate-700">
                    {formatMinorCurrency(b.consumedMinor, currency)}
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
                    {formatMinorCurrency(b.netMinor, currency, {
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
  );
}
