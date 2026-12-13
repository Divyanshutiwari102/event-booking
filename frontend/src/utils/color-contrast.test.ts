import { describe, expect, it } from 'vitest';

/**
 * EVENTIFY dark-mode color tokens (mirrors src/index.css and
 * tailwind.config.js). These are the only text/background/surface colors
 * components may use on dark surfaces.
 */
const TOKENS = {
  text: '#DFE2F1',        // evt.text — dark-on-surface primary text
  secondary: '#CCC3D8',   // evt.secondary — dark-on-surface-variant
  muted: '#958DA1',       // evt.muted — dark-outline auxiliary text
  bg: '#0F131D',          // evt.bg — dark-background page background
  surface: '#171B26',     // evt.surface — dark-surface-container-low (cards)
} as const;

/** Linearize an sRGB channel per WCAG. */
function linearize(channel: number): number {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Relative luminance of an #RRGGBB color per WCAG. */
function luminance(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

/** WCAG contrast ratio between two colors (lighter / darker). */
function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('EVENTIFY dark-mode contrast', () => {
  const backgrounds = [
    { name: 'background (evt.bg)', color: TOKENS.bg },
    { name: 'surface (evt.surface)', color: TOKENS.surface },
  ];

  const foregrounds = [
    { name: 'text (evt.text)', color: TOKENS.text },
    { name: 'secondary (evt.secondary)', color: TOKENS.secondary },
    { name: 'muted (evt.muted)', color: TOKENS.muted },
  ];

  it.each(backgrounds)('meets 4.5:1 against $name for every text token', ({ color: bg }) => {
    for (const { name, color: fg } of foregrounds) {
      const ratio = contrast(fg, bg);
      // eslint-disable-next-line no-console
      console.log(`${name} on ${bg}: ${ratio.toFixed(2)}:1`);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('exposes the computed ratios for documentation', () => {
    const ratios = Object.entries(TOKENS).map(([name, color]) => ({
      name,
      color,
      luminance: luminance(color),
    }));
    expect(ratios).toHaveLength(5);
  });
});
