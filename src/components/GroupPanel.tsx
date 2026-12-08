'use client';

import { useState } from 'react';
import { Check, Copy, Link2, UserPlus, Users } from 'lucide-react';
import type { Member, Trip } from '@/types/trip';
import { apiRequest } from '@/lib/api-client';
import { toLocalDatetimeInput } from '@/lib/date-utils';
import { MemberRow } from '@/components/MemberRow';
import { MemberTimestampModal } from '@/components/MemberTimestampModal';
import { StatusAlert } from '@/components/StatusAlert';
import { TripSettingsCard } from '@/components/TripSettingsCard';

interface GroupPanelProps {
  trip: Trip;
  members: Member[];
  currentMember: Member | null;
  onRefresh: () => Promise<void>;
}

export function GroupPanel({
  trip,
  members,
  currentMember,
  onRefresh,
}: GroupPanelProps) {
  const isAdmin = currentMember?.role === 'admin';
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [friendName, setFriendName] = useState('');
  const [friendJoinedAt, setFriendJoinedAt] = useState(() =>
    toLocalDatetimeInput(new Date().toISOString())
  );
  const [addingFriend, setAddingFriend] = useState(false);

  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [modalMode, setModalMode] = useState<'leave' | 'join-edit'>('leave');

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/join/${trip.join_code}`
      : `/join/${trip.join_code}`;

  const copyValue = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      setError('Could not access clipboard. You can copy the code manually.');
    }
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendName.trim()) return;
    setError(null);
    setAddingFriend(true);

    const res = await apiRequest(`/api/trips/${trip.id}/join`, {
      method: 'POST',
      body: {
        name: friendName.trim(),
        joined_at: friendJoinedAt
          ? new Date(friendJoinedAt).toISOString()
          : undefined,
      },
      fallbackError: 'Could not add member.',
    });
    setAddingFriend(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }
    setFriendName('');
    await onRefresh();
  };

  const updateMemberQuick = async (
    member: Member,
    payload: { role?: 'admin' | 'member'; status?: 'active' | 'left' }
  ) => {
    setError(null);
    setBusyId(member.id);

    const res = await apiRequest(`/api/trips/${trip.id}/members/${member.id}`, {
      method: 'PATCH',
      tripId: trip.id,
      body: payload,
      fallbackError: 'Failed to update member.',
    });
    setBusyId(null);

    if (!res.ok) {
      setError(res.error);
      return;
    }
    await onRefresh();
  };

  const activeCount = members.filter((m) => m.status === 'active').length;

  return (
    <div className="space-y-6">
      <StatusAlert message={error} />

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Link2 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              Invite Friends to Collaborate
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Share the link or join code. Late joiners only get charged for expenses on or after their join time.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyValue(trip.join_code, 'code')}
              aria-label={`Copy join code ${trip.join_code}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
            >
              {trip.join_code}
              {copiedType === 'code' ? (
                <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4 text-slate-500" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => copyValue(shareUrl, 'link')}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
            >
              {copiedType === 'link' ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Link Copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Copy Invite Link
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Users className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            Trip Members ({activeCount} active / {members.length} total)
          </h2>
          {!isAdmin && (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              Admin controls restricted to Trip Admins
            </span>
          )}
        </div>

        <ul className="divide-y divide-slate-100">
          {members.map((member) => (
            <MemberRow
              key={member.id}
              member={member}
              isSelf={currentMember?.id === member.id}
              isAdmin={isAdmin}
              isBusy={busyId === member.id}
              onEditJoinTime={(m) => {
                setEditingMember(m);
                setModalMode('join-edit');
              }}
              onMarkLeft={(m) => {
                setEditingMember(m);
                setModalMode('leave');
              }}
              onQuickUpdate={updateMemberQuick}
            />
          ))}
        </ul>
      </section>

      {isAdmin && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <UserPlus className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              Add Member Directly
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Add a trip-mate who hasn&apos;t opened the invite link yet and set their join date/time.
            </p>
            <form onSubmit={handleAddFriend} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="add-friend-name"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Member Name
                </label>
                <input
                  id="add-friend-name"
                  type="text"
                  required
                  value={friendName}
                  onChange={(e) => setFriendName(e.target.value)}
                  placeholder="e.g. Riya"
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="add-friend-joined"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Joined At
                </label>
                <input
                  id="add-friend-joined"
                  type="datetime-local"
                  value={friendJoinedAt}
                  onChange={(e) => setFriendJoinedAt(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={addingFriend}
                className="min-h-11 w-full rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                {addingFriend ? 'Adding...' : 'Add to Trip'}
              </button>
            </form>
          </section>

          <TripSettingsCard
            trip={trip}
            onRefresh={onRefresh}
            onError={setError}
          />
        </div>
      )}

      {editingMember && (
        <MemberTimestampModal
          key={`${editingMember.id}-${modalMode}`}
          tripId={trip.id}
          member={editingMember}
          mode={modalMode}
          onClose={() => setEditingMember(null)}
          onRefresh={onRefresh}
          onError={setError}
        />
      )}
    </div>
  );
}
