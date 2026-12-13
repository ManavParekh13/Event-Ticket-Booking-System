import type { Booking, TicketEvent, User } from '../api/types';

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

export const ada: User = {
  id: 'user-1',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  role: 'USER',
  createdAt: '2026-12-01T00:00:00.000Z',
};

export const adminUser: User = {
  ...ada,
  id: 'admin-1',
  name: 'Site Admin',
  email: 'admin@example.com',
  role: 'ADMIN',
};

export function makeEvent(overrides: Partial<TicketEvent> = {}): TicketEvent {
  return {
    id: 'event-1',
    code: 'ROCK-2027',
    name: 'Rock Night',
    venue: 'City Arena',
    category: 'CONCERT',
    startsAt: inDays(30),
    ticketPrice: 49.99,
    seatsAvailable: 120,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

export function makeBooking(overrides: Partial<Booking> = {}): Booking {
  const event = overrides.event ?? makeEvent();
  return {
    id: 'booking-1',
    userId: ada.id,
    eventId: event.id,
    tickets: 2,
    unitPrice: event.ticketPrice,
    totalPrice: 99.98,
    status: 'CONFIRMED',
    bookedAt: '2026-12-10T10:00:00.000Z',
    cancelledAt: null,
    cancellable: true,
    ...overrides,
    event,
  };
}
