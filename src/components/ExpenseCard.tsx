'use client';

import { Calendar, Pencil, Pin, Receipt, ShieldCheck, Trash2 } from 'lucide-react';
import type { Expense } from '@/types/trip';
import { CATEGORY_META } from '@/lib/constants';
import { formatDateTimeShort } from '@/lib/date-utils';
import { formatMinorCurrency } from '@/lib/finance';

const CATEGORY_MAP = new Map(CATEGORY_META.map((c) => [c.value, c]));

interface ExpenseCardProps {
  expense: Expense;
  currency: string;
  memberNameMap: Map<string, string>;
  canEdit: boolean;
  isDeleting: boolean;
  onEdit: (expense: Expense) => void;
  onDelete: (expense: Expense) => void;
}

export function ExpenseCard({
  expense,
  currency,
  memberNameMap,
  canEdit,
  isDeleting,
  onEdit,
  onDelete,
}: ExpenseCardProps) {
  const catMeta = CATEGORY_MAP.get(expense.category);
  const Icon = catMeta?.icon ?? Receipt;
  const payerName = memberNameMap.get(expense.paid_by_member_id) ?? 'Unknown';

  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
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
                {expense.title}
              </h3>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                  catMeta?.badgeClass ?? 'bg-slate-100 text-slate-700'
                }`}
              >
                {expense.category}
              </span>
              {expense.is_fixed_advance && (
                <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-700">
                  <Pin className="h-3 w-3" aria-hidden="true" />
                  Fixed Advance
                </span>
              )}
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 capitalize">
                {expense.split_type} split
              </span>
            </div>

            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span>
                Paid by <strong className="text-slate-900">{payerName}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                {formatDateTimeShort(expense.expense_date)}
              </span>
            </p>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {expense.splits.map((split) => {
                const mName = memberNameMap.get(split.member_id) ?? 'Member';
                return (
                  <span
                    key={split.id}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700"
                  >
                    <span className="font-medium">{mName}:</span>
                    <span className="tabular-nums font-semibold text-slate-900">
                      {formatMinorCurrency(split.share_minor, currency)}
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
            {formatMinorCurrency(expense.amount_minor, currency)}
          </span>

          {canEdit && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label={`Edit ${expense.title}`}
                onClick={() => onEdit(expense)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Delete ${expense.title}`}
                disabled={isDeleting}
                onClick={() => onDelete(expense)}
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
}
