# JP Neuro Medical Centre — Care Portal (Next.js)

A full-stack hospital appointment-management app for **JP Super Speciality Hospital —
Neuro Medical Centre, Tirupati**. Built with **Next.js 15 (App Router)**, **Drizzle ORM +
SQLite**, **Auth.js (NextAuth v5)** role-based auth, and a **shadcn-style light-orange UI**.

> This app lives alongside (and does not modify) the original Python/FastAPI WhatsApp
> assistant in the repo root. It reproduces the same domain rules (slot availability,
> `APT-####` ids, Sunday→Puttur rule, patient notification templates).

## Personas

| Role | Sees |
|---|---|
| **Admin** | Overview dashboard (metrics, 7-day chart, status breakdown, top doctors) + manage doctors, patients, and all appointments (CRUD) + calendar + staff/doctor views |
| **Staff** | Front desk: today's counts, upcoming/week metrics, 7-day chart, pending bookings, confirm/cancel → notifies patient, **month calendar** |
| **Doctor** | Metrics (today/week/unique patients/next) + their own daily schedule for any date + **month calendar** (cancelled hidden) |
| **Patient** | Metrics (upcoming/past/cancelled/messages) + book appointments (cal.com placeholder), view/cancel their own, read notifications |

### Calendar dashboard

Staff and doctors get a **month calendar** (`/staff/calendar`, `/doctor/calendar`):
each day shows an appointment count and status dots; tap a day to see that date's
schedule; tap an appointment for full details. Fully mobile-responsive.

### Deployment

The app runs on **Vercel** with a **Turso** (libSQL) database — the same code runs
locally against a SQLite file. See **[DEPLOYMENT.md](./DEPLOYMENT.md)**.

## Quick start

```bash
cd web
npm install
cp .env.example .env.local     # a working AUTH_SECRET is already provided for local dev
npm run db:push                # create the SQLite schema
npm run db:seed                # load dummy doctors/patients/appointments/users
npm run dev                    # http://localhost:3000
```

The original Python app (if running) stays on port 8000 — untouched.

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | `admin@jpneuro.test` | `admin123` |
| Staff | `staff@jpneuro.test` | `staff123` |
| Doctor | `doctor@jpneuro.test` | `doctor123` |
| Patient | `ravi@patient.test` | `patient123` |
| Patient | `priya@patient.test` | `patient123` |

The login page has one-click buttons to fill these in.

## cal.com integration (placeholder)

`lib/calcom.ts` exposes `getAvailability`, `createBooking`, `cancelBooking`. Today they
delegate to the local SQLite availability/booking logic so everything runs with **no
external services**. To wire up the real cal.com v2 API, fill in the env vars in
`.env.example` and implement the `TODO(cal.com)` bodies — the return shapes are stable so
the UI/actions don't change.

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `start` | Production build / serve |
| `npm run db:push` | Apply schema to SQLite |
| `npm run db:seed` | Seed dummy data |
| `npm run db:reset` | Wipe db + re-push + re-seed |
| `npm run db:studio` | Drizzle Studio (browse the DB) |

## Project layout

```
web/
  app/
    login/                     Credentials login
    (dashboard)/               Shared sidebar shell + session guard
      staff/  doctor/  patient/  admin/{appointments,doctors,patients}/
    api/                       auth + staff/doctor/notifications JSON handlers
  components/  ui/ (shadcn-style)  app-sidebar, status-badge, ...
  db/          schema.ts, index.ts, seed.ts
  lib/         auth, availability (port of db.py), calcom, notifications, queries
```
