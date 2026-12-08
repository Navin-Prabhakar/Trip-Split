'use client';

import { useMemo, useState } from 'react';
import {
  Calendar,
  Pencil,
  Pin,
  Plus,
  Receipt,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  Expense,
  ExpenseCategory,
  Member,
  Trip,
  TripBundle,
} from '@/types/trip';
import { CATEGORY_META } from '@/lib/constants';
import { formatDateTimeShort } from '@/lib/date-utils';
import { formatMinorCurrency } from '@/lib/finance';
import { authHeadersForTrip } from '@/lib/client-session';

interface ExpenseListProps {
  trip: Trip;
  members: Member[];
  expenses: Expense[];
  currentMember: Member | null;
  onAddExpense: () => void;
  onEditExpense: (expense: Expense) => void;
  onBundleUpdate: (bundle: TripBundle) => void;
}

export function ExpenseList({
  trip,
  members,
  expenses,
  currentMember,
  onAddExpense,
  onEditExpense,
  onBundleUpdate,
}: ExpenseListProps) {
  const canEdit =
    trip.status === 'active' &&
    currentMember !== null &&
    currentMember.status === 'active';

  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [payerFilter, setPayerFilter] = useState<string>('all');
  const [advanceOnly, setAdvanceOnly] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const memberNameMap = useMemo(
    () => new Map(members.map((m) => [m.id, m.name])),
    [members]
  );

  const categoryMetaMap = useMemo(
    () => new Map(CATEGORY_META.map((c) => [c.value, c])),
    []
  );

  const filteredExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      if (categoryFilter !== 'all' && exp.category !== categoryFilter) return false;
      if (payerFilter !== 'all' && exp.paid_by_member_id !== payerFilter) return false;
      if (advanceOnly && !exp.is_fixed_advance) return false;
      return true;
    });
  }, [expenses, categoryFilter, payerFilter, advanceOnly]);

  const totalMinor = useMemo(
    () => filteredExpenses.reduce((sum, e) => sum + e.amount_minor, 0),
    [filteredExpenses]
  );

  const handleDelete = async (expense: Expense) => {
    setError(null);
    setDeletingId(expense.id);
    try {
      const res = await fetch(`/api/trips/${trip.id}/expenses/${expense.id}`, {
        method: 'DELETE',
        headers: authHeadersForTrip(trip.id),
      });
      const json = (await res.json()) as {
        bundle?: TripBundle;
        error?: string;
      };
      if (!res.ok) {
        setError(json.error || 'Could not delete expense.');
        return;
      }
      if (json.bundle) onBundleUpdate(json.bundle);
    } catch {
      setError('Network error while deleting expense.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Receipt className="h-5 w-5 text-indigo-600" aria-hidden="true" />
            Trip Expenses
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Showing {filteredExpenses.length} of {expenses.length} expenses · Total:{' '}
            <strong className="tabular-nums text-slate-900">
              {formatMinorCurrency(totalMinor, trip.base_currency)}
            </strong>
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={onAddExpense}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Expense
          </button>
        )}
      </div>

      <search
        aria-label="Filter trip expenses"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
      >
        <button
          type="button"
          aria-pressed={categoryFilter === 'all'}
          onClick={() => setCategoryFilter('all')}
          className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition ${
            categoryFilter === 'all'
              ? 'bg-slate-900 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          All
        </button>
        {CATEGORY_META.map((cat) => (
          <button
            key={cat.value}
            type="button"
            aria-pressed={categoryFilter === cat.value}
            onClick={() => setCategoryFilter(cat.value)}
            className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition ${
              categoryFilter === cat.value
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {cat.label}
          </button>
        ))}

        <select
          aria-label="Filter by payer"
          value={payerFilter}
          onChange={(e) => setPayerFilter(e.target.value)}
          className="ml-auto min-h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700"
        >
          <option value="all">All Payers</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              Paid by {m.name}
            </option>
          ))}
        </select>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={advanceOnly}
            onChange={(e) => setAdvanceOnly(e.target.checked)}
            className="h-3.5 w-3.5 accent-indigo-600"
          />
          Fixed/Advance
        </label>
      </search>

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {error}
        </div>
      )}

      {filteredExpenses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <Receipt className="mx-auto h-8 w-8 text-slate-500" aria-hidden="true" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            No matching expenses yet
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            {expenses.length === 0
              ? 'Add shared hotel bookings, meals, transport, or tickets in a few taps.'
              : 'Try clearing one of your filters above.'}
          </p>
          {canEdit && expenses.length === 0 && (
            <button
              type="button"
              onClick={onAddExpense}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Log First Expense
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {filteredExpenses.map((exp) => {
            const catMeta = categoryMetaMap.get(exp.category);
            const Icon = catMeta?.icon ?? Receipt;
            const payerName =
              memberNameMap.get(exp.paid_by_member_id) ?? 'Unknown';

            return (
              <li
                key={exp.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      aria-hidden="true"
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        catMeta?.badgeClass ?? 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900">
                          {exp.title}
                        </h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                            catMeta?.badgeClass ?? 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {exp.category}
                        </span>
                        {exp.is_fixed_advance && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-700">
                            <Pin className="h-3 w-3" aria-hidden="true" />
                            Fixed Advance
                          </span>
                        )}
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 capitalize">
                          {exp.split_type} split
                        </span>
                      </div>

                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span>
                          Paid by <strong className="text-slate-900">{payerName}</strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar
                            className="h-3.5 w-3.5 text-slate-500"
                            aria-hidden="true"
                          />
                          {formatDateTimeShort(exp.expense_date)}
                        </span>
                      </p>

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {exp.splits.map((split) => {
                          const mName =
                            memberNameMap.get(split.member_id) ?? 'Member';
                          return (
                            <span
                              key={split.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700"
                            >
                              <span className="font-medium">{mName}:</span>
                              <span className="tabular-nums font-semibold text-slate-900">
                                {formatMinorCurrency(
                                  split.share_minor,
                                  trip.base_currency
                                )}
                              </span>
                              {split.is_admin_override && (
                                <ShieldCheck
                                  className="h-3 w-3 text-amber-600"
                                  aria-label="Admin override applied"
                                />
                              )}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pl-13 sm:flex-col sm:items-end sm:pl-0">
                    <span className="tabular-nums text-lg font-extrabold text-slate-900">
                      {formatMinorCurrency(exp.amount_minor, trip.base_currency)}
                    </span>

                    {canEdit && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Edit ${exp.title}`}
                          onClick={() => onEditExpense(exp)}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${exp.title}`}
                          disabled={deletingId === exp.id}
                          onClick={() => handleDelete(exp)}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
