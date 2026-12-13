import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderStrict } from '../../tests/main';
import { vi } from 'vitest';
import { AdminPage } from './AdminPage';
import { AuthProvider } from '../auth/AuthContext';
import client, { setAuthToken } from '../api/client';
import { ToastProvider } from '../components/useToast.tsx';
import { Toast } from '../components/Toast';

vi.mock('../api/client', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  setAuthToken: vi.fn(),
  setOnUnauthorized: vi.fn(),
}));

const adminUser = { id: 'a1', email: 'admin@eventify.test', name: 'Admin One', role: 'ADMIN' as const };

const baseEvent = {
  id: 'ev1',
  eventCode: 'EVT-1',
  name: 'Jazz Night',
  venue: 'The Hall, Mumbai',
  category: 'Concert' as const,
  dateTime: '2026-12-20T19:00:00.000Z',
  price: 500,
  seatsAvailable: 5,
};

function renderAdmin() {
  localStorage.setItem('event_booking_token', 'tok-admin');
  localStorage.setItem('event_booking_user', JSON.stringify(adminUser));
  return render(
    <MemoryRouter initialEntries={['/admin']}>
      <AuthProvider>
        <ToastProvider>
          <Toast />
          <AdminPage />
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  (client.get as any).mockReset();
  (client.post as any).mockReset();
  (client.put as any).mockReset();
  (client.delete as any).mockReset();
  localStorage.clear();
  setAuthToken(null);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('AdminPage', () => {
  it('shows the admin shell with stat cards and a create-event form', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [] });
    renderAdmin();
    await waitFor(() =>
      expect(screen.getByTestId('admin-heading')).toHaveTextContent('Admin Dashboard'),
    );
    expect(screen.getByTestId('stat-total-events')).toHaveTextContent('0');
    expect(screen.getByTestId('stat-available-tickets')).toHaveTextContent('0');
    expect(screen.getByTestId('create-name')).toBeInTheDocument();
    expect(screen.getByTestId('btn-create-event')).toBeInTheDocument();
    expect(screen.getByText(/No events yet/)).toBeInTheDocument();
  });

  it('loads the events and renders the stat cards under StrictMode', async () => {
    localStorage.setItem('event_booking_token', 'tok-admin');
    localStorage.setItem('event_booking_user', JSON.stringify(adminUser));
    (client.get as any).mockResolvedValue({ data: [baseEvent] });

    renderStrict(
      <MemoryRouter initialEntries={['/admin']}>
        <AuthProvider>
          <ToastProvider>
            <AdminPage />
            <Toast />
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('admin-heading')).toHaveTextContent('Admin Dashboard'),
    );
    await waitFor(() => expect(screen.getByTestId('stat-total-events')).toHaveTextContent('1'));
    await waitFor(() => expect(screen.getByTestId('stat-available-tickets')).toHaveTextContent('5'));
    expect(screen.getByTestId('event-name-ev1')).toHaveTextContent('Jazz Night');
  });

  it('creates an event and lists it, with a success toast', async () => {
    const created = { ...baseEvent, seatsAvailable: 8 };
    (client.get as any).mockResolvedValueOnce({ data: [] });
    (client.post as any).mockResolvedValueOnce({ data: created });

    renderAdmin();
    await waitFor(() => expect(screen.getByTestId('btn-create-event')).toBeInTheDocument());

    fireEvent.change(screen.getByTestId('create-name'), { target: { value: 'Jazz Night' } });
    fireEvent.change(screen.getByTestId('create-event-code'), { target: { value: 'EVT-1' } });
    fireEvent.change(screen.getByTestId('create-venue'), { target: { value: 'The Hall, Mumbai' } });
    fireEvent.change(screen.getByTestId('create-category'), { target: { value: 'concert' } });
    fireEvent.change(screen.getByTestId('create-datetime'), { target: { value: '2026-12-20T19:00' } });
    fireEvent.change(screen.getByTestId('create-price'), { target: { value: '500' } });
    fireEvent.change(screen.getByTestId('create-seats'), { target: { value: '8' } });

    fireEvent.click(screen.getByTestId('btn-create-event'));

    await waitFor(() =>
      expect(client.post).toHaveBeenCalledWith('/events', {
        name: 'Jazz Night',
        eventCode: 'EVT-1',
        venue: 'The Hall, Mumbai',
        category: 'concert',
        dateTime: new Date('2026-12-20T19:00').toISOString(),
        price: 500,
        seatsAvailable: 8,
      }),
    );
    await waitFor(() => expect(screen.getByTestId('toast-success')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId('event-name-ev1')).toHaveTextContent('Jazz Night'));
    expect(screen.queryByText(/No events yet/)).toBeNull();
  });

  it('renders event prices with formatMoney (rupees, ₹ symbol, two decimals)', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [baseEvent] });

    renderAdmin();
    await waitFor(() => expect(screen.getByTestId('event-row-ev1')).toBeInTheDocument());
    expect(screen.getByTestId('event-price-ev1')).toHaveTextContent('₹500.00');
  });

  it('gives the Create event and Reset buttons horizontal padding', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [] });
    renderAdmin();
    await waitFor(() => expect(screen.getByTestId('btn-create-event')).toBeInTheDocument());

    const create = screen.getByTestId('btn-create-event');
    const reset = screen.getByTestId('btn-reset');
    expect(create).toBeInTheDocument();
    expect(reset).toBeInTheDocument();
    expect(create.classList.contains('px-4')).toBe(true);
    expect(reset.classList.contains('px-3')).toBe(true);
  });

  it('shows the backend error inline when creation fails and adds nothing', async () => {
    const err = { statusCode: 409, message: 'Event code already exists.', error: 'ConflictException' };
    (client.get as any).mockResolvedValueOnce({ data: [] });
    (client.post as any).mockRejectedValueOnce(err);

    renderAdmin();
    await waitFor(() => expect(screen.getByTestId('btn-create-event')).toBeInTheDocument());

    fireEvent.change(screen.getByTestId('create-name'), { target: { value: 'Jazz Night' } });
    fireEvent.change(screen.getByTestId('create-event-code'), { target: { value: 'EVT-1' } });
    fireEvent.click(screen.getByTestId('btn-create-event'));

    await waitFor(() =>
      expect(screen.getByTestId('create-error')).toHaveTextContent('Event code already exists.'),
    );
    expect(screen.queryByTestId('event-row-ev1')).toBeNull();
    expect(client.post).toHaveBeenCalledTimes(1);
  });

  it('adds seats to an event (atomic increment) and updates the row', async () => {
    const withMoreSeats = { ...baseEvent, seatsAvailable: 15 };
    (client.get as any).mockResolvedValueOnce({ data: [baseEvent] });
    (client.post as any).mockResolvedValueOnce({ data: withMoreSeats });

    renderAdmin();
    await waitFor(() => expect(screen.getByTestId('event-row-ev1')).toBeInTheDocument());
    expect(screen.getByTestId('seats-ev1')).toHaveTextContent('5 left');

    fireEvent.click(screen.getByTestId('btn-add-seats-ev1'));
    fireEvent.change(screen.getByTestId('add-seats-input-ev1'), { target: { value: '10' } });
    fireEvent.click(screen.getByTestId('btn-submit-seats-ev1'));

    await waitFor(() =>
      expect(client.post).toHaveBeenCalledWith('/events/ev1/add-seats', { seats: 10 }),
    );
    await waitFor(() => expect(screen.getByTestId('seats-ev1')).toHaveTextContent('15 left'));
    await waitFor(() => expect(screen.getByTestId('toast-success')).toHaveTextContent('Seats added'));
  });

  it('updates an event via PUT without seatsAvailable and refreshes the row', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [baseEvent] });
    const updated = { ...baseEvent, name: 'Jazz Night Remix' };
    (client.put as any).mockResolvedValueOnce({ data: updated });

    renderAdmin();
    await waitFor(() => expect(screen.getByTestId('event-row-ev1')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('btn-edit-ev1'));
    fireEvent.change(screen.getByTestId('edit-name-ev1'), { target: { value: 'Jazz Night Remix' } });
    fireEvent.click(screen.getByTestId('btn-save-ev1'));

    await waitFor(() =>
      expect(client.put).toHaveBeenCalledWith('/events/ev1', {
        name: 'Jazz Night Remix',
        eventCode: 'EVT-1',
        venue: 'The Hall, Mumbai',
        category: 'Concert',
        dateTime: '2026-12-20T19:00:00.000Z',
        price: 500,
      }),
    );
    // seatsAvailable must NOT be sent: UpdateEventDto forbids non-whitelisted fields.
    expect((client.put as any).mock.calls[0]?.[1]).not.toHaveProperty('seatsAvailable');
    await waitFor(() => expect(screen.getByTestId('event-name-ev1')).toHaveTextContent('Jazz Night Remix'));
    await waitFor(() => expect(screen.getByTestId('toast-success')).toHaveTextContent('Event updated'));
    expect(screen.queryByTestId('edit-name-ev1')).toBeNull();
  });

  const localDateTime = (iso: string) => {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  it('closes the add-seats panel when Cancel is clicked (removes id from addingSeats)', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [baseEvent] });
    renderAdmin();
    await waitFor(() => expect(screen.getByTestId('event-row-ev1')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('btn-add-seats-ev1'));
    expect(screen.getByTestId('add-seats-input-ev1')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('btn-cancel-seats-ev1'));
    expect(screen.queryByTestId('add-seats-input-ev1')).toBeNull();
    expect(client.post).not.toHaveBeenCalledWith('/events/ev1/add-seats', expect.anything());
  });

  it('shows local time (not a UTC slice) in the edit datetime input', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [baseEvent] });
    renderAdmin();
    await waitFor(() => expect(screen.getByTestId('event-row-ev1')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('btn-edit-ev1'));

    const input = screen.getByTestId('edit-datetime-ev1') as HTMLInputElement;
    expect(input).toBeInTheDocument();
    expect(input.value).toBe(localDateTime(baseEvent.dateTime));
  });

  it('converts edit dateTime to ISO only on save', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [baseEvent] });
    (client.put as any).mockResolvedValueOnce({ data: baseEvent });

    renderAdmin();
    await waitFor(() => expect(screen.getByTestId('event-row-ev1')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('btn-edit-ev1'));

    const d = new Date(baseEvent.dateTime);
    const pad = (n: number) => String(n).padStart(2, '0');
    const changed = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad((d.getMinutes() + 1) % 60)}`;
    const expectedIso = new Date(changed).toISOString();

    fireEvent.change(screen.getByTestId('edit-datetime-ev1'), { target: { value: changed } });
    fireEvent.click(screen.getByTestId('btn-save-ev1'));

    await waitFor(() =>
      expect(client.put).toHaveBeenCalledWith('/events/ev1', {
        name: 'Jazz Night',
        eventCode: 'EVT-1',
        venue: 'The Hall, Mumbai',
        category: 'Concert',
        dateTime: expectedIso,
        price: 500,
      }),
    );
  });

  it('shows stat cards: total events and available tickets (no Total Bookings card)', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [
      { ...baseEvent, seatsAvailable: 5 },
      { ...baseEvent, id: 'ev2', eventCode: 'EVT-2', name: 'Rock Fest', seatsAvailable: 12 },
    ] });

    renderAdmin();
    await waitFor(() => expect(screen.getByTestId('stat-total-events')).toHaveTextContent('2'));
    await waitFor(() => expect(screen.getByTestId('stat-available-tickets')).toHaveTextContent('17'));
    expect(screen.queryByTestId('stat-total-bookings')).toBeNull();
  });

  it('shows Add seats, Edit and Delete on every row (visible, not hidden on mobile)', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [baseEvent] });

    renderAdmin();
    await waitFor(() => expect(screen.getByTestId('event-row-ev1')).toBeInTheDocument());

    const addSeats = screen.getByTestId('btn-add-seats-ev1');
    const edit = screen.getByTestId('btn-edit-ev1');
    const del = screen.getByTestId('btn-delete-ev1');

    expect(addSeats).toBeInTheDocument();
    expect(edit).toBeInTheDocument();
    expect(del).toBeInTheDocument();
    // None of the action buttons may carry the `hidden` utility on any
    // breakpoint — they must be visible and usable at 390px too.
    expect(addSeats.classList.contains('hidden')).toBe(false);
    expect(edit.classList.contains('hidden')).toBe(false);
    expect(del.classList.contains('hidden')).toBe(false);
  });

  it('deletes an event on confirm and shows a toast', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [baseEvent] });
    (client.delete as any).mockResolvedValueOnce({});

    renderAdmin();
    await waitFor(() => expect(screen.getByTestId('event-row-ev1')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('btn-delete-ev1'));
    expect(screen.getByTestId('delete-confirm-ev1')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('delete-confirm-yes-ev1'));

    await waitFor(() => expect(client.delete).toHaveBeenCalledWith('/events/ev1'));
    await waitFor(() => expect(screen.queryByTestId('event-row-ev1')).toBeNull());
    await waitFor(() => expect(screen.getByTestId('toast-success')).toHaveTextContent('Event deleted'));
  });

  it('dismisses the delete dialog without deleting when No is clicked', async () => {
    (client.get as any).mockResolvedValueOnce({ data: [baseEvent] });
    (client.delete as any).mockResolvedValueOnce({});

    renderAdmin();
    await waitFor(() => expect(screen.getByTestId('event-row-ev1')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('btn-delete-ev1'));
    fireEvent.click(screen.getByTestId('delete-confirm-no-ev1'));
    expect(screen.queryByTestId('delete-confirm-ev1')).toBeNull();
    expect(client.delete).not.toHaveBeenCalled();
    expect(screen.getByTestId('event-row-ev1')).toBeInTheDocument();
  });

  it('shows the backend error inline when delete fails (409) and keeps the row', async () => {
    const err = { statusCode: 409, message: 'Cannot delete an event that has bookings.', error: 'ConflictException' };
    (client.get as any).mockResolvedValueOnce({ data: [baseEvent] });
    (client.delete as any).mockRejectedValueOnce(err);

    renderAdmin();
    await waitFor(() => expect(screen.getByTestId('event-row-ev1')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('btn-delete-ev1'));
    fireEvent.click(screen.getByTestId('delete-confirm-yes-ev1'));

    await waitFor(() =>
      expect(screen.getByTestId('event-error-ev1')).toHaveTextContent('Cannot delete an event that has bookings.'),
    );
    expect(screen.getByTestId('event-row-ev1')).toBeInTheDocument();
  });
});
