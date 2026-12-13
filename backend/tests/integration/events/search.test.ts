import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../../helpers/app.js';
import { signedInAs } from '../../helpers/auth.js';
import { useTestDatabase } from '../../helpers/database.js';
import { createEvent } from '../../helpers/fixtures.js';

const prisma = useTestDatabase();
const now = new Date('2027-01-01T00:00:00Z');
const app = buildTestApp(prisma, { clock: () => now });

let authorization: string;
beforeEach(async () => {
  authorization = (await signedInAs(prisma, 'USER', { clock: () => now })).authorization;
  await Promise.all([
    createEvent(prisma, {
      code: 'ROCK',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'CONCERT',
      startsAt: new Date('2027-02-10T19:00:00Z'),
      ticketPrice: '50',
    }),
    createEvent(prisma, {
      code: 'DERBY',
      name: 'City Derby',
      venue: 'National Stadium',
      category: 'SPORTS',
      startsAt: new Date('2027-02-20T15:00:00Z'),
      ticketPrice: '75',
    }),
    createEvent(prisma, {
      code: 'JAZZ',
      name: 'Jazz Evening',
      venue: 'Blue Note Club',
      category: 'CONCERT',
      startsAt: new Date('2027-03-05T20:00:00Z'),
      ticketPrice: '30',
    }),
    createEvent(prisma, {
      code: 'TECH',
      name: 'TechConf 2027',
      venue: 'City Convention Centre',
      category: 'CONFERENCE',
      startsAt: new Date('2027-04-01T09:00:00Z'),
      ticketPrice: '199.99',
    }),
    createEvent(prisma, {
      code: 'OLD-ROCK',
      name: 'Rock Classics',
      venue: 'City Arena',
      category: 'CONCERT',
      startsAt: new Date('2026-12-01T19:00:00Z'),
      ticketPrice: '40',
    }),
  ]);
});

async function search(query: Record<string, string>) {
  const response = await request(app)
    .get('/api/events/search')
    .query(query)
    .set('Authorization', authorization);
  return response;
}

async function codesFor(query: Record<string, string>) {
  const response = await search(query);
  expect(response.status).toBe(200);
  return response.body.events.map((event: { code: string }) => event.code);
}

describe('GET /api/events/search', () => {
  it('without filters returns every upcoming event, soonest first', async () => {
    expect(await codesFor({})).toEqual(['ROCK', 'DERBY', 'JAZZ', 'TECH']);
  });

  it('matches part of the name, ignoring case, and never returns past events', async () => {
    expect(await codesFor({ name: 'ROCK' })).toEqual(['ROCK']);
    expect(await codesFor({ name: 'conf' })).toEqual(['TECH']);
  });

  it('searches names only, not venues, with name', async () => {
    expect(await codesFor({ name: 'arena' })).toEqual([]);
  });

  it('matches part of the venue, ignoring case', async () => {
    expect(await codesFor({ venue: 'city' })).toEqual(['ROCK', 'TECH']);
  });

  it('filters by category, ignoring case', async () => {
    expect(await codesFor({ category: 'concert' })).toEqual(['ROCK', 'JAZZ']);
  });

  it('filters by a date range', async () => {
    expect(await codesFor({ from: '2027-02-15T00:00:00Z', to: '2027-03-31T23:59:59Z' })).toEqual([
      'DERBY',
      'JAZZ',
    ]);
  });

  it('includes events exactly on the range boundaries', async () => {
    expect(await codesFor({ from: '2027-02-10T19:00:00Z', to: '2027-02-20T15:00:00Z' })).toEqual([
      'ROCK',
      'DERBY',
    ]);
  });

  it('keeps excluding past events when the range starts in the past', async () => {
    expect(await codesFor({ from: '2026-01-01T00:00:00Z', to: '2027-02-15T00:00:00Z' })).toEqual([
      'ROCK',
    ]);
  });

  it('filters by an inclusive price range, or by either bound alone', async () => {
    expect(await codesFor({ minPrice: '50', maxPrice: '75' })).toEqual(['ROCK', 'DERBY']);
    expect(await codesFor({ minPrice: '100' })).toEqual(['TECH']);
    expect(await codesFor({ maxPrice: '30' })).toEqual(['JAZZ']);
  });

  it('combines all filters with AND', async () => {
    expect(
      await codesFor({
        name: 'night',
        venue: 'city',
        category: 'CONCERT',
        from: '2027-02-01T00:00:00Z',
        to: '2027-02-28T00:00:00Z',
        minPrice: '40',
        maxPrice: '60',
      }),
    ).toEqual(['ROCK']);
    expect(await codesFor({ venue: 'city', category: 'SPORTS' })).toEqual([]);
  });

  it('ignores empty parameters, as sent by a blank search form', async () => {
    expect(await codesFor({ name: '', venue: '', category: '', minPrice: '' })).toHaveLength(4);
  });

  it.each([
    ['an unknown category', { category: 'festival' }, 'category'],
    ['a non-numeric price', { minPrice: 'cheap' }, 'minPrice'],
    ['a negative price', { maxPrice: '-5' }, 'maxPrice'],
    ['a minimum price above the maximum', { minPrice: '80', maxPrice: '20' }, 'minPrice'],
    ['an unparsable date', { from: 'tomorrow' }, 'from'],
    [
      'a range that ends before it starts',
      { from: '2027-03-01T00:00:00Z', to: '2027-02-01T00:00:00Z' },
      'from',
    ],
  ])('rejects %s', async (_case, query, field) => {
    const response = await search(query);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field })]),
    );
  });

  it('treats % and _ in the search text literally instead of as wildcards', async () => {
    await createEvent(prisma, {
      code: 'PCT',
      name: '100% Live',
      startsAt: new Date('2027-05-01T00:00:00Z'),
    });

    expect(await codesFor({ name: '%' })).toEqual(['PCT']);
    expect(await codesFor({ name: 'R_ck' })).toEqual([]);
    expect(await codesFor({ venue: '%' })).toEqual([]);
  });

  it('rejects an unknown filter instead of silently returning every event', async () => {
    const response = await search({ q: 'rock' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('requires a signed-in user', async () => {
    expect((await request(app).get('/api/events/search')).status).toBe(401);
  });
});
