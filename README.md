# Event Ticket Booking System

A full-stack event ticket booking system built test-first for the Incubyte TDD kata: a REST API
(Express, TypeScript, PostgreSQL) and a React single-page app.

**Contents:** [Overview](#1-project-overview) · [Features](#3-key-features) ·
[Architecture](#4-architecture) · [Database](#7-database-design) · [API](#8-api-endpoints) ·
[Rules](#10-booking-and-business-rules) · [Testing](#11-testing-strategy) ·
[Local setup](#13-local-setup) · [Deployment](#19-deployment) · [Screenshots](#20-screenshots) ·
[Limitations](#21-known-limitations) · [My AI Usage](#my-ai-usage)

## 1. Project overview

Users register, log in, browse and search upcoming events, book tickets and cancel their own
bookings. Admins create, update and delete events and add seats. The backend is the single source
of truth for every rule; the frontend shows what the API decides (for example, each booking comes
with a server-computed `cancellable` flag).

## 2. Problem statement

Selling a limited number of seats safely means the system must never oversell, even when many
people book the last seats at once; must charge the price that applied at the moment of booking;
must let only the booker cancel, only before the event starts, and only once; and must return
cancelled seats exactly once. The brief also asks for token-based authentication, admin-only event
management, and search by name, venue, category, date range and price range.

## 3. Key features

- Registration and login with bcrypt-hashed passwords and JWT bearer tokens; login rate limiting.
- Upcoming-event listing and search (name, venue, category, date range, price range), combined
  with AND in one database query.
- Booking with a ticket stepper and a live total; the Book button is disabled, with the reason
  shown, when an event is sold out or has started.
- "My bookings" with history (cancelled bookings stay listed) and cancellation with confirmation.
- Admin screens to create, edit and delete events and to add seats, with server validation errors
  shown next to the fields.
- No overselling and no double cancellation under concurrent requests, enforced by conditional
  SQL updates, transactions and database CHECK constraints.
- Consistent JSON errors (`{ error: { code, message, details? } }`) mapped to clear messages in
  the UI; expired sessions return the user to the login page with an explanation.
- Responsive layout (checked at 1280 px and 390 px wide) and accessible dialogs (focus trap,
  Escape to close, labelled controls).

## 4. Architecture

```mermaid
flowchart LR
  B[Browser: React SPA] -- "JSON over HTTPS, Bearer token" --> A[Express API]
  A --> M[Middleware: CORS, JSON body, auth, validation, errors]
  M --> R[Feature routers: auth, events, bookings, health]
  R --> S[Services: use cases and transactions]
  S --> P[(PostgreSQL via Prisma)]
```

The API is a modular monolith: one folder per feature, each split into routes, controller,
service, rules and schema. `backend/src/app.ts` is the composition root: `createApp()` receives
its dependencies (database client, clock, auth settings, proxy and CORS settings), which is what
lets the integration tests run the real app against a test database with a fixed clock.

**Layers inside a feature module** (`backend/src/modules/<feature>/`):

| File                      | Responsibility                                                                |
| ------------------------- | ----------------------------------------------------------------------------- |
| `<feature>.routes.ts`     | URL and HTTP verb wiring, auth guards, validation middleware                  |
| `<feature>.controller.ts` | Translates HTTP to a service call and the result back to HTTP. No rules here. |
| `<feature>.service.ts`    | Use cases: orchestrates rules and persistence, owns transactions              |
| `<feature>.rules.ts`      | Domain rules as pure functions (take `now` explicitly, no I/O)                |
| `<feature>.schema.ts`     | Zod schemas for request bodies and queries                                    |

- **Dependency injection:** `createApp` receives the Prisma client, a clock and the auth settings,
  so tests choose the database and the time instead of mocking modules.
- **Errors:** every error response has the shape
  `{ "error": { "code": "SCREAMING_SNAKE", "message": "human readable", "details"?: ... } }`.
- **Configuration:** read only through `config/env.ts`, which validates at startup and fails fast.
- **Time:** stored as UTC `timestamptz`, exchanged as ISO 8601 strings.
- **Tests:** unit tests for rules, integration tests for every endpoint including its error
  paths. Integration tests run against the separate `ticketing_test` database; global setup
  refuses to run if it points at the development database.

## 5. Technology stack

| Area     | Choice                                                                   |
| -------- | ------------------------------------------------------------------------ |
| Backend  | Node.js, TypeScript, Express 5, Zod 4, jsonwebtoken, bcrypt              |
| Database | PostgreSQL 17 (Docker locally), Prisma 7 with the `pg` driver adapter    |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router 7               |
| Testing  | Vitest, Supertest (API against a real PostgreSQL), React Testing Library |
| Quality  | ESLint (typescript-eslint, react-hooks), Prettier                        |
| Hosting  | Configuration for Render (API) and Vercel (frontend); see Deployment     |

## 6. Project structure

```
backend/
  prisma/              schema.prisma, migrations, seed.ts (admin account)
  prisma.config.ts     Prisma CLI configuration (reads DATABASE_URL)
  src/
    app.ts             composition root: createApp(dependencies)
    server.ts          process entry: loads config, connects, listens
    config/            environment validation (Zod)
    db/                Prisma client factory and database error helpers
    http/middleware/   CORS, auth guards, validation, not-found, error handler
    lib/               AppError, clock, small helpers
    modules/           auth, events, bookings, health
  tests/
    unit/              pure logic: config, passwords, tokens
    integration/       HTTP through Supertest against the test database, DB constraints,
                       concurrency, and end-to-end API journeys
    helpers/           global setup, database reset, fixtures, signed-in users
frontend/
  src/
    api/               fetch client, endpoint functions, response types
    auth/              session context (token in localStorage)
    components/        UI building blocks, dialogs, event card, search filters
    pages/             login, register, events, my bookings, admin
    lib/               formatting and availability helpers
    test/              page-level tests with a mocked API
docs/                  requirements matrix, test report, deployment guide, screenshots
docker/                database init script (creates the test database)
prompts/               raw AI chat history exports (see "My AI Usage")
render.yaml            Render blueprint for the API
vercel.json            Vercel build and SPA rewrite settings
```

## 7. Database design

```mermaid
erDiagram
  users ||--o{ bookings : makes
  events ||--o{ bookings : "is booked by"
  users {
    uuid id PK
    text name
    text email UK "stored lower-case"
    text password_hash
    Role role "USER | ADMIN, default USER"
    timestamptz created_at
  }
  events {
    uuid id PK
    text code UK "stored trimmed + upper-case"
    text name
    text venue
    EventCategory category "CONCERT | CONFERENCE | SPORTS | THEATRE"
    timestamptz starts_at
    decimal ticket_price "10,2"
    int seats_available
    timestamptz created_at
    timestamptz updated_at
  }
  bookings {
    uuid id PK
    uuid user_id FK
    uuid event_id FK
    int tickets
    decimal unit_price "price per ticket when booked"
    decimal total_price "unit_price x tickets"
    BookingStatus status "CONFIRMED | CANCELLED"
    timestamptz booked_at
    timestamptz cancelled_at "set only when cancelled"
  }
```

- **Money** is `DECIMAL`, never floating point. A booking copies the ticket price at booking time
  (`unit_price`), so later price changes do not alter what a customer paid.
- **Time** is `timestamptz` (an absolute instant). "Started" means `starts_at <= now`.
- **Admin** is a role on the user. New users are always `USER`.

### Rules the database enforces

Application validation gives friendly errors; these constraints guarantee the rules hold even if
that validation has a bug or is bypassed. Each one has a test in `backend/tests/integration/db/`.

| Constraint                                           | Rule                                                     |
| ---------------------------------------------------- | -------------------------------------------------------- |
| unique `events.code`, `events_code_normalized_check` | Event codes are unique, ignoring case and outer spaces   |
| unique `users.email`, `users_email_lowercase_check`  | One account per email, ignoring case                     |
| `events_seats_available_check` (`>= 0`)              | Seats available can never go negative (no overselling)   |
| `events_ticket_price_check` (`>= 0`)                 | No negative prices                                       |
| `bookings_tickets_check` (`>= 1`)                    | A booking has at least one ticket                        |
| `bookings_total_price_check`                         | `total_price = unit_price * tickets`                     |
| `bookings_cancellation_check`                        | `cancelled_at` is set exactly when status is `CANCELLED` |
| foreign keys `ON DELETE RESTRICT`                    | Users and events with bookings cannot be deleted         |

### Concurrency and transactions

PostgreSQL runs at its default READ COMMITTED isolation. Instead of reading a value, checking it
in application code and writing it back (which lets two requests read the same value and both
succeed), every check-and-change is a **single conditional statement**. When two such statements
hit the same row, the second waits for the first to commit and then re-checks its condition
against the new value.

| Operation           | How it stays correct                                                                                                                                                                                                                                                                                                                                              |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Book tickets        | One transaction: `reserveSeats` (`UPDATE events SET seats_available = seats_available - n WHERE id = ? AND seats_available >= n AND starts_at > now RETURNING *`), then insert the booking with the returned price. If the insert fails, the decrement rolls back (tested with a token whose account was deleted). Tested with 12 competing requests for 5 seats. |
| Cancel a booking    | One transaction: `UPDATE bookings SET status = 'CANCELLED', cancelled_at = now WHERE id = ? AND user_id = ? AND status = 'CONFIRMED'` (and the event has not started) `RETURNING *`; only if a row changed are its tickets added back to the event. Tested with 5 simultaneous cancels of one booking: seats come back once.                                      |
| Add seats           | A single conditional increment that refuses to go above 1,000,000 seats; no transaction needed.                                                                                                                                                                                                                                                                   |
| Create/update event | The unique index decides races on `code`; the loser gets a 409.                                                                                                                                                                                                                                                                                                   |
| Delete event        | One transaction: delete the event's cancelled bookings, then the event. A confirmed booking (even one committed a moment earlier) makes the `ON DELETE RESTRICT` foreign key reject the delete, so the transaction rolls back and the API answers 409. Confirmed bookings are never deleted.                                                                      |
| Register            | The unique index decides races on `email`; the loser gets a 409.                                                                                                                                                                                                                                                                                                  |

All rows above are implemented and covered by integration tests.

## 8. API endpoints

All responses are JSON. Errors always look like
`{ "error": { "code": "SOME_CODE", "message": "Readable text", "details"?: [...] } }`.

| Method | Path                        | Auth  | Body                                                                     | Success                                             | Errors                                                                                              |
| ------ | --------------------------- | ----- | ------------------------------------------------------------------------ | --------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| GET    | `/api/health`               | none  | -                                                                        | `200 {status, database}`                            | `503` database down                                                                                 |
| POST   | `/api/auth/register`        | none  | `{ name, email, password }`                                              | `201 { user }`                                      | `400 VALIDATION_ERROR`, `400 MALFORMED_JSON`, `409 EMAIL_ALREADY_REGISTERED`, `429`                 |
| POST   | `/api/auth/login`           | none  | `{ email, password }`                                                    | `200 { token, user }`                               | `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS`, `429 TOO_MANY_REQUESTS`                          |
| GET    | `/api/events`               | user  | -                                                                        | `200 { events }` upcoming, soonest first            | -                                                                                                   |
| GET    | `/api/events/search`        | user  | query: `name`, `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice` | `200 { events }`                                    | `400 VALIDATION_ERROR`                                                                              |
| POST   | `/api/events`               | admin | `{ code, name, venue, category, startsAt, ticketPrice, seatsAvailable }` | `201 { event }`                                     | `400`, `409 EVENT_CODE_TAKEN`                                                                       |
| PUT    | `/api/events/:id`           | admin | any of `{ code, name, venue, category, startsAt, ticketPrice }`          | `200 { event }`                                     | `400`, `404 EVENT_NOT_FOUND`, `409 EVENT_CODE_TAKEN`                                                |
| DELETE | `/api/events/:id`           | admin | -                                                                        | `204`                                               | `404 EVENT_NOT_FOUND`, `409 EVENT_HAS_BOOKINGS`                                                     |
| POST   | `/api/events/:id/add-seats` | admin | `{ seats }` (whole number, at least 1)                                   | `200 { event }`                                     | `400`, `404 EVENT_NOT_FOUND`                                                                        |
| POST   | `/api/events/:id/book`      | user  | `{ tickets }` (whole number, at least 1)                                 | `201 { booking }`                                   | `400`, `404 EVENT_NOT_FOUND`, `409 NOT_ENOUGH_SEATS` / `SOLD_OUT` / `EVENT_STARTED`                 |
| GET    | `/api/bookings/me`          | user  | -                                                                        | `200 { bookings }` newest first, cancelled included | -                                                                                                   |
| POST   | `/api/bookings/:id/cancel`  | owner | -                                                                        | `200 { booking }`                                   | `403 NOT_BOOKING_OWNER`, `404 BOOKING_NOT_FOUND`, `409 BOOKING_ALREADY_CANCELLED` / `EVENT_STARTED` |

Protected endpoints take `Authorization: Bearer <token>` and answer `401 AUTH_REQUIRED`,
`401 INVALID_TOKEN`, `401 TOKEN_EXPIRED`, or `403 FORBIDDEN` for a missing role.

## 9. Authentication

- **Passwords:** bcrypt, cost from `BCRYPT_ROUNDS` (default 12, at least 10 outside tests).
  8 to 72 bytes; longer passwords are refused because bcrypt would silently ignore the rest.
- **Tokens:** HS256 JWTs with `sub` = user id and a `role` claim, valid for
  `JWT_EXPIRES_IN_SECONDS` (default 1 hour). Verification pins the algorithm and re-validates the
  claims. `JWT_SECRET` must be at least 32 characters.
- **Login failures** return the same 401 for an unknown email and a wrong password, and both take
  bcrypt time, so accounts cannot be discovered through login.
- **Rate limiting:** 20 login/registration attempts per client IP per 15 minutes (in memory, per
  instance). Behind a load balancer, `TRUST_PROXY` makes the limiter see the visitor's address.
- **Admins:** sign-up always creates `USER`s and ignores any `role` field. The admin account is
  created by `npm run db:seed -w backend` from `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`;
  if that email already exists, the user is promoted without changing their password.
- **Accepted limitations:** tokens cannot be revoked before they expire, and a role change would
  only apply after the current token expires (no endpoint changes roles).

## 10. Booking and business rules

**Event rules**

- Every event endpoint needs a signed-in user; creating, updating, deleting and adding seats need
  an admin (`403 FORBIDDEN` otherwise).
- Codes are 1-30 letters, digits or hyphens, stored upper-case; uniqueness ignores case.
- Categories: `CONCERT`, `CONFERENCE`, `SPORTS`, `THEATRE` (any case on input).
- `startsAt` is an ISO 8601 date-time with a time zone and must be in the future when set.
- Prices are numbers from 0 with at most 2 decimals; seats are whole numbers from 0.
- `PUT` changes only the fields sent and refuses `seatsAvailable`: seats change only through
  add-seats, bookings and cancellations.
- "Upcoming" means the event has not started (`startsAt > now`). Search returns upcoming events
  only; `name` matches part of the name and `venue` part of the venue (both case-insensitive),
  `category` is exact, and the date and price ranges are inclusive. All filters combine with AND
  and run as a single database query. An unknown filter is a `400 VALIDATION_ERROR`, never ignored.
- An event with confirmed bookings cannot be deleted; its cancelled bookings are deleted with it.

**Booking rules**

- Any signed-in user (admins included) can book; the booking belongs to the user in the token.
- `tickets` must be a whole number of at least 1 and at most the seats available; otherwise the
  request is rejected and the seats do not change.
- Events that have started (`startsAt <= now`) cannot be booked.
- A booking stores the user, the event, the tickets, the ticket price at that moment
  (`unitPrice`), `totalPrice = unitPrice x tickets` (exact decimal arithmetic), `bookedAt` and
  status `CONFIRMED`.
- Reserving seats and storing the booking happen in one transaction (see Concurrency).
- The same user may book the same event more than once (each booking is separate).

**Cancellation rules**

- Only the user who made a booking can cancel it (admins included: `403 NOT_BOOKING_OWNER`).
- Only before the event starts (`startsAt > now`), and only once.
- Cancelling sets status `CANCELLED` and `cancelledAt`, and returns the tickets to the event's
  seats. The booking stays stored as history and still appears in `GET /api/bookings/me`.
- Every booking in a response has `cancellable`, computed by the server with the same rule, so the
  frontend never re-implements it.

## 11. Testing strategy

| Layer           | What it covers                                                                                       | Where                             |
| --------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------- |
| Unit            | Configuration validation, password hashing, token issue/verify (expiry, tampering, `alg: none`)      | `backend/tests/unit/`             |
| Database        | Every CHECK, unique and foreign-key constraint; the atomic seat reservation, including races         | `backend/tests/integration/db/`   |
| API integration | Every endpoint with its success path, validation, auth (401/403), not-found and conflict paths       | `backend/tests/integration/*/`    |
| Concurrency     | Competing bookings for the last seats; simultaneous cancels of one booking; capacity invariant       | `bookings/*.test.ts`, `db/seat-*` |
| Journeys        | Register → … → cancel → seats restored; admin create → update → add seats → delete; failure points   | `integration/journeys.test.ts`    |
| Frontend        | Each page with React Testing Library and a mocked `fetch`: rendering, disabled states, errors, flows | `frontend/src/**/*.test.ts(x)`    |

- Integration tests use a real PostgreSQL database (`ticketing_test`), emptied before each test.
  Global setup applies the migrations and refuses to run if the test URL equals the development URL.
- Time is injected, so "the event has started" is tested exactly at the boundary.
- [`docs/requirements-matrix.md`](docs/requirements-matrix.md) maps every requirement in the brief
  to the tests that check it.
- Some tests were checked by deliberately breaking the code and confirming they fail (for example
  a read-then-write seat update oversold 20 tickets for 5 seats and failed the race test). Those
  breakages were never committed.

### Test report

Latest run (2026-12-13), full output in [`docs/test-report.md`](docs/test-report.md):

| Suite    | Test files | Tests      | Statements | Branches | Functions | Lines  |
| -------- | ---------- | ---------- | ---------- | -------- | --------- | ------ |
| Backend  | 18         | 224 passed | 98.11%     | 95.04%   | 100%      | 97.87% |
| Frontend | 5          | 41 passed  | 94%        | 89.47%   | 94.15%    | 93.9%  |

Backend coverage excludes the generated Prisma client and `server.ts` (process start-up).
`npm run check` (Prettier, ESLint, TypeScript and all tests) passes locally and in CI:
[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs it on every push, with the backend
tests against a PostgreSQL 17 service container, then builds both workspaces.

## 12. TDD approach

- Backend features were built red → green → refactor, visible in the history: a `test:` commit
  with failing tests, then the `feat:`/`fix:` commit that makes them pass, then `refactor:` where
  needed. Failing runs were checked before each implementation.
- When a test passed before the implementation existed, it was treated as a weak test: four
  "404" tests that only checked the status code were strengthened to require the error code.
- Tests that pin down behaviour which already existed (the journey tests, some guard tests) are
  labelled as such in their commit messages instead of being presented as red-green cycles.
- Bugs found in review (for example `%` and `_` acting as wildcards in search) were fixed by first
  adding a regression test that reproduced them.
- The frontend was built with tests alongside each page rather than strictly test-first.

## 13. Local setup

Prerequisites: Node.js 22.9 or newer (developed on Node 24) with npm, and Docker.

```bash
git clone https://github.com/ManavParekh13/Event-Ticket-Booking-System.git
cd Event-Ticket-Booking-System
npm install                                  # all workspaces; also generates the Prisma client
cp backend/.env.example backend/.env         # then set JWT_SECRET and ADMIN_PASSWORD
```

## 14. Environment variables

Backend (`backend/.env`, validated at startup by `backend/src/config/env.ts`):

| Variable                                      | Required | Default       | Purpose                                                 |
| --------------------------------------------- | -------- | ------------- | ------------------------------------------------------- |
| `DATABASE_URL`                                | yes      | -             | PostgreSQL connection string                            |
| `JWT_SECRET`                                  | yes      | -             | Token signing secret, at least 32 characters            |
| `NODE_ENV`                                    | no       | `development` | `development`, `test` or `production`                   |
| `PORT`                                        | no       | `4000`        | API port                                                |
| `JWT_EXPIRES_IN_SECONDS`                      | no       | `3600`        | Token lifetime                                          |
| `BCRYPT_ROUNDS`                               | no       | `12`          | bcrypt cost; at least 10 outside tests                  |
| `TRUST_PROXY`                                 | no       | `0`           | Proxies in front of the API (1 on Render)               |
| `CORS_ORIGINS`                                | no       | empty         | Comma-separated browser origins allowed to call the API |
| `TEST_DATABASE_URL`                           | tests    | -             | Separate database for the integration tests             |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | seed     | -             | Admin account created by the seed script                |

Frontend (`frontend/.env`, optional): `VITE_API_URL`, the API origin for production builds. Leave
it empty in development: Vite proxies `/api` to `http://localhost:4000`.

Real `.env` files are git-ignored; only the `.env.example` files are committed.

## 15. Database setup and migrations

```bash
npm run db:up                                # PostgreSQL 17 on port 5433: databases ticketing and ticketing_test
npx -w backend prisma migrate deploy         # apply migrations to the development database
npm run db:seed -w backend                   # create (or promote) the admin account from ADMIN_*
```

Migrations live in `backend/prisma/migrations/`; the CHECK constraints are a hand-written SQL
migration. Tests apply migrations to `ticketing_test` automatically. After changing
`schema.prisma`, run `npm run prisma:migrate -w backend` (creates a migration and regenerates the
client).

## 16. Backend startup

```bash
npm run dev:backend                          # http://localhost:4000, reloads on change
curl http://localhost:4000/api/health        # {"status":"ok","database":"up"}
```

Production: `npm run build -w backend && npm start -w backend` (runs `dist/server.js`).

## 17. Frontend startup

```bash
npm run dev:frontend                         # http://localhost:5173, proxies /api to the backend
```

Production: `npm run build -w frontend` writes `frontend/dist/`; `npx -w frontend vite preview`
serves it locally.

## 18. Test commands

| Command                                        | What it runs                                               |
| ---------------------------------------------- | ---------------------------------------------------------- |
| `npm test`                                     | All backend and frontend tests (run `npm run db:up` first) |
| `npm test -w backend` / `npm test -w frontend` | One workspace                                              |
| `npm run test:coverage -w backend`             | Backend tests with coverage (same for `-w frontend`)       |
| `npm run lint`                                 | ESLint over both workspaces                                |
| `npm run typecheck`                            | TypeScript checks for both workspaces                      |
| `npm run format:check`                         | Prettier                                                   |
| `npm run check`                                | Format check, lint, typecheck and tests together           |

## 19. Deployment

Configuration is in the repository for **Render** (API, [`render.yaml`](render.yaml)),
**Vercel** (frontend, [`vercel.json`](vercel.json)) and any hosted PostgreSQL such as Neon.
Step-by-step instructions: [`docs/deployment.md`](docs/deployment.md).

On start the API applies pending migrations, ensures the admin account, then serves; Render's
health check calls `/api/health`.

**Status:** not deployed yet, so there is no live URL. The production configuration was verified
locally: a fresh clone built and started with the Render commands against an empty database, and
a browser session on a separately served production frontend completed the user and admin flows.

## 20. Screenshots

Taken from the production build in a headless browser (Microsoft Edge) with demo data.

| Events                                             | Search                                            |
| -------------------------------------------------- | ------------------------------------------------- |
| ![Upcoming events](docs/screenshots/03-events.png) | ![Search results](docs/screenshots/04-search.png) |

| Booking                                                   | Booked                                                  |
| --------------------------------------------------------- | ------------------------------------------------------- |
| ![Booking dialog](docs/screenshots/05-booking-dialog.png) | ![Booking confirmation](docs/screenshots/06-booked.png) |

| My bookings                                         | Cancelled                                               |
| --------------------------------------------------- | ------------------------------------------------------- |
| ![My bookings](docs/screenshots/07-my-bookings.png) | ![Cancelled booking](docs/screenshots/09-cancelled.png) |

| Admin: manage events                           | Admin: validation                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| ![Admin events](docs/screenshots/10-admin.png) | ![New event form errors](docs/screenshots/11-admin-new-errors.png) |

| Login                                   | Mobile                                                      |
| --------------------------------------- | ----------------------------------------------------------- |
| ![Login](docs/screenshots/01-login.png) | ![Events on a phone](docs/screenshots/13-mobile-events.png) |

More in [`docs/screenshots/`](docs/screenshots/).

## 21. Known limitations

- **Tokens** cannot be revoked before they expire, and a role change applies only after the
  current token expires (no endpoint changes roles).
- **Double submit:** two identical booking requests create two bookings (the UI disables the
  button while a request is pending; there is no idempotency key).
- **No pagination** on the event list, search or bookings.
- **Admin screen lists upcoming events only**, because the API has no endpoint for past events.
- **Rate limiting** is in memory, per instance; it resets on restart and is not shared between
  instances.
- **Registration reveals** whether an email is already registered (409), a usual trade-off for
  clear sign-up errors; login does not.
- Cancelling another user's booking answers 403, which reveals that the booking id exists.
- The frontend tests mock the API; the browser-to-database path is covered by the API journey
  tests and a scripted manual walkthrough, not by an automated end-to-end suite.
- `npm audit` reports a high-severity ReDoS advisory in `effect`, a dependency of the Prisma 7
  **CLI** (`@prisma/config`). The CLI is a development and migration tool, not part of request
  handling; the only automatic fix is downgrading to Prisma 6, so it is accepted for now.

## 22. Future improvements

- Idempotency keys on booking requests.
- Pagination and an admin view of past events.
- Short-lived access tokens with refresh tokens and revocation.
- A shared rate-limit store (e.g. Redis) for multiple instances.
- Browser end-to-end tests (e.g. Playwright) in CI.
- Seat holds with expiry for a checkout step, if payments were added.

# My AI Usage

### Tool

**Claude Code** (Anthropic's coding agent, in the VS Code extension, model Claude Opus 5.5) was the
AI development assistant for this project.

### How much of the work it did

Claude Code generated essentially all of the code, tests, configuration and documentation in this
repository, including this README. I did not hand-write the implementation. My part was directing
the work: I wrote a brief for each phase (analysis, project setup, domain model, authentication,
events, bookings, cancellation, review, frontend, UX review, test audit, README, deployment) that
set the requirements, the constraints (strict TDD, no fabricated results, transparency about AI,
no copied code, no committed secrets) and what to check. I agreed the architecture from Claude's
analysis before any code was written, and made the decisions it put to me.

Every commit carries a `Co-authored-by: Claude Opus 5.5` trailer, and each commit message says
the change was written by Claude Code at my direction.

### Where it was used

- **Boilerplate and setup:** npm workspaces, TypeScript, ESLint and Prettier configuration,
  Docker Compose for PostgreSQL, Prisma schema and migrations, Vite and Tailwind setup, and the
  Render and Vercel configuration.
- **Tests:** all unit, integration, concurrency, journey and frontend tests, written before the
  implementation for backend features (see TDD below).
- **Implementation:** the Express API, database constraints and transactions, and the React app.
- **Debugging:** for example, production start-up failing because generated Prisma imports used
  `.ts` extensions; integration tests returning 401 because test tokens were signed with the real
  clock while the app used a fixed one; Prisma 7 not regenerating its client after a migration.
- **Review:** at my request, Claude Code ran a security review after authentication and an
  adversarial senior-backend review after bookings. That review found, among others, that `%` and
  `_` acted as wildcards in search, that an oversized request body returned 500 instead of 413, and that adding seats could
  overflow; each was fixed with a regression test first. It also inspected every UI flow in a real
  browser via a script, which found an unclear validation message and a missing-favicon 404.

### How the output was validated

- Every behaviour has an automated test, run against a real PostgreSQL database, not mocks.
- `npm run check` (format, lint, typecheck, all tests) was run before commits (one early commit slipped through; see the risks below). Numbers in commit messages and this README are copied from real runs.
- Selected tests were proven to catch bugs by temporarily breaking the code (an overselling
  read-then-write update, a reservation outside the transaction, a missing status check on
  cancel, a cancel that did not return seats) and confirming they failed.
- Tests that passed before their implementation were treated as suspect and strengthened.
- The production configuration was run locally end to end before writing the deployment guide.

### Keeping TDD with an AI writing both tests and code

The briefs required red → green → refactor. Claude Code committed failing tests first, showed
they failed for the expected reason, and only then committed the implementation, so the cycle is
visible in the history. When a new test passed immediately, the commit message says so instead of
presenting it as a red step.

### Effect on speed

The whole repository, from first commit to the current state, was produced on one day
(2026-12-13), which would not have been realistic without an AI agent writing the code. The
time went into writing precise briefs, reading Claude's plans and reports, and asking for reviews.

### Risks and limitations I saw

- **The AI can state things that are not true.** One commit message quoted test counts that did
  not match the real run; the next commit corrected it. Numbers are now only quoted after a run.
- **It can commit broken work** when a command hides a failure: one commit went in with a lint
  error because the exit code was lost in a pipe. It was fixed in the next commit and the checks
  are now chained so a failure stops the commit.
- **Tests written by the same agent as the code can share its blind spots.** Mutation checks,
  independent review passes and the database constraints are there to reduce that risk.
- **Understanding:** code I did not type is code I must still be able to explain, so the README,
  commit messages and code comments explain the reasons behind each design choice.

### AI chat history

The raw Claude Code session history goes in [`prompts/`](prompts/), exported unedited as the assessment requires. Nothing in that folder is, or will be, a summary or a reconstruction.
