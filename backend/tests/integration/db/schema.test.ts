import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createPrismaClient } from '../../../src/db/prisma.js';

const prisma = createPrismaClient(process.env.DATABASE_URL!);

beforeEach(async () => {
  await prisma.$executeRawUnsafe('TRUNCATE TABLE bookings, events, users CASCADE');
});

afterAll(async () => {
  await prisma.$disconnect();
});

function createUser(email = 'ada@example.com') {
  return prisma.user.create({ data: { name: 'Ada', email, passwordHash: 'hash' } });
}

function createEvent(code = 'ROCK-2027') {
  return prisma.event.create({
    data: {
      code,
      name: 'Rock Night',
      venue: 'Arena',
      category: 'CONCERT',
      startsAt: new Date('2027-06-01T18:30:00Z'),
      ticketPrice: '49.99',
      seatsAvailable: 100,
    },
  });
}

async function createBooking() {
  const [user, event] = await Promise.all([createUser(), createEvent()]);
  const booking = await prisma.booking.create({
    data: {
      userId: user.id,
      eventId: event.id,
      tickets: 2,
      unitPrice: '49.99',
      totalPrice: '99.98',
    },
  });
  return { user, event, booking };
}

describe('users', () => {
  it('default to the USER role so nobody registers as an admin by accident', async () => {
    expect((await createUser()).role).toBe('USER');
  });

  it('cannot share an email address', async () => {
    await createUser('ada@example.com');
    await expect(createUser('ada@example.com')).rejects.toMatchObject({ code: 'P2002' });
  });
});

describe('events', () => {
  it('cannot share an event code', async () => {
    await createEvent('ROCK-2027');
    await expect(createEvent('ROCK-2027')).rejects.toMatchObject({ code: 'P2002' });
  });

  it('store the start time as an absolute instant, independent of the client time zone', async () => {
    const event = await prisma.event.create({
      data: {
        code: 'TZ-1',
        name: 'Talk',
        venue: 'Hall',
        category: 'CONFERENCE',
        startsAt: new Date('2027-01-01T10:00:00+05:30'),
        ticketPrice: '0',
        seatsAvailable: 1,
      },
    });
    expect(event.startsAt.toISOString()).toBe('2027-01-01T04:30:00.000Z');
  });

  it('keep the ticket price exact to the cent', async () => {
    const event = await createEvent();
    expect(event.ticketPrice.toString()).toBe('49.99');
  });
});

describe('bookings', () => {
  it('start CONFIRMED with a booking timestamp and no cancellation time', async () => {
    const { booking } = await createBooking();
    expect(booking.status).toBe('CONFIRMED');
    expect(booking.bookedAt).toBeInstanceOf(Date);
    expect(booking.cancelledAt).toBeNull();
  });

  it('keep the price paid even when the event price changes later', async () => {
    const { event, booking } = await createBooking();
    await prisma.event.update({ where: { id: event.id }, data: { ticketPrice: '99.00' } });

    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(stored.unitPrice.toString()).toBe('49.99');
    expect(stored.totalPrice.toString()).toBe('99.98');
  });

  it('must reference an existing event', async () => {
    const user = await createUser();
    await expect(
      prisma.booking.create({
        data: {
          userId: user.id,
          eventId: '00000000-0000-0000-0000-000000000000',
          tickets: 1,
          unitPrice: '1',
          totalPrice: '1',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('prevent deleting an event that still has bookings', async () => {
    const { event } = await createBooking();
    await expect(prisma.event.delete({ where: { id: event.id } })).rejects.toMatchObject({
      code: 'P2003',
    });
  });

  it('prevent deleting a user who has bookings', async () => {
    const { user } = await createBooking();
    await expect(prisma.user.delete({ where: { id: user.id } })).rejects.toMatchObject({
      code: 'P2003',
    });
  });
});
