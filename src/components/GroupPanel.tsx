'use client';

import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Link2,
  Settings,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Member, Trip } from '@/types/trip';
import { authHeadersForTrip } from '@/lib/client-session';

interface GroupPanelProps {
  trip: Trip;
  members: Member[];
  currentMember: Member | null;
  onRefresh: () => Promise<void>;
}

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'SGD', 'AED', 'THB', 'JPY'];

function toLocalDatetimeInput(iso: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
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

  // Add friend state (Admin helper)
  const [friendName, setFriendName] = useState('');
  const [friendJoinedAt, setFriendJoinedAt] = useState(() =>
    toLocalDatetimeInput(new Date().toISOString())
  );
  const [addingFriend, setAddingFriend] = useState(false);

  // Mark-left / edit-dates modal state
  const leaveDialogRef = useRef<HTMLDialogElement>(null);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [leaveTimestamp, setLeaveTimestamp] = useState('');
  const [joinTimestamp, setJoinTimestamp] = useState('');
  const [modalMode, setModalMode] = useState<'leave' | 'join-edit'>('leave');

  // Trip settings state
  const [tripName, setTripName] = useState(trip.name);
  const [origin, setOrigin] = useState(trip.origin);
  const [destination, setDestination] = useState(trip.destination);
  const [startDate, setStartDate] = useState(trip.start_date.slice(0, 10));
  const [endDate, setEndDate] = useState(trip.end_date.slice(0, 10));
  const [baseCurrency, setBaseCurrency] = useState(trip.base_currency);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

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
    try {
      const res = await fetch(`/api/trips/${trip.id}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: friendName.trim(),
          joined_at: friendJoinedAt ? new Date(friendJoinedAt).toISOString() : undefined,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Could not add member.');
        return;
      }
      setFriendName('');
      await onRefresh();
    } catch {
      setError('Network error while adding member.');
    } finally {
      setAddingFriend(false);
    }
  };

  const openMemberModal = (member: Member, mode: 'leave' | 'join-edit') => {
    setEditingMember(member);
    setModalMode(mode);
    setLeaveTimestamp(toLocalDatetimeInput(member.left_at || new Date().toISOString()));
    setJoinTimestamp(toLocalDatetimeInput(member.joined_at));
    leaveDialogRef.current?.showModal();
  };

  const closeMemberModal = () => {
    leaveDialogRef.current?.close();
    setEditingMember(null);
  };

  const submitMemberModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setError(null);
    setBusyId(editingMember.id);
    try {
      const payload =
        modalMode === 'leave'
          ? {
              status: 'left',
              left_at: leaveTimestamp
                ? new Date(leaveTimestamp).toISOString()
                : new Date().toISOString(),
            }
          : {
              joined_at: joinTimestamp
                ? new Date(joinTimestamp).toISOString()
                : editingMember.joined_at,
            };

      const res = await fetch(`/api/trips/${trip.id}/members/${editingMember.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...authHeadersForTrip(trip.id),
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Failed to update member.');
        return;
      }
      closeMemberModal();
      await onRefresh();
    } catch {
      setError('Network error while updating member.');
    } finally {
      setBusyId(null);
    }
  };

  const updateMemberQuick = async (
    member: Member,
    payload: { role?: 'admin' | 'member'; status?: 'active' | 'left' }
  ) => {
    setError(null);
    setBusyId(member.id);
    try {
      const res = await fetch(`/api/trips/${trip.id}/members/${member.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...authHeadersForTrip(trip.id),
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Failed to update member.');
        return;
      }
      await onRefresh();
    } catch {
      setError('Network error while updating member.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveTripSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSettingsSaved(false);
    setSavingSettings(true);
    try {
      const res = await fetch(`/api/trips/${trip.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...authHeadersForTrip(trip.id),
        },
        body: JSON.stringify({
          name: tripName,
          origin,
          destination,
          start_date: startDate,
          end_date: endDate,
          base_currency: baseCurrency,
          expectedVersion: trip.version,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Failed to update trip settings.');
        await onRefresh();
        return;
      }
      setSettingsSaved(true);
      await onRefresh();
      setTimeout(() => setSettingsSaved(false), 2500);
    } catch {
      setError('Network error while saving settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const activeCount = members.filter((m) => m.status === 'active').length;

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {error}
        </div>
      )}

      {/* Invite Friends Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Link2 className="h-4 w-4 text-indigo-600" />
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
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
            >
              {trip.join_code}
              {copiedType === 'code' ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4 text-slate-500" />
              )}
            </button>
            <button
              type="button"
              onClick={() => copyValue(shareUrl, 'link')}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
            >
              {copiedType === 'link' ? (
                <>
                  <Check className="h-4 w-4" />
                  Link Copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy Invite Link
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Member Roster */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Users className="h-4 w-4 text-indigo-600" />
            Trip Members ({activeCount} active / {members.length} total)
          </h2>
          {!isAdmin && (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              Admin controls restricted to Trip Admins
            </span>
          )}
        </div>

        <ul className="divide-y divide-slate-100">
          {members.map((member) => {
            const isSelf = currentMember?.id === member.id;
            const isLeft = member.status === 'left';
            const isBusy = busyId === member.id;
            return (
              <li
                key={member.id}
                className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                      isLeft
                        ? 'bg-slate-100 text-slate-500'
                        : 'bg-indigo-50 text-indigo-700'
                    }`}
                  >
                    {member.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-semibold text-slate-900">
                        {member.name}
                      </span>
                      {isSelf && (
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                          You
                        </span>
                      )}
                      {member.role === 'admin' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                          <Crown className="h-3 w-3" />
                          Trip Admin
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                          Member
                        </span>
                      )}
                      {isLeft ? (
                        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">
                          Left
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Joined: {formatDateTime(member.joined_at)}
                      {member.left_at && ` · Left: ${formatDateTime(member.left_at)}`}
                    </p>
                  </div>
                </div>

                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-2 pl-13 sm:pl-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openMemberModal(member, 'join-edit')}
                      className="min-h-9 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      Edit Join Time
                    </button>

                    {member.role === 'member' ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateMemberQuick(member, { role: 'admin' })}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
                        Make Admin
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateMemberQuick(member, { role: 'member' })}
                        className="min-h-9 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                      >
                        Set Member
                      </button>
                    )}

                    {isLeft ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateMemberQuick(member, { status: 'active' })}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Reactivate
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openMemberModal(member, 'leave')}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        Mark Left
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Admin: Add Member Directly + Trip Settings */}
      {isAdmin && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <UserPlus className="h-4 w-4 text-indigo-600" />
              Add Member Directly
            </h3>
            <p className="mt-1 text-xs text-slate-500">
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

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Settings className="h-4 w-4 text-indigo-600" />
              Trip Settings (Admin)
            </h3>
            <form onSubmit={handleSaveTripSettings} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="settings-trip-name"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Trip Name
                </label>
                <input
                  id="settings-trip-name"
                  type="text"
                  required
                  value={tripName}
                  onChange={(e) => setTripName(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="settings-origin"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Origin
                  </label>
                  <input
                    id="settings-origin"
                    type="text"
                    required
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="settings-destination"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Destination
                  </label>
                  <input
                    id="settings-destination"
                    type="text"
                    required
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label
                    htmlFor="settings-start"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Start Date
                  </label>
                  <input
                    id="settings-start"
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="settings-end"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    End Date
                  </label>
                  <input
                    id="settings-end"
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="settings-currency"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Currency
                  </label>
                  <select
                    id="settings-currency"
                    value={baseCurrency}
                    onChange={(e) => setBaseCurrency(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  >
                    {CURRENCIES.map((cur) => (
                      <option key={cur} value={cur}>
                        {cur}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={savingSettings}
                className="min-h-11 w-full rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                {savingSettings
                  ? 'Saving...'
                  : settingsSaved
                    ? 'Settings Saved!'
                    : 'Save Trip Settings'}
              </button>
            </form>
          </section>
        </div>
      )}

      {/* Native Modal Dialog for Member Leave / Join Timestamp */}
      <dialog
        ref={leaveDialogRef}
        closedby="any"
        aria-labelledby="member-modal-title"
        onClick={(e) => {
          if (e.target === leaveDialogRef.current) {
            const rect = leaveDialogRef.current.getBoundingClientRect();
            const inside =
              rect.top <= e.clientY &&
              e.clientY <= rect.bottom &&
              rect.left <= e.clientX &&
              e.clientX <= rect.right;
            if (!inside) closeMemberModal();
          }
        }}
        className="m-auto w-[min(92vw,28rem)] rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <h1 id="member-modal-title" className="text-lg font-bold text-slate-900">
          {modalMode === 'leave'
            ? `Mark ${editingMember?.name ?? ''} as Left`
            : `Edit Join Time for ${editingMember?.name ?? ''}`}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {modalMode === 'leave'
            ? 'They will not be charged for any expenses dated after this exit time.'
            : 'By default, members are only included in expenses dated on or after their join time.'}
        </p>

        <form onSubmit={submitMemberModal} className="mt-4 space-y-4">
          {modalMode === 'leave' ? (
            <div>
              <label
                htmlFor="member-leave-at"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Exit Date & Time
              </label>
              <input
                id="member-leave-at"
                type="datetime-local"
                required
                value={leaveTimestamp}
                onChange={(e) => setLeaveTimestamp(e.target.value)}
                className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          ) : (
            <div>
              <label
                htmlFor="member-join-at"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Join Date & Time
              </label>
              <input
                id="member-join-at"
                type="datetime-local"
                required
                value={joinTimestamp}
                onChange={(e) => setJoinTimestamp(e.target.value)}
                className="min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={closeMemberModal}
              className="min-h-11 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyId !== null}
              className={`min-h-11 rounded-xl px-4 py-2 text-sm font-semibold text-white ${
                modalMode === 'leave'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {busyId ? 'Saving...' : modalMode === 'leave' ? 'Confirm Left' : 'Save Join Time'}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
