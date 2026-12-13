import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { ApiError } from '../api/client';
import type { TicketEvent } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { Dialog } from '../components/Dialog';
import { EventFormDialog } from '../components/EventFormDialog';
import { Alert, Button, EmptyState, LoadingState, TextField } from '../components/ui';
import { toApiError } from '../lib/errors';
import { categoryLabel, formatDateTime, formatPrice, plural } from '../lib/format';

type Action = { kind: 'create' } | { kind: 'edit' | 'add-seats' | 'delete'; event: TicketEvent };

function AddSeatsDialog({
  event,
  onClose,
  onDone,
}: {
  event: TicketEvent;
  onClose: () => void;
  onDone: (updated: TicketEvent, added: number) => void;
}) {
  const { api } = useAuth();
  const [seats, setSeats] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const count = seats.trim() === '' ? undefined : Number(seats);
    try {
      onDone(await api.addSeats(event.id, count as number), count as number);
    } catch (caught) {
      setError(toApiError(caught));
      setPending(false);
    }
  }

  return (
    <Dialog title={`Add seats to ${event.name}`} onClose={onClose}>
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-slate-600">
          Currently {plural(event.seatsAvailable, 'seat')} available.
        </p>
        <TextField
          label="Seats to add"
          type="number"
          min={1}
          step={1}
          inputMode="numeric"
          value={seats}
          onChange={(e) => setSeats(e.target.value)}
          error={error?.fieldErrors.seats ?? (error ? error.message : undefined)}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            Add seats
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function AdminEventsPage() {
  const { api } = useAuth();
  const [events, setEvents] = useState<TicketEvent[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      setEvents(await api.listEvents());
    } catch (caught) {
      setError(toApiError(caught));
    }
  }, [api]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading data on mount is this effect's purpose
    void load();
  }, [load]);

  function finish(message: string) {
    setAction(null);
    setError(null);
    setNotice(message);
    void load();
  }

  async function remove(event: TicketEvent) {
    setDeleting(true);
    setNotice(null);
    try {
      await api.deleteEvent(event.id);
      finish(`${event.name} deleted.`);
    } catch (caught) {
      setAction(null);
      setError(toApiError(caught));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Manage events</h1>
          <p className="mt-1 text-sm text-slate-600">
            Upcoming events only. Seats change through “Add seats”, bookings and cancellations.
          </p>
        </div>
        <Button onClick={() => setAction({ kind: 'create' })}>New event</Button>
      </div>

      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="error">{error.message}</Alert>}

      {!events && !error ? (
        <LoadingState label="Loading events…" />
      ) : events?.length === 0 ? (
        <EmptyState title="No upcoming events">Create one with “New event”.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-600 uppercase">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Event
                </th>
                <th scope="col" className="px-4 py-3">
                  Starts
                </th>
                <th scope="col" className="px-4 py-3">
                  Category
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Price
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Seats
                </th>
                <th scope="col" className="px-4 py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events?.map((event) => (
                <tr key={event.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{event.name}</p>
                    <p className="text-xs text-slate-500">
                      <span className="font-mono">{event.code}</span> · {event.venue}
                    </p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                    {formatDateTime(event.startsAt)}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{categoryLabel(event.category)}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {formatPrice(event.ticketPrice)}
                  </td>
                  <td className="px-4 py-3 text-right">{event.seatsAvailable}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="secondary"
                        aria-label={`Edit ${event.name}`}
                        onClick={() => setAction({ kind: 'edit', event })}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="secondary"
                        aria-label={`Add seats to ${event.name}`}
                        onClick={() => setAction({ kind: 'add-seats', event })}
                      >
                        Add seats
                      </Button>
                      <Button
                        variant="danger"
                        aria-label={`Delete ${event.name}`}
                        onClick={() => setAction({ kind: 'delete', event })}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {action?.kind === 'create' && (
        <EventFormDialog
          onClose={() => setAction(null)}
          onSaved={(event) => finish(`${event.name} created.`)}
        />
      )}
      {action?.kind === 'edit' && (
        <EventFormDialog
          event={action.event}
          onClose={() => setAction(null)}
          onSaved={(event) => finish(`${event.name} saved.`)}
        />
      )}
      {action?.kind === 'add-seats' && (
        <AddSeatsDialog
          event={action.event}
          onClose={() => setAction(null)}
          onDone={(event, added) =>
            finish(
              `Added ${plural(added, 'seat')} to ${event.name}. ${event.seatsAvailable} now available.`,
            )
          }
        />
      )}
      {action?.kind === 'delete' && (
        <Dialog title={`Delete ${action.event.name}?`} onClose={() => setAction(null)}>
          <p className="text-sm text-slate-600">
            This cannot be undone. Events with confirmed bookings cannot be deleted.
          </p>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setAction(null)}>
              Keep event
            </Button>
            <Button variant="danger" loading={deleting} onClick={() => void remove(action.event)}>
              Delete event
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
