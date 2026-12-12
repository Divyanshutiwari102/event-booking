/**
 * Human-readable booking reference shown in the post-booking toast:
 * BKG- + first 8 characters of the booking id, uppercased.
 */
export function bookingReference(bookingId: string): string {
  return `BKG-${bookingId.slice(0, 8).toUpperCase()}`;
}
