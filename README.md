# Event Ticket Booking System

## Overview
Full-stack event ticket booking system. RESTful backend (NestJS + TypeScript + Prisma + PostgreSQL) and a React single-page application (Vite + Tailwind CSS) with Vitest/React Testing Library.

Built as a TDD kata (red → green → refactor) with a clear Git commit history.

## Tech stack
- **Backend:** NestJS, TypeScript, Prisma ORM, PostgreSQL, JWT auth, class-validator, Jest, Supertest
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, React Router, Axios, Vitest, React Testing Library

## Design decisions (assessment PDF is the source of truth)

- **Endpoints and error format** follow the PDF exactly: `{ "statusCode": <int>, "message": "<clear message>", "error": "<short code>" }`. Unknown event -> 404; cancelling someone else's booking -> 403; duplicate event code -> 409.
- **Authentication:** all `/api/events` routes require a JWT (`JwtAuthGuard`); mutations require `ADMIN` (`RolesGuard`) — no token -> 401, USER -> 403. The user id always comes from the JWT, never the request body.
- **Auth:** emails are normalised (trim + lowercase) on register and login. `register` never accepts a role (a `role` field is rejected with 400 by the whitelisting `ValidationPipe`); an admin is created only by the seed script. Passwords are bcrypt-hashed and never stored in plain text; the JWT payload contains `sub` and `role`.
- **JWT:** a single global `JwtModule.registerAsync` wired through `ConfigService` (in `AppModule`) so guards work in any feature module without re-importing. `JWT_SECRET` fails fast — the server refuses to start without it.
- **Money:** stored as integer **paise** internally (`pricePaise`); the API accepts/returns `price` in **rupees** (number, max 2 decimals, >= 0), converted at the boundary.
- **Events:** `id` (uuid), `eventCode` (trimmed, non-empty, unique), `name`, `venue`, `category`, `dateTime` (ISO 8601), `price` (rupees), `seatsAvailable` (integer >= 0). `eventCode` uniqueness is enforced by the DB unique constraint; `P2002` is detected via `error.code`, not `instanceof`. `dateTime` must be strictly in the future (validated against an injectable `ClockService`), else 400. `category` is a non-empty string and search matches it case-insensitively.
- **`GET /api/events`:** upcoming events only (`dateTime >= now` by `ClockService`), ordered by `dateTime` ascending.
- **`GET /api/events/search`** (declared before `/:id`): optional `name` and `venue` (contains, case-insensitive), `category` (exact, case-insensitive), `from` and `to` (ISO dates, inclusive), `minPrice` and `maxPrice` (rupees). Filters combine with AND; invalid values, `from > to`, or `minPrice > maxPrice` -> 400.
- **`PUT /api/events/:id`:** updates name, venue, category, dateTime, price and eventCode. `seatsAvailable` is not accepted — seats change only through booking, cancelling and add-seats — and sending it returns 400 via `forbidNonWhitelisted`. Non-uuid id -> 400 (`ParseUUIDPipe`); unknown id -> 404; duplicate code -> 409.
- **`DELETE /api/events/:id`:** -> 204; 409 if the event has any bookings.
- **Bookings:** `POST /api/events/:id/book` (protected, any role) takes `{ tickets }` — an integer >= 1 — and decrements seats atomically: a single conditional `updateMany` (`seatsAvailable >= tickets` AND `dateTime > now` by `ClockService`) inside one Prisma transaction, never read-then-write. If nothing is decremented, the reason is classified from a follow-up read: unknown event -> 404, event already started -> 400, not enough seats -> 409 (seats left unchanged). The price at booking time is persisted as `unitPricePaise`/`totalPricePaise`; booking status is `CONFIRMED`.
- `POST /api/events/:id/add-seats` (ADMIN only) takes `{ seats }` — integer 1..100000 — and increments seats atomically via one `updateMany`; unknown event -> 404. Returns the updated event.
- `GET /api/bookings/me` (protected) returns the caller's bookings newest first (`bookedAt desc`), each with nested event details, prices in rupees, and a `cancellable` flag (`status !== CANCELLED` and `dateTime > now`).
- `POST /api/bookings/:id/cancel` (protected) is owner only (else 403); rejects past-event bookings with 400 and a second cancel with 409. Atomic: a conditional flip `status CONFIRMED -> CANCELLED` then a seats increment by the booked ticket count, in the same transaction — concurrent cancels restore the seats exactly once.

## Prerequisites
- Node.js v24+ and npm
- Docker + Docker Compose (for PostgreSQL)

## Setup

