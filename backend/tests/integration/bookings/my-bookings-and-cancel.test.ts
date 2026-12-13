import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/app.js';
import { signedInAs } from '../../helpers/auth.js';
import { useTestDatabase } from '../../helpers/database.js';
import { createEvent } from '../../helpers/fixtures.js';

const prisma = useTestDatabase();
const now = new Date('2027-01-01T00:00:00Z');
const clock = () => now;
const app = buildTestApp(prisma, { clock });
const missingId = '00000000-0000-0000-0000-000000000000';

let ada: string;
let bob: string;
let admin: string;
let eventId: string;
beforeEach(async () => {
  ada = (await signedInAs(prisma, 'USER', { clock, email: 'ada@example.com' })).authorization;
  bob = (await signedInAs(prisma, 'USER', { clock, email: 'bob@example.com' })).authorization;
  admin = (await signedInAs(prisma, 'ADMIN', { clock })).authorization;
  eventId = (
    await createEvent(prisma, {
      code: 'ROCK',
      startsAt: new Date('2027-06-01T18:30:00Z'),
      seatsAvailable: 10,
      ticketPrice: '25.00',
    })
  ).id;
});

async function book(authorization: string, tickets: number, id = eventId) {
  const response = await request(app)
    .post(`/api/events/${id}/book`)
    .set('Authorization', authorization)
    .send({ tickets });
  expect(response.status).toBe(201);
  return response.body.booking as { id: string };
}

const cancel = (authorization: string | null, bookingId: string) => {
  const req = request(app).post(`/api/bookings/${bookingId}/cancel`);
  if (authorization) req.set('Authorization', authorization);
  return req;
};
const myBookings = (authorization: string) =>
  request(app).get('/api/bookings/me').set('Authorization', authorization);
const seatsLeft = async () =>
  (await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).seatsAvailable;
const statusOf = async (bookingId: string) =>
  (await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } })).status;
const startEventAt = (startsAt: Date) =>
  prisma.event.update({ where: { id: eventId }, data: { startsAt } });

describe('GET /api/bookings/me', () => {
  it("returns only the caller's bookings, newest first, with their event", async () => {
    await book(ada, 1);
    await book(bob, 2);
    const jazzId = (
      await createEvent(prisma, { code: 'JAZZ', startsAt: new Date('2027-07-01T00:00:00Z') })
    ).id;
    await prisma.booking.updateMany({ data: { bookedAt: new Date('2026-12-30T00:00:00Z') } });
    await book(ada, 3, jazzId);

    const response = await myBookings(ada);

    expect(response.status).toBe(200);
    expect(response.body.bookings).toHaveLength(2);
    expect(response.body.bookings.map((b: { event: { code: string } }) => b.event.code)).toEqual([
      'JAZZ',
      'ROCK',
    ]);
    expect(response.body.bookings[1]).toMatchObject({
      tickets: 1,
      unitPrice: 25,
      totalPrice: 25,
      status: 'CONFIRMED',
      cancellable: true,
    });
  });

  it('keeps cancelled bookings as history, marked as no longer cancellable', async () => {
    const booking = await book(ada, 2);
    await cancel(ada, booking.id);

    const response = await myBookings(ada);

    expect(response.body.bookings).toEqual([
      expect.objectContaining({ id: booking.id, status: 'CANCELLED', cancellable: false }),
    ]);
  });

  it('marks bookings for events that have started as not cancellable', async () => {
    await book(ada, 1);
    await startEventAt(new Date('2026-12-31T00:00:00Z'));

    const response = await myBookings(ada);

    expect(response.body.bookings[0]).toMatchObject({ status: 'CONFIRMED', cancellable: false });
  });

  it('returns an empty list for a user without bookings', async () => {
    expect((await myBookings(bob)).body).toEqual({ bookings: [] });
  });

  it('requires a signed-in user', async () => {
    expect((await request(app).get('/api/bookings/me')).status).toBe(401);
  });
});

describe('POST /api/bookings/:id/cancel', () => {
  it('cancels the booking, records when, and returns the tickets to the event', async () => {
    const booking = await book(ada, 3);
    expect(await seatsLeft()).toBe(7);

    const response = await cancel(ada, booking.id);

    expect(response.status).toBe(200);
    expect(response.body.booking).toMatchObject({
      id: booking.id,
      status: 'CANCELLED',
      cancelledAt: now.toISOString(),
      cancellable: false,
    });
    expect(await statusOf(booking.id)).toBe('CANCELLED');
    expect(await seatsLeft()).toBe(10);
  });

  it('keeps the cancelled booking stored with its original details', async () => {
    const booking = await book(ada, 3);

    await cancel(ada, booking.id);

    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(stored).toMatchObject({ tickets: 3, status: 'CANCELLED', cancelledAt: now });
    expect(stored.totalPrice.toString()).toBe('75');
  });

  it('is allowed up to the moment before the event starts', async () => {
    const booking = await book(ada, 1);
    await startEventAt(new Date(now.getTime() + 1000));

    expect((await cancel(ada, booking.id)).status).toBe(200);
  });

  it.each([
    ['has started', new Date(now.getTime() - 1000)],
    ['starts exactly now', now],
  ])('is refused once the event %s, changing nothing', async (_case, startsAt) => {
    const booking = await book(ada, 2);
    await startEventAt(startsAt);

    const response = await cancel(ada, booking.id);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_STARTED');
    expect(await statusOf(booking.id)).toBe('CONFIRMED');
    expect(await seatsLeft()).toBe(8);
  });

  it('cannot cancel the same booking twice or return its seats twice', async () => {
    const booking = await book(ada, 4);
    await cancel(ada, booking.id);

    const response = await cancel(ada, booking.id);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('BOOKING_ALREADY_CANCELLED');
    expect(await seatsLeft()).toBe(10);
  });

  it("refuses to cancel another user's booking, even for an admin", async () => {
    const booking = await book(ada, 2);

    for (const other of [bob, admin]) {
      const response = await cancel(other, booking.id);
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('NOT_BOOKING_OWNER');
    }
    expect(await statusOf(booking.id)).toBe('CONFIRMED');
    expect(await seatsLeft()).toBe(8);
  });

  it.each([missingId, 'not-a-uuid'])('answers 404 for unknown booking %s', async (id) => {
    const response = await cancel(ada, id);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('BOOKING_NOT_FOUND');
  });

  it('requires a signed-in user', async () => {
    const booking = await book(ada, 1);

    expect((await cancel(null, booking.id)).status).toBe(401);
    expect(await statusOf(booking.id)).toBe('CONFIRMED');
  });

  it('returns seats exactly once when the same booking is cancelled by simultaneous requests', async () => {
    const booking = await book(ada, 4);

    const responses = await Promise.all(Array.from({ length: 5 }, () => cancel(ada, booking.id)));

    expect(responses.filter((r) => r.status === 200)).toHaveLength(1);
    expect(responses.filter((r) => r.status === 409)).toHaveLength(4);
    expect(await seatsLeft()).toBe(10);
  });

  it('keeps seats left + confirmed tickets equal to the capacity through books and cancels', async () => {
    const first = await book(ada, 3);
    await book(bob, 2);
    const third = await book(ada, 4);
    await Promise.all([cancel(ada, first.id), book(bob, 1), cancel(ada, third.id)]);

    const confirmed = await prisma.booking.aggregate({
      where: { status: 'CONFIRMED' },
      _sum: { tickets: true },
    });
    expect((confirmed._sum.tickets ?? 0) + (await seatsLeft())).toBe(10);
    expect(await seatsLeft()).toBe(7);
  });
});
