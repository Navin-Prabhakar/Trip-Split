'use client';

export interface StoredTripSession {
  tripId: string;
  memberId: string;
  sessionToken: string;
  memberName: string;
}

export interface DemoMemberSession extends StoredTripSession {
  role: 'admin' | 'member';
}

export interface RecentTripEntry {
  id: string;
  join_code: string;
  name: string;
  origin: string;
  destination: string;
}

const SESSION_PREFIX = 'tripsplit:session:';
const DEMO_SESSIONS_PREFIX = 'tripsplit:demo-sessions:';
const RECENT_KEY = 'tripsplit:recent-trips';

export function getStoredSession(tripId: string): StoredTripSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${SESSION_PREFIX}${tripId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredTripSession;
    if (!parsed.memberId || !parsed.sessionToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: StoredTripSession): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(
    `${SESSION_PREFIX}${session.tripId}`,
    JSON.stringify(session)
  );
}

export function clearStoredSession(tripId: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(`${SESSION_PREFIX}${tripId}`);
}

export function saveDemoSessions(
  tripId: string,
  sessions: DemoMemberSession[]
): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(
    `${DEMO_SESSIONS_PREFIX}${tripId}`,
    JSON.stringify(sessions)
  );
}

export function getDemoSessions(tripId: string): DemoMemberSession[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${DEMO_SESSIONS_PREFIX}${tripId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DemoMemberSession[]) : [];
  } catch {
    return [];
  }
}

export function getRecentTrips(): RecentTripEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecentTripEntry[]) : [];
  } catch {
    return [];
  }
}

export function recordRecentTrip(entry: RecentTripEntry): void {
  if (typeof window === 'undefined') return;
  const existing = getRecentTrips().filter((item) => item.id !== entry.id);
  const updated = [entry, ...existing].slice(0, 6);
  window.localStorage.setItem(RECENT_KEY, JSON.stringify(updated));
}

export function authHeadersForTrip(tripId: string): Record<string, string> {
  const session = getStoredSession(tripId);
  if (!session) return {};
  return {
    'x-member-id': session.memberId,
    'x-member-token': session.sessionToken,
  };
}

/**
 * Persists a member's active trip session, recent trip shortcut, and optional demo perspectives.
 */
export function persistTripSession(params: {
  trip: RecentTripEntry;
  member: { id: string; name: string };
  sessionToken: string;
  demoSessions?: DemoMemberSession[];
}): StoredTripSession {
  const session: StoredTripSession = {
    tripId: params.trip.id,
    memberId: params.member.id,
    sessionToken: params.sessionToken,
    memberName: params.member.name,
  };
  saveStoredSession(session);
  recordRecentTrip(params.trip);
  if (params.demoSessions) {
    saveDemoSessions(params.trip.id, params.demoSessions);
  }
  return session;
}
