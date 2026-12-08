'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BarChart3, MapPin, Receipt, Scale, Users } from 'lucide-react';
import type { Expense, TripBundle } from '@/types/trip';
import { useTripRealtime } from '@/hooks/useTripRealtime';
import { apiRequest } from '@/lib/api-client';
import {
  getDemoSessions,
  getStoredSession,
  recordRecentTrip,
  saveStoredSession,
  type DemoMemberSession,
  type StoredTripSession,
} from '@/lib/client-session';
import { ExpenseList } from '@/components/ExpenseList';
import { ExpenseModal } from '@/components/ExpenseModal';
import { GroupPanel } from '@/components/GroupPanel';
import { LiveBalances } from '@/components/LiveBalances';
import { QuickJoinBanner } from '@/components/QuickJoinBanner';
import { RoutePlanner } from '@/components/RoutePlanner';
import { TripAnalytics } from '@/components/TripAnalytics';
import {
  WorkspaceMobileHeader,
  WorkspaceMobileNav,
} from '@/components/WorkspaceMobileChrome';
import {
  WorkspaceSidebar,
  type WorkspaceNavTab,
} from '@/components/WorkspaceSidebar';

interface TripWorkspaceProps {
  tripIdOrCode: string;
}

export function TripWorkspace({ tripIdOrCode }: TripWorkspaceProps) {
  const [bundle, setBundle] = useState<TripBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceNavTab['id']>('route');
  const [session, setSession] = useState<StoredTripSession | null>(null);
  const [demoSessions, setDemoSessions] = useState<DemoMemberSession[]>([]);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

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

  const fetchTripData = useCallback(
    () =>
      apiRequest<{ bundle?: TripBundle; error?: string }>(
        `/api/trips/${encodeURIComponent(tripIdOrCode)}`,
        {
          cache: 'no-store',
          fallbackError: 'Could not load trip.',
        }
      ),
    [tripIdOrCode]
  );

  const loadTrip = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      const res = await fetchTripData();
      if (!res.ok || !res.data.bundle) {
        setError(res.ok ? 'Could not load trip.' : res.error);
      } else {
        applyBundle(res.data.bundle);
      }
      setLoading(false);
      setRefreshing(false);
    },
    [fetchTripData, applyBundle]
  );

  useEffect(() => {
    let active = true;
    async function init() {
      const res = await fetchTripData();
      if (!active) return;
      if (!res.ok || !res.data.bundle) {
        setError(res.ok ? 'Could not load trip.' : res.error);
      } else {
        applyBundle(res.data.bundle);
      }
      setLoading(false);
    }
    void init();
    return () => {
      active = false;
    };
  }, [fetchTripData, applyBundle]);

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

  if (loading) {
    return (
      <div
        className="min-h-[100dvh] bg-slate-50 p-4 sm:p-8"
        aria-busy="true"
        aria-label="Loading trip workspace"
      >
        <div className="mx-auto max-w-5xl space-y-4">
          <div className="h-20 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
        </div>
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-slate-50 p-4">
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
      </main>
    );
  }

  const { trip, members, stops, expenses } = bundle;
  const navTabs: WorkspaceNavTab[] = [
    { id: 'route', label: 'Route', icon: MapPin, badge: stops.length },
    { id: 'expenses', label: 'Expenses', icon: Receipt, badge: expenses.length },
    { id: 'balances', label: 'Balances', icon: Scale },
    { id: 'summary', label: 'Summary', icon: BarChart3 },
    { id: 'group', label: 'Group', icon: Users, badge: members.length },
  ];

  const openAddExpense = () => {
    setEditingExpense(null);
    setExpenseModalOpen(true);
  };

  return (
    <div className="min-h-[100dvh] bg-slate-50 lg:flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <WorkspaceSidebar
        trip={trip}
        tabs={navTabs}
        activeTab={activeTab}
        currentMember={currentMember}
        demoSessions={demoSessions}
        copiedInvite={copiedInvite}
        realtimeStatus={realtimeStatus}
        refreshing={refreshing}
        onSelectTab={setActiveTab}
        onCopyInvite={handleCopyInvite}
        onAddExpense={openAddExpense}
        onSwitchDemoMember={(picked) => {
          saveStoredSession(picked);
          setSession(picked);
        }}
        onRefresh={() => loadTrip(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <WorkspaceMobileHeader
          trip={trip}
          copiedInvite={copiedInvite}
          refreshing={refreshing}
          onCopyInvite={handleCopyInvite}
          onRefresh={() => loadTrip(true)}
        />

        <main
          id="main-content"
          className="mx-auto w-full max-w-5xl flex-1 p-4 pb-28 sm:p-6 lg:pb-8"
        >
          {!currentMember && (
            <QuickJoinBanner
              trip={trip}
              onJoined={(nextSession, nextBundle) => {
                setSession(nextSession);
                if (nextBundle) applyBundle(nextBundle);
              }}
            />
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
              onAddExpense={openAddExpense}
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

      <WorkspaceMobileNav
        trip={trip}
        currentMember={currentMember}
        tabs={navTabs}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onAddExpense={openAddExpense}
      />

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
    </div>
  );
}
