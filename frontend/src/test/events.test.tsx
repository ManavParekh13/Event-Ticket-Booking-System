import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ada, makeBooking, makeEvent } from './fixtures';
import { apiError, mockApi } from './mock-api';
import { renderApp } from './render-app';

const rock = makeEvent();
const soldOut = makeEvent({ id: 'event-2', code: 'JAZZ', name: 'Jazz Evening', seatsAvailable: 0 });
const started = makeEvent({
  id: 'event-3',
  code: 'DERBY',
  name: 'City Derby',
  startsAt: new Date(Date.now() - 60_000).toISOString(),
});

const card = (name: string) => screen.getByRole('article', { name });

describe('upcoming events', () => {
  it('shows each event with its venue, price and seats left', async () => {
    mockApi({ 'GET /api/events': { status: 200, body: { events: [rock] } } });
    renderApp('/', { user: ada });

    const rockCard = await screen.findByRole('article', { name: 'Rock Night' });
    expect(rockCard).toHaveTextContent('City Arena');
    expect(rockCard).toHaveTextContent('49.99');
    expect(rockCard).toHaveTextContent('120 seats left');
    expect(
      within(rockCard).getByRole('button', { name: 'Book tickets for Rock Night' }),
    ).toBeEnabled();
  });

  it('disables booking for sold-out events and events that have started, saying why', async () => {
    mockApi({ 'GET /api/events': { status: 200, body: { events: [soldOut, started] } } });
    renderApp('/', { user: ada });

    await screen.findByRole('article', { name: 'Jazz Evening' });
    expect(card('Jazz Evening')).toHaveTextContent('Sold out');
    expect(
      within(card('Jazz Evening')).getByRole('button', { name: /Book tickets/ }),
    ).toBeDisabled();
    expect(card('City Derby')).toHaveTextContent('Already started');
    expect(within(card('City Derby')).getByRole('button', { name: /Book tickets/ })).toBeDisabled();
  });

  it('says so when there are no upcoming events', async () => {
    mockApi({ 'GET /api/events': { status: 200, body: { events: [] } } });
    renderApp('/', { user: ada });

    expect(await screen.findByText('No upcoming events yet')).toBeInTheDocument();
  });

  it('shows a loading error with a way to try again', async () => {
    let attempts = 0;
    mockApi({
      'GET /api/events': () =>
        ++attempts === 1
          ? apiError(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.')
          : { status: 200, body: { events: [rock] } },
    });
    const { user } = renderApp('/', { user: ada });

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('article', { name: 'Rock Night' })).toBeInTheDocument();
  });
});

describe('searching', () => {
  it('sends every filled-in filter to the search endpoint and shows the results', async () => {
    const { requests } = mockApi({
      'GET /api/events': { status: 200, body: { events: [rock, soldOut] } },
      'GET /api/events/search': { status: 200, body: { events: [rock] } },
    });
    const { user } = renderApp('/', { user: ada });
    await screen.findByRole('article', { name: 'Jazz Evening' });

    await user.type(screen.getByLabelText('Event name'), 'rock');
    await user.type(screen.getByLabelText('Venue'), 'arena');
    await user.selectOptions(screen.getByLabelText('Category'), 'CONCERT');
    await user.type(screen.getByLabelText('Min price'), '10');
    await user.type(screen.getByLabelText('Max price'), '60');
    await user.type(screen.getByLabelText('From'), '2027-02-01');
    await user.type(screen.getByLabelText('To'), '2027-02-28');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() =>
      expect(screen.queryByRole('article', { name: 'Jazz Evening' })).not.toBeInTheDocument(),
    );
    const query = requests.find((r) => r.path === '/api/events/search')!.query;
    expect(Object.fromEntries(query)).toMatchObject({
      name: 'rock',
      venue: 'arena',
      category: 'CONCERT',
      minPrice: '10',
      maxPrice: '60',
    });
    // Dates are sent as the start and end of the chosen local days.
    const from = new Date(query.get('from')!);
    const to = new Date(query.get('to')!);
    expect([from.getFullYear(), from.getMonth(), from.getDate(), from.getHours()]).toEqual([
      2027, 1, 1, 0,
    ]);
    expect([to.getDate(), to.getHours(), to.getMinutes()]).toEqual([28, 23, 59]);
  });

  it('offers to clear the filters when nothing matches', async () => {
    const { requests } = mockApi({
      'GET /api/events': { status: 200, body: { events: [rock] } },
      'GET /api/events/search': { status: 200, body: { events: [] } },
    });
    const { user } = renderApp('/', { user: ada });
    await screen.findByRole('article', { name: 'Rock Night' });

    await user.type(screen.getByLabelText('Event name'), 'opera');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('No events match your search')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(await screen.findByRole('article', { name: 'Rock Night' })).toBeInTheDocument();
    expect(screen.getByLabelText('Event name')).toHaveValue('');
    expect(requests.filter((r) => r.path === '/api/events')).toHaveLength(2);
  });

  it("shows the server's explanation for invalid filters", async () => {
    mockApi({
      'GET /api/events': { status: 200, body: { events: [rock] } },
      'GET /api/events/search': apiError(400, 'VALIDATION_ERROR', 'The request is invalid.', [
        { field: 'minPrice', message: 'Minimum price cannot be above the maximum price' },
      ]),
    });
    const { user } = renderApp('/', { user: ada });
    await screen.findByRole('article', { name: 'Rock Night' });

    await user.type(screen.getByLabelText('Min price'), '80');
    await user.type(screen.getByLabelText('Max price'), '20');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Minimum price cannot be above the maximum price',
    );
  });
});

