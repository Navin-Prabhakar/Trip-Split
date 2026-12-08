'use client';

import Link from 'next/link';
import { ArrowLeft, Check, Copy, Plus, RefreshCw } from 'lucide-react';
import type { Member, Trip } from '@/types/trip';
import type { WorkspaceNavTab } from '@/components/WorkspaceSidebar';

interface WorkspaceMobileHeaderProps {
  trip: Trip;
  copiedInvite: boolean;
  refreshing: boolean;
  onCopyInvite: () => void;
  onRefresh: () => void;
}

export function WorkspaceMobileHeader({
  trip,
  copiedInvite,
  refreshing,
  onCopyInvite,
  onRefresh,
}: WorkspaceMobileHeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/"
            aria-label="Back to home"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">{trip.name}</p>
            <p className="truncate text-xs text-slate-600">
              {trip.origin} → {trip.destination} · {trip.base_currency}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onCopyInvite}
            aria-label={`Copy invite link for ${trip.join_code}`}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700"
          >
            {copiedInvite ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {trip.join_code}
          </button>
          <button
            type="button"
            aria-label="Refresh trip data"
            onClick={onRefresh}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600"
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
            />
          </button>
        </div>
      </div>
    </header>
  );
}

interface WorkspaceMobileNavProps {
  trip: Trip;
  currentMember: Member | null;
  tabs: WorkspaceNavTab[];
  activeTab: WorkspaceNavTab['id'];
  onSelectTab: (tab: WorkspaceNavTab['id']) => void;
  onAddExpense: () => void;
}

export function WorkspaceMobileNav({
  trip,
  currentMember,
  tabs,
  activeTab,
  onSelectTab,
  onAddExpense,
}: WorkspaceMobileNavProps) {
  return (
    <>
      {trip.status === 'active' && currentMember?.status === 'active' && (
        <button
          type="button"
          onClick={onAddExpense}
          aria-label="Quick add expense"
          className="fixed right-4 bottom-20 z-30 inline-flex h-12 items-center gap-1.5 rounded-full bg-indigo-600 px-4 text-sm font-semibold text-white shadow-lg transition hover:bg-indigo-700 lg:hidden"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Expense
        </button>
      )}

      <nav
        aria-label="Mobile Navigation"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden"
      >
        <div className="grid grid-cols-5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(tab.id)}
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
    </>
  );
}
