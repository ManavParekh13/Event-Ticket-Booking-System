import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { ensureAdmin } from '../../src/modules/auth/ensure-admin.js';
import { buildTestApp, testAuthConfig } from '../helpers/app.js';
import { useTestDatabase } from '../helpers/database.js';
import { createEvent } from '../helpers/fixtures.js';

// End-to-end journeys through the HTTP API only, in the order a real client calls it.
const prisma = useTestDatabase();
const now = new Date('2027-01-01T00:00:00Z');
const app = buildTestApp(prisma, { clock: () => now });

const bearer = (token: string) => `Bearer ${token}`;

describe('user journey', () => {
  it('registers, logs in, finds an event, books, sees the booking, cancels and gets seats back', async () => {
    const event = await createEvent(prisma, {
      code: 'JAZZ-27',
      name: 'Jazz Evening',
      venue: 'Blue Hall',
      category: 'CONCERT',
      startsAt: new Date('2027-03-01T19:00:00Z'),
      ticketPrice: 250,
      seatsAvailable: 10,
    });
    await createEvent(prisma, { code: 'OTHER-1', name: 'Chess Open', category: 'SPORTS' });
    // Same category as the target, so only the name filter can exclude it.
    await createEvent(prisma, { code: 'OTHER-2', name: 'Rock Night', category: 'CONCERT' });

    const credentials = { email: 'ada@example.com', password: 'correct horse battery' };
    const registered = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Ada', ...credentials });
    expect(registered.status).toBe(201);

    const login = await request(app).post('/api/auth/login').send(credentials);
    expect(login.status).toBe(200);
    const auth = bearer(login.body.token);

    const listed = await request(app).get('/api/events').set('Authorization', auth);
    expect(listed.status).toBe(200);
    expect(listed.body.events).toHaveLength(3);

    const found = await request(app)
      .get('/api/events/search')
      .query({ name: 'jazz', category: 'CONCERT' })
      .set('Authorization', auth);
    expect(found.body.events.map((e: { id: string }) => e.id)).toEqual([event.id]);

    const booked = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set('Authorization', auth)
      .send({ tickets: 3 });
    expect(booked.status).toBe(201);
    expect(booked.body.booking).toMatchObject({ tickets: 3, totalPrice: 750, status: 'CONFIRMED' });

    const afterBooking = await request(app).get('/api/events').set('Authorization', auth);
    expect(afterBooking.body.events.find((e: { id: string }) => e.id === event.id)).toMatchObject({
      seatsAvailable: 7,
    });

    const mine = await request(app).get('/api/bookings/me').set('Authorization', auth);
    expect(mine.body.bookings).toEqual([
      expect.objectContaining({ id: booked.body.booking.id, cancellable: true }),
    ]);

    const cancelled = await request(app)
      .post(`/api/bookings/${booked.body.booking.id}/cancel`)
      .set('Authorization', auth);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.booking).toMatchObject({ status: 'CANCELLED', cancellable: false });

    const restored = await request(app).get('/api/events').set('Authorization', auth);
    expect(restored.body.events.find((e: { id: string }) => e.id === event.id)).toMatchObject({
      seatsAvailable: 10,
    });
  });

  it('is stopped at each failure point with a clear error code', async () => {
    const soldOut = await createEvent(prisma, { code: 'FULL-1', seatsAvailable: 0 });

    expect((await request(app).get('/api/events')).body.error.code).toBe('AUTH_REQUIRED');

    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'whatever123' });
    expect(badLogin.body.error.code).toBe('INVALID_CREDENTIALS');

    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Bo', email: 'bo@example.com', password: 'password123' });
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'bo@example.com', password: 'password123' });
    const auth = bearer(login.body.token);

    const book = await request(app)
      .post(`/api/events/${soldOut.id}/book`)
      .set('Authorization', auth)
      .send({ tickets: 1 });
    expect(book.status).toBe(409);
    expect(book.body.error.code).toBe('SOLD_OUT');

    const create = await request(app)
      .post('/api/events')
      .set('Authorization', auth)
      .send({ code: 'NOPE-1' });
    expect(create.status).toBe(403);
  });
});

describe('admin journey', () => {
  it('logs in, creates, updates, adds seats, lists and deletes an event', async () => {
    const admin = { name: 'Admin', email: 'admin@example.com', password: 'admin-password-1' };
    await ensureAdmin(prisma, admin, testAuthConfig.bcryptRounds);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: admin.email, password: admin.password });
    expect(login.body.user.role).toBe('ADMIN');
    const auth = bearer(login.body.token);

    const created = await request(app).post('/api/events').set('Authorization', auth).send({
      code: 'rock-27',
      name: 'Rock Night',
      venue: 'Arena',
      category: 'concert',
      startsAt: '2027-05-01T18:00:00Z',
      ticketPrice: 99.5,
      seatsAvailable: 50,
    });
    expect(created.status).toBe(201);
    const id = created.body.event.id;

    const updated = await request(app)
      .put(`/api/events/${id}`)
      .set('Authorization', auth)
      .send({ venue: 'Stadium', ticketPrice: 120 });
    expect(updated.body.event).toMatchObject({ venue: 'Stadium', ticketPrice: 120 });

    const grown = await request(app)
      .post(`/api/events/${id}/add-seats`)
      .set('Authorization', auth)
      .send({ seats: 25 });
    expect(grown.body.event.seatsAvailable).toBe(75);

    const listed = await request(app).get('/api/events').set('Authorization', auth);
    expect(listed.body.events).toEqual([
      expect.objectContaining({ id, code: 'ROCK-27', venue: 'Stadium', seatsAvailable: 75 }),
    ]);

    const deleted = await request(app).delete(`/api/events/${id}`).set('Authorization', auth);
    expect(deleted.status).toBe(204);
    expect((await request(app).get('/api/events').set('Authorization', auth)).body.events).toEqual(
      [],
    );
  });
});
