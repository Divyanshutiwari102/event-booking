import { describe, expect, it } from 'vitest';
import { formatDateShort, formatEventDate, formatMoney } from './format';

describe('formatMoney', () => {
  it('formats whole rupees with the ₹ symbol and two decimals', () => {
    expect(formatMoney(250)).toBe('₹250.00');
  });

  it('formats zero', () => {
    expect(formatMoney(0)).toBe('₹0.00');
  });

  it('formats fractional rupees rounded to two decimals', () => {
    expect(formatMoney(1234.5)).toBe('₹1,234.50');
    expect(formatMoney(99.994)).toBe('₹99.99'); // rounding via Intl
  });

  it('uses Indian grouping for large amounts', () => {
    expect(formatMoney(100000)).toBe('₹1,00,000.00');
  });
});

describe('formatEventDate', () => {
  it('renders an ISO instant as a friendly local date/time', () => {
    const out = formatEventDate('2026-12-15T19:00:00.000Z');
    expect(out).toMatch(/^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2} · \d{1,2}:\d{2} (AM|PM)$/);
  });

  it('uses local time (not UTC) for the rendered instant', () => {
    const offsetMinutes = -new Date().getTimezoneOffset();
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const iso = `2026-12-15T19:00:00.000${sign}${String(Math.floor(Math.abs(offsetMinutes)/60)).padStart(2,'0')}:${String(Math.abs(offsetMinutes)%60).padStart(2,'0')}`;
    const out = formatEventDate(iso);
    expect(out).toContain('Dec 15');
    expect(out).toMatch(/\d{1,2}:\d{2}(|:\d{2}) (AM|PM)$/);
  });

  it('distinguishes two consecutive days', () => {
    const a = formatEventDate('2026-12-15T19:00:00.000Z').split(' · ')[0];
    const b = formatEventDate('2026-12-16T19:00:00.000Z').split(' · ')[0];
    expect(b).not.toBe(a);
  });
});

describe('formatDateShort', () => {
  it('renders an ISO instant as a short local date', () => {
    const instant = '2026-12-15T19:00:00.000Z';
    const expected = new Date(instant).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    expect(formatDateShort(instant)).toBe(expected);
    expect(formatDateShort(instant)).toMatch(/^[A-Z][a-z]{2} \d{1,2}, \d{4}$/);
  });

  it('uses local time (not UTC) for the rendered date', () => {
    const offsetMinutes = -new Date().getTimezoneOffset();
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const iso = `2026-12-15T19:00:00.000${sign}${String(Math.floor(Math.abs(offsetMinutes)/60)).padStart(2,'0')}:${String(Math.abs(offsetMinutes)%60).padStart(2,'0')}`;
    expect(formatDateShort(iso)).toContain('Dec 15');
  });
});
