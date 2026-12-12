/**
 * Seat-availability status for event cards.
 * Thresholds: plenty (> 20, green), low (1–20, orange), sold out (0, red).
 */
export type SeatStatus = 'plenty' | 'low' | 'sold-out';

export interface SeatInfo {
  seats: number;
  status: SeatStatus;
  label: string;
  /** Tailwind text colour class for the seats-left label on white cards. */
  colorClass: string;
  /** Tailwind badge classes for the sold-out/low variant. */
  badgeClass: string;
}

export function seatStatus(seatsAvailable: number): SeatInfo {
  if (seatsAvailable <= 0) {
    return {
      seats: 0,
      status: 'sold-out',
      label: 'Sold Out',
      colorClass: 'text-red-600',
      badgeClass: 'bg-red-50 text-red-700',
    };
  }
  if (seatsAvailable <= 20) {
    return {
      seats: seatsAvailable,
      status: 'low',
      label: `${seatsAvailable} left`,
      colorClass: 'text-orange-600',
      badgeClass: 'bg-orange-50 text-orange-700',
    };
  }
  return {
    seats: seatsAvailable,
    status: 'plenty',
    label: `${seatsAvailable} left`,
    colorClass: 'text-green-600',
    badgeClass: 'bg-green-50 text-green-700',
  };
}
