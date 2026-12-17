# Driveway Detail — Booking Dashboard

Private booking dashboard for **Driveway Detail** (mobile car detailing, New Zealand + USA/Texas).
Two users only, shared business data, light theme, mobile-first, installable as a PWA.

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router) + TypeScript |
| Styling | Tailwind CSS v4 + shadcn/ui (Radix primitives) |
| Icons / toasts / drawers | lucide-react · sonner · vaul |
| Data | Supabase (Postgres + Auth + RLS) via `@supabase/ssr` |
| Forms | react-hook-form + zod |
| Calendar | FullCalendar (phase 3) |
| Charts | Recharts (phase 4) |
| Dates | date-fns |

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in the Supabase values
npm run dev                  # http://localhost:3000
```

Other commands:

```bash
npm run lint
npm run build
npm test                     # unit tests (vitest) for the pure helpers
npm run test:watch
```

## Project structure

```
app/
  (app)/            # authenticated shell: sidebar + mobile tab bar
    page.tsx        # dashboard
    bookings/ calendar/ customers/ settings/
    loading.tsx     # skeletons per route
    error.tsx
  (auth)/login/     # login (phase 1)
  layout.tsx        # fonts, metadata, PWA, splash, toaster
  globals.css       # brand blue scale + status colours + shadcn tokens
components/
  brand/            # logo + mark
  layout/           # sidebar, mobile nav, header
  skeletons/        # stat cards, table, booking cards, calendar, detail
  ui/               # shadcn components
lib/                # utils, nav config (supabase clients + queries land in phase 1+)
data/               # Driveway_Detail_Bookings.xlsx (import source)
docs/               # requirement notes added after the original brief
supabase/           # migrations + seed (phase 1)
```

## Database setup (once per Supabase project)

1. Supabase dashboard → **SQL Editor** → paste `supabase/migrations/0001_init.sql` → **Run**.
2. New query → paste `supabase/migrations/0002_grants.sql` → **Run**. Some projects do not hand
   the PostgREST roles (`authenticated`, `service_role`) their table privileges automatically,
   which shows up as `42501 permission denied for table ...`. RLS still decides the rows.
3. Load the seed data — either `npm run seed:apply` (writes straight to the API with the service
   role key) or paste `supabase/seed.sql` in the SQL Editor. Every file is safe to run twice.
4. Check it with `npm run db:check`.
5. Load the real bookings from the Excel sheet:

   ```bash
   npm run import:excel                 # dry run: prints every row and every correction
   npm run import:excel -- --commit     # writes them
   ```

   It reads `data/Driveway_Detail_Bookings.xlsx` (pass `--file` for another path), tidies the
   sheet as it goes (dates, times, phone zeros, state names, payment wording), keys on the
   sheet's own booking numbers so a second run updates instead of duplicating, and winds the
   booking-number sequence past the highest imported number.
5. **Authentication → Sign In / Providers → Email**: turn *Allow new users to sign up* **off**.
6. **Authentication → Users → Add user**: create the two accounts with *Auto Confirm User* ticked.
   A `profiles` row is created automatically by the `on_auth_user_created` trigger; users created
   before the migration ran are backfilled by the migration itself.
7. Set the display names:

   ```sql
   update public.profiles set display_name = 'Your name'   where id = (select id from auth.users where email = 'you@example.com');
   update public.profiles set display_name = 'Friend name' where id = (select id from auth.users where email = 'friend@example.com');
   ```

Regenerate the seed after editing `supabase/data/locations.json`:

```bash
npm run seed:generate
```

## Design system

- Brand blue **#0C62C5** = `--brand-600`, with a full 50–950 scale exposed as
  Tailwind colours (`bg-brand-600`, `text-brand-700`, …). White background, slate neutrals.
- Status accents are badge/dot only: pending = amber, reschedule = orange, done = green,
  cancelled = gray; paid = green, unpaid = red.
- Radius `0.75rem` (rounded-xl cards), soft `--shadow-card`.
- Font: Plus Jakarta Sans. Light theme only — the `dark:` variant is bound to a `.dark`
  ancestor that is never rendered, so the OS theme cannot flip the UI.
- Inputs are forced to ≥16px so iOS never zooms on focus; tap targets are ≥44px.

## Money and timezones (non-negotiable rules)

- NZ bookings are **NZD**, USA bookings are **USD**. Totals are **never** summed across
  currencies — every metric is per currency or filtered to one country.
- `booking_date` / `booking_time` are **local** values of the job's location.
  Never parse them with `new Date("YYYY-MM-DD")` (that is UTC). "Today" is resolved in the
  booking location's timezone (`Pacific/Auckland` vs `America/Chicago` / `America/Denver`).

## Status

- [x] Phase 0 — scaffold, theme, app shell, splash, skeletons, PWA assets
- [x] Phase 1 — database, RLS, seed, auth, proxy, profiles
- [x] Phase 2 — bookings core (form, list, filters, detail, WhatsApp copy, CSV)
- [x] Phase 3 — calendar (month/week/day/list, drag-and-drop reschedule, slot booking)
- [x] Phase 4 — dashboard (per-currency stats, six-month chart, job mix, reschedule + unpaid lists, slot check)
- [x] Phase 5 — paste-to-create parser (`lib/bookings/parse-message.ts`, 37 unit tests, paste dialog on the booking form)
- [x] Phase 6 — customers directory, settings (services, add-ons, technicians, service areas, account), global ⌘K search
- [x] Phase 7 — polish, QA, accessibility (top progress bar, instant filter feedback, stronger borders and focus rings, skip link, axe-clean pages)
