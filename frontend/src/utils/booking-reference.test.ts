import { describe, expect, it } from 'vitest';
import { bookingReference } from './booking-reference';

describe('bookingReference', () => {
  it('prefixes the booking id with BKG- and uppercases the first 8 chars', () => {
    expect(bookingReference('b1ac2d')).toBe('BKG-B1AC2D');
  });

  it('uses all available chars when the id is shorter than 8', () => {
    expect(bookingReference('abc')).toBe('BKG-ABC');
  });

  it('handles an empty id gracefully', () => {
    expect(bookingReference('')).toBe('BKG-');
  });
});