### Backend
```bash
cd backend
cp .env.example .env          # edit values; .env is gitignored and never committed
docker compose up -d          # PostgreSQL at 127.0.0.1:54329
npm install
npx prisma migrate dev        # apply migrations to the dev database
npm run prisma:seed           # creates admin + sample events (ADMIN_EMAIL / ADMIN_PASSWORD from .env)
npm run start:dev             # API on http://localhost:3000
```

### Test database (`event_booking_test`)

The backend e2e suite runs against a separate test database,
`event_booking_test` on port 54329 (`TEST_DATABASE_URL`). Create and migrate it
once before running `npm test` (PostgreSQL must be running via `docker compose`):

```bash
cd backend
# Create the test database.
PGPASSWORD=eventpass psql -h 127.0.0.1 -p 54329 -U eventuser -c 'CREATE DATABASE event_booking_test;'

# Apply migrations to the test database.
TEST_DATABASE_URL="postgresql://eventuser:eventpass@127.0.0.1:54329/event_booking_test?schema=public" \
  npx prisma migrate deploy
```
The seed loads 12 sample events (EVT-1042 to EVT-1053) with Indian venues and
rupee pricing. All events are demo/sample data (the site footer states this) —
they are not real events, and non-admin users are cleared on each seed run, so
register again after seeding.

**Ports**

| Service | URL |
|---------|-----|
| PostgreSQL | 127.0.0.1:54329 (mapped to container port 5432) |
| API | http://localhost:3000 (overridable with `PORT`) |
| Web | http://localhost:5173 (Vite dev server) |

**Environment variables** (`backend/.env.example` → `backend/.env`)

- `DATABASE_URL` / `TEST_DATABASE_URL` — dev and test databases on port 54329.
- `JWT_SECRET` (required — the server refuses to start without it), `JWT_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`.
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` — the admin is created only by the seed script; `register` never accepts a role.
- `CORS_ORIGINS` — comma-separated list of allowed CORS origins (default `http://localhost:5173`); the API at :3000 accepts calls from the web app at :5173.

### Frontend
```bash
cd frontend
npm install
npm run dev                   # app on http://localhost:5173
```

### Run all tests with coverage (both suites)
From the repo root:
```bash
./run-tests.sh
```
This runs the backend (Jest + coverage) and frontend (Vitest + coverage) suites and writes a readable report to `test-report.txt`.

## API
Base path: `/api`. All paths and rules follow the assessment PDF exactly (see CLAUDE.md for the endpoint table and error format).

## Test report
`test-report.txt` (generated by `./run-tests.sh`) contains the combined results of both suites.

## Screenshots

Captured against the EVENTIFY dark design at two breakpoints:

| Screen | Desktop (1280px) | Mobile (390px) |
|--------|------------------|----------------|
| Home | ![Home desktop](./docs/screenshots/home-desktop.png) | ![Home mobile](./docs/screenshots/home-mobile.png) |
| Explore | ![Explore desktop](./docs/screenshots/explore-desktop.png) | ![Explore mobile](./docs/screenshots/explore-mobile.png) |
| Event details | ![Details desktop](./docs/screenshots/details-desktop.png) | ![Details mobile](./docs/screenshots/details-mobile.png) |
| My Bookings | ![Bookings desktop](./docs/screenshots/bookings-desktop.png) | ![Bookings mobile](./docs/screenshots/bookings-mobile.png) |
| Admin | ![Admin desktop](./docs/screenshots/admin-desktop.png) | ![Admin mobile](./docs/screenshots/admin-mobile.png) |

## Known gaps

- **Commit provenance:** 11 commits on `master`/`main` were made without the `Co-authored-by` trailer required by CLAUDE.md rule 5:
  `70f9372`, `4565c2f`, `6c5ed44`, `16474ff`, `00d96ac`, `a10be86`, `303fcab`, `8cb8048`, `536eee1`, `d08197e`, `a60ebb7`.
  History was **not** rewritten to add them — no `git commit --amend` / `git filter-repo` was used — so they remain as-is. All other commits include the trailer, verified case-insensitively (matching how git treats trailers) with `git interpret-trailers --parse`.

## My AI Usage
[Mandatory section. To be filled in: which AI tools were used, how they were used, and a reflection on how AI impacted the workflow. Do not summarise or edit chat history — paste raw exports into `prompts/` and name the tool.]

## Deliverables
- Public Git repo link or Git bundle
- Comprehensive `README.md` (this file)
- Test report (`test-report.txt`)
- `prompts/` folder with AI chat history (raw, unedited)
- (Optional) link to deployed live app

## Submission
Fresh repository for this kata. First commit dated after receiving the assessment. Not adapted from any earlier kata.