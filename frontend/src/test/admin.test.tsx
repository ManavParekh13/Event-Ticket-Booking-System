import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ada, adminUser, makeEvent } from './fixtures';
import { apiError, mockApi } from './mock-api';
import { renderApp } from './render-app';

const rock = makeEvent();
const listing = { 'GET /api/events': { status: 200, body: { events: [rock] } } };

describe('admin access', () => {
  it('hides event management from regular users and sends them back to the events', async () => {
    mockApi({ 'GET /api/events': { status: 200, body: { events: [] } } });
    renderApp('/admin', { user: ada });

    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Manage events' })).not.toBeInTheDocument();
  });

  it('shows admins a link to event management with the upcoming events listed', async () => {
    mockApi(listing);
    const { user } = renderApp('/', { user: adminUser });

    await user.click(await screen.findByRole('link', { name: 'Manage events' }));

    expect(await screen.findByRole('heading', { name: 'Manage events' })).toBeInTheDocument();
    expect(await screen.findByRole('row', { name: /Rock Night/ })).toHaveTextContent('120');
  });
});

describe('creating events', () => {
  it('sends the new event with the start time as an instant and confirms', async () => {
    const created = makeEvent({ id: 'event-9', code: 'JAZZ-2027', name: 'Jazz Evening' });
    const { requests } = mockApi({
      ...listing,
      'POST /api/events': { status: 201, body: { event: created } },
    });
    const { user } = renderApp('/admin', { user: adminUser });
    await user.click(await screen.findByRole('button', { name: 'New event' }));
    const form = screen.getByRole('dialog', { name: 'New event' });

    await user.type(within(form).getByLabelText('Code'), 'JAZZ-2027');
    await user.type(within(form).getByLabelText('Name'), 'Jazz Evening');
    await user.type(within(form).getByLabelText('Venue'), 'Blue Note');
    await user.selectOptions(within(form).getByLabelText('Category'), 'CONCERT');
    await user.type(within(form).getByLabelText('Starts at'), '2027-03-01T19:30');
    await user.type(within(form).getByLabelText('Ticket price'), '35.5');
    await user.type(within(form).getByLabelText('Seats'), '200');
    await user.click(within(form).getByRole('button', { name: 'Create event' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Jazz Evening created.');
    expect(requests.find((r) => r.method === 'POST')?.body).toEqual({
      code: 'JAZZ-2027',
      name: 'Jazz Evening',
      venue: 'Blue Note',
      category: 'CONCERT',
      startsAt: new Date('2027-03-01T19:30').toISOString(),
      ticketPrice: 35.5,
      seatsAvailable: 200,
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it("keeps the form open with the server's messages when the event is refused", async () => {
    mockApi({
      ...listing,
      'POST /api/events': apiError(400, 'VALIDATION_ERROR', 'The request is invalid.', [
        { field: 'startsAt', message: 'The event must start in the future.' },
      ]),
    });
    const { user } = renderApp('/admin', { user: adminUser });
    await user.click(await screen.findByRole('button', { name: 'New event' }));
    const form = screen.getByRole('dialog', { name: 'New event' });

    await user.click(within(form).getByRole('button', { name: 'Create event' }));

    expect(await within(form).findByLabelText('Starts at')).toHaveAccessibleDescription(
      'The event must start in the future.',
    );
  });

  it('explains a duplicate event code', async () => {
    mockApi({
      ...listing,
      'POST /api/events': apiError(
        409,
        'EVENT_CODE_TAKEN',
        'An event with code ROCK-2027 already exists.',
      ),
    });
    const { user } = renderApp('/admin', { user: adminUser });
    await user.click(await screen.findByRole('button', { name: 'New event' }));

    await user.click(screen.getByRole('button', { name: 'Create event' }));

    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent(
      'An event with code ROCK-2027 already exists.',
    );
  });
});

describe('managing an existing event', () => {
  it('edits details without offering to change seats directly', async () => {
    const { requests } = mockApi({
      ...listing,
      'PUT /api/events/event-1': {
        status: 200,
        body: { event: { ...rock, name: 'Rock Night II' } },
      },
    });
    const { user } = renderApp('/admin', { user: adminUser });
    await user.click(await screen.findByRole('button', { name: 'Edit Rock Night' }));
    const form = screen.getByRole('dialog', { name: 'Edit Rock Night' });

    expect(within(form).queryByLabelText('Seats')).not.toBeInTheDocument();
    await user.clear(within(form).getByLabelText('Name'));
    await user.type(within(form).getByLabelText('Name'), 'Rock Night II');
    await user.click(within(form).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Rock Night II saved.');
    const body = requests.find((r) => r.method === 'PUT')?.body as Record<string, unknown>;
    expect(body).toMatchObject({ name: 'Rock Night II', code: 'ROCK-2027', ticketPrice: 49.99 });
    expect(body).not.toHaveProperty('seatsAvailable');
  });

  it('adds seats and shows the new total', async () => {
    let seats = 120;
    const { requests } = mockApi({
      'GET /api/events': () => ({
        status: 200,
        body: { events: [{ ...rock, seatsAvailable: seats }] },
      }),
      'POST /api/events/event-1/add-seats': () => {
        seats += 50;
        return { status: 200, body: { event: { ...rock, seatsAvailable: seats } } };
      },
    });
    const { user } = renderApp('/admin', { user: adminUser });
    await user.click(await screen.findByRole('button', { name: 'Add seats to Rock Night' }));
    const form = screen.getByRole('dialog', { name: 'Add seats to Rock Night' });

    await user.type(within(form).getByLabelText('Seats to add'), '50');
    await user.click(within(form).getByRole('button', { name: 'Add seats' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Added 50 seats to Rock Night. 170 now available.',
    );
    expect(requests.find((r) => r.method === 'POST')?.body).toEqual({ seats: 50 });
    expect(await screen.findByRole('row', { name: /Rock Night/ })).toHaveTextContent('170');
  });

  it('deletes after confirmation', async () => {
    const { requests } = mockApi({ ...listing, 'DELETE /api/events/event-1': { status: 204 } });
    const { user } = renderApp('/admin', { user: adminUser });
    await user.click(await screen.findByRole('button', { name: 'Delete Rock Night' }));

    await user.click(
      within(screen.getByRole('dialog', { name: 'Delete Rock Night?' })).getByRole('button', {
        name: 'Delete event',
      }),
    );

    expect(await screen.findByRole('status')).toHaveTextContent('Rock Night deleted.');
    expect(requests.some((r) => r.method === 'DELETE')).toBe(true);
  });

  it('explains why an event with bookings cannot be deleted', async () => {
    mockApi({
      ...listing,
      'DELETE /api/events/event-1': apiError(
        409,
        'EVENT_HAS_BOOKINGS',
        'This event has confirmed bookings and cannot be deleted.',
      ),
    });
    const { user } = renderApp('/admin', { user: adminUser });
    await user.click(await screen.findByRole('button', { name: 'Delete Rock Night' }));

    await user.click(screen.getByRole('button', { name: 'Delete event' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This event has confirmed bookings and cannot be deleted.',
    );
  });
});
