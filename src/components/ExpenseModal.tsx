'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BedDouble,
  Car,
  Compass,
  Package,
  ShieldAlert,
  ShoppingBag,
  Utensils,
} from 'lucide-react';
import type {
  Expense,
  ExpenseCategory,
  Member,
  SplitType,
  Trip,
  TripBundle,
} from '@/types/trip';
import {
  computeEqualSplit,
  formatMinorCurrency,
  fromMinorUnits,
  getCurrencyExponent,
  getEligibleMembersForExpense,
  toMinorUnits,
} from '@/lib/finance';
import { authHeadersForTrip } from '@/lib/client-session';

interface ExpenseModalProps {
  trip: Trip;
  members: Member[];
  currentMember: Member | null;
  editingExpense: Expense | null;
  onClose: () => void;
  onBundleUpdate: (bundle: TripBundle) => void;
}

export const CATEGORY_META: Array<{
  value: ExpenseCategory;
  label: string;
  icon: typeof BedDouble;
  badgeClass: string;
}> = [
  { value: 'stay', label: 'Stay', icon: BedDouble, badgeClass: 'bg-indigo-50 text-indigo-700' },
  { value: 'food', label: 'Food', icon: Utensils, badgeClass: 'bg-amber-50 text-amber-800' },
  { value: 'transport', label: 'Transport', icon: Car, badgeClass: 'bg-sky-50 text-sky-700' },
  { value: 'activities', label: 'Activities', icon: Compass, badgeClass: 'bg-emerald-50 text-emerald-700' },
  { value: 'shopping', label: 'Shopping', icon: ShoppingBag, badgeClass: 'bg-pink-50 text-pink-700' },
  { value: 'other', label: 'Other', icon: Package, badgeClass: 'bg-slate-100 text-slate-700' },
];

