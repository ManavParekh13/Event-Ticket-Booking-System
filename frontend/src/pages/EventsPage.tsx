import { useCallback, useEffect, useState } from 'react';
import type { ApiError } from '../api/client';
import type { SearchFilters as Filters, TicketEvent } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { BookingDialog } from '../components/BookingDialog';
import { EventCard } from '../components/EventCard';
import { SearchFilters, emptyFilters } from '../components/SearchFilters';
import { Alert, Button, EmptyState, LoadingState } from '../components/ui';
import { toApiError } from '../lib/errors';

const hasFilters = (filters: Filters) =>
  Object.values(filters).some((value) => value.trim() !== '');

/** Date inputs give local days; the API wants instants, so send the start and end of those days. */
function toQuery(filters: Filters): Record<string, string | undefined> {
  const day = (value: string, endOfDay: boolean) => {
    if (!value) return undefined;
    const [year, month, date] = value.split('-').map(Number);
    return endOfDay
      ? new Date(year!, month! - 1, date!, 23, 59, 59, 999).toISOString()
      : new Date(year!, month! - 1, date!).toISOString();
  };
  return { ...filters, from: day(filters.from, false), to: day(filters.to, true) };
}

export function EventsPage() {
  const { api } = useAuth();
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [applied, setApplied] = useState<Filters>(emptyFilters);
  const [events, setEvents] = useState<TicketEvent[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState<TicketEvent | null>(null);
  // Follow the refreshed list so the open dialog shows current seats after a booking attempt.
  const selected = picked && (events?.find((event) => event.id === picked.id) ?? picked);

  const load = useCallback(
    async (criteria: Filters) => {
      setLoading(true);
      setError(null);
      try {
        setEvents(
          hasFilters(criteria) ? await api.searchEvents(toQuery(criteria)) : await api.listEvents(),
        );
      } catch (caught) {
        setError(toApiError(caught));
      } finally {
        setLoading(false);
      }
    },
    [api],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading data on mount is this effect's purpose
    void load(applied);
  }, [load, applied]);

  const reset = () => {
    setFilters(emptyFilters);
    setApplied({ ...emptyFilters });
  };

  const searching = hasFilters(applied);
  const validationMessages =
    error?.code === 'VALIDATION_ERROR' ? Object.values(error.fieldErrors) : [];

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Upcoming events</h1>
        <p className="mt-1 text-sm text-slate-600">Find an event and book your seats.</p>
      </div>

      <SearchFilters
        value={filters}
        onChange={setFilters}
        onSearch={() => setApplied({ ...filters })}
        onReset={reset}
        searching={loading && hasFilters(filters)}
      />

      {error && (
        <Alert tone="error">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{validationMessages.length ? validationMessages.join(' ') : error.message}</span>
            {!validationMessages.length && (
              <Button variant="secondary" onClick={() => void load(applied)}>
                Try again
              </Button>
            )}
          </div>
        </Alert>
      )}

      {loading && !events ? (
        <LoadingState label="Loading events…" />
      ) : events && events.length === 0 && !error ? (
        searching ? (
          <EmptyState title="No events match your search">
            <Button variant="secondary" onClick={reset}>
              Clear filters
            </Button>
          </EmptyState>
        ) : (
          <EmptyState title="No upcoming events yet">Check back soon for new events.</EmptyState>
        )
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy={loading}>
          {events?.map((event) => (
            <EventCard key={event.id} event={event} onBook={() => setPicked(event)} />
          ))}
        </div>
      )}

      {selected && (
        <BookingDialog
          event={selected}
          onClose={() => setPicked(null)}
          onBooked={() => void load(applied)}
        />
      )}
    </section>
  );
}
