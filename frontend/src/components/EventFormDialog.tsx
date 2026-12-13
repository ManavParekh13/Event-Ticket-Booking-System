import { useState, type FormEvent } from 'react';
import type { ApiError } from '../api/client';
import { EVENT_CATEGORIES, type TicketEvent } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { toApiError } from '../lib/errors';
import { categoryLabel } from '../lib/format';
import { Dialog } from './Dialog';
import { Alert, Button, SelectField, TextField } from './ui';

/** ISO instant -> value for <input type="datetime-local"> in the admin's own time zone. */
function toLocalInput(iso: string) {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Empty inputs are left out so the server reports them as required, not as bad values. */
const optionalNumber = (value: string) => (value.trim() === '' ? undefined : Number(value));

/** Create (no `event`) or edit an event. Seats are only set on create; later via add-seats. */
export function EventFormDialog({
  event,
  onClose,
  onSaved,
}: {
  event?: TicketEvent;
  onClose: () => void;
  onSaved: (event: TicketEvent) => void;
}) {
  const { api } = useAuth();
  const [form, setForm] = useState({
    code: event?.code ?? '',
    name: event?.name ?? '',
    venue: event?.venue ?? '',
    category: event?.category ?? '',
    startsAt: event ? toLocalInput(event.startsAt) : '',
    ticketPrice: event ? String(event.ticketPrice) : '',
    seatsAvailable: '',
  });
  const [error, setError] = useState<ApiError | null>(null);
  const [pending, setPending] = useState(false);
  const set = (field: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));
  const fieldError = (field: string) => error?.fieldErrors[field];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const details = {
      code: form.code,
      name: form.name,
      venue: form.venue,
      category: form.category || undefined,
      startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : undefined,
      ticketPrice: optionalNumber(form.ticketPrice),
    };
    try {
      const saved = event
        ? await api.updateEvent(event.id, details as Parameters<typeof api.updateEvent>[1])
        : await api.createEvent({
            ...details,
            seatsAvailable: optionalNumber(form.seatsAvailable),
          } as Parameters<typeof api.createEvent>[0]);
      onSaved(saved);
    } catch (caught) {
      setError(toApiError(caught));
      setPending(false);
    }
  }

  return (
    <Dialog title={event ? `Edit ${event.name}` : 'New event'} onClose={onClose}>
      <form noValidate onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        {error && error.code !== 'VALIDATION_ERROR' && (
          <div className="sm:col-span-2">
            <Alert tone="error">{error.message}</Alert>
          </div>
        )}
        <TextField
          label="Code"
          value={form.code}
          onChange={set('code')}
          hint="Letters, digits, hyphens"
          error={fieldError('code')}
        />
        <SelectField
          label="Category"
          value={form.category}
          onChange={set('category')}
          error={fieldError('category')}
        >
          <option value="">Choose…</option>
          {EVENT_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {categoryLabel(category)}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Name"
          className="sm:col-span-2"
          value={form.name}
          onChange={set('name')}
          error={fieldError('name')}
        />
        <TextField
          label="Venue"
          className="sm:col-span-2"
          value={form.venue}
          onChange={set('venue')}
          error={fieldError('venue')}
        />
        <TextField
          label="Starts at"
          type="datetime-local"
          value={form.startsAt}
          onChange={set('startsAt')}
          error={fieldError('startsAt')}
        />
        <TextField
          label="Ticket price"
          type="number"
          min={0}
          step="0.01"
          inputMode="decimal"
          value={form.ticketPrice}
          onChange={set('ticketPrice')}
          error={fieldError('ticketPrice')}
        />
        {!event && (
          <TextField
            label="Seats"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            value={form.seatsAvailable}
            onChange={set('seatsAvailable')}
            error={fieldError('seatsAvailable')}
          />
        )}
        <div className="flex flex-col-reverse gap-2 sm:col-span-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            {event ? 'Save changes' : 'Create event'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
