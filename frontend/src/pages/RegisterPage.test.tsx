import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { RegisterPage } from './RegisterPage';
import { AuthProvider } from '../auth/AuthContext';
import client, { setAuthToken } from '../api/client';

vi.mock('../api/client', () => ({
  default: { post: vi.fn() },
  setAuthToken: vi.fn(),
  setOnUnauthorized: vi.fn(),
}));

function renderWithRouter(ui: React.ReactNode, initialPath = '/register') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<div data-testid="login-page">login</div>} />
          <Route path="/" element={<div data-testid="home">home</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  setAuthToken(null);
});

describe('RegisterPage', () => {
  it('posts name, email and password and navigates to /login on success', async () => {
    (client.post as any).mockResolvedValueOnce({
      data: { id: 'u2', email: 'ada@b.com', name: 'Ada', role: 'USER' },
    });

    renderWithRouter(<RegisterPage />);
    await act(async () => {
      fireEvent.change(screen.getByTestId('register-name'), {
        target: { value: 'Ada' },
      });
      fireEvent.change(screen.getByTestId('register-email'), {
        target: { value: 'ada@b.com' },
      });
      fireEvent.change(screen.getByTestId('register-password'), {
        target: { value: 'secret1234' },
      });
      fireEvent.click(screen.getByTestId('register-submit'));
    });

    await waitFor(() => expect(screen.getByTestId('login-page')).toBeInTheDocument());

    expect(client.post).toHaveBeenCalledWith('/auth/register', {
      name: 'Ada',
      email: 'ada@b.com',
      password: 'secret1234',
    });
    expect(setAuthToken).not.toHaveBeenCalled();
  });

  it('shows the backend error message and stays on /register when registration fails', async () => {
    const err = {
      statusCode: 409,
      message: 'A user with this email already exists.',
      error: 'ConflictException',
    };
    (client.post as any).mockRejectedValueOnce(err);

    renderWithRouter(<RegisterPage />);
    await act(async () => {
      fireEvent.change(screen.getByTestId('register-name'), {
        target: { value: 'Ada' },
      });
      fireEvent.change(screen.getByTestId('register-email'), {
        target: { value: 'ada@b.com' },
      });
      fireEvent.change(screen.getByTestId('register-password'), {
        target: { value: 'secret1234' },
      });
      fireEvent.click(screen.getByTestId('register-submit'));
    });

    await waitFor(() =>
      expect(screen.getByTestId('register-error')).toHaveTextContent(
        'A user with this email already exists.',
      ),
    );
    expect(screen.queryByTestId('login-page')).toBeNull();
  });
});
