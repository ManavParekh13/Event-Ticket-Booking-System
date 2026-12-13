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

let authorization: string;
let userId: string;
let eventId: string;
beforeEach(async () => {
  const signedIn = await signedInAs(prisma, 'USER', { clock });
  authorization = signedIn.authorization;
  userId = signedIn.user.id;
  eventId = (
    await createEvent(prisma, {
      startsAt: new Date('2027-06-01T18:30:00Z'),
      ticketPrice: '49.99',
      seatsAvailable: 10,
    })
  ).id;
});

const book = (body: unknown, id = eventId, auth: string | null = authorization) => {
  const req = request(app).post(`/api/events/${id}/book`);
  if (auth) req.set('Authorization', auth);
  return req.send(body as object);
};
const seatsLeft = async (id = eventId) =>
  (await prisma.event.findUniqueOrThrow({ where: { id } })).seatsAvailable;

describe('POST /api/events/:id/book', () => {
  it('books tickets and returns the confirmed booking with its event', async () => {
    const response = await book({ tickets: 2 });

    expect(response.status).toBe(201);
    expect(response.body.booking).toEqual({
      id: expect.any(String),
      userId,
      eventId,
      tickets: 2,
      unitPrice: 49.99,
      totalPrice: 99.98,
      status: 'CONFIRMED',
      bookedAt: now.toISOString(),
      cancelledAt: null,
      cancellable: true,
      event: expect.objectContaining({ id: eventId, code: 'ROCK-2027', name: 'Rock Night' }),
    });
  });

  it('stores the booking with user, event, tickets, price, total, time and status', async () => {
    const { body } = await book({ tickets: 3 });

    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: body.booking.id } });
    expect(stored).toMatchObject({ userId, eventId, tickets: 3, status: 'CONFIRMED' });
    expect(stored.unitPrice.toString()).toBe('49.99');
    expect(stored.totalPrice.toString()).toBe('149.97');
    expect(stored.bookedAt).toEqual(now);
    expect(stored.cancelledAt).toBeNull();
  });

  it.each([
    [1, 9],
    [4, 6],
    [10, 0],
  ])('booking %i ticket(s) leaves %i seats', async (tickets, remaining) => {
    expect((await book({ tickets })).status).toBe(201);
    expect(await seatsLeft()).toBe(remaining);
  });

  it('charges the price at booking time, unaffected by later price changes', async () => {
    const { body } = await book({ tickets: 2 });
    await prisma.event.update({ where: { id: eventId }, data: { ticketPrice: '80.00' } });

    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: body.booking.id } });
    expect(stored.unitPrice.toString()).toBe('49.99');
    expect(stored.totalPrice.toString()).toBe('99.98');
  });

  it('computes totals exactly, without floating-point drift', async () => {
    await prisma.event.update({ where: { id: eventId }, data: { ticketPrice: '0.10' } });

    const { body } = await book({ tickets: 3 });

    expect(body.booking.totalPrice).toBe(0.3);
  });

  it('handles the largest allowed booking total', async () => {
    await prisma.event.update({
      where: { id: eventId },
      data: { ticketPrice: '1000000.00', seatsAvailable: 1_000_000 },
    });

    const response = await book({ tickets: 1_000_000 });

    expect(response.status).toBe(201);
    expect(response.body.booking.totalPrice).toBe(1_000_000_000_000);
  });

  it.each([
    ['zero tickets', { tickets: 0 }],
    ['negative tickets', { tickets: -1 }],
    ['fractional tickets', { tickets: 1.5 }],
    ['tickets as a string', { tickets: '2' }],
    ['no tickets field', {}],
    ['tickets as null', { tickets: null }],
  ])('rejects %s and leaves the seats unchanged', async (_case, body) => {
    const response = await book(body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual([expect.objectContaining({ field: 'tickets' })]);
    expect(await seatsLeft()).toBe(10);
    expect(await prisma.booking.count()).toBe(0);
  });

  it('rejects more tickets than seats available, saying how many are left', async () => {
    const response = await book({ tickets: 11 });

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'NOT_ENOUGH_SEATS',
      message: 'Only 10 seats are available.',
    });
    expect(await seatsLeft()).toBe(10);
    expect(await prisma.booking.count()).toBe(0);
  });

  it('rejects booking a sold-out event', async () => {
    await prisma.event.update({ where: { id: eventId }, data: { seatsAvailable: 0 } });

    const response = await book({ tickets: 1 });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('SOLD_OUT');
    expect(await seatsLeft()).toBe(0);
  });

  it.each([
    ['has already started', '2026-12-31T20:00:00Z'],
    ['starts exactly now', now.toISOString()],
  ])('rejects booking an event that %s', async (_case, startsAt) => {
    await prisma.event.update({ where: { id: eventId }, data: { startsAt: new Date(startsAt) } });

    const response = await book({ tickets: 1 });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_STARTED');
    expect(await seatsLeft()).toBe(10);
    expect(await prisma.booking.count()).toBe(0);
  });

  it.each([missingId, 'not-a-uuid'])('answers 404 for unknown event %s', async (id) => {
    const response = await book({ tickets: 1 }, id);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  it('requires a signed-in user', async () => {
    const response = await book({ tickets: 1 }, eventId, null);

    expect(response.status).toBe(401);
    expect(await seatsLeft()).toBe(10);
  });

  it('lets admins book like any other user', async () => {
    const admin = await signedInAs(prisma, 'ADMIN', { clock });

    expect((await book({ tickets: 1 }, eventId, admin.authorization)).status).toBe(201);
  });

  it('rolls the seat decrement back when the booking cannot be stored', async () => {
    // A still-valid token whose account was deleted: the booking insert fails its foreign key
    // after the seats were already reserved in the same transaction.
    await prisma.user.delete({ where: { id: userId } });

    const response = await book({ tickets: 2 });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('AUTH_REQUIRED');
    expect(await seatsLeft()).toBe(10);
    expect(await prisma.booking.count()).toBe(0);
  });
});

describe('competing booking attempts', () => {
  it('sell exactly the available seats when more people try to book than there are seats', async () => {
    await prisma.event.update({ where: { id: eventId }, data: { seatsAvailable: 5 } });

    const responses = await Promise.all(Array.from({ length: 12 }, () => book({ tickets: 1 })));

    const statuses = responses.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(5);
    expect(statuses.filter((s) => s === 409)).toHaveLength(7);
    expect(await seatsLeft()).toBe(0);
    expect(await prisma.booking.count()).toBe(5);
  });

  it('never let seats left plus tickets sold differ from the capacity', async () => {
    const responses = await Promise.all(Array.from({ length: 6 }, () => book({ tickets: 3 })));

    const sold = await prisma.booking.aggregate({ _sum: { tickets: true } });
    expect(responses.filter((r) => r.status === 201)).toHaveLength(3);
    expect(await seatsLeft()).toBe(1);
    expect((sold._sum.tickets ?? 0) + (await seatsLeft())).toBe(10);
  });
});
