'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  BarChart3,
  Check,
  Copy,
  MapPin,
  Plus,
  Receipt,
  RefreshCw,
  Scale,
  UserPlus,
  Users,
  Wifi,
} from 'lucide-react';
import type { Expense, TripBundle } from '@/types/trip';
import { useTripRealtime } from '@/hooks/useTripRealtime';
import {
  getDemoSessions,
  getStoredSession,
  recordRecentTrip,
  saveStoredSession,
  type DemoMemberSession,
  type StoredTripSession,
} from '@/lib/client-session';
import { GroupPanel } from '@/components/GroupPanel';
import { RoutePlanner } from '@/components/RoutePlanner';
import { ExpenseModal } from '@/components/ExpenseModal';
import { ExpenseList } from '@/components/ExpenseList';
import { LiveBalances } from '@/components/LiveBalances';
import { TripAnalytics } from '@/components/TripAnalytics';

type WorkspaceTab = 'route' | 'expenses' | 'balances' | 'summary' | 'group';

interface TripWorkspaceProps {
  tripIdOrCode: string;
}

const NAV_TABS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: typeof MapPin;
}> = [
  { id: 'route', label: 'Route', icon: MapPin },
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'balances', label: 'Balances', icon: Scale },
  { id: 'summary', label: 'Summary', icon: BarChart3 },
  { id: 'group', label: 'Group', icon: Users },
];

