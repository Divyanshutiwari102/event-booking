import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { Toast } from './Toast';
import { ToastProvider, useToast } from './useToast.tsx';

function ShowButtons() {
  const { show } = useToast();
  return (
    <>
      <button
        data-testid="show-success"
        onClick={() =>
          show({
            type: 'success',
            title: 'Booked 2 seat(s)',
            detail: 'Booking reference: BKG-B-ABCDEF',
            linkLabel: 'Go to My Bookings',
            linkTo: '/bookings',
          })
        }
      >
        Show success
      </button>
      <button
        data-testid="show-error"
        onClick={() => show({ type: 'error', title: 'Booking failed' })}
      >
        Show error
      </button>
    </>
  );
}

function ToastHarness() {
  return (
    <ToastProvider>
      <ShowButtons />
      <Toast />
    </ToastProvider>
  );
}

function renderHarness() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <ToastHarness />
    </MemoryRouter>,
  );
}

describe('Toast', () => {
  it('renders nothing when there are no toasts', () => {
    renderHarness();
    expect(screen.queryByTestId('toast-container')).toBeNull();
  });

  it('shows a success toast inside an aria-live="polite" region', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('show-success'));

    const container = screen.getByTestId('toast-container');
    expect(container).toHaveAttribute('role', 'alert');
    expect(container).toHaveAttribute('aria-live', 'polite');

    const toast = screen.getByTestId('toast-success');
    expect(toast).toHaveTextContent('Booked 2 seat(s)');
    expect(toast).toHaveTextContent('BKG-B-ABCDEF');

    const link = screen.getByTestId('toast-link');
    expect(link).toHaveAttribute('href', '/bookings');
    expect(link).toHaveTextContent('Go to My Bookings');
  });

  it('shows an error toast with a dismiss button', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('show-error'));

    expect(screen.getByTestId('toast-error')).toHaveTextContent('Booking failed');

    const dismiss = screen.getByTestId(/^toast-dismiss-/);
    act(() => {
      fireEvent.click(dismiss);
    });
    expect(screen.queryByTestId('toast-error')).toBeNull();
    expect(screen.queryByTestId('toast-container')).toBeNull();
  });

  it('auto-dismisses a toast after 5 seconds', () => {
    vi.useFakeTimers();
    try {
      renderHarness();
      fireEvent.click(screen.getByTestId('show-success'));
      expect(screen.getByTestId('toast-success')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(4_999);
      });
      expect(screen.getByTestId('toast-success')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(screen.queryByTestId('toast-success')).toBeNull();
      expect(screen.queryByTestId('toast-container')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
