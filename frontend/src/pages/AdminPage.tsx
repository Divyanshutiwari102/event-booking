import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import client from '../api/client';
import { formatEventDate, formatMoney } from '../utils/format';
import { seatStatus } from '../utils/seats';
import { useAuth } from '../auth/AuthContext';
import { useToast } from '../components/useToast.tsx';

const CATEGORIES = ['Concert', 'Conference', 'Sports', 'Theatre'] as const;

export interface Event {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  price: number;        // rupees, max 2 decimals (stored as paise on the backend)
  seatsAvailable: number;
}

interface CreateForm {
  name: string;
  eventCode: string;
  venue: string;
  category: string;
  dateTime: string;
  price: string;
  seatsAvailable: string;
}

const emptyCreate = (): CreateForm => ({
  name: '',
  eventCode: '',
  venue: '',
  category: 'Concert',
  dateTime: '',
  price: '',
  seatsAvailable: '',
});

/**
 * Admin dashboard (/admin), behind AdminRoute so only ADMIN users reach it.
 * Event management:
 * - GET /events      list upcoming events
 * - POST /events     create an event (price in rupees)
 * - PUT  /events/:id update an event (duplicate code -> 409)
 * - DELETE /events/:id delete an event (409 if it has bookings)
 * - POST /events/:id/add-seats  atomic seat increment
 * Backend errors are shown inline at the top of each action; successful
 * mutations show a toast and refresh the affected row optimistically.
 */
