import { useId } from 'react';
import type { TicketEvent } from '../api/types';
import { bookingBlockedReason } from '../lib/availability';
import { categoryLabel, formatDateTime, formatPrice, plural } from '../lib/format';
import { Button } from './ui';

export function SeatsBadge({ event }: { event: TicketEvent }) {
  const blocked = bookingBlockedReason(event);
  if (blocked) {
    return (
      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
        {blocked}
      </span>
    );
  }
  const few = event.seatsAvailable <= 10;
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${few ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800'}`}
    >
      {plural(event.seatsAvailable, 'seat')} left
    </span>
  );
}

export function EventCard({ event, onBook }: { event: TicketEvent; onBook: () => void }) {
  const titleId = useId();
  const blocked = bookingBlockedReason(event);

  return (
    <article
      aria-labelledby={titleId}
      className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide text-indigo-700 uppercase">
          {categoryLabel(event.category)}
        </span>
        <SeatsBadge event={event} />
      </div>
      <h2 id={titleId} className="mt-2 text-lg font-semibold text-slate-900">
        {event.name}
      </h2>
      <p className="mt-1 text-sm text-slate-600">{formatDateTime(event.startsAt)}</p>
      <p className="text-sm text-slate-600">{event.venue}</p>
      <div className="mt-auto flex items-center justify-between pt-5">
        <span className="text-lg font-semibold text-slate-900">
          {formatPrice(event.ticketPrice)}
        </span>
        <Button
          onClick={onBook}
          disabled={blocked !== null}
          aria-label={`Book tickets for ${event.name}`}
        >
          {blocked ?? 'Book'}
        </Button>
      </div>
    </article>
  );
}
