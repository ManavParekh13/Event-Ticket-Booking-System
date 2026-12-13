import type { ApiClient } from './client';
import type { Booking, EventInput, TicketEvent, User } from './types';

/** One function per API endpoint, returning the unwrapped payload. */
export function createEndpoints({ request }: ApiClient) {
  const eventPath = (id: string) => `/api/events/${encodeURIComponent(id)}`;

  return {
    register: (body: { name: string; email: string; password: string }) =>
      request<{ user: User }>('/api/auth/register', { method: 'POST', body }),
    login: (body: { email: string; password: string }) =>
      request<{ token: string; user: User }>('/api/auth/login', { method: 'POST', body }),

    listEvents: () => request<{ events: TicketEvent[] }>('/api/events').then((r) => r.events),
    searchEvents: (query: Record<string, string | undefined>) =>
      request<{ events: TicketEvent[] }>('/api/events/search', { query }).then((r) => r.events),
    createEvent: (body: EventInput) =>
      request<{ event: TicketEvent }>('/api/events', { method: 'POST', body }).then((r) => r.event),
    updateEvent: (id: string, body: Partial<Omit<EventInput, 'seatsAvailable'>>) =>
      request<{ event: TicketEvent }>(eventPath(id), { method: 'PUT', body }).then((r) => r.event),
    deleteEvent: (id: string) => request<void>(eventPath(id), { method: 'DELETE' }),
    addSeats: (id: string, seats: number) =>
      request<{ event: TicketEvent }>(`${eventPath(id)}/add-seats`, {
        method: 'POST',
        body: { seats },
      }).then((r) => r.event),

    bookTickets: (eventId: string, tickets: number) =>
      request<{ booking: Booking }>(`${eventPath(eventId)}/book`, {
        method: 'POST',
        body: { tickets },
      }).then((r) => r.booking),
    myBookings: () => request<{ bookings: Booking[] }>('/api/bookings/me').then((r) => r.bookings),
    cancelBooking: (id: string) =>
      request<{ booking: Booking }>(`/api/bookings/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
      }).then((r) => r.booking),
  };
}

export type Api = ReturnType<typeof createEndpoints>;