export function AdminPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { show } = useToast();
  const mounted = useRef(true);

  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [create, setCreate] = useState<CreateForm>(emptyCreate());
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [editing, setEditing] = useState<{ id: string; draft: Event } | null>(null);
  const [saving, setSaving] = useState<Set<string>>(new Set());

  const [addingSeats, setAddingSeats] = useState<Set<string>>(new Set());
  const [seatDrafts, setSeatDrafts] = useState<Record<string, string>>({});

  const [deleting, setDeleting] = useState<{ id: string | null; confirm: boolean }>({
    id: null,
    confirm: false,
  });
  const [rowError, setRowError] = useState<Record<string, string>>({});

  const clearRowError = (id: string) => setRowError((r) => { const next = { ...r }; delete next[id]; return next; });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    client
      .get<Event[]>('/events')
      .then(({ data }) => {
        if (!cancelled) {
          setEvents(data);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError((err as { message?: string })?.message ?? 'Failed to load events.');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const setField = (key: keyof CreateForm, value: string) =>
    setCreate((c) => ({ ...c, [key]: value }));

  const clearCreateError = () => setCreateError(null);

  const submitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const { data } = await client.post<Event>('/events', {
        name: create.name,
        eventCode: create.eventCode,
        venue: create.venue,
        category: create.category,
        dateTime: create.dateTime ? new Date(create.dateTime).toISOString() : create.dateTime,
        price: Number(create.price),
        seatsAvailable: Number(create.seatsAvailable),
      });
      if (!mounted.current) return;
      setEvents((es) => [data, ...es]);
      setCreate(emptyCreate());
      setCreating(false);
      show({
        type: 'success',
        title: 'Event created',
        detail: `${data.name} is now live.`,
      });
    } catch (err: unknown) {
      if (!mounted.current) return;
      setCreating(false);
      setCreateError((err as { message?: string })?.message ?? 'Failed to create event.');
    }
  };

  const startEdit = (event: Event) => {
    clearRowError(event.id);
    setEditing({ id: event.id, draft: { ...event } });
  };

  const cancelEdit = () => setEditing(null);

/**
 * Converts an ISO 8601 UTC dateTime (as returned by the backend) to the
 * `YYYY-MM-DDTHH:MM` local string a datetime-local input expects.
 */
const toLocalDateTime = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const setEditField = (key: keyof Event, value: string) => {
  if (!editing) return;
  setEditing((draft) => {
    if (!draft) return null;
    const next = { ...draft.draft } as Event;
    if (key === 'price' || key === 'seatsAvailable') {
      (next as any)[key] = Number(value);
    } else if (key === 'dateTime') {
      // Keep the raw local value from the datetime-local input. It is converted
      // to an ISO 8601 UTC string only on save (see saveEdit), never on every
      // keystroke, so the displayed value stays in local time.
      (next as any)[key] = value;
    } else {
      (next as any)[key] = value;
    }
    return { id: draft.id, draft: next };
  });
};

  const saveEdit = async () => {
    if (!editing) return;
    const { id, draft } = editing;
    setSaving((s) => new Set([...s, id]));
    try {
      const { data } = await client.put<Event>(`/events/${id}`, {
        name: draft.name,
        eventCode: draft.eventCode,
        venue: draft.venue,
        category: draft.category,
        dateTime: new Date(draft.dateTime).toISOString(),
        price: Number(draft.price),
        // seatsAvailable intentionally omitted: seats change only via
        // booking/cancelling/add-seats; UpdateEventDto rejects it with 400.
      });
      if (!mounted.current) return;
      setEvents((es) => es.map((e) => (e.id === id ? data : e)));
      setEditing(null);
      show({ type: 'success', title: 'Event updated', detail: `${data.name} was saved.` });
    } catch (err: unknown) {
      if (!mounted.current) return;
      setRowError((r) => ({ ...r, [id]: (err as { message?: string })?.message ?? 'Update failed.' }));
    } finally {
      if (mounted.current) setSaving((s) => { const next = new Set(s); next.delete(id); return next; });
    }
  };

  const requestDelete = (id: string) => {
    clearRowError(id);
    setDeleting({ id, confirm: true });
  };

  const cancelDelete = () => setDeleting({ id: null, confirm: false });

  const doDelete = async () => {
    const { id } = deleting;
    if (!id) return;
    setDeleting((d) => ({ ...d, confirm: false }));
    try {
      await client.delete(`/events/${id}`);
      if (!mounted.current) return;
      setEvents((es) => es.filter((e) => e.id !== id));
      setRowError((r) => { const next = { ...r }; delete next[id]; return next; });
      show({ type: 'success', title: 'Event deleted' });
    } catch (err: unknown) {
      if (!mounted.current) return;
      setRowError((r) => ({ ...r, [id]: (err as { message?: string })?.message ?? 'Delete failed.' }));
    } finally {
      if (mounted.current) setDeleting({ id: null, confirm: false });
    }
  };

  const setSeatDraft = (id: string, value: string) =>
    setSeatDrafts((drafts) => ({ ...drafts, [id]: value }));

  const addSeats = async (id: string) => {
    const seats = Number(seatDrafts[id] || 0);
    setAddingSeats((s) => new Set([...s, id]));
    clearRowError(id);
    try {
      const { data } = await client.post<Event>(`/events/${id}/add-seats`, { seats });
      if (!mounted.current) return;
      setEvents((es) => es.map((e) => (e.id === id ? data : e)));
      setSeatDrafts((drafts) => { const next = { ...drafts }; delete next[id]; return next; });
      setAddingSeats((s) => { const next = new Set(s); next.delete(id); return next; });
      show({
        type: 'success',
        title: 'Seats added',
        detail: `${data.seatsAvailable} seats now available.`,
      });
    } catch (err: unknown) {
      if (!mounted.current) return;
      setRowError((r) => ({ ...r, [id]: (err as { message?: string })?.message ?? 'Failed to add seats.' }));
      setAddingSeats((s) => { const next = new Set(s); next.delete(id); return next; });
    }
  };

  const totalSeats = events.reduce((sum, e) => sum + e.seatsAvailable, 0);

  const started = (dateTime: string) => new Date(dateTime).getTime() <= Date.now();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  if (loading) {
    return (
      <div data-testid="admin-page" className="min-h-screen bg-evt-bg px-4 py-16">
        <div className="max-w-3xl mx-auto">
          <p data-testid="admin-loading" className="text-evt-secondary">
            Loading events…
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div data-testid="admin-page" className="min-h-screen bg-evt-bg px-4 py-16">
        <div className="max-w-3xl mx-auto">
          <h2 data-testid="admin-heading" className="text-2xl font-bold text-evt-text mb-6">
            Admin Dashboard
          </h2>
          <div data-testid="admin-error" className="rounded-card border border-red-900/50 bg-red-900/20 p-6 text-center text-red-400 mb-8">
            {error}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="admin-page" className="min-h-screen bg-evt-bg px-4 py-16">
      <div className="max-w-3xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
          <>
            <h2 data-testid="admin-heading" className="text-2xl font-bold text-evt-text">
              Admin Dashboard
            </h2>
            <p className="text-evt-secondary text-sm mt-1">
              Signed in as {user?.name ?? user?.email}
            </p>
          </>
          <button
            data-testid="btn-logout-admin"
            onClick={handleLogout}
            className="text-sm font-medium rounded-md border border-evt-border bg-evt-surface text-evt-secondary px-3 py-1.5 hover:bg-evt-input transition-colors"
          >
            Log out
          </button>
        </div>

        {/* Create event */}
        <section data-testid="create-event-card" className="rounded-card border border-evt-border bg-evt-surface p-6 shadow-card mb-8">
          <h3 className="font-semibold text-evt-text mb-4">Create event</h3>
          <form onSubmit={submitCreate} className="grid gap-3 md:grid-cols-4 items-end">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-evt-secondary">Event name</label>
              <input
                data-testid="create-name"
                value={create.name}
                onChange={(e) => setField('name', e.target.value)}
                className="w-full rounded-md border border-evt-border bg-evt-input text-evt-text px-3 py-2 focus:ring-2 focus:ring-evt-primary outline-none"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-evt-secondary">Event code</label>
              <input
                data-testid="create-event-code"
                value={create.eventCode}
                onChange={(e) => setField('eventCode', e.target.value)}
                className="w-full rounded-md border border-evt-border bg-evt-input text-evt-text px-3 py-2 focus:ring-2 focus:ring-evt-primary outline-none"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-evt-secondary">Venue</label>
              <input
                data-testid="create-venue"
                value={create.venue}
                onChange={(e) => setField('venue', e.target.value)}
                className="w-full rounded-md border border-evt-border bg-evt-input text-evt-text px-3 py-2 focus:ring-2 focus:ring-evt-primary outline-none"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-evt-secondary">Category</label>
              <select
                data-testid="create-category"
                value={create.category}
                onChange={(e) => setField('category', e.target.value)}
                className="w-full rounded-md border border-evt-border bg-evt-input text-evt-text px-3 py-2 focus:ring-2 focus:ring-evt-primary outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c.toLowerCase()}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-evt-secondary">Date & time</label>
              <input
                data-testid="create-datetime"
                type="datetime-local"
                value={create.dateTime}
                onChange={(e) => setField('dateTime', e.target.value)}
                className="w-full rounded-md border border-evt-border bg-evt-input text-evt-text px-3 py-2 focus:ring-2 focus:ring-evt-primary outline-none"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-evt-secondary">Price (₹)</label>
              <input
                data-testid="create-price"
                type="number"
                step="0.01"
                min="0"
                value={create.price}
                onChange={(e) => setField('price', e.target.value)}
                className="w-full rounded-md border border-evt-border bg-evt-input text-evt-text px-3 py-2 focus:ring-2 focus:ring-evt-primary outline-none"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-evt-secondary">Seats</label>
              <input
                data-testid="create-seats"
                type="number"
                min="0"
                value={create.seatsAvailable}
                onChange={(e) => setField('seatsAvailable', e.target.value)}
                className="w-full rounded-md border border-evt-border bg-evt-input text-evt-text px-3 py-2 focus:ring-2 focus:ring-evt-primary outline-none"
              />
            </div>
            <div className="col-span-4 flex flex-wrap gap-3">
              {createError && (
                <p data-testid="create-error" className="text-sm text-red-400">
                  {createError}
                </p>
              )}
              <button
                data-testid="btn-create-event"
                disabled={creating}
                className="px-4 py-2 rounded-md font-medium text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed bg-gradient-to-r from-evt-primary to-evt-primary-hover hover:from-evt-primary-hover hover:to-evt-primary"
              >
                {creating ? 'Creating…' : 'Create event'}
              </button>
              <button
                type="button"
                data-testid="btn-reset"
                onClick={() => {
                  setCreate(emptyCreate());
                  clearCreateError();
                }}
                className="px-3 py-2 rounded-md border border-evt-border bg-evt-surface text-evt-secondary text-sm hover:bg-evt-input transition-colors"
              >
                Reset
              </button>
            </div>
          </form>
        </section>

        {/* Stat cards */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-gutter-lg mb-8">
          <article data-testid="stat-total-events" className="rounded-lg border border-evt-border bg-evt-surface p-6 flex flex-col gap-1.5">
            <span className="text-label-md font-semibold text-evt-secondary">Total Events</span>
            <span className="text-display-md font-mono tabular-nums text-evt-text">{events.length}</span>
          </article>
          <article data-testid="stat-available-tickets" className="rounded-lg border border-evt-border bg-evt-surface p-6 flex flex-col gap-1.5">
            <span className="text-label-md font-semibold text-evt-secondary">Available Tickets</span>
            <span className="text-display-md font-mono tabular-nums text-evt-text">{totalSeats}</span>
          </article>
        </section>

        {/* Events list */}
        {events.length === 0 && (
          <p data-testid="admin-empty" className="text-evt-secondary mb-8">
            No events yet.
          </p>
        )}

        <div className="space-y-4">
          {events.map((event) => {
            const isEditing = editing?.id === event.id;
            const isAdding = addingSeats.has(event.id);
            const isDeleting = deleting.id === event.id && deleting.confirm;
            const seats = seatStatus(event.seatsAvailable);
            const evStarted = started(event.dateTime);

            return (
              <div
                key={event.id}
                data-testid={`event-row-${event.id}`}
                className="rounded-card border border-evt-border bg-evt-surface p-5 shadow-card flex flex-col md:flex-row md:items-center md:justify-between gap-4"
              >
                <div className="space-y-1">
                  <h3 data-testid={`event-name-${event.id}`} className="font-semibold text-evt-text">
                    {event.name}
                  </h3>
                  <p data-testid={`event-code-${event.id}`} className="text-xs font-mono text-evt-muted">
                    {event.eventCode}
                  </p>
                  <p data-testid={`event-venue-${event.id}`} className="text-evt-secondary text-sm">
                    {event.venue}
                  </p>
                  <p data-testid={`event-category-${event.id}`} className="text-evt-secondary text-sm">
                    {event.category}
                  </p>
                  <p data-testid={`event-date-${event.id}`} className="text-evt-muted text-sm">
                    {formatEventDate(event.dateTime)}
                  </p>
                  <p data-testid={`event-price-${event.id}`} className="font-mono text-evt-accent">
                    {formatMoney(event.price)}
                  </p>
                  {evStarted && (
                    <span className="text-sm font-semibold text-red-400">Started</span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-3 sm:w-auto">
                  <span
                    data-testid={`seats-${event.id}`}
                    className={`font-semibold ${seats.colorClass}`}
                  >
                    {seats.label}
                  </span>

                  <button
                    data-testid={`btn-add-seats-${event.id}`}
                    onClick={() => {
                      clearRowError(event.id);
                      setAddingSeats((s) => new Set([...s, event.id]));
                    }}
                    disabled={isAdding || evStarted}
                    className="py-1.5 px-3 rounded-md text-xs font-medium border border-evt-border text-evt-secondary hover:bg-evt-input disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isAdding ? 'Adding…' : 'Add seats'}
                  </button>

                  {isAdding ? (
                    <div className="flex items-end gap-2 sm:w-auto">
                      <input
                        data-testid={`add-seats-input-${event.id}`}
                        type="number"
                        min="1"
                        value={seatDrafts[event.id] ?? ''}
                        onChange={(e) => setSeatDraft(event.id, e.target.value)}
                        className="w-20 rounded-md border border-evt-border bg-evt-input text-evt-text px-2 py-1.5 text-xs focus:ring-2 focus:ring-evt-primary outline-none"
                      />
                      <button
                        data-testid={`btn-submit-seats-${event.id}`}
                        onClick={() => addSeats(event.id)}
                        className="py-1.5 px-3 rounded-md text-xs font-medium text-white bg-evt-primary hover:bg-evt-primary-hover disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={!seatDrafts[event.id] || Number(seatDrafts[event.id]) <= 0}
                      >
                        Add
                      </button>
                      <button
                        data-testid={`btn-cancel-seats-${event.id}`}
                        onClick={() => {
                          setSeatDrafts((drafts) => { const next = { ...drafts }; delete next[event.id]; return next; });
                          setAddingSeats((s) => { const next = new Set(s); next.delete(event.id); return next; });
                        }}
                        className="py-1.5 px-3 rounded-md text-xs font-medium text-evt-muted hover:text-evt-text"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : null}

                  <button
                    data-testid={`btn-edit-${event.id}`}
                    onClick={() => startEdit(event)}
                    disabled={isEditing || saving.has(event.id)}
                    className="py-1.5 px-3 rounded-md text-xs font-medium border border-evt-border text-evt-secondary hover:bg-evt-input disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Edit
                  </button>

                  {isEditing ? (
                    <div className="grid gap-2 md:grid-cols-4 w-full sm:w-auto">
                      <input
                        data-testid={`edit-event-code-${event.id}`}
                        value={editing.draft.eventCode}
                        onChange={(e) => setEditField('eventCode', e.target.value)}
                        className="rounded-md border border-evt-border bg-evt-input text-evt-text px-2 py-1.5 text-xs focus:ring-2 focus:ring-evt-primary outline-none"
                      />
                      <input
                        data-testid={`edit-name-${event.id}`}
                        value={editing.draft.name}
                        onChange={(e) => setEditField('name', e.target.value)}
                        className="rounded-md border border-evt-border bg-evt-input text-evt-text px-2 py-1.5 text-xs focus:ring-2 focus:ring-evt-primary outline-none"
                      />
                      <input
                        data-testid={`edit-venue-${event.id}`}
                        value={editing.draft.venue}
                        onChange={(e) => setEditField('venue', e.target.value)}
                        className="rounded-md border border-evt-border bg-evt-input text-evt-text px-2 py-1.5 text-xs focus:ring-2 focus:ring-evt-primary outline-none"
                      />
                      <select
                        data-testid={`edit-category-${event.id}`}
                        value={editing.draft.category}
                        onChange={(e) => setEditField('category', e.target.value)}
                        className="rounded-md border border-evt-border bg-evt-input text-evt-text px-2 py-1.5 text-xs focus:ring-2 focus:ring-evt-primary outline-none"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c.toLowerCase()}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <input
                        data-testid={`edit-datetime-${event.id}`}
                        type="datetime-local"
                        value={toLocalDateTime(editing.draft.dateTime)}
                        onChange={(e) => setEditField('dateTime', e.target.value)}
                        className="rounded-md border border-evt-border bg-evt-input text-evt-text px-2 py-1.5 text-xs focus:ring-2 focus:ring-evt-primary outline-none"
                      />
                      <input
                        data-testid={`edit-price-${event.id}`}
                        type="number"
                        step="0.01"
                        min="0"
                        value={editing.draft.price}
                        onChange={(e) => setEditField('price', e.target.value)}
                        className="rounded-md border border-evt-border bg-evt-input text-evt-text px-2 py-1.5 text-xs focus:ring-2 focus:ring-evt-primary outline-none"
                      />
                      <div className="flex gap-2">
                        <button
                          data-testid={`btn-save-${event.id}`}
                          onClick={saveEdit}
                          disabled={saving.has(event.id)}
                          className="py-1.5 px-3 rounded-md text-xs font-medium text-white bg-evt-primary hover:bg-evt-primary-hover disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Save
                        </button>
                        <button
                          data-testid={`btn-cancel-edit-${event.id}`}
                          onClick={cancelEdit}
                          className="py-1.5 px-3 rounded-md text-xs font-medium text-evt-muted hover:text-evt-text"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      data-testid={`btn-delete-${event.id}`}
                      onClick={() => requestDelete(event.id)}
                      disabled={isDeleting}
                      className="py-1.5 px-3 rounded-md text-xs font-medium border border-evt-border text-red-400 hover:bg-red-900/30 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Delete
                    </button>
                  )}

                  {rowError[event.id] && (
                    <p data-testid={`event-error-${event.id}`} className="text-sm text-red-400 w-full">
                      {rowError[event.id]}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Delete confirmation dialog */}
        {deleting.id && deleting.confirm && (
          <div
            data-testid={`delete-confirm-${deleting.id}`}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
          >
            <div data-testid="delete-confirm-card" className="rounded-card border border-evt-border bg-evt-surface p-6 shadow-card w-full sm:w-80">
              <h3 className="font-semibold text-evt-text mb-2">Delete event?</h3>
              <p className="text-evt-secondary mb-3 text-sm">
                This will remove the event. This cannot be undone.
              </p>
              <div className="flex gap-3">
                <button
                  data-testid={`delete-confirm-no-${deleting.id}`}
                  onClick={cancelDelete}
                  className="flex-1 py-2 rounded-md border border-evt-border bg-evt-surface text-evt-secondary hover:bg-evt-input"
                >
                  No
                </button>
                <button
                  data-testid={`delete-confirm-yes-${deleting.id}`}
                  onClick={doDelete}
                  disabled={deleting.id === null}
                  className="flex-1 py-2 rounded-md font-medium text-white bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Yes, delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
