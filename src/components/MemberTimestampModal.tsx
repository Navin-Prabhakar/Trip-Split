'use client';

import { useState } from 'react';
import type { Member } from '@/types/trip';
import { toLocalDatetimeInput } from '@/lib/date-utils';
import { authHeadersForTrip } from '@/lib/client-session';
import { AccessibleDialog } from '@/components/AccessibleDialog';

interface MemberTimestampModalProps {
  tripId: string;
  member: Member;
  mode: 'leave' | 'join-edit';
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
}

export function MemberTimestampModal({
  tripId,
  member,
  mode,
  onClose,
  onRefresh,
  onError,
}: MemberTimestampModalProps) {
  const [timestamp, setTimestamp] = useState(() =>
    mode === 'leave'
      ? toLocalDatetimeInput(member.left_at || new Date().toISOString())
      : toLocalDatetimeInput(member.joined_at)
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload =
        mode === 'leave'
          ? {
              status: 'left',
              left_at: timestamp
                ? new Date(timestamp).toISOString()
                : new Date().toISOString(),
            }
          : {
              joined_at: timestamp
                ? new Date(timestamp).toISOString()
                : member.joined_at,
            };

      const res = await fetch(`/api/trips/${tripId}/members/${member.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...authHeadersForTrip(tripId),
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        onError(json.error || 'Failed to update member.');
        return;
      }
      onClose();
      await onRefresh();
    } catch {
      onError('Network error while updating member.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AccessibleDialog
      open
      titleId="member-modal-title"
      title={
        mode === 'leave'
          ? `Mark ${member.name} as Left`
          : `Edit Join Time for ${member.name}`
      }
      maxWidthClass="w-[min(92vw,28rem)]"
      onClose={onClose}
    >
      <p className="text-sm text-slate-600">
        {mode === 'leave'
          ? 'They will not be charged for any expenses dated after this exit time.'
          : 'By default, members are only included in expenses dated on or after their join time.'}
      </p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label
            htmlFor="member-timestamp-input"
            className="mb-1 block text-sm font-medium text-slate-700"
          >
            {mode === 'leave' ? 'Exit Date & Time' : 'Join Date & Time'}
          </label>
          <input
            id="member-timestamp-input"
            type="datetime-local"
            required
            value={timestamp}
            onChange={(e) => setTimestamp(e.target.value)}
            className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div className="flex justify-end gap-2">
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
            className={`min-h-11 rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
              mode === 'leave'
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-indigo-600 hover:bg-indigo-700'
            }`}
          >
            {saving
              ? 'Saving...'
              : mode === 'leave'
                ? 'Confirm Left'
                : 'Save Join Time'}
          </button>
        </div>
      </form>
    </AccessibleDialog>
  );
}
