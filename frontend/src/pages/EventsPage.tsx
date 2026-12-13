import { useEffect, useState } from 'react';
import type { TicketEvent } from '../api/types';
import { useAuth } from '../auth/AuthContext';

export function EventsPage() {
  const { api } = useAuth();
  const [events, setEvents] = useState<TicketEvent[]>([]);

  useEffect(() => {
    api.listEvents().then(setEvents, () => {});
  }, [api]);

  return (
    <section>
      <h1 className="text-2xl font-semibold text-slate-900">Upcoming events</h1>
      <ul>
        {events.map((event) => (
          <li key={event.id}>{event.name}</li>
        ))}
      </ul>
    </section>
  );
}
