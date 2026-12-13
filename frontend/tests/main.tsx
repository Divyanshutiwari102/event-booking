import React from 'react';
import { render, type RenderOptions, type RenderResult } from '@testing-library/react';

/**
 * Renders a component tree inside <React.StrictMode>, mirroring src/main.tsx
 * which boots the application inside StrictMode.
 *
 * React StrictMode double-invokes effects (setup, cleanup, setup) in
 * development. Rendering page tests through StrictMode exercises that
 * double-invocation so mounted-flag style bugs cannot hide behind
 * single-mount test renders — e.g. the EventDetailsPage loading stall
 * where an effect cleanup cleared `mounted.current` and nothing re-armed
 * it, leaving the page stuck on Loading event forever.
 */
export function renderStrict(ui: React.ReactElement, options?: RenderOptions): RenderResult {
  return render(<React.StrictMode>{ui}</React.StrictMode>, options);
}
