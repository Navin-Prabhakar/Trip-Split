# TripSplit — Collaborative Multi-Stop Trip Planner & Smart Expense Settlement

**TripSplit** is a real-time collaborative, mobile-first and desktop web application for planning multi-stop group trips, tracking shared expenses with late joiners and early leavers, and generating fair, minimised end-of-trip settlements.

Built for the **GDG IIT Patna × Hack2Skill** challenge.

---

## Core Features

### 1. Collaborative Trip & Group Management
- **Create Trips:** Set trip name, origin, destination, start/end dates, and base currency (`INR`, `USD`, `EUR`, `GBP`, `SGD`, `AED`, `THB`, `JPY`).
- **Shareable Invite Links & Join Codes:** Invite collaborators via `/join/[code]` or short trip codes (e.g., `DEMO-7K4M`).
- **Mid-Trip Join & Early Exit:** Records exact `joined_at` timestamps when new members join an ongoing trip; Trip Admins can mark members as **Left / Inactive** with a specific `left_at` timestamp.
- **Role-Based Controls:** Distinct **Trip Admin** (manages members, join/leave dates, overrides, trip settings, and closing/reopening trips) and **Member** roles.
- **Live Sync + Concurrency Safety:** Supabase Realtime subscriptions push updates automatically across connected devices (with manual sync & polling fallback). Row-level `version` optimistic locking (`409 Conflict` recovery) and atomic Postgres RPCs prevent data corruption when two collaborators edit simultaneously.

### 2. Multi-Stop Route Planner
- **Flexible Routes:** Start with Origin → Destination and add any number of intermediate stops.
- **Insert Anywhere & Reorder:** Click **"Insert Stop Here"** between any two consecutive stops (handled atomically via `insert_stop_at` Postgres RPC), reorder stops cleanly (`reorder_stops` RPC), or remove stops (`delete_stop_and_reindex`).
- **Per-Leg Travel Modes:** Select `Car / Cab`, `Bus`, `Train`, `Flight`, `Bike`, or `Walking` independently for every leg between consecutive stops.
- **Stop Metadata:** Planned arrival/departure date & time, auto-suggested duration of stay, and shared trip notes.

### 3. Deterministic Smart Expense Tracker
- **Categories:** `Stay`, `Food`, `Transport`, `Activities`, `Shopping`, `Other`.
- **Split Types:** **Equal split** among selected members or **Exact amounts** per person.
- **Inherent / Fixed Advance Costs:** Mark upfront bookings (hotels, cabs, rentals, tickets) with explicit participant lists.
- **Late Joiner & Early Leaver Rules:** Automatically excludes members whose `[joined_at, left_at]` window does not cover the expense timestamp—unless a **Trip Admin** explicitly applies an override.
- **Exact Minor-Unit Rounding:** All calculations run in integer minor units (paise/cents) so split shares always sum strictly to the expense total.

### 4. Live Balances & End-of-Trip Analysis
- **Live Running Balances:** View total paid, total consumed, and running net balance (`owed` vs `owes`) at any point.
- **Close Trip & Analytics Dashboard:**
  - Total trip cost & average per-person spend KPIs
  - **Category-wise breakdown** (Donut chart + itemized breakdown)
  - **Day-wise spending trend** (Area chart across trip dates)
  - **Who paid vs. actually consumed** (Grouped bar chart + full table)
- **Minimised Settlement Plan:** Greedy min-cash-flow debt simplification that cancels circular debts (`A → B → C → A`) and reduces total transfers.

---

## Extra Features Implemented

