import { useState } from 'react';
import { Link } from 'react-router';
import type { ApiError } from '../api/client';
import type { Booking, TicketEvent } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { bookingBlockedReason } from '../lib/availability';
import { toApiError } from '../lib/errors';
import { categoryLabel, formatDateTime, formatPrice, plural } from '../lib/format';
import { Dialog } from './Dialog';
import { SeatsBadge } from './EventCard';
import { Alert, Button } from './ui';

/** Event details plus ticket selection; the server decides whether the booking succeeds. */
export function BookingDialog({
  event,
  onClose,
  onBooked,
}: {
  event: TicketEvent;
  onClose: () => void;
  onBooked: () => void;
}) {
  const { api } = useAuth();
  const [tickets, setTickets] = useState(1);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);

  const maxTickets = Math.max(event.seatsAvailable, 1);
  const clamp = (value: number) => Math.min(Math.max(Math.trunc(value) || 1, 1), maxTickets);
  const blocked = bookingBlockedReason(event);

  async function book() {
    setPending(true);
    setError(null);
    try {
      setBooking(await api.bookTickets(event.id, tickets));
    } catch (caught) {
      setError(toApiError(caught));
    } finally {
      setPending(false);
      onBooked(); // refresh seats whether we got them or someone else did
    }
  }

  return (
    <Dialog title={event.name} onClose={onClose}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-slate-500">When</dt>
        <dd>{formatDateTime(event.startsAt)}</dd>
        <dt className="text-slate-500">Where</dt>
        <dd>{event.venue}</dd>
        <dt className="text-slate-500">Category</dt>
        <dd>{categoryLabel(event.category)}</dd>
        <dt className="text-slate-500">Event code</dt>
        <dd className="font-mono">{event.code}</dd>
        <dt className="text-slate-500">Price</dt>
        <dd>{formatPrice(event.ticketPrice)} per ticket</dd>
        <dt className="text-slate-500">Availability</dt>
        <dd>
          <SeatsBadge event={event} />
        </dd>
      </dl>

      {booking ? (
        <div className="mt-6 space-y-4">
          <Alert tone="success">
            Booked {plural(booking.tickets, 'ticket')} for {booking.event.name}. Total paid{' '}
            {formatPrice(booking.totalPrice)}.
          </Alert>
          <div className="flex justify-end gap-2">
            <Link
              to="/bookings"
              className="rounded-md px-4 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-50"
            >
              View my bookings
            </Link>
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {error && <Alert tone="error">{error.message}</Alert>}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <label htmlFor="ticket-count" className="block text-sm font-medium text-slate-700">
                Tickets
              </label>
              <div className="mt-1 flex items-center gap-2">
                <Button
                  variant="secondary"
                  aria-label="Fewer tickets"
                  disabled={tickets <= 1 || blocked !== null}
                  onClick={() => setTickets(clamp(tickets - 1))}
                >
                  −
                </Button>
                <input
                  id="ticket-count"
                  type="number"
                  min={1}
                  max={maxTickets}
                  value={tickets}
                  disabled={blocked !== null}
                  onChange={(e) => setTickets(clamp(Number(e.target.value)))}
                  className="w-20 rounded-md border border-slate-300 px-3 py-2 text-center text-sm"
                />
                <Button
                  variant="secondary"
                  aria-label="More tickets"
                  disabled={tickets >= maxTickets || blocked !== null}
                  onClick={() => setTickets(clamp(tickets + 1))}
                >
                  +
                </Button>
              </div>
            </div>
            <p className="text-right text-sm text-slate-600" aria-live="polite">
              Total{' '}
              <span className="block text-xl font-semibold text-slate-900">
                {formatPrice(event.ticketPrice * tickets)}
              </span>
            </p>
          </div>
          <Button className="w-full" loading={pending} disabled={blocked !== null} onClick={book}>
            {blocked ?? `Book ${plural(tickets, 'ticket')}`}
          </Button>
        </div>
      )}
    </Dialog>
  );
}
