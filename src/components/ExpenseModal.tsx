'use client';

import { useMemo, useState } from 'react';
import type {
  Expense,
  ExpenseCategory,
  Member,
  SplitType,
  Trip,
  TripBundle,
} from '@/types/trip';
import { apiRequest } from '@/lib/api-client';
import { toLocalDatetimeInput } from '@/lib/date-utils';
import {
  computeEqualSplit,
  formatMinorCurrency,
  fromMinorUnits,
  getCurrencyExponent,
  getEligibleMembersForExpense,
  toMinorUnits,
} from '@/lib/finance';
import { AccessibleDialog } from '@/components/AccessibleDialog';
import { ExpenseFormFields } from '@/components/ExpenseFormFields';
import { ExpenseParticipantList } from '@/components/ExpenseParticipantList';
import { StatusAlert } from '@/components/StatusAlert';

interface ExpenseModalProps {
  trip: Trip;
  members: Member[];
  currentMember: Member | null;
  editingExpense: Expense | null;
  onClose: () => void;
  onBundleUpdate: (bundle: TripBundle) => void;
}

export function ExpenseModal({
  trip,
  members,
  currentMember,
  editingExpense,
  onClose,
  onBundleUpdate,
}: ExpenseModalProps) {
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

  const expenseIso = useMemo(() => {
    if (!expenseDate) return new Date().toISOString();
    const d = new Date(expenseDate);
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }, [expenseDate]);

  const handleDateChange = (nextLocalDate: string) => {
    setExpenseDate(nextLocalDate);
    if (!editingExpense && nextLocalDate) {
      const parsed = new Date(nextLocalDate);
      if (!Number.isNaN(parsed.getTime())) {
        const nextElig = getEligibleMembersForExpense(members, parsed.toISOString());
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

  const equalPreviewMap = useMemo(() => {
    const map = new Map<string, number>();
    if (splitType !== 'equal' || parsedAmountMinor <= 0 || selectedIds.length === 0) {
      return map;
    }
    try {
      const shares = computeEqualSplit(parsedAmountMinor, selectedIds, paidByMemberId);
      for (const s of shares) map.set(s.memberId, s.shareMinor);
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
      if (!isNaturallyEligible) {
        setAdminOverrideIds((ov) =>
          exists ? ov.filter((id) => id !== memberId) : [...ov, memberId]
        );
      }
      return exists ? prev.filter((id) => id !== memberId) : [...prev, memberId];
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
    const url = editingExpense
      ? `/api/trips/${trip.id}/expenses/${editingExpense.id}`
      : `/api/trips/${trip.id}/expenses`;

    const res = await apiRequest<{ bundle?: TripBundle; error?: string }>(url, {
      method: editingExpense ? 'PATCH' : 'POST',
      tripId: trip.id,
      body: {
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
      },
      fallbackError: 'Could not save expense.',
    });
    setSaving(false);

    if (res.ok && res.data.bundle) {
      onBundleUpdate(res.data.bundle);
      onClose();
      return;
    }
    if (!res.ok && res.data?.bundle) onBundleUpdate(res.data.bundle);
    setError(res.ok ? 'Could not save expense.' : res.error);
  };

  return (
    <AccessibleDialog
      open
      titleId="expense-modal-title"
      title={editingExpense ? 'Edit Expense' : 'Add Expense'}
      maxWidthClass="w-[min(95vw,36rem)]"
      onClose={onClose}
    >
      <StatusAlert message={error} className="mb-4" />

      <form onSubmit={handleSubmit} className="space-y-4">
        <ExpenseFormFields
          currency={trip.base_currency}
          exponent={exponent}
          members={members}
          title={title}
          amountInput={amountInput}
          category={category}
          paidByMemberId={paidByMemberId}
          expenseDate={expenseDate}
          isFixedAdvance={isFixedAdvance}
          onTitleChange={setTitle}
          onAmountChange={setAmountInput}
          onCategoryChange={setCategory}
          onPaidByChange={setPaidByMemberId}
          onDateChange={handleDateChange}
          onFixedAdvanceChange={setIsFixedAdvance}
        />

        <ExpenseParticipantList
          members={members}
          currency={trip.base_currency}
          expenseIso={expenseIso}
          isAdmin={isAdmin}
          splitType={splitType}
          selectedIds={selectedIds}
          parsedAmountMinor={parsedAmountMinor}
          equalPreviewMap={equalPreviewMap}
          exactAmounts={exactAmounts}
          exactAllocatedMinor={exactAllocatedMinor}
          onSplitTypeChange={setSplitType}
          onToggleParticipant={toggleParticipant}
          onExactAmountChange={(id, val) =>
            setExactAmounts((prev) => ({ ...prev, [id]: val }))
          }
          onFillRemainder={fillRemainderForMember}
        />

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
    </AccessibleDialog>
  );
}
