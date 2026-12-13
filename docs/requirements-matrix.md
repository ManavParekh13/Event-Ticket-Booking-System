# Requirements → tests

Each requirement from the assessment brief, and the tests that check it. Paths are relative to the
repository root. `B:` = `backend/tests/`, `F:` = `frontend/src/`.

## Backend API

| Requirement                                                                 | Tests                                                                                                              |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Real database, not in-memory                                                | All `B:integration/**` run against PostgreSQL (`ticketing_test`); `B:integration/db/*`                             |
| Register                                                                    | `B:integration/auth/register.test.ts`                                                                              |
| Log in, JWT issued                                                          | `B:integration/auth/login.test.ts`, `B:unit/auth/token.test.ts`                                                    |
| Protected endpoints need a token                                            | `B:integration/auth/middleware.test.ts`; a "requires a signed-in user" test in every events/bookings file          |
| Admin-only endpoints                                                        | `B:integration/auth/middleware.test.ts`; "forbids non-admin" tests in `events/create-and-list` and `events/manage` |
| `POST /api/events`                                                          | `B:integration/events/create-and-list.test.ts`                                                                     |
| `GET /api/events` (upcoming only)                                           | `B:integration/events/create-and-list.test.ts`                                                                     |
| `GET /api/events/search` (name, venue, category, date range, price range)   | `B:integration/events/search.test.ts`                                                                              |
| `PUT /api/events/:id`                                                       | `B:integration/events/manage.test.ts`                                                                              |
| `DELETE /api/events/:id`                                                    | `B:integration/events/manage.test.ts`                                                                              |
| `POST /api/events/:id/book`                                                 | `B:integration/bookings/book.test.ts`                                                                              |
| `POST /api/events/:id/add-seats`                                            | `B:integration/events/manage.test.ts`                                                                              |
| `GET /api/bookings/me`                                                      | `B:integration/bookings/my-bookings-and-cancel.test.ts`                                                            |
| `POST /api/bookings/:id/cancel`                                             | `B:integration/bookings/my-bookings-and-cancel.test.ts`                                                            |
| Event fields (id, code, name, venue, category, date and time, price, seats) | `B:integration/db/schema.test.ts`, `B:integration/events/create-and-list.test.ts`                                  |

## Business rules

| Rule                                                      | Tests                                                                                                                    |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Unique event code on create                               | `events/create-and-list` "rejects a code that another event already uses"; `db/schema` "cannot share an event code"      |
| Unique event code on update                               | `events/manage` "rejects changing the code to another event"                                                             |
| Tickets: whole number ≥ 1, seats unchanged when invalid   | `bookings/book` (zero, negative, fractional, string)                                                                     |
| Tickets must not exceed seats available                   | `bookings/book` "rejects more tickets than seats available", "rejects booking a sold-out event"                          |
| No booking after the event has started                    | `bookings/book` (EVENT_STARTED cases); `db/seat-reservation` "takes nothing once the event has started"                  |
| Booking record: user, event, tickets, total, time, status | `bookings/book` "stores the booking with user, event, tickets, price, total, time and status"; `db/constraints`          |
| Total uses the price at booking time                      | `bookings/book` "charges the price at booking time"; `db/schema` "keep the price paid even when the event price changes" |
| Only the booker may cancel                                | `bookings/my-bookings-and-cancel` "refuses to cancel another user's booking, even for an admin"                          |
| Cancel only before the event starts                       | `bookings/my-bookings-and-cancel` (EVENT_STARTED cases, "is allowed up to the moment before the event starts")           |
| Cancelling marks CANCELLED and returns the seats          | `bookings/my-bookings-and-cancel` "cancels the booking, records when, and returns the tickets"                           |
| Cannot cancel twice                                       | `bookings/my-bookings-and-cancel` "cannot cancel the same booking twice", and the simultaneous-requests test             |
| No overselling under concurrent bookings                  | `bookings/book` and `db/seat-reservation` concurrency tests                                                              |

## Frontend

| Requirement                                                     | Tests                                                                          |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Registration and login forms                                    | `F:test/auth.test.tsx`                                                         |
| Homepage listing upcoming events                                | `F:test/events.test.tsx`                                                       |
| Search and filter                                               | `F:test/events.test.tsx` "sends every filled-in filter to the search endpoint" |
| Book button with ticket count; disabled when sold out / started | `F:test/events.test.tsx`                                                       |
| My Bookings with Cancel on cancellable bookings                 | `F:test/my-bookings.test.tsx`                                                  |
| Admin: add, update, delete events, add seats                    | `F:test/admin.test.tsx`                                                        |

## Whole journeys

`B:integration/journeys.test.ts` drives the API in the order a client would:

- user: register → log in → list → search → book → seats drop → My bookings → cancel → seats restored;
- user failure points: no token, wrong credentials, sold-out event, non-admin creating an event;
- admin: log in → create → update → add seats → list → delete.

The frontend tests mock `fetch`; the full browser-to-database path was checked by a manual
walkthrough in a real browser, not by an automated end-to-end test.
