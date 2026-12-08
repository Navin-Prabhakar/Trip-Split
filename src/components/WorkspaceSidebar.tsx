'use client';

import Link from 'next/link';
import { ArrowLeft, Check, Copy, Plus, RefreshCw, Wifi } from 'lucide-react';
import type { Member, Trip } from '@/types/trip';
import type { RealtimeStatus } from '@/hooks/useTripRealtime';
import type { DemoMemberSession } from '@/lib/client-session';

export interface WorkspaceNavTab {
  id: 'route' | 'expenses' | 'balances' | 'summary' | 'group';
  label: string;
  icon: typeof Plus;
  badge?: number;
}

interface WorkspaceSidebarProps {
  trip: Trip;
  tabs: WorkspaceNavTab[];
  activeTab: WorkspaceNavTab['id'];
  currentMember: Member | null;
  demoSessions: DemoMemberSession[];
  copiedInvite: boolean;
  realtimeStatus: RealtimeStatus;
  refreshing: boolean;
  onSelectTab: (tab: WorkspaceNavTab['id']) => void;
  onCopyInvite: () => void;
  onAddExpense: () => void;
  onSwitchDemoMember: (session: DemoMemberSession) => void;
  onRefresh: () => void;
}

export function WorkspaceSidebar({
  trip,
  tabs,
  activeTab,
  currentMember,
  demoSessions,
  copiedInvite,
  realtimeStatus,
  refreshing,
  onSelectTab,
  onCopyInvite,
  onAddExpense,
  onSwitchDemoMember,
  onRefresh,
}: WorkspaceSidebarProps) {
  return (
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
        <p className="mt-1 text-xs text-slate-600">
          {trip.start_date} to {trip.end_date} · {trip.base_currency}
        </p>
        <button
          type="button"
          onClick={onCopyInvite}
          className="mt-3 flex min-h-9 w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          <span className="font-mono">{trip.join_code}</span>
          {copiedInvite ? (
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <Check className="h-3.5 w-3.5" aria-hidden="true" /> Copied
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-indigo-600">
              <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Invite
            </span>
          )}
        </button>
      </div>

      <nav aria-label="Workspace Sections" className="mt-6 flex-1 space-y-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelectTab(tab.id)}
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
              {tab.badge !== undefined && (
                <span className={`text-xs ${active ? 'text-indigo-100' : 'text-slate-500'}`}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {trip.status === 'active' && currentMember?.status === 'active' && (
        <button
          type="button"
          onClick={onAddExpense}
          className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Expense
        </button>
      )}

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
                    if (picked) onSwitchDemoMember(picked);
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

        <div className="flex items-center justify-between text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <Wifi
              aria-hidden="true"
              className={`h-3.5 w-3.5 ${
                realtimeStatus === 'connected' ? 'text-emerald-600' : 'text-amber-600'
              }`}
            />
            {realtimeStatus === 'connected' ? 'Live Sync On' : 'Auto-Refresh'}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
            />
            Sync
          </button>
        </div>
      </div>
    </aside>
  );
}
