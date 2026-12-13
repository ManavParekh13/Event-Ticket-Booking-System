-- Domain invariants enforced by PostgreSQL itself, as a backstop to application validation.
-- Prisma's schema language cannot express CHECK constraints, so they live in this SQL migration.

ALTER TABLE "events"
  ADD CONSTRAINT "events_seats_available_check" CHECK ("seats_available" >= 0),
  ADD CONSTRAINT "events_ticket_price_check" CHECK ("ticket_price" >= 0),
  -- Normalised codes make the unique index case- and whitespace-insensitive.
  ADD CONSTRAINT "events_code_normalized_check" CHECK ("code" <> '' AND "code" = upper(btrim("code")));

ALTER TABLE "users"
  ADD CONSTRAINT "users_email_lowercase_check" CHECK ("email" = lower("email"));

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_tickets_check" CHECK ("tickets" >= 1),
  ADD CONSTRAINT "bookings_total_price_check" CHECK ("total_price" = "unit_price" * "tickets"),
  ADD CONSTRAINT "bookings_cancellation_check" CHECK (
    ("status" = 'CANCELLED') = ("cancelled_at" IS NOT NULL)
  );
