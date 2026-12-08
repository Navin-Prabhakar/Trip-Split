import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Member, Trip, TripBundle } from '@/types/trip';

const TRIP_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_ID = '22222222-2222-4222-8222-222222222222';
const MEMBER_ID = '33333333-3333-4333-8333-333333333333';
const LATE_ID = '44444444-4444-4444-8444-444444444444';
const STOP_ID = '55555555-5555-4555-8555-555555555555';
const EXPENSE_ID = '66666666-6666-4666-8666-666666666666';

const baseTrip: Trip = {
  id: TRIP_ID,
  join_code: 'RAJA-1234',
  name: 'Rajasthan Trip',
  origin: 'Delhi',
  destination: 'Udaipur',
  start_date: '2026-12-01',
  end_date: '2026-12-06',
  base_currency: 'INR',
  status: 'active',
  version: 1,
  created_at: '2026-12-01T00:00:00.000Z',
};

const adminMember: Member = {
  id: ADMIN_ID,
  trip_id: TRIP_ID,
  name: 'Aman',
  role: 'admin',
  status: 'active',
  joined_at: '2026-12-01T08:00:00.000Z',
  left_at: null,
  created_at: '2026-12-01T08:00:00.000Z',
};

const regularMember: Member = {
  id: MEMBER_ID,
  trip_id: TRIP_ID,
  name: 'Riya',
  role: 'member',
  status: 'active',
  joined_at: '2026-12-01T08:00:00.000Z',
  left_at: null,
  created_at: '2026-12-01T08:00:00.000Z',
};

const lateMember: Member = {
  id: LATE_ID,
  trip_id: TRIP_ID,
  name: 'Neha',
  role: 'member',
  status: 'active',
  joined_at: '2026-12-04T09:00:00.000Z',
  left_at: null,
  created_at: '2026-12-04T09:00:00.000Z',
};

const baseBundle: TripBundle = {
  trip: baseTrip,
  members: [adminMember, regularMember, lateMember],
  stops: [
    {
      id: STOP_ID,
      trip_id: TRIP_ID,
      name: 'Jaipur',
      order_index: 1,
      arrival_at: null,
      departure_at: null,
      duration_minutes: null,
      notes: null,
      travel_mode_from_prev: 'train',
      latitude: null,
      longitude: null,
      version: 1,
      created_at: '2026-12-01T08:00:00.000Z',
    },
  ],
  expenses: [],
};

const mockState = vi.hoisted(() => ({
  trip: null as Trip | null,
  actor: null as Member | null,
  bundle: null as TripBundle | null,
  supabaseMock: null as unknown,
}));

vi.mock('@/lib/trip-server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/trip-server')>();
  return {
    ...actual,
    fetchTripByIdOrCode: vi.fn(async () => mockState.trip),
    fetchTripBundle: vi.fn(async () => mockState.bundle),
    verifyTripMemberFromHeaders: vi.fn(async () => mockState.actor),
  };
});

vi.mock('@/lib/supabase', () => ({
  getSupabaseServerClient: vi.fn(() => mockState.supabaseMock),
  isSupabaseConfigured: vi.fn(() => true),
}));

import { POST as createTrip } from '@/app/api/trips/route';
import { GET as getTrip, PATCH as patchTrip } from '@/app/api/trips/[id]/route';
import { POST as joinTrip } from '@/app/api/trips/[id]/join/route';
import { PATCH as patchMember } from '@/app/api/trips/[id]/members/[memberId]/route';
import { POST as postStop, PUT as putStops } from '@/app/api/trips/[id]/stops/route';
import { PATCH as patchExpense } from '@/app/api/trips/[id]/expenses/[expenseId]/route';
import { POST as postExpense } from '@/app/api/trips/[id]/expenses/route';

