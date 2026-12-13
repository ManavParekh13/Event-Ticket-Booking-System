import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ada, makeBooking, makeEvent } from './fixtures';
import { apiError, mockApi } from './mock-api';
import { renderApp } from './render-app';

const confirmed = makeBooking();
const started = makeBooking({
  id: 'booking-2',
  cancellable: false,
  event: makeEvent({
    id: 'event-2',
    name: 'City Derby',
    startsAt: new Date(Date.now() - 3_600_000).toISOString(),
  }),
});
const cancelled = makeBooking({
  id: 'booking-3',
  status: 'CANCELLED',
  cancelledAt: '2026-12-11T09:00:00.000Z',
  cancellable: false,
  event: makeEvent({ id: 'event-3', name: 'Jazz Evening' }),
});

const row = (name: string) => screen.getByRole('article', { name });

describe('my bookings', () => {
  it('is reachable from the navigation and lists each booking with tickets, total and status', async () => {
    mockApi({
      'GET /api/events': { status: 200, body: { events: [] } },
      'GET /api/bookings/me': { status: 200, body: { bookings: [confirmed, cancelled] } },
    });
    const { user } = renderApp('/', { user: ada });

    await user.click(await screen.findByRole('link', { name: 'My bookings' }));

    const rock = await screen.findByRole('article', { name: 'Rock Night' });
    expect(rock).toHaveTextContent('2 tickets');
    expect(rock).toHaveTextContent('99.98');
    expect(rock).toHaveTextContent('Confirmed');
    expect(row('Jazz Evening')).toHaveTextContent('Cancelled');
  });

  it('offers Cancel only where the server says the booking can still be cancelled', async () => {
    mockApi({
      'GET /api/bookings/me': { status: 200, body: { bookings: [confirmed, started, cancelled] } },
    });
    renderApp('/bookings', { user: ada });

    await screen.findByRole('article', { name: 'Rock Night' });
    expect(
      within(row('Rock Night')).getByRole('button', { name: 'Cancel booking for Rock Night' }),
    ).toBeEnabled();
    expect(within(row('City Derby')).queryByRole('button')).not.toBeInTheDocument();
    expect(row('City Derby')).toHaveTextContent('Event has started');
    expect(within(row('Jazz Evening')).queryByRole('button')).not.toBeInTheDocument();
  });

  it('cancels after confirmation and shows the booking as cancelled', async () => {
    const { requests } = mockApi({
      'GET /api/bookings/me': { status: 200, body: { bookings: [confirmed] } },
      'POST /api/bookings/booking-1/cancel': {
        status: 200,
        body: {
          booking: {
            ...confirmed,
            status: 'CANCELLED',
            cancellable: false,
            cancelledAt: new Date().toISOString(),
          },
        },
      },
    });
    const { user } = renderApp('/bookings', { user: ada });

    await user.click(await screen.findByRole('button', { name: 'Cancel booking for Rock Night' }));
    const dialog = screen.getByRole('dialog', { name: 'Cancel this booking?' });
    expect(dialog).toHaveTextContent('2 tickets for Rock Night');
    await user.click(within(dialog).getByRole('button', { name: 'Yes, cancel booking' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Booking cancelled. 2 tickets were released.',
    );
    expect(row('Rock Night')).toHaveTextContent('Cancelled');
    expect(within(row('Rock Night')).queryByRole('button')).not.toBeInTheDocument();
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(1);
  });

  it('keeps the booking when the user changes their mind', async () => {
    const { requests } = mockApi({
      'GET /api/bookings/me': { status: 200, body: { bookings: [confirmed] } },
    });
    const { user } = renderApp('/bookings', { user: ada });

    await user.click(await screen.findByRole('button', { name: 'Cancel booking for Rock Night' }));
    await user.click(screen.getByRole('button', { name: 'Keep booking' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(requests.some((r) => r.method === 'POST')).toBe(false);
  });

  it("shows the server's reason when cancelling is refused and reloads the list", async () => {
    let loads = 0;
    mockApi({
      'GET /api/bookings/me': () => {
        loads++;
        return { status: 200, body: { bookings: [confirmed] } };
      },
      'POST /api/bookings/booking-1/cancel': apiError(
        409,
        'EVENT_STARTED',
        'The event has started, so this booking can no longer be cancelled.',
      ),
    });
    const { user } = renderApp('/bookings', { user: ada });

    await user.click(await screen.findByRole('button', { name: 'Cancel booking for Rock Night' }));
    await user.click(screen.getByRole('button', { name: 'Yes, cancel booking' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The event has started');
    expect(loads).toBe(2);
  });

  it('points to the events when there are no bookings yet', async () => {
    mockApi({ 'GET /api/bookings/me': { status: 200, body: { bookings: [] } } });
    renderApp('/bookings', { user: ada });

    expect(await screen.findByText('You have no bookings yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse events' })).toHaveAttribute('href', '/');
  });
});
