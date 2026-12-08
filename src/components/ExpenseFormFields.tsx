'use client';

import type { ExpenseCategory, Member } from '@/types/trip';
import { CATEGORY_META } from '@/lib/constants';

interface ExpenseFormFieldsProps {
  currency: string;
  exponent: number;
  members: Member[];
  title: string;
  amountInput: string;
  category: ExpenseCategory;
  paidByMemberId: string;
  expenseDate: string;
  isFixedAdvance: boolean;
  onTitleChange: (val: string) => void;
  onAmountChange: (val: string) => void;
  onCategoryChange: (val: ExpenseCategory) => void;
  onPaidByChange: (val: string) => void;
  onDateChange: (val: string) => void;
  onFixedAdvanceChange: (val: boolean) => void;
}

export function ExpenseFormFields({
  currency,
  exponent,
  members,
  title,
  amountInput,
  category,
  paidByMemberId,
  expenseDate,
  isFixedAdvance,
  onTitleChange,
  onAmountChange,
  onCategoryChange,
  onPaidByChange,
  onDateChange,
  onFixedAdvanceChange,
}: ExpenseFormFieldsProps) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-5">
        <div className="sm:col-span-3">
          <label htmlFor="exp-title" className="mb-1 block text-xs font-semibold text-slate-700">
            What was this for?
          </label>
          <input
            id="exp-title"
            type="text"
            required
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="e.g. Jaipur Hotel or Dinner"
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="exp-amount" className="mb-1 block text-xs font-semibold text-slate-700">
            Amount ({currency})
          </label>
          <input
            id="exp-amount"
            type="number"
            inputMode="decimal"
            step={exponent === 0 ? '1' : '0.01'}
            min={exponent === 0 ? '1' : '0.01'}
            required
            value={amountInput}
            onChange={(e) => onAmountChange(e.target.value)}
            placeholder="0.00"
            className="tabular-nums min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      <fieldset>
        <legend className="mb-1.5 block text-xs font-semibold text-slate-700">
          Category
        </legend>
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
          {CATEGORY_META.map((cat) => {
            const Icon = cat.icon;
            const selected = category === cat.value;
            return (
              <button
                key={cat.value}
                type="button"
                aria-pressed={selected}
                onClick={() => onCategoryChange(cat.value)}
                className={`flex min-h-10 flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition ${
                  selected
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {cat.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="exp-payer" className="mb-1 block text-xs font-semibold text-slate-700">
            Paid By
          </label>
          <select
            id="exp-payer"
            value={paidByMemberId}
            onChange={(e) => onPaidByChange(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          >
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} {m.status === 'left' ? '(Left)' : ''}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="exp-date" className="mb-1 block text-xs font-semibold text-slate-700">
            Date &amp; Time
          </label>
          <input
            id="exp-date"
            type="datetime-local"
            required
            value={expenseDate}
            onChange={(e) => onDateChange(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
        <input
          type="checkbox"
          checked={isFixedAdvance}
          onChange={(e) => onFixedAdvanceChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-indigo-600"
        />
        <span>
          <strong className="text-slate-900">Inherent / Fixed Advance Cost</strong>{' '}
          (e.g. pre-booked hotel, cab, rental, or tickets shared by the selected people)
        </span>
      </label>
    </>
  );
}