function makeJsonReq(method: string, body: unknown, headers?: Record<string, string>) {
  return new Request('http://localhost/api/test', {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

describe('TripSplit API Route Guards, Validation & Concurrency', () => {
  beforeEach(() => {
    mockState.trip = { ...baseTrip };
    mockState.actor = { ...adminMember };
    mockState.bundle = { ...baseBundle };
  });

  it('POST /api/trips rejects missing fields and inverted dates with 400', async () => {
    const missingRes = await createTrip(
      makeJsonReq('POST', { name: 'Goa', origin: 'Mumbai' })
    );
    expect(missingRes.status).toBe(400);

    const badDateRes = await createTrip(
      makeJsonReq('POST', {
        name: 'Goa',
        creator_name: 'Aman',
        origin: 'Mumbai',
        destination: 'Goa',
        start_date: '2026-12-10',
        end_date: '2026-12-05',
      })
    );
    expect(badDateRes.status).toBe(400);
  });

  it('GET /api/trips/[id] returns 404 when missing and 200 bundle when present', async () => {
    mockState.bundle = null;
    const notFound = await getTrip(new Request('http://localhost/api/trips/bad'), {
      params: Promise.resolve({ id: 'bad' }),
    });
    expect(notFound.status).toBe(404);

    mockState.bundle = baseBundle;
    const found = await getTrip(
      new Request(`http://localhost/api/trips/${TRIP_ID}`),
      { params: Promise.resolve({ id: TRIP_ID }) }
    );
    expect(found.status).toBe(200);
    const data = (await found.json()) as { bundle: TripBundle };
    expect(data.bundle.trip.name).toBe('Rajasthan Trip');
  });

  it('PATCH /api/trips/[id] enforces Admin role (403) and optimistic version locking (409)', async () => {
    mockState.actor = { ...regularMember };
    const forbidden = await patchTrip(
      makeJsonReq('PATCH', { status: 'closed' }),
      { params: Promise.resolve({ id: TRIP_ID }) }
    );
    expect(forbidden.status).toBe(403);

    mockState.actor = { ...adminMember };
    mockState.supabaseMock = {
      from: () => ({
        update: () => ({
          eq: () => ({
            eq: () => ({
              select: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
              }),
            }),
          }),
        }),
      }),
    };

    const conflict = await patchTrip(
      makeJsonReq('PATCH', { status: 'closed', expectedVersion: 1 }),
      { params: Promise.resolve({ id: TRIP_ID }) }
    );
    expect(conflict.status).toBe(409);
  });

  it('POST /api/trips/[id]/join detects duplicate member names (409) and invalid timestamps (400)', async () => {
    const badDate = await joinTrip(
      makeJsonReq('POST', { name: 'Vikram', joined_at: 'not-a-date' }),
      { params: Promise.resolve({ id: TRIP_ID }) }
    );
    expect(badDate.status).toBe(400);

    mockState.supabaseMock = {
      from: () => ({
        select: () => ({
          eq: () => ({
            ilike: async () => ({ data: [{ id: MEMBER_ID, name: 'Riya' }] }),
          }),
        }),
      }),
    };
    const duplicate = await joinTrip(
      makeJsonReq('POST', { name: 'riya' }),
      { params: Promise.resolve({ id: TRIP_ID }) }
    );
    expect(duplicate.status).toBe(409);
  });

  it('PATCH /api/trips/[id]/members/[memberId] protects last Trip Admin from demotion (400)', async () => {
    mockState.supabaseMock = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: adminMember, error: null }),
              eq: async () => ({ count: 1 }),
            }),
          }),
        }),
      }),
    };

    const res = await patchMember(
      makeJsonReq('PATCH', { role: 'member' }),
      { params: Promise.resolve({ id: TRIP_ID, memberId: ADMIN_ID }) }
    );
    expect(res.status).toBe(400);
  });

  it('Stops routes block closed trips (400), left members (403), and stale reorders (409)', async () => {
    mockState.trip = { ...baseTrip, status: 'closed' };
    const closedRes = await postStop(
      makeJsonReq('POST', { name: 'Ajmer', insertIndex: 2 }),
      { params: Promise.resolve({ id: TRIP_ID }) }
    );
    expect(closedRes.status).toBe(400);

    mockState.trip = { ...baseTrip, status: 'active' };
    mockState.actor = { ...regularMember, status: 'left' };
    const leftRes = await postStop(
      makeJsonReq('POST', { name: 'Ajmer', insertIndex: 2 }),
      { params: Promise.resolve({ id: TRIP_ID }) }
    );
    expect(leftRes.status).toBe(403);

    mockState.actor = { ...regularMember, status: 'active' };
    mockState.supabaseMock = {
      rpc: async () => ({
        data: null,
        error: { message: 'VERSION_CONFLICT' },
      }),
    };
    const conflictRes = await putStops(
      makeJsonReq('PUT', { stopIds: [STOP_ID], expectedTripVersion: 0 }),
      { params: Promise.resolve({ id: TRIP_ID }) }
    );
    expect(conflictRes.status).toBe(409);
  });

  it('Expense routes enforce late-joiner override restrictions (400), exact-split sums (400), and optimistic version conflicts (409)', async () => {
    mockState.supabaseMock = {
      from: (table: string) => {
        if (table === 'members') {
          return {
            select: () => ({
              eq: async () => ({
                data: [adminMember, regularMember, lateMember],
                error: null,
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: EXPENSE_ID,
                    trip_id: TRIP_ID,
                    title: 'Dinner',
                    amount_minor: 240000,
                    category: 'food',
                    expense_date: '2026-12-02T20:00:00.000Z',
                    paid_by_member_id: MEMBER_ID,
                    split_type: 'equal',
                    is_fixed_advance: false,
                    version: 2,
                  },
                  error: null,
                }),
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              eq: () => ({
                eq: () => ({
                  select: () => ({
                    maybeSingle: async () => ({ data: null, error: null }),
                  }),
                }),
              }),
            }),
          }),
        };
      },
    };

    // Non-admin trying to charge late joiner Neha on Day 2 expense
    mockState.actor = { ...regularMember };
    const overrideDenied = await postExpense(
      makeJsonReq('POST', {
        title: 'Day 2 Dinner',
        amountMajor: 2400,
        category: 'food',
        expense_date: '2026-12-02T20:00:00.000Z',
        paid_by_member_id: MEMBER_ID,
        split_type: 'equal',
        selectedParticipantIds: [ADMIN_ID, MEMBER_ID, LATE_ID],
        adminOverrideIds: [LATE_ID],
      }),
      { params: Promise.resolve({ id: TRIP_ID }) }
    );
    expect(overrideDenied.status).toBe(400);

    // Exact split mismatch
    const exactMismatch = await postExpense(
      makeJsonReq('POST', {
        title: 'Snacks',
        amountMajor: 100,
        category: 'food',
        expense_date: '2026-12-05T12:00:00.000Z',
        paid_by_member_id: MEMBER_ID,
        split_type: 'exact',
        exactSharesMajor: [
          { memberId: ADMIN_ID, amountMajor: 40 },
          { memberId: MEMBER_ID, amountMajor: 50 },
        ],
      }),
      { params: Promise.resolve({ id: TRIP_ID }) }
    );
    expect(exactMismatch.status).toBe(400);

    // Concurrent edit version conflict (409)
    mockState.actor = { ...adminMember };
    const conflictPatch = await patchExpense(
      makeJsonReq('PATCH', {
        title: 'Updated Dinner',
        amountMajor: 2400,
        expectedVersion: 1,
      }),
      { params: Promise.resolve({ id: TRIP_ID, expenseId: EXPENSE_ID }) }
    );
    expect(conflictPatch.status).toBe(409);
  });
});
