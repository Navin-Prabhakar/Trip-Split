'use client';

import { ShieldAlert } from 'lucide-react';
import type { Member, SplitType } from '@/types/trip';
import {
  formatMinorCurrency,
  getCurrencyExponent,
  isMemberEligibleAtDate,
} from '@/lib/finance';

interface ExpenseParticipantListProps {
  members: Member[];
  currency: string;
  expenseIso: string;
  isAdmin: boolean;
  splitType: SplitType;
  selectedIds: string[];
  parsedAmountMinor: number;
  equalPreviewMap: Map<string, number>;
  exactAmounts: Record<string, string>;
  exactAllocatedMinor: number;
  onSplitTypeChange: (next: SplitType) => void;
  onToggleParticipant: (memberId: string, isNaturallyEligible: boolean) => void;
  onExactAmountChange: (memberId: string, val: string) => void;
  onFillRemainder: (memberId: string) => void;
}

export function ExpenseParticipantList({
  members,
  currency,
  expenseIso,
  isAdmin,
  splitType,
  selectedIds,
  parsedAmountMinor,
  equalPreviewMap,
  exactAmounts,
  exactAllocatedMinor,
  onSplitTypeChange,
  onToggleParticipant,
  onExactAmountChange,
  onFillRemainder,
}: ExpenseParticipantListProps) {
  const exponent = getCurrencyExponent(currency);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700">
          Split Among ({selectedIds.length} selected)
        </span>
        <div
          role="group"
          aria-label="Split type"
          className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5"
        >
          <button
            type="button"
            aria-pressed={splitType === 'equal'}
            onClick={() => onSplitTypeChange('equal')}
            className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
              splitType === 'equal'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            Equal
          </button>
          <button
            type="button"
            aria-pressed={splitType === 'exact'}
            onClick={() => onSplitTypeChange('exact')}
            className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
              splitType === 'exact'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            Exact Amounts
          </button>
        </div>
      </div>

      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {members.map((member) => {
          const checked = selectedIds.includes(member.id);
          const naturallyEligible = isMemberEligibleAtDate(member, expenseIso);
          const joinedLater =
            new Date(member.joined_at).getTime() > new Date(expenseIso).getTime();
          const disabled = !naturallyEligible && !isAdmin;
          const previewMinor = equalPreviewMap.get(member.id) ?? 0;

          return (
            <li
              key={member.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
            >
              <label
                className={`flex min-w-0 flex-1 items-center gap-2.5 ${
                  disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={disabled}
                  onChange={() => onToggleParticipant(member.id, naturallyEligible)}
                  className="h-4 w-4 accent-indigo-600"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {member.name}
                  </p>
                  {!naturallyEligible && (
                    <p className="flex items-center gap-1 text-[11px] text-amber-800">
                      <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
                      {joinedLater ? 'Joined after this date' : 'Left before this date'}
                      {isAdmin ? ' · Admin override available' : ' · Excluded'}
                    </p>
                  )}
                </div>
              </label>

              {splitType === 'equal' ? (
                <span className="tabular-nums text-xs font-semibold text-slate-700">
                  {checked && parsedAmountMinor > 0
                    ? formatMinorCurrency(previewMinor, currency)
                    : '—'}
                </span>
              ) : (
                checked && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      inputMode="decimal"
                      step={exponent === 0 ? '1' : '0.01'}
                      min="0"
                      aria-label={`Exact share for ${member.name}`}
                      value={exactAmounts[member.id] ?? ''}
                      onChange={(e) => onExactAmountChange(member.id, e.target.value)}
                      placeholder="0.00"
                      className="tabular-nums min-h-9 w-24 rounded-lg border border-slate-300 px-2 py-1 text-right text-xs font-semibold text-slate-900"
                    />
                    {parsedAmountMinor > 0 && (
                      <button
                        type="button"
                        onClick={() => onFillRemainder(member.id)}
                        aria-label={`Fill remaining amount for ${member.name}`}
                        className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200"
                      >
                        Fill
                      </button>
                    )}
                  </div>
                )
              )}
            </li>
          );
        })}
      </ul>

      {splitType === 'exact' && parsedAmountMinor > 0 && (
        <div className="mt-2 flex items-center justify-between text-xs">
          <span className="text-slate-600">
            Allocated:{' '}
            <strong className="tabular-nums">
              {formatMinorCurrency(exactAllocatedMinor, currency)}
            </strong>
          </span>
          <span
            className={`tabular-nums font-semibold ${
              exactAllocatedMinor === parsedAmountMinor
                ? 'text-emerald-700'
                : 'text-rose-700'
            }`}
          >
            Remaining:{' '}
            {formatMinorCurrency(
              parsedAmountMinor - exactAllocatedMinor,
              currency
            )}
          </span>
        </div>
      )}
    </div>
  );
}
