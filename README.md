# Event Ticket Booking System

A full-stack event ticket booking system built test-first for the Incubyte TDD kata.
Users register, log in, browse and search upcoming events, book tickets and cancel their bookings.
Admins create, update and delete events and add seats.

> **Status:** project foundation only. Features are being added test-first; sections marked
> _To be completed_ are filled in as the work lands, never ahead of it.

## Tech stack

| Area     | Choice                                                                   |
| -------- | ------------------------------------------------------------------------ |
| Backend  | Node.js, TypeScript, Express 5, Zod                                      |
| Database | PostgreSQL 17 (Docker locally), Prisma 7 with the `pg` driver adapter    |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4                               |
| Testing  | Vitest, Supertest (API against a real PostgreSQL), React Testing Library |
| Quality  | ESLint (typescript-eslint, react-hooks), Prettier                        |

## Prerequisites

- Node.js 22.9 or newer (developed on Node 24) and npm
- Docker (for the local PostgreSQL container)

## Getting started

```bash
# 1. Install all workspaces (also generates the Prisma client)
npm install

# 2. Configure the backend
cp backend/.env.example backend/.env

# 3. Start PostgreSQL (dev database `ticketing` and test database `ticketing_test` on port 5433),
#    apply migrations and create the admin account (set JWT_SECRET and ADMIN_PASSWORD first)
npm run db:up
npx -w backend prisma migrate deploy
npm run db:seed -w backend

# 4. Run the API (http://localhost:4000) and the web app (http://localhost:5173) in two terminals
npm run dev:backend
npm run dev:frontend
```

Check the API and its database connection: `curl http://localhost:4000/api/health`.

## Scripts (run from the repository root)

| Script                                         | What it does                                         |
| ---------------------------------------------- | ---------------------------------------------------- |
| `npm run db:up` / `npm run db:down`            | Start / stop the PostgreSQL container                |
| `npm run dev:backend` / `npm run dev:frontend` | Run the API / web app with reload                    |
| `npm test`                                     | All tests (backend tests need `npm run db:up` first) |
| `npm run lint`                                 | ESLint over both workspaces                          |
| `npm run typecheck`                            | TypeScript checks for both workspaces                |
| `npm run format` / `npm run format:check`      | Prettier                                             |
| `npm run check`                                | Format check, lint, typecheck and tests together     |
| `npm run build`                                | Production builds of both workspaces                 |

Coverage: `npm run test:coverage -w backend` or `npm run test:coverage -w frontend`.

## Project structure

```
backend/
  prisma/              schema.prisma and migrations (persistence)
  prisma.config.ts     Prisma CLI configuration (reads DATABASE_URL)
  src/
    app.ts             composition root: createApp(dependencies)
    server.ts          process entry: loads config, connects, listens
    config/            environment validation (Zod)
    db/                Prisma client factory
    http/middleware/   cross-cutting HTTP concerns (errors, auth guards, validation)
    modules/<feature>/ one folder per feature: auth, events, bookings
  tests/
    unit/              pure business rules, no I/O
    integration/       HTTP through Supertest against the test database
    helpers/           global setup and shared fixtures
frontend/
  src/                 React app; component tests live next to the components
docker/                database init script
prompts/               raw AI chat history exports (see "My AI Usage")
```

## Engineering conventions

**Layers inside a feature module** (`backend/src/modules/<feature>/`):

| File                      | Responsibility                                                                |
| ------------------------- | ----------------------------------------------------------------------------- |
| `<feature>.routes.ts`     | URL and HTTP verb wiring, auth guards, validation middleware                  |
| `<feature>.controller.ts` | Translates HTTP to a service call and the result back to HTTP. No rules here. |
| `<feature>.service.ts`    | Use cases: orchestrates rules and persistence, owns transactions              |
| `<feature>.rules.ts`      | Domain rules as pure functions (take `now` explicitly, no I/O)                |
| `<feature>.schema.ts`     | Zod schemas for request bodies and queries                                    |

- **Dependency injection:** `createApp` receives the Prisma client (and later a clock), so
  tests choose the database and the time instead of mocking modules.
- **Errors:** every error response has the shape
  `{ "error": { "code": "SCREAMING_SNAKE", "message": "human readable", "details"?: ... } }`.
- **Configuration:** read only through `config/env.ts`, which validates at startup and fails fast.
- **Time:** stored as UTC `timestamptz`, exchanged as ISO 8601 strings.
- **Tests:** unit tests for rules, integration tests for every endpoint including its error
  paths. Integration tests run against the separate `ticketing_test` database; global setup
  refuses to run if it points at the development database.

**Git workflow**

- Test-first commits: `test:` adds a failing test (red), `feat:`/`fix:` makes it pass (green),
  `refactor:` cleans up with tests still green. Tooling and setup use `chore:`/`build:`/`docs:`.
- AI-assisted commits end with two blank lines and a `Co-authored-by:` trailer naming the AI tool.

## API

All responses are JSON. Errors always look like
`{ "error": { "code": "SOME_CODE", "message": "Readable text", "details"?: [...] } }`.

