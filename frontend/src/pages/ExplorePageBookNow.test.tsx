import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { ExplorePage } from './ExplorePage';
import { EventDetailsPage } from './EventDetailsPage';
import { AuthProvider } from '../auth/AuthContext';
import client, { setAuthToken } from '../api/client';
import { ToastProvider } from '../components/useToast.tsx';
import { Toast } from '../components/Toast';

vi.mock('../api/client', () => ({
  default: { get: vi.fn(), post: vi.fn() },
  setAuthToken: vi.fn(),
  setOnUnauthorized: vi.fn(),
}));

const userFixture = { id: 'u1', email: 'a@b.com', name: 'Ada', role: 'USER' as const };

const eventFixture = (overrides: Partial<{
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  price: number;
  seatsAvailable: number;
}> = {}) => ({
  id: 'e1',
  eventCode: 'EVT-1042',
  name: 'Jazz Night',
  venue: 'The Hall, Mumbai',
  category: 'concert',
  dateTime: '2026-12-20T19:00:00.000Z',
  price: 250,
  seatsAvailable: 48,
  ...overrides,
});

function renderApp() {
  localStorage.setItem('event_booking_token', 'tok-abc');
  localStorage.setItem('event_booking_user', JSON.stringify(userFixture));
  return render(
    <MemoryRouter initialEntries={['/events']}>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/events" element={<ExplorePage />} />
            <Route path="/events/:id" element={<EventDetailsPage />} />
          </Routes>
          <Toast />
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  setAuthToken(null);
});

describe('Explore Book Now navigation', () => {
  it('every Book Now button links to /events/:id and clicking shows the details page', async () => {
    // First GET /events loads the Explore list; the second loads the details page.
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture()] });
    (client.get as any).mockResolvedValueOnce({ data: [eventFixture()] });

    renderApp();

    await waitFor(() => expect(screen.getByTestId('book-btn-e1')).toBeInTheDocument());

    // The button is wired to navigate to the event's details route.
    fireEvent.click(screen.getByTestId('book-btn-e1'));

    await waitFor(() => expect(screen.getByTestId('event-title')).toBeInTheDocument());
    expect(screen.getByTestId('event-title')).toHaveTextContent('Jazz Night');
    expect(screen.getByTestId('event-venue')).toHaveTextContent('The Hall, Mumbai');
    expect(client.get).toHaveBeenCalledWith('/events');
  });
});
