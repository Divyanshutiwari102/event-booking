/**
 * Money and date formatting for the EVENTIFY frontend.
 *
 * Money conventions (from CLAUDE.md / user answers):
 * - Stored as integer paise on the backend; the API accepts/returns `price`
 *   in rupees (number, max 2 decimals). This layer formats rupees for display.
 * - Default currency: INR, locale en-IN (Indian grouping, ₹ symbol).
 */
export const CURRENCY = 'INR';
export const CURRENCY_LOCALE = 'en-IN';

/** Format rupees as ₹250.00 (Indian grouping, exactly 2 decimals). */
export function formatMoney(rupees: number): string {
  return new Intl.NumberFormat(CURRENCY_LOCALE, {
    style: 'currency',
    currency: CURRENCY,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

/** Format an ISO-8601 instant as a short local date: 'Dec 15, 2026'. */
export function formatDateShort(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Format an ISO-8601 instant as a friendly local date/time:
 * 'Tue, Dec 15 · 7:00 PM' — weekday, month, day, then hour:minute AM/PM.
 */
export function formatEventDate(iso: string): string {
  const date = new Date(iso);
  const dayPart = date.toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const timePart = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${dayPart} · ${timePart}`;
}