export function TripWorkspace({ tripIdOrCode }: TripWorkspaceProps) {
  const [bundle, setBundle] = useState<TripBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('route');
  const [session, setSession] = useState<StoredTripSession | null>(null);
  const [demoSessions, setDemoSessions] = useState<DemoMemberSession[]>([]);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Expense Modal State
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  // Quick inline join state if user opens /trip/[id] on a fresh device
  const [quickJoinName, setQuickJoinName] = useState('');
  const [quickJoining, setQuickJoining] = useState(false);
  const [quickJoinError, setQuickJoinError] = useState<string | null>(null);

  const applyBundle = useCallback((nextBundle: TripBundle) => {
    setBundle(nextBundle);
    setError(null);
    const t = nextBundle.trip;
    setSession(getStoredSession(t.id));
    setDemoSessions(getDemoSessions(t.id));
    recordRecentTrip({
      id: t.id,
      join_code: t.join_code,
      name: t.name,
      origin: t.origin,
      destination: t.destination,
    });
  }, []);

  const loadTrip = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      }
      try {
        const res = await fetch(`/api/trips/${encodeURIComponent(tripIdOrCode)}`, {
          cache: 'no-store',
        });
        const json = (await res.json()) as { bundle?: TripBundle; error?: string };
        if (!res.ok || !json.bundle) {
          setError(json.error || 'Could not load trip.');
          return;
        }
        applyBundle(json.bundle);
      } catch {
        setError('Unable to reach server. Check your connection and try refreshing.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [tripIdOrCode, applyBundle]
  );

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await fetch(`/api/trips/${encodeURIComponent(tripIdOrCode)}`, {
          cache: 'no-store',
        });
        const json = (await res.json()) as { bundle?: TripBundle; error?: string };
        if (!active) return;
        if (!res.ok || !json.bundle) {
          setError(json.error || 'Could not load trip.');
          return;
        }
        applyBundle(json.bundle);
      } catch {
        if (active) {
          setError('Unable to reach server. Check your connection and try refreshing.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [tripIdOrCode, applyBundle]);

  const { status: realtimeStatus } = useTripRealtime(bundle?.trip.id, () =>
    loadTrip(true)
  );

  const currentMember = useMemo(() => {
    if (!bundle || !session) return null;
    return bundle.members.find((m) => m.id === session.memberId) ?? null;
  }, [bundle, session]);

  const handleCopyInvite = async () => {
    if (!bundle) return;
    const link = `${window.location.origin}/join/${bundle.trip.join_code}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleQuickJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bundle || !quickJoinName.trim()) return;
    setQuickJoining(true);
    setQuickJoinError(null);
    try {
      const res = await fetch(`/api/trips/${bundle.trip.id}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: quickJoinName.trim() }),
      });
      const json = (await res.json()) as {
        member?: { id: string; name: string };
        sessionToken?: string;
        bundle?: TripBundle;
        error?: string;
      };
      if (!res.ok || !json.member || !json.sessionToken) {
        setQuickJoinError(json.error || 'Could not join trip.');
        return;
      }
      const nextSession: StoredTripSession = {
        tripId: bundle.trip.id,
        memberId: json.member.id,
        sessionToken: json.sessionToken,
        memberName: json.member.name,
      };
      saveStoredSession(nextSession);
      setSession(nextSession);
      if (json.bundle) setBundle(json.bundle);
      setQuickJoinName('');
    } catch {
      setQuickJoinError('Network error while joining.');
    } finally {
      setQuickJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-slate-50 p-4 sm:p-8">
        <div className="mx-auto max-w-5xl space-y-4">
          <div className="h-20 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
        </div>
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs">
          <h1 className="text-lg font-bold text-slate-900">Trip Unavailable</h1>
          <p className="mt-2 text-sm text-slate-600">{error || 'Trip not found.'}</p>
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => loadTrip(false)}
              className="min-h-11 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Retry
            </button>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Back Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { trip, members, stops, expenses } = bundle;

  return (
    <div className="min-h-[100dvh] bg-slate-50 lg:flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white lg:p-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-indigo-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          All Trips
        </Link>

        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-start justify-between gap-2">
            <h1 className="text-base font-bold text-slate-900">{trip.name}</h1>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                trip.status === 'closed'
                  ? 'bg-slate-200 text-slate-700'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {trip.status}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {trip.origin} → {trip.destination}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {trip.start_date} to {trip.end_date} · {trip.base_currency}
          </p>
          <button
            type="button"
            onClick={handleCopyInvite}
            className="mt-3 flex min-h-9 w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <span className="font-mono">{trip.join_code}</span>
            {copiedInvite ? (
              <span className="inline-flex items-center gap-1 text-emerald-600">
                <Check className="h-3.5 w-3.5" /> Copied
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-indigo-600">
                <Copy className="h-3.5 w-3.5" /> Invite
              </span>
            )}
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Workspace Sections" className="mt-6 flex-1 space-y-1">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-11 w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {tab.label}
                </span>
                {tab.id === 'route' && (
                  <span className={`text-xs ${active ? 'text-indigo-100' : 'text-slate-500'}`}>
                    {stops.length}
                  </span>
                )}
                {tab.id === 'expenses' && (
                  <span className={`text-xs ${active ? 'text-indigo-100' : 'text-slate-500'}`}>
                    {expenses.length}
                  </span>
                )}
                {tab.id === 'group' && (
                  <span className={`text-xs ${active ? 'text-indigo-100' : 'text-slate-500'}`}>
                    {members.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Quick Add Expense CTA */}
        {trip.status === 'active' && currentMember?.status === 'active' && (
          <button
            type="button"
            onClick={() => {
              setEditingExpense(null);
              setExpenseModalOpen(true);
            }}
            className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Add Expense
          </button>
        )}

        {/* Member Identity & Sync Status */}
        <div className="mt-auto space-y-3 border-t border-slate-200 pt-4">
          {currentMember && (
            <div className="rounded-xl bg-indigo-50 px-3 py-2 text-xs">
              <p className="text-indigo-700">Signed in as</p>
              <p className="font-semibold text-indigo-950">
                {currentMember.name} ({currentMember.role === 'admin' ? 'Admin' : 'Member'})
              </p>
              {demoSessions.length > 1 && (
                <div className="mt-2 border-t border-indigo-200/70 pt-2">
                  <label
                    htmlFor="demo-member-switch"
                    className="mb-1 block text-[11px] font-semibold text-indigo-700"
                  >
                    Demo: Switch View
                  </label>
                  <select
                    id="demo-member-switch"
                    value={currentMember.id}
                    onChange={(e) => {
                      const picked = demoSessions.find(
                        (s) => s.memberId === e.target.value
                      );
                      if (picked) {
                        saveStoredSession(picked);
                        setSession(picked);
                      }
                    }}
                    className="w-full rounded-lg border border-indigo-200 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                  >
                    {demoSessions.map((d) => (
                      <option key={d.memberId} value={d.memberId}>
                        {d.memberName} ({d.role})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Wifi
                className={`h-3.5 w-3.5 ${
                  realtimeStatus === 'connected' ? 'text-emerald-600' : 'text-amber-500'
                }`}
              />
              {realtimeStatus === 'connected' ? 'Live Sync On' : 'Auto-Refresh'}
            </span>
            <button
              type="button"
              onClick={() => loadTrip(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Sync
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Sticky Header */}
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <Link
                href="/"
                aria-label="Back to home"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-bold text-slate-900">
                  {trip.name}
                </h1>
                <p className="truncate text-xs text-slate-500">
                  {trip.origin} → {trip.destination} · {trip.base_currency}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyInvite}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700"
              >
                {copiedInvite ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {trip.join_code}
              </button>
              <button
                type="button"
                aria-label="Refresh trip data"
                onClick={() => loadTrip(true)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600"
              >
                <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full max-w-5xl flex-1 p-4 pb-28 sm:p-6 lg:pb-8"
        >
          {/* Prompt direct URL visitors to join so their actions & join_at are tracked */}
          {!currentMember && (
            <section className="mb-6 rounded-2xl border border-indigo-200 bg-indigo-50 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="flex items-center gap-1.5 text-sm font-bold text-indigo-950">
                    <UserPlus className="h-4 w-4 text-indigo-600" />
                    Join &ldquo;{trip.name}&rdquo; to collaborate
                  </h2>
                  <p className="text-xs text-indigo-800">
                    Enter your name to join the trip (your join timestamp will be recorded automatically).
                  </p>
                </div>
                <form onSubmit={handleQuickJoin} className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={quickJoinName}
                    onChange={(e) => setQuickJoinName(e.target.value)}
                    placeholder="Your name"
                    aria-label="Your name"
                    className="min-h-11 rounded-xl border border-indigo-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={quickJoining}
                    className="min-h-11 shrink-0 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {quickJoining ? 'Joining...' : 'Join Trip'}
                  </button>
                </form>
              </div>
              {quickJoinError && (
                <p className="mt-2 text-xs font-medium text-rose-700">{quickJoinError}</p>
              )}
            </section>
          )}

          {activeTab === 'group' && (
            <GroupPanel
              trip={trip}
              members={members}
              currentMember={currentMember}
              onRefresh={() => loadTrip(true)}
            />
          )}

          {activeTab === 'route' && (
            <RoutePlanner
              trip={trip}
              stops={stops}
              currentMember={currentMember}
              onBundleUpdate={applyBundle}
              onRefresh={() => loadTrip(true)}
            />
          )}

          {activeTab === 'expenses' && (
            <ExpenseList
              trip={trip}
              members={members}
              expenses={expenses}
              currentMember={currentMember}
              onAddExpense={() => {
                setEditingExpense(null);
                setExpenseModalOpen(true);
              }}
              onEditExpense={(exp) => {
                setEditingExpense(exp);
                setExpenseModalOpen(true);
              }}
              onBundleUpdate={applyBundle}
            />
          )}

          {activeTab === 'balances' && (
            <LiveBalances
              trip={trip}
              members={members}
              expenses={expenses}
              currentMember={currentMember}
            />
          )}

          {activeTab === 'summary' && (
            <TripAnalytics
              trip={trip}
              members={members}
              expenses={expenses}
              currentMember={currentMember}
              onBundleUpdate={applyBundle}
            />
          )}
        </main>
      </div>

      {/* Mobile Quick Add Expense Floating Button */}
      {trip.status === 'active' && currentMember?.status === 'active' && (
        <button
          type="button"
          onClick={() => {
            setEditingExpense(null);
            setExpenseModalOpen(true);
          }}
          aria-label="Quick add expense"
          className="fixed right-4 bottom-20 z-30 inline-flex h-12 items-center gap-1.5 rounded-full bg-indigo-600 px-4 text-sm font-semibold text-white shadow-lg transition hover:bg-indigo-700 lg:hidden"
        >
          <Plus className="h-4 w-4" />
          Expense
        </button>
      )}

      {/* Shared Expense Modal */}
      {expenseModalOpen && (
        <ExpenseModal
          key={editingExpense?.id ?? 'new-expense'}
          trip={trip}
          members={members}
          currentMember={currentMember}
          editingExpense={editingExpense}
          onClose={() => {
            setExpenseModalOpen(false);
            setEditingExpense(null);
          }}
          onBundleUpdate={applyBundle}
        />
      )}

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden"
      >
        <div className="grid grid-cols-5">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold transition ${
                  active ? 'text-indigo-600' : 'text-slate-600'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
