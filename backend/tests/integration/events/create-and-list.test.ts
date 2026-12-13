import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/app.js';
import { signedInAs } from '../../helpers/auth.js';
import { useTestDatabase } from '../../helpers/database.js';
import { createEvent } from '../../helpers/fixtures.js';

const prisma = useTestDatabase();
const now = new Date('2027-01-01T00:00:00Z');
const app = buildTestApp(prisma, { clock: () => now });

const validEvent = {
  code: 'ROCK-2027',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'CONCERT',
  startsAt: '2027-06-01T18:30:00.000Z',
  ticketPrice: 49.99,
  seatsAvailable: 100,
};

let admin: string;
let user: string;
beforeEach(async () => {
  admin = (await signedInAs(prisma, 'ADMIN', { clock: () => now })).authorization;
  user = (await signedInAs(prisma, 'USER', { clock: () => now })).authorization;
});

const createAs = (authorization: string | undefined, body: unknown) => {
  const req = request(app).post('/api/events');
  if (authorization) req.set('Authorization', authorization);
  return req.send(body as object);
};

describe('POST /api/events', () => {
  it('lets an admin create an event and returns it', async () => {
    const response = await createAs(admin, validEvent);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      event: {
        id: expect.any(String),
        ...validEvent,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    });
    expect(await prisma.event.count()).toBe(1);
  });

  it('normalises the code to trimmed upper case and accepts a lower-case category', async () => {
    const response = await createAs(admin, {
      ...validEvent,
      code: ' rock-2027 ',
      category: 'concert',
    });

    expect(response.status).toBe(201);
    expect(response.body.event).toMatchObject({ code: 'ROCK-2027', category: 'CONCERT' });
  });

  it('requires a signed-in user', async () => {
    const response = await createAs(undefined, validEvent);

    expect(response.status).toBe(401);
    expect(await prisma.event.count()).toBe(0);
  });

  it('forbids non-admin users', async () => {
    const response = await createAs(user, validEvent);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(await prisma.event.count()).toBe(0);
  });

  it('rejects a code that another event already uses, ignoring case', async () => {
    await createAs(admin, validEvent);

    const response = await createAs(admin, { ...validEvent, code: 'rock-2027', name: 'Other' });

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'EVENT_CODE_TAKEN',
      message: 'An event with code ROCK-2027 already exists.',
    });
    expect(await prisma.event.count()).toBe(1);
  });

  it.each([
    ['code is missing', { code: undefined }, 'code'],
    ['code has spaces inside', { code: 'ROCK 2027' }, 'code'],
    ['name is blank', { name: '  ' }, 'name'],
    ['venue is missing', { venue: undefined }, 'venue'],
    ['category is unknown', { category: 'FESTIVAL' }, 'category'],
    ['start is not a date-time', { startsAt: 'next friday' }, 'startsAt'],
    ['start has no time zone', { startsAt: '2027-06-01T18:30:00' }, 'startsAt'],
    ['price is negative', { ticketPrice: -1 }, 'ticketPrice'],
    ['price has more than 2 decimals', { ticketPrice: 9.999 }, 'ticketPrice'],
    ['price is a string', { ticketPrice: '49.99' }, 'ticketPrice'],
    ['seats are negative', { seatsAvailable: -1 }, 'seatsAvailable'],
    ['seats are fractional', { seatsAvailable: 10.5 }, 'seatsAvailable'],
    ['seats are missing', { seatsAvailable: undefined }, 'seatsAvailable'],
  ])('rejects the event when %s', async (_case, change, field) => {
    const response = await createAs(admin, { ...validEvent, ...change });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field })]),
    );
    expect(await prisma.event.count()).toBe(0);
  });

  it('says plainly which fields are missing or blank', async () => {
    const response = await createAs(admin, {
      ...validEvent,
      name: '  ',
      startsAt: undefined,
    });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([
        { field: 'name', message: 'This field is required' },
        { field: 'startsAt', message: 'This field is required' },
      ]),
    );
  });

  it.each([
    ['in the past', '2026-12-31T23:59:59.000Z'],
    ['right now', now.toISOString()],
  ])('rejects an event that starts %s', async (_case, startsAt) => {
    const response = await createAs(admin, { ...validEvent, startsAt });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      { field: 'startsAt', message: 'The event must start in the future.' },
    ]);
  });
});

describe('GET /api/events', () => {
  it('lists only events that have not started, soonest first', async () => {
    await createEvent(prisma, { code: 'LATER', startsAt: new Date('2027-03-01T00:00:00Z') });
    await createEvent(prisma, { code: 'SOONER', startsAt: new Date('2027-02-01T00:00:00Z') });
    await createEvent(prisma, { code: 'PAST', startsAt: new Date('2026-12-01T00:00:00Z') });
    await createEvent(prisma, { code: 'STARTING-NOW', startsAt: now });

    const response = await request(app).get('/api/events').set('Authorization', user);

    expect(response.status).toBe(200);
    expect(response.body.events.map((e: { code: string }) => e.code)).toEqual(['SOONER', 'LATER']);
  });

  it('returns an empty list when nothing is upcoming', async () => {
    const response = await request(app).get('/api/events').set('Authorization', user);

    expect(response.body).toEqual({ events: [] });
  });

  it('requires a signed-in user', async () => {
    expect((await request(app).get('/api/events')).status).toBe(401);
  });
});