1. **Interactive Route Map & Leg Time Estimates (`RouteMap` + `suggestions.ts`):** Plots trip stops on an interactive SVG coordinate map with travel-mode colored legs, Haversine distance & estimated leg duration, graceful OpenStreetMap Nominatim fallback (with local caching), and a 1-tap **Open in Google Maps** multi-stop directions link.
2. **Per-Stop Local Places & Food Suggestions:** Expandable suggestions on each stop showing places to visit and local dishes to try.
3. **1-Click "Rajasthan Trip" Evaluator Demo (`/api/demo`):** Pre-seeds the full Section 9 scenario (`Delhi → Jaipur → Ajmer → Pushkar → Udaipur`, Days 1–6, Aman/Riya/Karan + late joiner Neha on Day 4, `₹9,000` hotel + `₹2,400` dinner + `₹1,200` scooter) with a **Demo Perspective Switcher** in the sidebar to test Admin vs Member views in one tab.
4. **Copyable Chat Settlement Summary:** 1-tap copy of the complete paid-vs-consumed breakdown and minimised payment list formatted for group chats.
5. **Mobile-First + Desktop Workspace Shell:** Sticky header + thumb-friendly bottom navigation + Floating Action Button (`+ Expense`) on mobile, and persistent sidebar workspace on desktop.

---

## How Late-Joiner & Settlement Logic Works

All financial logic lives in pure, unit-tested TypeScript functions inside [`src/lib/finance.ts`](src/lib/finance.ts) (never computed by an LLM):

1. **Minor-Unit Arithmetic:** Amounts are converted via `toMinorUnits(amount, currency)` into integer paise/cents. In `computeEqualSplit()`, `base = Math.floor(total / n)` and `rem = total % n`; the `+1` minor-unit remainder is distributed deterministically (non-payers first, sorted by `memberId`) so `sum(shares) === total` is guaranteed.
2. **Eligibility Window:** `isMemberEligibleAtDate(member, expenseDate)` checks `member.joined_at <= expenseDate` and `(member.left_at === null || member.left_at >= expenseDate)`. Members outside this window are excluded by default; only an authenticated **Trip Admin** can include them (`is_admin_override = true`).
3. **Debt Simplification:** `computeLiveBalances()` computes `net = paid - consumed` per member (automatically handling self-shares when the payer is part of the split, and cancelling circular `A → B → C → A` debts). `simplifyDebts()` greedily matches the largest debtor with the largest creditor until all balances reach zero in at most `M - 1` transactions.

---

## Edge Cases Handled

| Scenario | Implementation |
|---|---|
| Person joins mid-trip | Excluded by default from earlier expenses; Admin override supported |
| Person leaves early | Excluded automatically from expenses dated after `left_at` |
| Partial expense split | Only selected participants' `consumed` balances update |
| Payer is part of split | `net = paid - consumed` ensures self-share is never owed to self |
| Uneven amounts (`₹100 ÷ 3`) | Integer minor-unit remainder distribution guarantees exact sum |
| Circular debts (`A→B→C→A`) | Net reduction cancels cycles automatically before matching |
| Concurrent multi-user edits | Normalized Postgres rows + `version` optimistic locking (`409`) + `FOR UPDATE` stop RPCs |
| Mid-route stop insertion | `insert_stop_at` RPC shifts `order_index` atomically for all collaborators |
| Leg travel mode updates | Stored per stop (`travel_mode_from_prev`) with instant DB & Realtime sync |

---

## Tech Stack & Declared Open-Source Libraries

- **Framework:** Next.js 16.5 (App Router), React 19, TypeScript
- **Styling:** Tailwind CSS v4
- **Database & Realtime:** Supabase (PostgreSQL + Supabase Realtime)
- **Charts & Icons:** `recharts`, `lucide-react`
- **Testing:** `vitest`

---

## Local Setup & Deployment

### 1. Prerequisites
- Node.js 20+ and npm
- A free [Supabase](https://supabase.com) project

### 2. Database Setup
1. Open your Supabase project → **SQL Editor** → **New query**.
2. Paste the contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.

### 3. Environment Variables
Copy `.env.example` to `.env.local` and fill in your Supabase keys (never commit `.env.local`):

```bash
cp .env.example .env.local
```

Required variables:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

### 4. Install, Test & Run Locally

```bash
npm install
npm test        # Runs Vitest suite for financial engine & edge cases
npm run dev     # Starts local dev server at http://localhost:3000
```

### 5. Deploy on Vercel
1. Push this repository to GitHub.
2. Import the repository on [Vercel](https://vercel.com/new).
3. Add the three environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) in Vercel Project Settings → Environment Variables.
4. Deploy!