function toLocalDatetimeInput(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

export function ExpenseModal({
  trip,
  members,
  currentMember,
  editingExpense,
  onClose,
  onBundleUpdate,
}: ExpenseModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const isAdmin = currentMember?.role === 'admin';
  const exponent = getCurrencyExponent(trip.base_currency);

  const initialDateLocal = toLocalDatetimeInput(editingExpense?.expense_date);
  const initialIsoDate = initialDateLocal
    ? new Date(initialDateLocal).toISOString()
    : new Date().toISOString();

  const [title, setTitle] = useState(editingExpense?.title ?? '');
  const [amountInput, setAmountInput] = useState(
    editingExpense
      ? String(fromMinorUnits(editingExpense.amount_minor, trip.base_currency))
      : ''
  );
  const [category, setCategory] = useState<ExpenseCategory>(
    editingExpense?.category ?? 'food'
  );
  const [expenseDate, setExpenseDate] = useState(initialDateLocal);
  const [paidByMemberId, setPaidByMemberId] = useState(
    editingExpense?.paid_by_member_id ?? currentMember?.id ?? members[0]?.id ?? ''
  );
  const [splitType, setSplitType] = useState<SplitType>(
    editingExpense?.split_type ?? 'equal'
  );
  const [isFixedAdvance, setIsFixedAdvance] = useState(
    editingExpense?.is_fixed_advance ?? false
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    editingExpense
      ? editingExpense.splits.map((s) => s.member_id)
      : getEligibleMembersForExpense(members, initialIsoDate).eligibleIds
  );
  const [adminOverrideIds, setAdminOverrideIds] = useState<string[]>(() =>
    editingExpense
      ? editingExpense.splits
          .filter((s) => s.is_admin_override)
          .map((s) => s.member_id)
      : []
  );
  const [exactAmounts, setExactAmounts] = useState<Record<string, string>>(() => {
    if (!editingExpense) return {};
    const exactMap: Record<string, string> = {};
    for (const s of editingExpense.splits) {
      exactMap[s.member_id] = String(
        fromMinorUnits(s.share_minor, trip.base_currency)
      );
    }
    return exactMap;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const expenseIso = useMemo(() => {
    if (!expenseDate) return new Date().toISOString();
    const d = new Date(expenseDate);
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }, [expenseDate]);

  const eligibility = useMemo(
    () =>
      getEligibleMembersForExpense(members, expenseIso, {
        adminOverrideIds,
        isAdmin,
      }),
    [members, expenseIso, adminOverrideIds, isAdmin]
  );

  // When expense date changes in Add mode, re-apply default eligible members
  const handleDateChange = (nextLocalDate: string) => {
    setExpenseDate(nextLocalDate);
    if (!editingExpense && nextLocalDate) {
      const parsed = new Date(nextLocalDate);
      if (!Number.isNaN(parsed.getTime())) {
        const nextElig = getEligibleMembersForExpense(
          members,
          parsed.toISOString()
        );
        setSelectedIds(nextElig.eligibleIds);
        setAdminOverrideIds([]);
      }
    }
  };

  const parsedAmountMinor = useMemo(() => {
    const val = Number(amountInput);
    if (!Number.isFinite(val) || val <= 0) return 0;
    try {
      return toMinorUnits(val, trip.base_currency);
    } catch {
      return 0;
    }
  }, [amountInput, trip.base_currency]);

  // Live equal-split preview showing exact minor-unit rounding
  const equalPreviewMap = useMemo(() => {
    const map = new Map<string, number>();
    if (splitType !== 'equal' || parsedAmountMinor <= 0 || selectedIds.length === 0) {
      return map;
    }
    try {
      const shares = computeEqualSplit(
        parsedAmountMinor,
        selectedIds,
        paidByMemberId
      );
      for (const s of shares) {
        map.set(s.memberId, s.shareMinor);
      }
    } catch {
      // Ignore incomplete preview state
    }
    return map;
  }, [splitType, parsedAmountMinor, selectedIds, paidByMemberId]);

  const exactAllocatedMinor = useMemo(() => {
    let sum = 0;
    for (const id of selectedIds) {
      const num = Number(exactAmounts[id] ?? 0);
      if (Number.isFinite(num) && num > 0) {
        sum += toMinorUnits(num, trip.base_currency);
      }
    }
    return sum;
  }, [selectedIds, exactAmounts, trip.base_currency]);

  const toggleParticipant = (memberId: string, isNaturallyEligible: boolean) => {
    if (!isNaturallyEligible && !isAdmin) return;

    setSelectedIds((prev) => {
      const exists = prev.includes(memberId);
      const next = exists
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId];

      if (!isNaturallyEligible) {
        setAdminOverrideIds((ovPrev) =>
          exists ? ovPrev.filter((id) => id !== memberId) : [...ovPrev, memberId]
        );
      }
      return next;
    });
  };

  const fillRemainderForMember = (memberId: string) => {
    if (parsedAmountMinor <= 0) return;
    let othersMinor = 0;
    for (const id of selectedIds) {
      if (id === memberId) continue;
      const num = Number(exactAmounts[id] ?? 0);
      if (Number.isFinite(num) && num > 0) {
        othersMinor += toMinorUnits(num, trip.base_currency);
      }
    }
    const remainingMinor = Math.max(0, parsedAmountMinor - othersMinor);
    setExactAmounts((prev) => ({
      ...prev,
      [memberId]: String(fromMinorUnits(remainingMinor, trip.base_currency)),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const amountMajor = Number(amountInput);
    if (!Number.isFinite(amountMajor) || amountMajor <= 0) {
      setError('Enter a valid amount greater than 0.');
      return;
    }

    if (selectedIds.length === 0) {
      setError('Select at least one person to split this expense with.');
      return;
    }

    if (splitType === 'exact' && exactAllocatedMinor !== parsedAmountMinor) {
      setError(
        `Exact shares (${formatMinorCurrency(exactAllocatedMinor, trip.base_currency)}) must equal total (${formatMinorCurrency(parsedAmountMinor, trip.base_currency)}).`
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        amountMajor,
        category,
        expense_date: expenseIso,
        paid_by_member_id: paidByMemberId,
        split_type: splitType,
        is_fixed_advance: isFixedAdvance,
        selectedParticipantIds: selectedIds,
        exactSharesMajor:
          splitType === 'exact'
            ? selectedIds.map((memberId) => ({
                memberId,
                amountMajor: Number(exactAmounts[memberId] ?? 0) || 0,
              }))
            : undefined,
        adminOverrideIds,
        expectedVersion: editingExpense?.version,
      };

      const url = editingExpense
        ? `/api/trips/${trip.id}/expenses/${editingExpense.id}`
        : `/api/trips/${trip.id}/expenses`;

      const res = await fetch(url, {
        method: editingExpense ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeadersForTrip(trip.id),
        },
        body: JSON.stringify(payload),
      });

      const json = (await res.json()) as {
        bundle?: TripBundle;
        error?: string;
      };
      if (json.bundle) onBundleUpdate(json.bundle);

      if (!res.ok) {
        setError(json.error || 'Could not save expense.');
        return;
      }

      onClose();
    } catch {
      setError('Network error while saving expense.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="expense-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          const rect = dialogRef.current.getBoundingClientRect();
          const inside =
            rect.top <= e.clientY &&
            e.clientY <= rect.bottom &&
            rect.left <= e.clientX &&
            e.clientX <= rect.right;
          if (!inside) onClose();
        }
      }}
      className="m-auto max-h-[92dvh] w-[min(95vw,36rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h1 id="expense-modal-title" className="text-lg font-bold text-slate-900">
          {editingExpense ? 'Edit Expense' : 'Add Expense'}
        </h1>
        <button
          type="button"
          onClick={onClose}
          className="min-h-9 rounded-lg px-2.5 text-sm font-medium text-slate-500 hover:bg-slate-100"
        >
          Close
        </button>
      </div>

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        {/* Title & Amount */}
        <div className="grid gap-3 sm:grid-cols-5">
          <div className="sm:col-span-3">
            <label
              htmlFor="exp-title"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              What was this for?
            </label>
            <input
              id="exp-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Jaipur Hotel or Dinner"
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="exp-amount"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Amount ({trip.base_currency})
            </label>
            <input
              id="exp-amount"
              type="number"
              inputMode="decimal"
              step={exponent === 0 ? '1' : '0.01'}
              min={exponent === 0 ? '1' : '0.01'}
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="0.00"
              className="tabular-nums min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Category Pills */}
        <div>
          <span className="mb-1.5 block text-xs font-semibold text-slate-700">
            Category
          </span>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {CATEGORY_META.map((cat) => {
              const Icon = cat.icon;
              const selected = category === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setCategory(cat.value)}
                  className={`flex min-h-10 flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition ${
                    selected
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Paid By & Date/Time */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="exp-payer"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Paid By
            </label>
            <select
              id="exp-payer"
              value={paidByMemberId}
              onChange={(e) => setPaidByMemberId(e.target.value)}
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
            <label
              htmlFor="exp-date"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Date & Time
            </label>
            <input
              id="exp-date"
              type="datetime-local"
              required
              value={expenseDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Fixed / Advance Cost Toggle */}
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={isFixedAdvance}
            onChange={(e) => setIsFixedAdvance(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-indigo-600"
          />
          <span>
            <strong className="text-slate-900">Inherent / Fixed Advance Cost</strong>{' '}
            (e.g. pre-booked hotel, cab, rental, or tickets shared by the selected people)
          </span>
        </label>

        {/* Split Type */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              Split Among ({selectedIds.length} selected)
            </span>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setSplitType('equal')}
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
                onClick={() => setSplitType('exact')}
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
              const naturallyEligible = !eligibility.excludedIds.includes(member.id) ||
                adminOverrideIds.includes(member.id)
                ? new Date(member.joined_at).getTime() <= new Date(expenseIso).getTime() &&
                  (!member.left_at ||
                    new Date(member.left_at).getTime() >= new Date(expenseIso).getTime())
                : false;

              const joinedLater =
                new Date(member.joined_at).getTime() > new Date(expenseIso).getTime();
              const leftEarlier =
                Boolean(member.left_at) &&
                new Date(member.left_at!).getTime() < new Date(expenseIso).getTime();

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
                      onChange={() =>
                        toggleParticipant(member.id, naturallyEligible)
                      }
                      className="h-4 w-4 accent-indigo-600"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {member.name}
                      </p>
                      {(joinedLater || leftEarlier) && (
                        <p className="flex items-center gap-1 text-[11px] text-amber-700">
                          <ShieldAlert className="h-3 w-3 shrink-0" />
                          {joinedLater ? 'Joined after this date' : 'Left before this date'}
                          {isAdmin ? ' · Admin override available' : ' · Excluded'}
                        </p>
                      )}
                    </div>
                  </label>

                  {splitType === 'equal' ? (
                    <span className="tabular-nums text-xs font-semibold text-slate-700">
                      {checked && parsedAmountMinor > 0
                        ? formatMinorCurrency(previewMinor, trip.base_currency)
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
                          onChange={(e) =>
                            setExactAmounts((prev) => ({
                              ...prev,
                              [member.id]: e.target.value,
                            }))
                          }
                          placeholder="0.00"
                          className="tabular-nums min-h-9 w-24 rounded-lg border border-slate-300 px-2 py-1 text-right text-xs font-semibold text-slate-900"
                        />
                        {parsedAmountMinor > 0 && (
                          <button
                            type="button"
                            onClick={() => fillRemainderForMember(member.id)}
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
                  {formatMinorCurrency(exactAllocatedMinor, trip.base_currency)}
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
                  trip.base_currency
                )}
              </span>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving
              ? 'Saving...'
              : editingExpense
                ? 'Save Expense'
                : 'Add Expense'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
