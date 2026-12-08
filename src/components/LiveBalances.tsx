'use client';

import { useMemo } from 'react';
import { ArrowRight, CheckCircle2, Scale, TrendingDown, TrendingUp } from 'lucide-react';
import type { Expense, Member, Trip } from '@/types/trip';
import {
  computeLiveBalances,
  formatMinorCurrency,
  simplifyDebts,
} from '@/lib/finance';

interface LiveBalancesProps {
  trip: Trip;
  members: Member[];
  expenses: Expense[];
  currentMember: Member | null;
}

export function LiveBalances({
  trip,
  members,
  expenses,
  currentMember,
}: LiveBalancesProps) {
  const balances = useMemo(
    () => computeLiveBalances(members, expenses),
    [members, expenses]
  );

  const settlements = useMemo(() => simplifyDebts(balances), [balances]);

  const totalSpendMinor = useMemo(
    () => expenses.reduce((sum, e) => sum + e.amount_minor, 0),
    [expenses]
  );

  return (
    <div className="space-y-6">
      {/* Summary Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Scale className="h-5 w-5 text-indigo-600" aria-hidden="true" />
            Live Running Balances
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Real-time net position across {expenses.length} recorded expenses.
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 px-4 py-2.5 text-right">
          <p className="text-xs font-medium text-slate-600">Total Trip Spend</p>
          <p className="tabular-nums text-lg font-extrabold text-slate-900">
            {formatMinorCurrency(totalSpendMinor, trip.base_currency)}
          </p>
        </div>
      </div>

      {/* Member Balance Cards */}
      <div className="grid gap-3 sm:grid-cols-2">
        {balances.map((b) => {
          const isOwed = b.netMinor > 0;
          const owes = b.netMinor < 0;
          const isSelf = currentMember?.id === b.memberId;

          return (
            <article
              key={b.memberId}
              className={`rounded-2xl border bg-white p-4 shadow-xs ${
                isSelf ? 'border-indigo-300 ring-1 ring-indigo-100' : 'border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      {b.name}
                    </h3>
                    {isSelf && (
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                        You
                      </span>
                    )}
                    {b.status === 'left' && (
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                        Left
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Paid{' '}
                    <span className="tabular-nums font-semibold text-slate-700">
                      {formatMinorCurrency(b.paidMinor, trip.base_currency)}
                    </span>{' '}
                    · Consumed{' '}
                    <span className="tabular-nums font-semibold text-slate-700">
                      {formatMinorCurrency(b.consumedMinor, trip.base_currency)}
                    </span>
                  </p>
                </div>

                <div className="text-right">
                  <p
                    className={`tabular-nums inline-flex items-center gap-1 text-base font-extrabold ${
                      isOwed
                        ? 'text-emerald-700'
                        : owes
                          ? 'text-rose-700'
                          : 'text-slate-600'
                    }`}
                  >
                    {isOwed && <TrendingUp className="h-4 w-4" aria-hidden="true" />}
                    {owes && <TrendingDown className="h-4 w-4" aria-hidden="true" />}
                    {!isOwed && !owes && <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                    {formatMinorCurrency(b.netMinor, trip.base_currency, {
                      showSign: true,
                    })}
                  </p>
                  <p className="text-[11px] font-medium text-slate-600">
                    {isOwed ? 'is owed' : owes ? 'owes' : 'settled'}
                  </p>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Current Settlement Preview */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="text-base font-bold text-slate-900">
          If Settled Right Now ({settlements.length}{' '}
          {settlements.length === 1 ? 'payment' : 'payments'})
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Circular debts are automatically cancelled out and simplified.
        </p>

        {settlements.length === 0 ? (
          <div className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            Everyone is completely settled up right now!
          </div>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {settlements.map((tx) => (
              <li
                key={`${tx.fromMemberId}-${tx.toMemberId}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm"
              >
                <span className="flex items-center gap-2 font-medium text-slate-800">
                  <strong className="text-rose-700">{tx.fromName}</strong>
                  <ArrowRight className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <strong className="text-emerald-700">{tx.toName}</strong>
                </span>
                <span className="tabular-nums rounded-lg bg-white px-3 py-1 font-bold text-slate-900 shadow-2xs">
                  {formatMinorCurrency(tx.amountMinor, trip.base_currency)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
