import { describe, expect, it } from 'vitest';
import { seatStatus } from './seats';

describe('seatStatus', () => {
  it('reports 0 seats as sold out (red)', () => {
    expect(seatStatus(0)).toEqual({
      seats: 0,
      status: 'sold-out',
      label: 'Sold Out',
      colorClass: 'text-red-600',
      badgeClass: 'bg-red-50 text-red-700',
    });
  });

  it('reports 1 seat as low (orange)', () => {
    expect(seatStatus(1).status).toBe('low');
    expect(seatStatus(1).colorClass).toBe('text-orange-600');
  });

  it('reports exactly 20 seats as low (orange boundary)', () => {
    expect(seatStatus(20).status).toBe('low');
    expect(seatStatus(20).label).toBe('20 left');
  });

  it('reports 21 seats as plenty (green boundary)', () => {
    expect(seatStatus(21).status).toBe('plenty');
    expect(seatStatus(21).colorClass).toBe('text-green-600');
    expect(seatStatus(21).label).toBe('21 left');
  });

  it('reports a large number of seats as plenty', () => {
    expect(seatStatus(112).status).toBe('plenty');
    expect(seatStatus(112).badgeClass).toBe('bg-green-50 text-green-700');
  });
});
