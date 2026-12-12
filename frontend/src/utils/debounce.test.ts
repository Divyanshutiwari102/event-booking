import { describe, expect, it, vi } from 'vitest';
import { debounce } from './debounce';

describe('debounce', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('invokes the function once after the default 400ms wait', () => {
    const fn = vi.fn();
    const cancelled = debounce(fn, 400);

    cancelled('a');
    cancelled('b');
    cancelled('c');

    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(399);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenLastCalledWith('c');
  });

  it('returns a cancel function that stops the pending invocation', () => {
    const fn = vi.fn();
    const cancelled = debounce(fn, 400);
    cancelled('a');
    cancelled.cancel();
    vi.advanceTimersByTime(1000);
    expect(fn).not.toHaveBeenCalled();
  });
});
