import { describe, expect, it } from 'vitest';
import { useTestDatabase } from '../../helpers/database.js';
import { createUserAndEvent, eventData } from '../../helpers/fixtures.js';

/**
 * Database CHECK constraints: the last line of defence if application validation is
 * bypassed or has a bug. Each test names the constraint it expects to fire.
 */
const prisma = useTestDatabase();

async function bookingParties() {
  const { user, event } = await createUserAndEvent(prisma);
  return { userId: user.id, eventId: event.id };
}

describe('events', () => {
  it('cannot have negative seats available', async () => {
    await expect(prisma.event.create({ data: eventData({ seatsAvailable: -1 }) })).rejects.toThrow(
      /events_seats_available_check/,
    );
  });

  it('cannot have a negative ticket price', async () => {
    await expect(
      prisma.event.create({ data: eventData({ ticketPrice: '-0.01' }) }),
    ).rejects.toThrow(/events_ticket_price_check/);
  });

  it.each(['rock-2027', ' ROCK-2027 ', ''])(
    'store the code trimmed and upper-cased so uniqueness ignores case (rejects %j)',
    async (code) => {
      await expect(prisma.event.create({ data: eventData({ code }) })).rejects.toThrow(
        /events_code_normalized_check/,
      );
    },
  );
});

describe('users', () => {
  it('store the email in lower case so uniqueness ignores case', async () => {
    await expect(
      prisma.user.create({ data: { name: 'Ada', email: 'Ada@Example.com', passwordHash: 'h' } }),
    ).rejects.toThrow(/users_email_lowercase_check/);
  });
});

describe('bookings', () => {
  it('need at least one ticket', async () => {
    const ids = await bookingParties();
    await expect(
      prisma.booking.create({ data: { ...ids, tickets: 0, unitPrice: '10', totalPrice: '0' } }),
    ).rejects.toThrow(/bookings_tickets_check/);
  });

  it('total exactly the unit price times the number of tickets', async () => {
    const ids = await bookingParties();
    await expect(
      prisma.booking.create({ data: { ...ids, tickets: 3, unitPrice: '10', totalPrice: '20' } }),
    ).rejects.toThrow(/bookings_total_price_check/);
  });

  it('record a cancellation time exactly when cancelled', async () => {
    const ids = await bookingParties();
    const booking = { ...ids, tickets: 1, unitPrice: '10', totalPrice: '10' };

    await expect(
      prisma.booking.create({ data: { ...booking, status: 'CANCELLED' } }),
    ).rejects.toThrow(/bookings_cancellation_check/);
    await expect(
      prisma.booking.create({ data: { ...booking, cancelledAt: new Date() } }),
    ).rejects.toThrow(/bookings_cancellation_check/);
  });

  it('accept a cancelled booking that has its cancellation time', async () => {
    const ids = await bookingParties();
    const booking = await prisma.booking.create({
      data: {
        ...ids,
        tickets: 1,
        unitPrice: '10',
        totalPrice: '10',
        status: 'CANCELLED',
        cancelledAt: new Date(),
      },
    });
    expect(booking.status).toBe('CANCELLED');
  });
});
