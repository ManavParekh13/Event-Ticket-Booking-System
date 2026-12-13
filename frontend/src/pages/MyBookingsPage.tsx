import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router';
import type { ApiError } from '../api/client';
import type { Booking } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { Dialog } from '../components/Dialog';
import { Alert, Button, EmptyState, LoadingState } from '../components/ui';
import { toApiError } from '../lib/errors';
import { formatDateTime, formatPrice, plural } from '../lib/format';

function StatusBadge({ booking }: { booking: Booking }) {
  return booking.status === 'CANCELLED' ? (
    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
      Cancelled
    </span>
  ) : (
    <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800">
      Confirmed
    </span>
  );
}

function BookingRow({ booking, onCancel }: { booking: Booking; onCancel: () => void }) {
  const titleId = useId();
  return (
    <article
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={titleId} className="font-semibold text-slate-900">
            {booking.event.name}
          </h2>
          <StatusBadge booking={booking} />
        </div>
        <p className="text-sm text-slate-600">
          {formatDateTime(booking.event.startsAt)} · {booking.event.venue}
        </p>
        <p className="text-sm text-slate-600">
          {plural(booking.tickets, 'ticket')} × {formatPrice(booking.unitPrice)} ={' '}
          <span className="font-medium text-slate-900">{formatPrice(booking.totalPrice)}</span>
        </p>
        <p className="text-xs text-slate-500">
          Booked {formatDateTime(booking.bookedAt)}
          {booking.cancelledAt && ` · Cancelled ${formatDateTime(booking.cancelledAt)}`}
        </p>
      </div>
      {booking.cancellable ? (
        <Button
          variant="secondary"
          onClick={onCancel}
          aria-label={`Cancel booking for ${booking.event.name}`}
        >
          Cancel
        </Button>
      ) : (
        booking.status === 'CONFIRMED' && (
          <p className="text-sm text-slate-500">Event has started</p>
        )
      )}
    </article>
  );
}

export function MyBookingsPage() {
  const { api } = useAuth();
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [toCancel, setToCancel] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    try {
      setBookings(await api.myBookings());
    } catch (caught) {
      setError(toApiError(caught));
    }
  }, [api]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading data on mount is this effect's purpose
    void load();
  }, [load]);

  async function confirmCancel(booking: Booking) {
    setCancelling(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await api.cancelBooking(booking.id);
      setBookings((current) => current?.map((b) => (b.id === updated.id ? updated : b)) ?? null);
      setNotice(
        `Booking cancelled. ${plural(updated.tickets, 'ticket')} ${updated.tickets === 1 ? 'was' : 'were'} released.`,
      );
    } catch (caught) {
      setError(toApiError(caught));
      await load(); // show the booking as the server now sees it
    } finally {
      setCancelling(false);
      setToCancel(null);
    }
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">My bookings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Newest first. Bookings can be cancelled until the event starts.
        </p>
      </div>

      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="error">{error.message}</Alert>}

      {!bookings && !error ? (
        <LoadingState label="Loading your bookings…" />
      ) : bookings?.length === 0 ? (
        <EmptyState title="You have no bookings yet">
          <Link to="/" className="font-medium text-indigo-700 hover:underline">
            Browse events
          </Link>
        </EmptyState>
      ) : (
        <div className="space-y-3">
          {bookings?.map((booking) => (
            <BookingRow key={booking.id} booking={booking} onCancel={() => setToCancel(booking)} />
          ))}
        </div>
      )}

      {toCancel && (
        <Dialog title="Cancel this booking?" onClose={() => setToCancel(null)}>
          <p className="text-sm text-slate-600">
            {plural(toCancel.tickets, 'ticket')} for {toCancel.event.name} on{' '}
            {formatDateTime(toCancel.event.startsAt)}. The seats will be released for others to
            book.
          </p>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setToCancel(null)}>
              Keep booking
            </Button>
            <Button
              variant="danger"
              loading={cancelling}
              onClick={() => void confirmCancel(toCancel)}
            >
              Yes, cancel booking
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