describe('event details and booking', () => {
  it('opens the details with everything needed to decide', async () => {
    mockApi({ 'GET /api/events': { status: 200, body: { events: [rock] } } });
    const { user } = renderApp('/', { user: ada });

    await user.click(await screen.findByRole('button', { name: 'Book tickets for Rock Night' }));

    const dialog = screen.getByRole('dialog', { name: 'Rock Night' });
    expect(dialog).toHaveTextContent('ROCK-2027');
    expect(dialog).toHaveTextContent('City Arena');
    expect(dialog).toHaveTextContent('Concert');
    expect(dialog).toHaveTextContent('120 seats left');
  });

  it('keeps the ticket count between 1 and the seats left and shows the total', async () => {
    mockApi({
      'GET /api/events': { status: 200, body: { events: [makeEvent({ seatsAvailable: 3 })] } },
    });
    const { user } = renderApp('/', { user: ada });
    await user.click(await screen.findByRole('button', { name: 'Book tickets for Rock Night' }));
    const dialog = screen.getByRole('dialog');
    const fewer = within(dialog).getByRole('button', { name: 'Fewer tickets' });
    const more = within(dialog).getByRole('button', { name: 'More tickets' });

    expect(within(dialog).getByLabelText('Tickets')).toHaveValue(1);
    expect(fewer).toBeDisabled();
    await user.click(more);
    await user.click(more);

    expect(within(dialog).getByLabelText('Tickets')).toHaveValue(3);
    expect(more).toBeDisabled();
    expect(dialog).toHaveTextContent(/Total.*149\.97/);
  });

  it('books the chosen tickets, confirms with the total charged and refreshes the seats', async () => {
    const { requests } = mockApi({
      'GET /api/events': { status: 200, body: { events: [rock] } },
      'POST /api/events/event-1/book': {
        status: 201,
        body: { booking: makeBooking({ tickets: 2, totalPrice: 99.98 }) },
      },
    });
    const { user } = renderApp('/', { user: ada });
    await user.click(await screen.findByRole('button', { name: 'Book tickets for Rock Night' }));
    const dialog = screen.getByRole('dialog');

    await user.click(within(dialog).getByRole('button', { name: 'More tickets' }));
    await user.click(within(dialog).getByRole('button', { name: 'Book 2 tickets' }));

    expect(await within(dialog).findByRole('status')).toHaveTextContent(
      /Booked 2 tickets for Rock Night.*99\.98/,
    );
    expect(within(dialog).getByRole('link', { name: 'View my bookings' })).toHaveAttribute(
      'href',
      '/bookings',
    );
    expect(requests.find((r) => r.method === 'POST')?.body).toEqual({ tickets: 2 });
    expect(requests.filter((r) => r.path === '/api/events')).toHaveLength(2);
  });

  it("shows the server's reason when the booking is refused", async () => {
    mockApi({
      'GET /api/events': { status: 200, body: { events: [rock] } },
      'POST /api/events/event-1/book': apiError(
        409,
        'NOT_ENOUGH_SEATS',
        'Only 1 seat is available.',
      ),
    });
    const { user } = renderApp('/', { user: ada });
    await user.click(await screen.findByRole('button', { name: 'Book tickets for Rock Night' }));

    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Book 1 ticket' }),
    );

    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent(
      'Only 1 seat is available.',
    );
  });

  it('closes with the Escape key', async () => {
    mockApi({ 'GET /api/events': { status: 200, body: { events: [rock] } } });
    const { user } = renderApp('/', { user: ada });
    await user.click(await screen.findByRole('button', { name: 'Book tickets for Rock Night' }));

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
