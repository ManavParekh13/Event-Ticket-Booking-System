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

# 3. Start PostgreSQL (dev database `ticketing` and test database `ticketing_test` on port 5433)
npm run db:up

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

_To be completed as endpoints are implemented._ Available now:

| Method | Path          | Auth | Description                                                  |
| ------ | ------------- | ---- | ------------------------------------------------------------ |
| GET    | `/api/health` | none | `200 {status:"ok",database:"up"}` or `503` if the DB is down |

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
