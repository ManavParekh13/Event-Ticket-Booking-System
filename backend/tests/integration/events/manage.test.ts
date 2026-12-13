import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/app.js';
import { signedInAs } from '../../helpers/auth.js';
import { useTestDatabase } from '../../helpers/database.js';
import { createEvent } from '../../helpers/fixtures.js';

const prisma = useTestDatabase();
const now = new Date('2027-01-01T00:00:00Z');
const app = buildTestApp(prisma, { clock: () => now });
const missingId = '00000000-0000-0000-0000-000000000000';

let admin: string;
let user: string;
let userId: string;
let eventId: string;
beforeEach(async () => {
  admin = (await signedInAs(prisma, 'ADMIN', { clock: () => now })).authorization;
  const signedInUser = await signedInAs(prisma, 'USER', { clock: () => now });
  user = signedInUser.authorization;
  userId = signedInUser.user.id;
  eventId = (await createEvent(prisma, { code: 'ROCK-2027', seatsAvailable: 100 })).id;
});

const storedEvent = () => prisma.event.findUnique({ where: { id: eventId } });

function bookEvent(status: 'CONFIRMED' | 'CANCELLED') {
  return prisma.booking.create({
    data: {
      userId,
      eventId,
      tickets: 1,
      unitPrice: '49.99',
      totalPrice: '49.99',
      status,
      cancelledAt: status === 'CANCELLED' ? now : null,
    },
  });
}

describe('PUT /api/events/:id', () => {
  const update = (authorization: string, body: object, id = eventId) =>
    request(app).put(`/api/events/${id}`).set('Authorization', authorization).send(body);

  it('lets an admin change some details and leaves the others as they were', async () => {
    const response = await update(admin, { name: 'Rock Night II', ticketPrice: 59.5 });

    expect(response.status).toBe(200);
    expect(response.body.event).toMatchObject({
      id: eventId,
      code: 'ROCK-2027',
      name: 'Rock Night II',
      ticketPrice: 59.5,
      seatsAvailable: 100,
    });
    expect((await storedEvent())?.name).toBe('Rock Night II');
  });

  it('accepts a new code (normalised) or the event keeping its own code', async () => {
    expect((await update(admin, { code: 'ROCK-2027' })).status).toBe(200);

    const response = await update(admin, { code: ' rock-2028 ' });

    expect(response.status).toBe(200);
    expect(response.body.event.code).toBe('ROCK-2028');
  });

  it("rejects changing the code to another event's code, ignoring case", async () => {
    await createEvent(prisma, { code: 'JAZZ-2027' });

    const response = await update(admin, { code: 'jazz-2027' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_CODE_TAKEN');
    expect((await storedEvent())?.code).toBe('ROCK-2027');
  });

  it('refuses to set seats directly; seats change only through add-seats and bookings', async () => {
    const response = await update(admin, { seatsAvailable: 500 });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      expect.objectContaining({ field: 'seatsAvailable' }),
    ]);
    expect((await storedEvent())?.seatsAvailable).toBe(100);
  });

  it.each([
    ['an empty body', {}, ''],
    ['a negative price', { ticketPrice: -10 }, 'ticketPrice'],
    ['an unknown category', { category: 'FESTIVAL' }, 'category'],
    ['a blank name', { name: ' ' }, 'name'],
  ])('rejects %s', async (_case, body, field) => {
    const response = await update(admin, body);

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field })]),
    );
  });

  it('rejects moving the event into the past', async () => {
    const response = await update(admin, { startsAt: '2026-06-01T00:00:00Z' });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      { field: 'startsAt', message: 'The event must start in the future.' },
    ]);
  });

  it.each([missingId, 'not-a-uuid'])('answers 404 for unknown event id %s', async (id) => {
    const response = await update(admin, { name: 'Anything' }, id);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  it('forbids non-admins (403) and anonymous callers (401)', async () => {
    expect((await update(user, { name: 'Hijacked' })).status).toBe(403);
    expect((await request(app).put(`/api/events/${eventId}`).send({ name: 'x' })).status).toBe(401);
    expect((await storedEvent())?.name).toBe('Rock Night');
  });
});

