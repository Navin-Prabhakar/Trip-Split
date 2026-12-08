'use client';

import { useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Copy, Sparkles } from 'lucide-react';
import type { Trip, TripAnalytics } from '@/types/trip';
import { formatMinorCurrency } from '@/lib/finance';

interface SettlementPlanProps {
  trip: Trip;
  analytics: TripAnalytics;
}

export function SettlementPlan({ trip, analytics }: SettlementPlanProps) {
  const [copied, setCopied] = useState(false);
  const { settlements, rawDirectDebtCount, totalSpendMinor, balances } = analytics;

  const buildShareText = () => {
    const lines = [
      `TripSplit Summary — ${trip.name}`,
      `Route: ${trip.origin} -> ${trip.destination} (${trip.start_date} to ${trip.end_date})`,
      `Total Trip Cost: ${formatMinorCurrency(totalSpendMinor, trip.base_currency)}`,
      '',
      'Paid vs Consumed:',
      ...balances.map(
        (b) =>
          `- ${b.name}: Paid ${formatMinorCurrency(b.paidMinor, trip.base_currency)} | Consumed ${formatMinorCurrency(b.consumedMinor, trip.base_currency)} | Net ${formatMinorCurrency(b.netMinor, trip.base_currency, { showSign: true })}`
      ),
      '',
      `Minimised Settlement (${settlements.length} payments):`,
      ...(settlements.length === 0
        ? ['All members are completely settled up!']
        : settlements.map(
            (tx, idx) =>
              `${idx + 1}. ${tx.fromName} pays ${tx.toName} ${formatMinorCurrency(tx.amountMinor, trip.base_currency)}`
          )),
    ];
    return lines.join('\n');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard unsupported
    }
  };

  const savedTransactions = Math.max(0, rawDirectDebtCount - settlements.length);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-slate-900">
              Minimised Settlement Plan
            </h3>
            {savedTransactions > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Reduced from {rawDirectDebtCount} IOUs to {settlements.length}{' '}
                {settlements.length === 1 ? 'payment' : 'payments'}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-sm text-slate-600">
            Exact minimum transfers needed to settle all group balances to zero.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Summary Copied
            </>
          ) : (
            <>
              <Copy className="h-4 w-4 text-slate-500" aria-hidden="true" />
              Copy Settlement Summary
            </>
          )}
        </button>
      </div>

      {settlements.length === 0 ? (
        <div className="mt-5 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm font-medium text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>No transfers needed — every member is completely settled up.</span>
        </div>
      ) : (
        <ul className="mt-5 space-y-3">
          {settlements.map((tx, index) => (
            <li
              key={`${tx.fromMemberId}-${tx.toMemberId}`}
              className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                  {index + 1}
                </span>
                <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-sm font-bold text-rose-700">
                  {tx.fromName}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                  pays
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-sm font-bold text-emerald-700">
                  {tx.toName}
                </span>
              </div>

              <span className="tabular-nums self-end rounded-xl bg-white px-4 py-2 text-lg font-extrabold text-slate-900 shadow-xs sm:self-auto">
                {formatMinorCurrency(tx.amountMinor, trip.base_currency)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
