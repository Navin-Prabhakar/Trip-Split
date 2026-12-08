'use client';

import { Crown, ShieldCheck, UserCheck, UserMinus } from 'lucide-react';
import type { Member } from '@/types/trip';
import { formatDateTimeShort } from '@/lib/date-utils';

interface MemberRowProps {
  member: Member;
  isSelf: boolean;
  isAdmin: boolean;
  isBusy: boolean;
  onEditJoinTime: (member: Member) => void;
  onMarkLeft: (member: Member) => void;
  onQuickUpdate: (
    member: Member,
    payload: { role?: 'admin' | 'member'; status?: 'active' | 'left' }
  ) => void;
}

export function MemberRow({
  member,
  isSelf,
  isAdmin,
  isBusy,
  onEditJoinTime,
  onMarkLeft,
  onQuickUpdate,
}: MemberRowProps) {
  const isLeft = member.status === 'left';

  return (
    <li className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <div
          aria-hidden="true"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
            isLeft ? 'bg-slate-100 text-slate-600' : 'bg-indigo-50 text-indigo-700'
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
                <Crown className="h-3 w-3" aria-hidden="true" />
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
          <p className="mt-1 text-xs text-slate-600">
            Joined: {formatDateTimeShort(member.joined_at)}
            {member.left_at && ` · Left: ${formatDateTimeShort(member.left_at)}`}
          </p>
        </div>
      </div>

      {isAdmin && (
        <div className="flex flex-wrap items-center gap-2 pl-13 sm:pl-0">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onEditJoinTime(member)}
            className="min-h-9 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Edit Join Time
          </button>

          {member.role === 'member' ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onQuickUpdate(member, { role: 'admin' })}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              Make Admin
            </button>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onQuickUpdate(member, { role: 'member' })}
              className="min-h-9 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Set Member
            </button>
          )}

          {isLeft ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onQuickUpdate(member, { status: 'active' })}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
            >
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Reactivate
            </button>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onMarkLeft(member)}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
            >
              <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
              Mark Left
            </button>
          )}
        </div>
      )}
    </li>
  );
}
