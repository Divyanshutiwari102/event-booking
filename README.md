# EVENTIFY: Event Ticket Booking System

A full-stack app to browse events, book tickets and manage events as an admin.

**NestJS · TypeScript · Prisma · PostgreSQL · React · Vite · Tailwind CSS**

**Live app:** https://event-booking-tau-eight.vercel.app/

_The backend runs on a free server, so the first request may take about a minute._

[Features](#features) · [Screenshots](#screenshots) · [Setup](#setup) · [API](#api) · [Tests](#tests) · [Design decisions](#design-decisions) · [Known gaps](#known-gaps) · [AI usage](#my-ai-usage)

## Features

**User**
- Register and log in (JWT)
- Browse upcoming events
- Search by name, venue, category, date range and price range
- Book tickets and cancel bookings before the event starts

**Admin**
- Add, edit and delete events
- Add seats to an event

**Reliability**
- Seat changes are atomic, so seats cannot go negative under concurrent requests
- Built test-first (red, green, refactor)

## Tech stack

| Layer | Tools |
|---|---|
| Backend | NestJS, TypeScript, Prisma, PostgreSQL, JWT, class-validator |
| Frontend | React, TypeScript, Vite, Tailwind CSS, React Router, Axios |
| Testing | Jest, Supertest, Vitest, React Testing Library |

## Why NestJS instead of Spring Boot

My main backend stack is Java with Spring Boot. The assessment PDF lists Node.js/TypeScript, Python and Ruby for the backend, so I chose NestJS with TypeScript. The option to use any stack reached me late, when about half of the project was already built, so I did not switch. I used AI tools to help me work in this stack.

## Project structure

```
backend/     NestJS API and Prisma schema
frontend/    React single-page app
docs/        Screenshots
prompts/     Raw AI session logs
run-tests.sh Runs both test suites
```

## Screenshots

| Screen | Desktop (1280px) | Mobile (390px) |
|---|---|---|
| Home | <img src="./docs/screenshots/home-desktop.png" width="420" alt="Home desktop"> | <img src="./docs/screenshots/home-mobile.png" width="160" alt="Home mobile"> |
| Explore | <img src="./docs/screenshots/explore-desktop.png" width="420" alt="Explore desktop"> | <img src="./docs/screenshots/explore-mobile.png" width="160" alt="Explore mobile"> |
| Event details | <img src="./docs/screenshots/details-desktop.png" width="420" alt="Event details desktop"> | <img src="./docs/screenshots/details-mobile.png" width="160" alt="Event details mobile"> |
| My Bookings | <img src="./docs/screenshots/bookings-desktop.png" width="420" alt="My Bookings desktop"> | <img src="./docs/screenshots/bookings-mobile.png" width="160" alt="My Bookings mobile"> |

## Setup

### Prerequisites
- Node.js v24+ and npm
- Docker + Docker Compose (for PostgreSQL)


### Clone
```bash
git clone https://github.com/Divyanshutiwari102/event-booking.git
cd event-booking
```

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

Base path: `/api`

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public | Create a user |
| POST | `/auth/login` | Public | Get a JWT |
| GET | `/events` | Logged in | List upcoming events |
| GET | `/events/search` | Logged in | Search upcoming events |
| POST | `/events` | Admin | Add an event |
| PUT | `/events/:id` | Admin | Update an event |
| DELETE | `/events/:id` | Admin | Delete an event with no bookings |
| POST | `/events/:id/book` | Logged in | Book tickets |
| POST | `/events/:id/add-seats` | Admin | Add seats |
| GET | `/bookings/me` | Logged in | My bookings |
| POST | `/bookings/:id/cancel` | Owner | Cancel a booking |

Errors use one format:

```json
{ "statusCode": 409, "message": "<clear message>", "error": "<short code>" }
```

## Tests

| Suite | Result | Line coverage | Branch coverage |
|---|---|---|---|
| Backend | 137 / 137 passed | 91.22% | 76.81% |
| Frontend | 160 / 160 passed | 90.75% | 88.29% |

Full output: [`test-report.txt`](./test-report.txt). To run again, see [Setup](#setup).

## Design decisions

The assessment PDF is the source of truth.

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

## Known gaps

- **Admin screenshots:** the saved desktop and mobile Admin captures are blank, so they are not shown above.
- **Missing commit trailers:** 19 commits on `main` have no `Co-authored-by` trailer, which CLAUDE.md rule 5 requires for AI-assisted commits.
- **Wrong model name in commit trailers:** 149 commits name Claude Opus 4.8. The session logs in `prompts/` record the model as `nvidia/nemotron-3.5-super-vl-120b-a12b`. The trailer text came from my own prompts, which named the wrong model. History on `main` has been left as it is.

## My AI Usage

**Tools and model**
- Claude Code CLI, run through `fcc-claude` with NVIDIA NIM
- GitHub Copilot coding agent (credited on one commit)
- Claude (chat): checked the repository and helped write this README
- Model used in the session logs: `nvidia/nemotron-3.5-super-vl-120b-a12b`
- Raw session logs: [`prompts/`](./prompts)

**How I used it**
- Read the assessment PDF first and listed every endpoint, field and rule before planning
- Scaffolded the project, then built the backend and frontend in small steps with test-first rules
- Mapped NestJS concepts to Spring Boot, since my background is Java
- Fixed bugs, matched the UI to my Figma design, took screenshots and audited the work against the PDF

**Where the AI went wrong and how it was caught**
- **Tests after code:** search, update and delete were written before their tests, so the git history shows no red step for them. I tightened the rule to one failing test at a time.
- **Unverified scaffold:** the first scaffold was written without running anything. I asked for install, database, test and build checks before any feature work.
- **Unsafe database shortcut:** database login was switched to `trust` to get past a setup problem. I had it reverted.
- **Wrong API paths:** manual browser testing showed calls going to `/api/api/events`.
- **UI bugs:** event details could stay on "Loading" forever, "Book Now" on Home did nothing, event images ignored the category and Admin buttons were missing on mobile.
- **Deleted user:** a valid token for a deleted user caused a 500 error instead of 401.

**Impact on my workflow**
- Most of my effort went into writing exact instructions and checking the results.
- Passing tests were not enough. Several bugs showed up only in the running app.
- Rules such as commit trailers were sometimes skipped, so I had to verify them.



## Deliverables
- Public Git repo link or Git bundle
- Comprehensive `README.md` (this file)
- Test report (`test-report.txt`)
- `prompts/` folder with AI chat history (raw, unedited)
- [Deployed live app](https://event-booking-tau-eight.vercel.app/)

## Submission
Fresh repository for this kata. First commit dated after receiving the assessment.
