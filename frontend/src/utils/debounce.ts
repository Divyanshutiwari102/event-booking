/**
 * Trailing-edge debounce. Default wait is 400ms, matching the Explore
 * filter bar debounce. Returns the debounced function plus a `cancel()`
 * method to drop a pending invocation.
 */
export function debounce<T extends (...args: any[]) => void>(
  fn: T,
  wait: number = 400,
): T & { cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | null = null;

  function debounced(this: any, ...args: any[]): void {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn.apply(this, args);
    }, wait);
  }

  debounced.cancel = (): void => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return debounced as T & { cancel: () => void };
}
