import { describe, expect, it } from 'vitest';
import { reserveSeats } from '../../../src/modules/events/seat-inventory.js';
import { useTestDatabase } from '../../helpers/database.js';
import { createEvent } from '../../helpers/fixtures.js';

const prisma = useTestDatabase();

const startsAt = new Date('2027-06-01T18:30:00Z');
const beforeStart = new Date('2027-06-01T18:29:59Z');

async function seatsLeft(eventId: string) {
  const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
  return event.seatsAvailable;
}

describe('reserveSeats', () => {
  it('takes the seats and returns the event with the price to charge', async () => {
    const event = await createEvent(prisma, { startsAt, seatsAvailable: 10, ticketPrice: '25.50' });

    const reserved = await reserveSeats(prisma, {
      eventId: event.id,
      tickets: 3,
      now: beforeStart,
    });

    expect(reserved?.seatsAvailable).toBe(7);
    expect(reserved?.ticketPrice.toString()).toBe('25.5');
    expect(await seatsLeft(event.id)).toBe(7);
  });

  it('can take the very last seats', async () => {
    const event = await createEvent(prisma, { startsAt, seatsAvailable: 2 });

    const reserved = await reserveSeats(prisma, {
      eventId: event.id,
      tickets: 2,
      now: beforeStart,
    });

    expect(reserved?.seatsAvailable).toBe(0);
  });

  it('takes nothing when fewer seats are left than requested', async () => {
    const event = await createEvent(prisma, { startsAt, seatsAvailable: 2 });

    const reserved = await reserveSeats(prisma, {
      eventId: event.id,
      tickets: 3,
      now: beforeStart,
    });

    expect(reserved).toBeNull();
    expect(await seatsLeft(event.id)).toBe(2);
  });

  it('takes nothing once the event has started', async () => {
    const event = await createEvent(prisma, { startsAt, seatsAvailable: 10 });

    const reserved = await reserveSeats(prisma, { eventId: event.id, tickets: 1, now: startsAt });

    expect(reserved).toBeNull();
    expect(await seatsLeft(event.id)).toBe(10);
  });

  it('returns null for an unknown event', async () => {
    const reserved = await reserveSeats(prisma, {
      eventId: '00000000-0000-0000-0000-000000000000',
      tickets: 1,
      now: beforeStart,
    });

    expect(reserved).toBeNull();
  });

  it('never oversells when many requests race for the last seats', async () => {
    const event = await createEvent(prisma, { startsAt, seatsAvailable: 5 });

    const attempts = await Promise.all(
      Array.from({ length: 20 }, () =>
        reserveSeats(prisma, { eventId: event.id, tickets: 1, now: beforeStart }),
      ),
    );

    expect(attempts.filter((reserved) => reserved !== null)).toHaveLength(5);
    expect(await seatsLeft(event.id)).toBe(0);
  });

  it('lets only one of two concurrent requests take seats that cannot cover both', async () => {
    const event = await createEvent(prisma, { startsAt, seatsAvailable: 3 });

    const attempts = await Promise.all([
      reserveSeats(prisma, { eventId: event.id, tickets: 2, now: beforeStart }),
      reserveSeats(prisma, { eventId: event.id, tickets: 2, now: beforeStart }),
    ]);

    expect(attempts.filter((reserved) => reserved !== null)).toHaveLength(1);
    expect(await seatsLeft(event.id)).toBe(1);
  });
});