describe('DELETE /api/events/:id', () => {
  const remove = (authorization: string, id = eventId) =>
    request(app).delete(`/api/events/${id}`).set('Authorization', authorization);

  it('lets an admin delete an event without bookings', async () => {
    const response = await remove(admin);

    expect(response.status).toBe(204);
    expect(await storedEvent()).toBeNull();
  });

  it('refuses while the event has confirmed bookings, keeping event and bookings', async () => {
    await bookEvent('CONFIRMED');

    const response = await remove(admin);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_HAS_BOOKINGS');
    expect(await storedEvent()).not.toBeNull();
    expect(await prisma.booking.count()).toBe(1);
  });

  it('deletes an event whose bookings were all cancelled, together with those bookings', async () => {
    await bookEvent('CANCELLED');

    const response = await remove(admin);

    expect(response.status).toBe(204);
    expect(await storedEvent()).toBeNull();
    expect(await prisma.booking.count()).toBe(0);
  });

  it.each([missingId, 'not-a-uuid'])('answers 404 for unknown event id %s', async (id) => {
    const response = await remove(admin, id);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  it('forbids non-admins (403) and anonymous callers (401)', async () => {
    expect((await remove(user)).status).toBe(403);
    expect((await request(app).delete(`/api/events/${eventId}`)).status).toBe(401);
    expect(await storedEvent()).not.toBeNull();
  });
});

describe('POST /api/events/:id/add-seats', () => {
  const addSeats = (authorization: string, body: unknown, id = eventId) =>
    request(app)
      .post(`/api/events/${id}/add-seats`)
      .set('Authorization', authorization)
      .send(body as object);

  it('lets an admin add seats and returns the updated event', async () => {
    const response = await addSeats(admin, { seats: 50 });

    expect(response.status).toBe(200);
    expect(response.body.event.seatsAvailable).toBe(150);
    expect((await storedEvent())?.seatsAvailable).toBe(150);
  });

  it('reopens a sold-out event', async () => {
    await prisma.event.update({ where: { id: eventId }, data: { seatsAvailable: 0 } });

    const response = await addSeats(admin, { seats: 5 });

    expect(response.body.event.seatsAvailable).toBe(5);
  });

  it('refuses to raise an event above 1,000,000 seats, leaving it unchanged', async () => {
    await prisma.event.update({ where: { id: eventId }, data: { seatsAvailable: 999_990 } });

    const response = await addSeats(admin, { seats: 11 });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      { field: 'seats', message: 'An event can have at most 1,000,000 seats available.' },
    ]);
    expect((await storedEvent())?.seatsAvailable).toBe(999_990);
  });

  it.each([
    ['zero seats', { seats: 0 }],
    ['negative seats', { seats: -5 }],
    ['fractional seats', { seats: 2.5 }],
    ['seats as a string', { seats: '10' }],
    ['no seats field', {}],
  ])('rejects %s without changing the event', async (_case, body) => {
    const response = await addSeats(admin, body);

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([expect.objectContaining({ field: 'seats' })]);
    expect((await storedEvent())?.seatsAvailable).toBe(100);
  });

  it.each([missingId, 'not-a-uuid'])('answers 404 for unknown event id %s', async (id) => {
    const response = await addSeats(admin, { seats: 5 }, id);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  it('forbids non-admins (403) and anonymous callers (401)', async () => {
    expect((await addSeats(user, { seats: 5 })).status).toBe(403);
    expect(
      (await request(app).post(`/api/events/${eventId}/add-seats`).send({ seats: 5 })).status,
    ).toBe(401);
    expect((await storedEvent())?.seatsAvailable).toBe(100);
  });
});