| Method | Path                        | Auth  | Body                                                                     | Success                                             | Errors                                                                                              |
| ------ | --------------------------- | ----- | ------------------------------------------------------------------------ | --------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| GET    | `/api/health`               | none  | -                                                                        | `200 {status, database}`                            | `503` database down                                                                                 |
| POST   | `/api/auth/register`        | none  | `{ name, email, password }`                                              | `201 { user }`                                      | `400 VALIDATION_ERROR`, `400 MALFORMED_JSON`, `409 EMAIL_ALREADY_REGISTERED`, `429`                 |
| POST   | `/api/auth/login`           | none  | `{ email, password }`                                                    | `200 { token, user }`                               | `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS`, `429 TOO_MANY_REQUESTS`                          |
| GET    | `/api/events`               | user  | -                                                                        | `200 { events }` upcoming, soonest first            | -                                                                                                   |
| GET    | `/api/events/search`        | user  | query: `q`, `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice`    | `200 { events }`                                    | `400 VALIDATION_ERROR`                                                                              |
| POST   | `/api/events`               | admin | `{ code, name, venue, category, startsAt, ticketPrice, seatsAvailable }` | `201 { event }`                                     | `400`, `409 EVENT_CODE_TAKEN`                                                                       |
| PUT    | `/api/events/:id`           | admin | any of `{ code, name, venue, category, startsAt, ticketPrice }`          | `200 { event }`                                     | `400`, `404 EVENT_NOT_FOUND`, `409 EVENT_CODE_TAKEN`                                                |
| DELETE | `/api/events/:id`           | admin | -                                                                        | `204`                                               | `404 EVENT_NOT_FOUND`, `409 EVENT_HAS_BOOKINGS`                                                     |
| POST   | `/api/events/:id/add-seats` | admin | `{ seats }` (whole number, at least 1)                                   | `200 { event }`                                     | `400`, `404 EVENT_NOT_FOUND`                                                                        |
| POST   | `/api/events/:id/book`      | user  | `{ tickets }` (whole number, at least 1)                                 | `201 { booking }`                                   | `400`, `404 EVENT_NOT_FOUND`, `409 NOT_ENOUGH_SEATS` / `SOLD_OUT` / `EVENT_STARTED`                 |
| GET    | `/api/bookings/me`          | user  | -                                                                        | `200 { bookings }` newest first, cancelled included | -                                                                                                   |
| POST   | `/api/bookings/:id/cancel`  | owner | -                                                                        | `200 { booking }`                                   | `403 NOT_BOOKING_OWNER`, `404 BOOKING_NOT_FOUND`, `409 BOOKING_ALREADY_CANCELLED` / `EVENT_STARTED` |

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
  only; `q` matches part of the name and `venue` part of the venue (both case-insensitive),
  `category` is exact, and the date and price ranges are inclusive. All filters combine with AND
  and run as a single database query.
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

Protected endpoints take `Authorization: Bearer <token>` and answer `401 AUTH_REQUIRED`,
`401 INVALID_TOKEN`, `401 TOKEN_EXPIRED`, or `403 FORBIDDEN` for a missing role.

## Authentication

- **Passwords:** bcrypt, cost from `BCRYPT_ROUNDS` (default 12, at least 10 outside tests).
  8 to 72 bytes; longer passwords are refused because bcrypt would silently ignore the rest.
- **Tokens:** HS256 JWTs with `sub` = user id and a `role` claim, valid for
  `JWT_EXPIRES_IN_SECONDS` (default 1 hour). Verification pins the algorithm and re-validates the
  claims. `JWT_SECRET` must be at least 32 characters.
- **Login failures** return the same 401 for an unknown email and a wrong password, and both take
  bcrypt time, so accounts cannot be discovered through login.
- **Rate limiting:** 20 login/registration attempts per IP per 15 minutes (in memory, per instance).
- **Admins:** sign-up always creates `USER`s and ignores any `role` field. The admin account is
  created by `npm run db:seed -w backend` from `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`;
  if that email already exists, the user is promoted without changing their password.
- **Accepted limitations:** tokens cannot be revoked before they expire, and a role change would
  only apply after the current token expires (no endpoint changes roles).

## Data model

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
| Add seats           | A single atomic increment; no transaction needed.                                                                                                                                                                                                                                                                                                                 |
| Create/update event | The unique index decides races on `code`; the loser gets a 409.                                                                                                                                                                                                                                                                                                   |
| Delete event        | One transaction: delete the event's cancelled bookings, then the event. A confirmed booking (even one committed a moment earlier) makes the `ON DELETE RESTRICT` foreign key reject the delete, so the transaction rolls back and the API answers 409. Confirmed bookings are never deleted.                                                                      |
| Register            | The unique index decides races on `email`; the loser gets a 409.                                                                                                                                                                                                                                                                                                  |

All rows above are implemented and covered by integration tests.

## Design decisions

_To be completed as decisions are implemented._

## Screenshots

_To be completed with screenshots of the finished application._

## Test report

_To be completed with the output of a real test and coverage run._

## Live demo

_Not deployed yet._

## My AI Usage

_To be completed._ This section will describe which AI tools were used, how they were used,
and a reflection on their impact. The raw chat history is kept in [`prompts/`](prompts/).

## Known issues

- `npm audit` reports a high-severity ReDoS advisory in `effect`, a dependency of the Prisma 7
  **CLI** (`@prisma/config`). The CLI is a development-time tool and is not part of the running
  application; the only automatic fix is downgrading to Prisma 6, so it is accepted for now.
