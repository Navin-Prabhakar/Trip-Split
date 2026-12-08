'use client';

import { useMemo, useState } from 'react';
import { Plus, Receipt } from 'lucide-react';
import type {
  Expense,
  ExpenseCategory,
  Member,
  Trip,
  TripBundle,
} from '@/types/trip';
import { apiRequest } from '@/lib/api-client';
import { CATEGORY_META } from '@/lib/constants';
import { formatMinorCurrency } from '@/lib/finance';
import { ExpenseCard } from '@/components/ExpenseCard';
import { StatusAlert } from '@/components/StatusAlert';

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

    const res = await apiRequest<{ bundle?: TripBundle; error?: string }>(
      `/api/trips/${trip.id}/expenses/${expense.id}`,
      {
        method: 'DELETE',
        tripId: trip.id,
        fallbackError: 'Could not delete expense.',
      }
    );
    setDeletingId(null);

    if (!res.ok) {
      setError(res.error);
      return;
    }
    if (res.data.bundle) onBundleUpdate(res.data.bundle);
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

      <StatusAlert message={error} />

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
          {filteredExpenses.map((exp) => (
            <ExpenseCard
              key={exp.id}
              expense={exp}
              currency={trip.base_currency}
              memberNameMap={memberNameMap}
              canEdit={canEdit}
              isDeleting={deletingId === exp.id}
              onEdit={onEditExpense}
              onDelete={handleDelete}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
